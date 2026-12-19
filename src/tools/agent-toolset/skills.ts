/**
 * Node-only skill plumbing for the agent toolset: downloading a session
 * agent's skills into the workdir and extracting the archives. Kept in its own
 * file because it is a distinct concern from the tool implementations in
 * `node.ts` — distinct enough, and large enough, to review on its own.
 */

import { util, zlib } from '../../internal/node';
import { AnthropicError } from '../../core/error';
import { castToError, isAbortError } from '../../internal/errors';
import { Root, TrustedPath } from '../../internal/secure-fs/node';
import { iterBody } from '../../internal/shims';
import { loggerFor } from '../../internal/utils/log';
import { uuid4 } from '../../internal/utils/uuid';
import type { AgentToolContext } from './node';
import type { BetaManagedAgentsSessionAgent } from '../../resources/beta/sessions/sessions';

const ROOT_OPTIONS = { replacedFiles: 'owner-only' } as const;
const SKILL_LIMITS = { maxEntries: 10_000, maxTotalBytes: 2 ** 30 };

/**
 * Download the skills of the session's agent and of its subagents into `{ctx.workdir}/skills/<name>/`.
 *
 * No-op (returns a no-op cleanup) unless `ctx.client` is set together with
 * `ctx.session` (or the deprecated `ctx.sessionId`). Reads the resolved agent
 * off the session and, for each skill, fetches its files via
 * `client.beta.skills.versions.download` and extracts the zip archive
 * into a directory named after the skill. A failure on one skill
 * is logged, leaves a directory already at its destination as it was, and does
 * not block the others. A skill is skipped if an earlier one was extracted to its
 * directory, and the agent's come before its subagents'. Call this before starting
 * the session tool runner (e.g. right after the bash session / workdir is ready).
 *
 * Pass `ctx.session`. A session's resources cannot change while it runs, so the
 * caller fetches it once and shares that snapshot with the memory-store
 * download — the two can then never disagree about the attached resources.
 *
 * `ctx.sessionId` is deprecated: it costs an extra `sessions.retrieve` round
 * trip on every call, and a caller that uses it for both this and the
 * memory-store download fetches the session twice. It remains supported for
 * callers written before `session` existed.
 *
 * Returns a cleanup function that removes the skill directories this call
 * created — call it once the work item is done so downloaded skills do not
 * accumulate in the workdir across sessions.
 */
export function setupSkills(ctx: AgentToolContext): Promise<() => Promise<void>>;
/** @internal */
export function setupSkills(ctx: AgentToolContext, signal: AbortSignal): Promise<() => Promise<void>>;
export async function setupSkills(ctx: AgentToolContext, signal?: AbortSignal): Promise<() => Promise<void>> {
  const { client, sessionId } = ctx;
  if (!client) return async () => {};
  const log = loggerFor(client);
  let session = ctx.session;
  if (!session) {
    if (sessionId === undefined) return async () => {};
    log.warn(
      'AgentToolContext.sessionId is deprecated and costs an extra session fetch; ' +
        'fetch the session once and set `session` instead',
      { component: 'agent-tool-context' },
    );
    // The sessions/skills resources inject their anthropic-beta headers
    // (managed-agents / skills) themselves — no need to pass `betas` here.
    session = await client.beta.sessions.retrieve(sessionId);
  }
  const workdir = TrustedPath.trust(ctx.workdir);
  const created = new Map<string, Root>();
  for (const skill of skillsWithSubagents(session.agent)) {
    try {
      const params = { skill_id: skill.skill_id };
      const version = await client.beta.skills.versions.retrieve(skill.version, params, { signal });
      if (created.has(version.name)) {
        log.warn(`an earlier skill has the name ${JSON.stringify(version.name)}; skipping`, {
          component: 'agent-tool-context',
          skill_id: skill.skill_id,
        });
        continue;
      }
      const dest = workdir.child('skills').child(version.name);
      // `skill.version` may be the alias `"latest"`, which only the retrieve
      // endpoint resolves; download by the concrete id it returned.
      const resp = await client.beta.skills.versions.download(version.id, params, { signal });
      const skills = await (await Root.ensure(workdir, ROOT_OPTIONS)).ensureRoot('skills');
      await install(resp, skills, `${version.name}/`);
      created.set(version.name, skills);
      log.info('downloaded skill', {
        component: 'agent-tool-context',
        skill_id: skill.skill_id,
        version: version.id,
        dest: dest.value,
      });
    } catch (e) {
      if (signal?.aborted) break;
      log.warn('failed to download skill', {
        component: 'agent-tool-context',
        skill_id: skill.skill_id,
        error: String(e),
      });
    }
  }
  return async () => {
    for (const [name, skills] of created) {
      await skills.removeTree(name).catch((e) => {
        log.warn('failed to clean up skill', { component: 'agent-tool-context', name, error: String(e) });
      });
    }
  };
}

function skillsWithSubagents({ skills, multiagent }: BetaManagedAgentsSessionAgent) {
  const subagents =
    multiagent?.type === 'coordinator' ? multiagent.agents
    : multiagent?.type === 'multiagent_20261001' ?
      [multiagent.subagents, multiagent.workflows].flatMap((member) =>
        member.type === 'enabled' ? member.predefined_agents : [],
      )
    : [];
  const all = [...skills, ...subagents.flatMap((agent) => (agent.type === 'agent' ? agent.skills : []))];
  return all.filter((skill, i) => all.findIndex(({ skill_id }) => skill_id === skill.skill_id) === i);
}

/**
 * Extract a skill download (a zip archive) into the directory `dest`, without the
 * archive's single wrapper directory, so files land at `dest/SKILL.md`. What the
 * archive has at its top level replaces what `dest` has under the same name.
 *
 * A connection that drops during the download raises an `APIConnectionError`.
 */
export async function extractSkillArchive(resp: Response, dest: string): Promise<void> {
  try {
    await install(resp, Root.at(TrustedPath.trust(dest), ROOT_OPTIONS), '');
  } catch (e) {
    if (e instanceof AnthropicError || isAbortError(e)) throw e;
    throw new AnthropicError(`cannot extract the skill archive: ${castToError(e).message}`, { cause: e });
  }
}

/** Puts `prefix` in front of every path, and replaces nothing until the whole archive is written. */
async function install(resp: Response, into: Root, prefix: string): Promise<void> {
  if (!resp.body) {
    throw new AnthropicError('skill download response had no body');
  }
  const chunks: Uint8Array[] = [];
  for await (const chunk of iterBody<Uint8Array>(resp.body)) chunks.push(chunk);
  const files = readZip(Buffer.concat(chunks)).filter(({ name }) => !name.endsWith('/'));
  const wrapper = files[0]?.name.split('/')[0] + '/';
  const skipped = files.every(({ name }) => name.startsWith(wrapper)) ? wrapper.length : 0;
  async function* entries() {
    for (const { name, executable, read } of files) {
      yield {
        path: `new/${prefix}${name.slice(skipped)}`,
        kind: 'file' as const,
        executable,
        content: await read(),
      };
    }
  }

  const work = `.skill-${uuid4()}`;
  const staged = await into.writeTree(work, entries(), SKILL_LIMITS);
  try {
    const topLevel = { ifUnlistable: 'refuse', maxEntries: null, maxDepth: 1 } as const;
    await staged.walk('new', topLevel, async (entry) => {
      const name = entry.path.slice('new/'.length);
      await into.rename(name, `${work}/old/${name}`).catch(async (e) => {
        // overlayfs cannot rename a directory of a lower layer, such as one from a container image.
        if (e.errno === 'EXDEV') await into.removeTree(name);
        else if (e.code !== 'not-found') throw e;
      });
      await into.rename(`${work}/${entry.path}`, name);
    });
  } finally {
    await staged.destroy().catch(() => {});
  }
}

/** Supports stored and deflated members. */
function readZip(zip: Buffer) {
  const end = zip.lastIndexOf('PK\x05\x06');
  if (end < 0) throw new AnthropicError('the skill archive is not a zip archive');
  let at = zip.readUInt32LE(end + 16);
  return Array.from({ length: zip.readUInt16LE(end + 10) }, () => {
    const stored = zip.readUInt16LE(at + 10) === 0;
    const size = zip.readUInt32LE(at + 20);
    const inflatedSize = zip.readUInt32LE(at + 24);
    const nameEnd = at + 46 + zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    if ([size, inflatedSize].includes(0xffffffff)) throw new AnthropicError('the skill archive is zip64');
    const name = zip.toString('utf8', at + 46, nameEnd).replace(/^\.\/(?=.)/, '');
    if (name.split(/[\\/]/).includes('..')) {
      throw new AnthropicError(`the skill archive has an unsafe path: ${JSON.stringify(name)}`);
    }
    const member = {
      name,
      executable: (zip.readUInt16LE(at + 40) & 0o111) !== 0,
      async read(): Promise<Uint8Array> {
        const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
        const data = zip.subarray(start, start + size);
        const maxOutputLength = Math.min(inflatedSize || 1, SKILL_LIMITS.maxTotalBytes);
        return stored ? data : util.promisify(zlib.inflateRaw)(data, { maxOutputLength });
      },
    };
    at = nameEnd + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    return member;
  });
}

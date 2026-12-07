/**
 * Node-only skill plumbing for the agent toolset: downloading a session
 * agent's skills into the workdir and extracting the archives. Kept in its own
 * file because it is a distinct concern from the tool implementations in
 * `node.ts` — distinct enough, and large enough, to review on its own.
 */

import { child_process, fs as fssync, path, stream } from '../../internal/node';
import { AnthropicError } from '../../core/error';
import { iterBody } from '../../internal/shims';
import { loggerFor } from '../../internal/utils/log';
import {
  DIR_CREATE_MODE,
  errnoCode,
  FILE_CREATE_MODE,
  findExecutable,
  scrubbedShellEnv,
  searchPathOutside,
} from './fs-util';
import type { AgentToolContext } from './node';
import type { BetaManagedAgentsSessionAgent } from '../../resources/beta/sessions/sessions';

const fs = fssync.promises;

/**
 * Download the skills of the session's agent and of its subagents into `{ctx.workdir}/skills/<name>/`.
 *
 * No-op (returns a no-op cleanup) unless `ctx.client` is set together with
 * `ctx.session` (or the deprecated `ctx.sessionId`). Reads the resolved agent
 * off the session and, for each skill, fetches its files via
 * `client.beta.skills.versions.download` and extracts the archive (a zip or
 * tar.* archive) into a directory named after the skill. A failure on one skill
 * is logged, leaves a directory already at its destination as it was, and does
 * not block the others. A skill is skipped if an earlier one was extracted to its
 * directory, and the agent's come before its subagents'. Call this before starting
 * the session tool runner (e.g. right after the bash session / workdir is ready).
 *
 * The `tar` and `unzip` that extract an archive, and a helper they start such as
 * `gzip`, come only from the `PATH` entries outside `ctx.workdir` and
 * `ctx.allowedRoots`, where the file tools can write, and a link that leads inside
 * those directories is passed over. A skill whose `tar` or `unzip` is not found
 * there is not downloaded. Only when no `PATH` entry is outside them, as with a
 * workdir of `/`, is all of `PATH` searched, because extraction has no built-in
 * fallback.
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
  const skillsRoot = path.resolve(ctx.workdir, 'skills');
  const created: string[] = [];
  for (const skill of skillsWithSubagents(session.agent)) {
    try {
      const params = { skill_id: skill.skill_id };
      const version = await client.beta.skills.versions.retrieve(skill.version, params, { signal });
      // The directory is the skill's name, reduced to a single safe path
      // component so a hostile name can't escape `skillsRoot`.
      let dirname = path.basename(version.name.trim());
      if (dirname === '' || dirname === '.' || dirname === '..') dirname = skill.skill_id;
      const dest = path.resolve(skillsRoot, dirname);
      if (dest !== skillsRoot && !dest.startsWith(skillsRoot + path.sep)) {
        log.warn('skill name escapes the skills dir; skipping', {
          component: 'agent-tool-context',
          name: version.name,
        });
        continue;
      }
      if (await isAmong(dest, created)) {
        log.warn(`an earlier skill has the name ${JSON.stringify(version.name)}; skipping`, {
          component: 'agent-tool-context',
          skill_id: skill.skill_id,
        });
        continue;
      }
      // `skill.version` may be the alias `"latest"`, which only the retrieve
      // endpoint resolves; download by the concrete id it returned.
      const resp = await client.beta.skills.versions.download(version.id, params, { signal });
      await extractAndReplace(resp, dest, [ctx.workdir, ...(ctx.allowedRoots ?? [])]);
      created.push(dest);
      log.info('downloaded skill', {
        component: 'agent-tool-context',
        skill_id: skill.skill_id,
        version: version.id,
        dest,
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
    for (const dest of created) {
      await fs.rm(dest, { recursive: true, force: true }).catch((e) => {
        log.warn('failed to clean up skill', { component: 'agent-tool-context', dest, error: String(e) });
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

/** Asks the file system, because different names can refer to the same entry. */
async function isAmong(file: string, others: string[]): Promise<boolean> {
  for (const other of others) {
    try {
      const [a, b] = [await fs.lstat(file, { bigint: true }), await fs.lstat(other, { bigint: true })];
      if (a.dev === b.dev && a.ino === b.ino) return true;
    } catch (e) {
      if (errnoCode(e) !== 'ENOENT') throw e;
    }
  }
  return false;
}

/** Replaces `dest` only once the whole archive is extracted. */
async function extractAndReplace(
  resp: Response,
  dest: string,
  toolsNotInside: readonly string[],
): Promise<void> {
  await fs.mkdir(path.dirname(dest), { recursive: true, mode: DIR_CREATE_MODE });
  const work = await fs.mkdtemp(path.join(path.dirname(dest), '.skill-'));
  try {
    const stage = path.join(work, 'stage');
    await fs.mkdir(stage, { mode: DIR_CREATE_MODE });
    await extractArchive(resp, stage, toolsNotInside);
    await fs.rename(dest, path.join(work, 'replaced')).catch(async (e) => {
      // overlayfs cannot rename a directory of a lower layer, such as one from a container image.
      if (errnoCode(e) === 'EXDEV') await fs.rm(dest, { recursive: true, force: true });
      else if (errnoCode(e) !== 'ENOENT') throw e;
    });
    await fs.rename(stage, dest);
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }
}

/** Reject archive members that are absolute or contain a `..` component. */
function assertSafeMemberNames(names: string[]): void {
  for (const raw of names) {
    const entry = raw.trim();
    if (!entry) continue;
    if (path.isAbsolute(entry) || entry.split(/[\\/]/).includes('..')) {
      throw new AnthropicError(`refusing to extract unsafe archive member: ${entry}`);
    }
  }
}

const INCONSISTENT_LISTING = 'skill archive listing is inconsistent; refusing to extract';

/**
 * Type chars (first byte of each `ls`-style line from `unzip -Z` / `tar -tvf`)
 * that denote a regular file or directory. `zipinfo` prints `?` for entries
 * with no Unix type bits, which `unzip` extracts as regular files; GNU tar
 * prints `C` for contiguous files. Everything else — `l` symlink, `h`
 * hardlink, `b`/`c` device, `p` fifo, `s` socket, unknown tar types — is a
 * special member.
 */
const PLAIN_TYPE_CHARS = { unzip: new Set(['-', 'd', '?']), tar: new Set(['-', 'd', 'C']) };

function listingLines(listing: string): string[] {
  const lines = listing.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/**
 * A special member is excluded by handing its listed name back to the CLI as
 * a pattern, so the name must be byte-identical to what is stored. `tar`,
 * `bsdtar` and `unzip` print bytes they cannot show literally as `\ooo`, `^X`
 * or `#U` escapes, or as raw non-ASCII; any such name cannot be excluded
 * reliably. A leading `-` would let `unzip` parse the pattern as an option.
 */
function canExcludeVerbatim(cmd: 'unzip' | 'tar', name: string): boolean {
  return /^[\x20-\x7E]+$/.test(name) && !/[\\^#]/.test(name) && !(cmd === 'unzip' && name.startsWith('-'));
}

/**
 * Pair an archive's name listing (`unzip -Z1` / `tar -tf`) with its typed
 * listing (`unzip -Z --h --t` / `tar -tvf`) and split the members into plain
 * (regular file or directory) and special (everything else). Special members
 * are excluded from extraction rather than rejected; the archive is refused
 * only when the two listings disagree in length or a special member's name
 * cannot be passed back to the CLI verbatim (see {@link canExcludeVerbatim}).
 */
export function classifyArchiveListing(
  cmd: 'unzip' | 'tar',
  names: string,
  typed: string,
): { plain: string[]; special: string[] } {
  const nameLines = listingLines(names);
  const typedLines = listingLines(typed);
  if (nameLines.length !== typedLines.length) throw new AnthropicError(INCONSISTENT_LISTING);
  const plain: string[] = [];
  const special: string[] = [];
  nameLines.forEach((name, i) => {
    if (PLAIN_TYPE_CHARS[cmd].has(typedLines[i]!.charAt(0))) {
      plain.push(name);
      return;
    }
    if (!canExcludeVerbatim(cmd, name)) {
      throw new AnthropicError(
        `refusing to extract archive: cannot safely exclude member ${JSON.stringify(name)}`,
      );
    }
    special.push(name);
  });
  return { plain, special };
}

/**
 * Walk `dir` with `lstat` semantics and reject anything that is not a regular
 * file or directory. Never follows a link and never descends into anything
 * but a real directory.
 */
export async function assertOnlyPlainEntries(dir: string): Promise<void> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) await assertOnlyPlainEntries(path.join(dir, entry.name));
    else if (!entry.isFile()) throw new AnthropicError(INCONSISTENT_LISTING);
  }
}

/**
 * Reset the modes `unzip` and `tar` restored from the archive. Refuses a file with
 * a second hard link, because `chmod` would reach an inode the archive didn't create.
 */
async function normalizeEntryModes(dir: string): Promise<void> {
  await fs.chmod(dir, DIR_CREATE_MODE);
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await normalizeEntryModes(entryPath);
    } else if (entry.isFile()) {
      const { mode, nlink } = await fs.lstat(entryPath);
      if (nlink > 1) throw new AnthropicError(INCONSISTENT_LISTING);
      await fs.chmod(entryPath, mode & 0o111 ? 0o755 : 0o644);
    }
  }
}

/** Bounds the memory a listing takes, because a small archive can list very many members. */
const ARCHIVE_TOOL_OUTPUT_LIMIT = 1024 * 1024;

/** The programs that GNU `tar` or `bsdtar` may start to read a compressed archive. */
const ARCHIVE_TOOL_HELPERS = [
  'bzip2',
  'compress',
  'grzip',
  'gzip',
  'lrzip',
  'lz4',
  'lzip',
  'lzma',
  'lzop',
  'xz',
  'zstd',
];

/**
 * Run `unzip` or `tar` and return its stdout. It and its helpers come from outside `notInside`,
 * or from all of `PATH` when no entry is outside, which the file tools can't bring about.
 */
async function runArchiveTool(
  cmd: 'unzip' | 'tar',
  args: string[],
  notInside: readonly string[],
): Promise<string> {
  const onWindows = process.platform === 'win32';
  const name = onWindows ? `${cmd}.exe` : cmd;
  const helpers = ARCHIVE_TOOL_HELPERS.flatMap((helper) =>
    onWindows ? [helper, `${helper}.exe`] : [helper],
  );
  const searchPath = notInside.length > 0 ? await searchPathOutside(notInside, helpers) : null;
  const file =
    searchPath === null ? await findExecutable(name) : await findExecutable(name, notInside, searchPath);
  if (!file) {
    throw new AnthropicError(
      `skill extraction requires the \`${cmd}\` command, but it was not found on PATH` +
        (searchPath === null ? '' : ' outside `workdir` and `allowedRoots`'),
    );
  }
  const env = scrubbedShellEnv();
  if (searchPath !== null) env['PATH'] = searchPath;
  return new Promise((resolve, reject) => {
    const proc = child_process.spawn(file, args, {
      // A link called `tar` may lead to a program that goes by the name it was started under.
      argv0: cmd,
      // Windows looks in the current directory first, for a program and for a helper it starts.
      cwd: path.dirname(file),
      env,
    });
    proc.on('error', reject);
    // It could not start, and may have no pipes.
    if (proc.pid === undefined) return;
    const output = { stdout: '', stderr: '' };
    let overLimit = false;
    for (const pipe of ['stdout', 'stderr'] as const) {
      proc[pipe].setEncoding('utf8').on('data', (chunk: string) => {
        output[pipe] += chunk;
        if (output[pipe].length <= ARCHIVE_TOOL_OUTPUT_LIMIT) return;
        overLimit = true;
        proc.kill();
      });
    }
    proc.on('close', (code, signal) => {
      if (overLimit) {
        reject(
          new AnthropicError(
            `skill archive lists too many members: \`${cmd}\` printed more than ${ARCHIVE_TOOL_OUTPUT_LIMIT} characters`,
          ),
        );
      } else if (code !== 0) {
        reject(
          new AnthropicError(`\`${cmd}\` failed (${signal ?? `exit ${code}`}): ${output.stderr.trim()}`),
        );
      } else {
        resolve(output.stdout);
      }
    });
  });
}

/**
 * The single top-level directory shared by every entry in an archive listing,
 * or `''` if entries don't all live under one common directory. Skill bundles
 * are packaged wrapped in one directory named after the skill (e.g.
 * `pdf/SKILL.md`, `pdf/scripts/...`); the extractor strips it so contents land
 * directly in the skill's dir instead of a redundant nested `<skill>/<skill>/`
 * level. A flat or multi-root archive yields `''`.
 */
function archiveTopDir(names: string[]): string {
  let top: string | undefined;
  let nested = false;
  for (const raw of names) {
    // Drop `.` / empty segments so a `./pdf/...`-style listing (e.g. from
    // `tar -C dir .`) is treated the same as `pdf/...`.
    const parts = raw
      .trim()
      .split('/')
      .filter((p) => p !== '' && p !== '.');
    if (parts.length === 0) continue;
    const first = parts[0]!;
    if (top === undefined) top = first;
    else if (first !== top) return '';
    if (parts.length > 1) nested = true;
  }
  return top !== undefined && nested ? top : '';
}

/**
 * Extract a skill download (a zip or tar.* archive) into `dest`. Streams the
 * response body straight to a temp file beside `dest` (so the whole archive is
 * never buffered in memory — skills can contain large binaries), then shells out
 * to `unzip`/`tar` — consistent with the rest of the toolset, which already
 * invokes `bash` and `rg`. Both `unzip` and `tar` must be available on `PATH`; a
 * missing binary surfaces as a clear error (see {@link runArchiveTool}). The first
 * of each on `PATH` is used; only {@link setupSkills} knows which to pass over. Refuses
 * any member that would escape `dest` (zip-slip / tar-slip): skill archives
 * come from the API, but skills can be third-party. Members that are not a
 * regular file or directory (symlink, hardlink, device, fifo) are excluded
 * from extraction rather than rejected; an archive whose special members
 * cannot be excluded reliably is refused (see {@link classifyArchiveListing}).
 * `tar` matches exclusions unanchored, so a plain member sharing a special
 * member's name may be dropped too. The staging tree is verified to hold only
 * regular files and directories before anything is promoted into `dest`.
 *
 * The modes and owners recorded in the archive are not kept. Directories get
 * {@link DIR_CREATE_MODE}, and files get `0o755` if any execute bit is set and
 * `0o644` otherwise. The temp file and the staging tree sit in an owner-only
 * directory beside `dest`, which is removed afterwards.
 *
 * The skill bundle's single wrapper directory is stripped: the archive is
 * extracted into a staging dir and the wrapper's contents are promoted into
 * `dest`, so files land at `dest/SKILL.md` rather than a doubled
 * `dest/<skill>/SKILL.md` (`unzip` has no `--strip-components`, so this is
 * done uniformly by staging + promote rather than per-tool flags).
 *
 * A connection that drops during the download raises an `APIConnectionError`.
 */
export async function extractSkillArchive(resp: Response, dest: string): Promise<void> {
  await extractArchive(resp, dest, []);
}

/** {@link extractSkillArchive}, with the directories that {@link runArchiveTool} stays out of. */
async function extractArchive(
  resp: Response,
  dest: string,
  toolsNotInside: readonly string[],
): Promise<void> {
  dest = path.resolve(dest);
  if (!resp.body) {
    throw new AnthropicError('skill download response had no body');
  }
  // A `./` member lets the extractor chmod `stage` itself, so `stage` sits inside `work`.
  const work = await fs.mkdtemp(path.join(path.dirname(dest), '.skill-stage-'));
  try {
    const tmp = path.join(work, 'archive');
    const stage = path.join(work, 'stage');
    await stream.promises.pipeline(
      iterBody<Uint8Array>(resp.body),
      fssync.createWriteStream(tmp, { flags: 'wx', mode: FILE_CREATE_MODE }),
    );
    // Sniff the first bytes: zip archives start with "PK\x03\x04"; treat
    // anything else as a tar.* archive (`tar -xf` autodetects gzip/bzip2/xz).
    const head = await readHead(tmp, 4);
    const isZip =
      head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
    const archiveCmd = isZip ? 'unzip' : 'tar';
    // List first, validate, then extract — `tar`/`unzip` will happily write a
    // `../` member (or follow a symlink member) outside `-C`/`-d` otherwise.
    const names = await runArchiveTool(archiveCmd, isZip ? ['-Z1', tmp] : ['-tf', tmp], toolsNotInside);
    const typed = await runArchiveTool(
      archiveCmd,
      isZip ? ['-Z', '--h', '--t', tmp] : ['-tvf', tmp],
      toolsNotInside,
    );
    const { plain, special } = classifyArchiveListing(archiveCmd, names, typed);
    assertSafeMemberNames([...plain, ...special]);
    const top = archiveTopDir(plain);
    await fs.mkdir(stage, { mode: DIR_CREATE_MODE });
    // `unzip` exits non-zero when every member is excluded, so only run the
    // extractor when there is something to extract.
    if (plain.length > 0) {
      await runArchiveTool(
        archiveCmd,
        await extractArgs(archiveCmd, tmp, stage, special, path.join(work, 'exclude')),
        toolsNotInside,
      );
    }
    await assertOnlyPlainEntries(stage);
    await normalizeEntryModes(stage);
    // Promote the wrapper's contents (or the staged tree itself, if the
    // archive wasn't wrapped) into the already-created empty `dest`. `stage`
    // is beside `dest`, so each rename stays on one filesystem.
    const srcRoot = top ? path.join(stage, top) : stage;
    const entries = await fs.readdir(srcRoot).catch((e: unknown) => {
      throw errnoCode(e) === 'ENOENT' ? new AnthropicError(INCONSISTENT_LISTING) : e;
    });
    for (const entry of entries) {
      await fs.rename(path.join(srcRoot, entry), path.join(dest, entry));
    }
  } finally {
    await fs.rm(work, { recursive: true, force: true });
  }
}

/**
 * Arguments that extract `archive` into `stage` without the members in `special`.
 * Both CLIs treat exclusions as patterns, so names are glob-escaped. `unzip` takes
 * them after `-x`, which must follow `-d` so no pattern is parsed as an option.
 */
async function extractArgs(
  cmd: 'unzip' | 'tar',
  archive: string,
  stage: string,
  special: string[],
  excludeFile: string,
): Promise<string[]> {
  const patterns = special.map((name) => name.replace(/[*?[\\]/g, '\\$&'));
  if (cmd === 'unzip') {
    return ['-oq', archive, '-d', stage, ...(patterns.length > 0 ? ['-x', ...patterns] : [])];
  }
  // As root, `tar` would otherwise restore the archive's owners and exact modes.
  const args = ['-xf', archive, '-C', stage, '--no-same-owner', '--no-same-permissions'];
  if (patterns.length === 0) return args;
  await fs.writeFile(excludeFile, patterns.join('\n') + '\n', { flag: 'wx', mode: 0o600 });
  return [...args, '-X', excludeFile];
}

/** Read the first `n` bytes of `file`. */
async function readHead(file: string, n: number): Promise<Buffer> {
  const handle = await fs.open(file, 'r');
  try {
    const buf = Buffer.alloc(n);
    const { bytesRead } = await handle.read(buf, 0, n, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

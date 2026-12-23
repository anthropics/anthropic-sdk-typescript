/**
 * Node implementation of the `agent_toolset_20260401` tools — `bash`, `read`,
 * `write`, `edit`, `glob`, `grep` — plus the workdir/skills
 * {@link AgentToolContext}.
 *
 * This mirrors `@anthropic-ai/sdk/tools/memory/node`: it is the explicit,
 * Node-only entry point for these implementations. Importing it pulls in
 * `node:child_process`, `node:fs`, etc., so it is kept separate from the rest of
 * the SDK — depending on it is an opt-in.
 *
 * The result of {@link betaAgentToolset20260401} is a plain `BetaRunnableTool[]`;
 * hand it to any tool runner — `client.beta.messages.toolRunner({ …, tools })`
 * for the Messages API, or `client.beta.sessions.events.toolRunner({ …, tools })`
 * for a managed-agents session:
 *
 * ```ts
 * import { betaAgentToolset20260401 } from '@anthropic-ai/sdk/tools/agent-toolset/node';
 *
 * const tools = betaAgentToolset20260401({ workdir: '/work' });
 * const tools2 = betaAgentToolset20260401({ workdir: '/work' }).filter((t) => t.name !== 'bash');
 * ```
 *
 * Trust model: the file tools confine to `workdir` plus any `allowedRoots`
 * (symlink-aware) and are safe without a sandbox; `bash` is unrestricted and
 * should run inside one. See {@link AgentToolContext}.
 */

import type { Readable } from 'node:stream';
import type { Worker } from 'node:worker_threads';
import type { Anthropic } from '../../client';
import type {
  BetaBase64ImageSource,
  BetaBase64PDFSource,
  BetaToolResultContentBlockParam,
} from '../../resources/beta';
import type { BetaManagedAgentsSession } from '../../resources/beta/sessions/sessions';
import { AnthropicError } from '../../core/error';
import type { BetaRunnableTool, BetaToolRunContext } from '../../lib/tools/BetaRunnableTool';
import { ToolError } from '../../lib/tools/ToolError';
import { betaTool } from '../../helpers/beta/json-schema';
import { buffer, crypto, events, os, path, readline, stream, worker_threads } from '../../internal/node';
import {
  insideAny,
  resolveTrusted,
  Root,
  SecureFSError,
  TrustedPath,
  type OwnedRoot,
} from '../../internal/secure-fs/node';
import {
  Programs,
  SecureProcessError,
  Session,
  args,
  run,
  type Program,
} from '../../internal/secure-process/node';
import { linkAbort } from '../../internal/utils/abort';
import { AsyncQueue } from '../../internal/utils/async-queue';
import { promiseWithResolvers } from '../../internal/utils/promise';

export { setupSkills, extractSkillArchive } from './skills';
export {
  SessionMemoryStores,
  SessionMemoryError,
  DEFAULT_MEMORY_SYNC_INTERVAL_MS,
  MIN_MEMORY_SYNC_INTERVAL_MS,
  MEMORY_FLUSH_TIMEOUT_MS,
  MARKER_PATH,
  type MemoryDeleteMode,
  type SessionMemoryStoresOptions,
} from './memories';

const BASH_OUTPUT_LIMIT = 30_000;
// All of it is in memory until the command ends.
const BASH_SAVED_OUTPUT_BYTES = 8 * 1024 * 1024;
// Where bash looks for programs without a `PATH`.
const BASH_DEFAULT_PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
const BASH_TIMEOUT_MS = 295_000;
const BASH_START_TIMEOUT_MS = 30_000;
/** Node's `setTimeout` caps delays at signed 32-bit int max; anything larger overflows to 1ms. */
const MAX_SET_TIMEOUT_MS = 2_147_483_647;
const BASH_EXIT_DRAIN_MS = 200;
// Default size cap for the edit tool (it loads the whole file into
// memory) when AgentToolContext.maxFileBytes is unset.
const DEFAULT_MAX_FILE_BYTES = 256 * 1024;
// The API cuts a longer result without saying how to read the rest.
const DEFAULT_MAX_READ_BYTES = 110_000;
const DEFAULT_MAX_IMAGE_BASE64_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_PDF_BYTES = 20 * 1024 * 1024;
const MEDIA_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf'];
const NEWLINE = Buffer.from('\n');
const GREP_OUTPUT_LIMIT = 100 * 1024;
const GREP_TIMEOUT_MS = 60_000;
const GREP_MAX_LINE_LENGTH = 2000;
const GREP_BATCH_LINES = 1000;
const GREP_MAX_SEARCHES = 4;
const GLOB_RESULT_LIMIT = 200;
const GLOB_PATTERN_LIMIT = 1000;
const GLOB_UNSUPPORTED =
  'glob: patterns with forms such as @(a|b), {1..3}, [[:alpha:]] or [z-a] are not supported';
const WALK_MAX_DEPTH = 40;
const WALK_MAX_ENTRIES = 50_000;
const SKIPPED_WHEN_SEARCHING = /(^|\/)(\.git|node_modules)$/;
const ROOT_OPTIONS = { replacedFiles: 'keep-permissions' } as const;

/**
 * A bash command exceeded its `timeoutMs`. Carries the timeout so a caller can
 * tell it apart from an abort without matching on the message text.
 */
export class BashTimeoutError extends AnthropicError {
  readonly timeoutMs: number;

  constructor(timeoutMs: number) {
    super(`bash command timed out after ${timeoutMs}ms`);
    this.timeoutMs = timeoutMs;
  }

  /** @internal */
  static override readonly _errorName: string = 'BashTimeoutError';
}

/**
 * Throw when the deprecated {@link AgentToolContext.unrestrictedPaths} was
 * passed at all. Nothing else reads that property.
 */
function rejectUnrestrictedPaths(value: boolean | undefined): void {
  if (value === undefined) return;
  throw new AnthropicError(
    'The `unrestrictedPaths` option you passed to the agent toolset (AgentToolContext) is no longer ' +
      "supported. The toolset's file tools (read, write, edit, glob, grep) are now always confined to " +
      'the working directory plus the directories listed in `allowedRoots`. Remove `unrestrictedPaths` ' +
      'from your context; to let the file tools reach any other directory, add it to `allowedRoots`.',
  );
}

/**
 * Workdir + path-policy for the agent toolset.
 *
 * Trust model — two tiers:
 *
 * - The file tools ({@link betaReadTool}, {@link betaWriteTool},
 *   {@link betaEditTool}, {@link betaGlobTool}, {@link betaGrepTool}) confine to
 *   `workdir` plus any `allowedRoots`. They follow a relative symlink that stays
 *   inside its directory, and refuse any other. `read` and `grep` also reach the
 *   temporary files where the `bash` tool of the same context object saves long
 *   output.
 * - {@link betaBashTool} runs an unrestricted `/bin/bash` and cannot be
 *   confined. Run it — and, for defense in depth, the whole toolset — inside a
 *   sandbox the host controls (e.g. a self-hosted environment runner).
 */
export interface AgentToolContext {
  /** Base directory for resolving relative tool paths. */
  workdir: string;
  /**
   * @deprecated No longer accepted: the file tools are always confined to
   * `workdir` plus `allowedRoots`, which is neither behavior this flag used to
   * select, so passing either value throws. Remove it; list extra directories
   * in {@link AgentToolContext.allowedRoots}. The property is removed in a
   * future release.
   */
  unrestrictedPaths?: boolean;
  /**
   * Absolute directories outside `workdir` the file tools may also reach,
   * resolved at check time. The environment worker sets this to the session's
   * memory-store folders there. Does **not** constrain {@link betaBashTool}.
   */
  allowedRoots?: string[];
  /**
   * Anthropic client. Optional — the bare toolset needs no client; it is only
   * used by `setupSkills`, which (together with {@link AgentToolContext.session},
   * or the deprecated {@link AgentToolContext.sessionId}) downloads each of the
   * session agent's skills into `{workdir}/skills/<name>/`.
   */
  client?: Anthropic;
  /**
   * The already-fetched session whose agent's skills `setupSkills` downloads.
   * A session's resources cannot change while it runs, so the caller fetches it
   * once and shares that snapshot with the memory-store download; the two can
   * then never disagree about them.
   */
  session?: BetaManagedAgentsSession;
  /**
   * @deprecated `setupSkills` fetches the session itself when given only an id,
   * one extra round trip per context. Prefer {@link AgentToolContext.session}.
   * Kept for callers written before `session` existed; ignored when `session`
   * is set.
   */
  sessionId?: string;
  /**
   * Directories the write and edit tools refuse to modify, resolved at check
   * time exactly like `allowedRoots`. The worker sets this to the roots of
   * read-only memory stores so the agent sees the error at write time instead
   * of the change silently never syncing; the mechanism is generic to any
   * directory.
   */
  readOnlyRoots?: string[];
  /**
   * Optional environment for the bash subprocess. When unset, the bash tool
   * inherits the process environment with the runner's `ANTHROPIC_*`
   * credentials scrubbed. When provided, it FULLY REPLACES that default
   * environment — the mapping is used verbatim and is NOT merged with or added
   * to the scrubbed process environment. To keep the defaults plus extra vars,
   * build the combined mapping yourself before passing it. Either way, `PATH`
   * and the loader's variables, such as `LD_LIBRARY_PATH`, lose their empty and
   * relative entries.
   */
  env?: Record<string, string | undefined>;
  /**
   * Size cap for a whole-file `read` and for `edit`, which both load the whole
   * file into memory. A `replace_all` edit of two or more matches is also refused
   * when its result would exceed the cap.
   * A `read` with `view_range` on a larger file streams it and
   * applies the cap to the selected lines instead. `undefined` (default) uses the
   * built-in caps, 110,000 bytes for `read` and 256 KiB for `edit`; a positive
   * number sets a custom cap for both; `null` disables the
   * cap entirely. Disabling it reintroduces the OOM risk on a model-controlled
   * path, so pass `null` only when the sandbox can absorb arbitrarily large files.
   * The non-regular-file (FIFO/device) guard always applies regardless of this
   * value. The built-in caps do not apply to the images and PDFs that `read`
   * returns as content blocks, but a custom cap does.
   */
  maxFileBytes?: number | null;
  /**
   * Cap on the base64-encoded size of an image that `read` returns. `null`
   * disables the cap. A custom `maxFileBytes` still applies.
   *
   * @default 5 MiB
   */
  maxImageBase64Bytes?: number | null;
  /**
   * Cap on the size of a PDF that `read` returns, before it is base64-encoded.
   * `null` disables the cap. A custom `maxFileBytes` still applies.
   *
   * @default 20 MiB
   */
  maxPdfBytes?: number | null;
  /**
   * Maximum per-call timeout (milliseconds) that {@link betaBashTool} honors
   * when a command passes `timeout_ms`. `undefined` (default) caps calls at
   * `295_000` ms (`~5 min`); a positive finite number sets a custom ceiling
   * (and lowers the default when smaller than `295_000`); `null` removes the
   * 295-second cap so any positive `timeout_ms` is honored up to Node's
   * 32-bit timer limit. When `timeout_ms` is omitted or non-positive, calls
   * still default to `295_000` ms (or `maxBashTimeoutMs` if smaller).
   */
  maxBashTimeoutMs?: number | null;
  /** @internal — set by the environment worker; returns `false` for a file outside the memory folders */
  _writeMemoryFile?: (
    file: string,
    content: string,
    opts: { replacing?: string; signal: AbortSignal | null | undefined },
  ) => Promise<boolean>;
  /** @internal — set by the environment worker; returns a note that lists the memory files that are still not saved */
  _saveMemoryFiles?: (signal: AbortSignal | null | undefined) => Promise<string | undefined>;
}

/**
 * Returns the `agent_toolset_20260401` implementations bound to `ctx`. The
 * result is a plain array of `BetaRunnableTool`; filter or extend it before
 * handing it to a tool runner:
 *
 * ```ts
 * const tools = [...betaAgentToolset20260401(ctx), myCustomTool];
 * const tools = betaAgentToolset20260401(ctx).filter((t) => t.name !== 'grep');
 * ```
 *
 * Concurrency note: `client.beta.sessions.events.toolRunner` runs a session's
 * tool calls one at a time, unless `maxConcurrentCalls` lets the calls of different
 * session threads, or of a session with async tools, overlap.
 * `client.beta.messages.toolRunner` starts a turn's `tool.run` calls
 * without waiting for one another: together once the reply is complete or, when
 * streaming, each as its call arrives. The toolset below is safe under either model —
 * {@link betaBashTool} serializes its persistent shell internally and the FS
 * tools are independent per call — but {@link betaEditTool}/{@link betaWriteTool}
 * cannot synchronize concurrent writes to the *same* file across processes, so a
 * multi-edit turn touching one path is still subject to inherent FS lost-update
 * races. Custom tools that close over mutable state should do their own queueing.
 */
export function betaAgentToolset20260401(ctx: AgentToolContext): BetaRunnableTool[] {
  return [
    betaBashTool(ctx),
    betaReadTool(ctx),
    betaWriteTool(ctx),
    betaEditTool(ctx),
    betaGlobTool(ctx),
    betaGrepTool(ctx),
  ];
}

/**
 * Resolves `p` against `ctx.workdir`, follows every symlink, and rejects a result outside `ctx.workdir` and
 * `ctx.allowedRoots`. Whoever opens the result looks it up again, and a symlink can have changed by then.
 */
export const resolvePath = refusedBy(
  'resolvePath',
  async (ctx: AgentToolContext, p: string): Promise<string> => {
    const real = await realPath(ctx, p);
    await locate(ctx, real);
    return real;
  },
);

async function realPath(ctx: AgentToolContext, p: string): Promise<string> {
  const [real] = await resolveTrusted(path.resolve(ctx.workdir, p));
  return real!;
}

/** The permitted directory that `p` is in, and the way from there. */
function locate(ctx: AgentToolContext, p: string): Promise<{ root: Root; path: string }> {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  return Root.locate(trusted([ctx.workdir, ...(ctx.allowedRoots ?? [])]), p, ROOT_OPTIONS);
}

async function locateReadable(ctx: AgentToolContext, p: string): Promise<{ root: Root; path: string }> {
  for (const dir of savedOutputDirs(ctx)) {
    const real = await realPath(ctx, p);
    if (`${real}${path.sep}`.startsWith(dir + path.sep)) return locate({ workdir: dir }, real);
  }
  return locate(ctx, p);
}

function trusted(dirs: string[]): TrustedPath[] {
  return dirs.map((dir) => TrustedPath.trust(dir));
}

/** Where the file system module refuses something, `tool` fails with its own name and the module's message. */
function refusedBy<Args extends unknown[], Result>(
  tool: string,
  run: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return async (...args) => {
    try {
      return await run(...args);
    } catch (e) {
      if (!(e instanceof SecureFSError)) throw e;
      throw Object.assign(new ToolError(`${tool}: ${e.message}`), { cause: e });
    }
  };
}

const savedOutputDirsByContext = new WeakMap<AgentToolContext, Set<string>>();

/** Resolved once, when they are made, so that replacing one with a symlink gives no access to its target. */
function savedOutputDirs(ctx: AgentToolContext): Set<string> {
  let dirs = savedOutputDirsByContext.get(ctx);
  if (!dirs) savedOutputDirsByContext.set(ctx, (dirs = new Set()));
  return dirs;
}

// ---- bash ----------------------------------------------------------------

/**
 * A persistent /bin/bash process. State (cwd, env, background jobs) survives
 * across exec() calls. Uses pipes rather than a PTY so input is never echoed.
 * The shell and its jobs are killed when this process dies.
 */
export class BashSession {
  readonly #process: BashProcess;
  readonly #savedOutput = new SavedOutput(new Set());

  constructor(dir: string, env?: Record<string, string | undefined>) {
    this.#process = new BashProcess(dir, env);
  }

  /** Whether the underlying shell process has exited. */
  get closed(): boolean {
    return this.#process.closed;
  }

  /**
   * Runs `command`, for at most 295 seconds by default. A timeout or an abort kills the shell and its background jobs.
   * The output has no escape sequences or control characters. Over 30,000 characters it is cut, and ends with the path
   * of a file that has the rest. Rejects if the shell could not start.
   */
  async exec(
    command: string,
    opts: { timeoutMs?: number; signal?: AbortSignal | null | undefined } = {},
  ): Promise<{ output: string; exitCode: number }> {
    const { timeoutMs = BASH_TIMEOUT_MS, signal } = opts;
    const { output, exitCode, timedOut } = await this.#process.run(command, {
      timeoutMs,
      signal,
      savedOutput: this.#savedOutput,
    });
    if (timedOut) throw new BashTimeoutError(timeoutMs);
    return { output, exitCode };
  }

  /** Kills the shell and its background jobs. */
  close(): void {
    void this.#process.close();
    void this.#savedOutput.remove();
  }
}

// Commands get the pipes from 30 and 31, numbers that scripts rarely use. They are copies of 10 and 11, where the shell
// saves 1 and 2 inside the braces, so the programs that it runs do not get them. The shell's own output drops what
// traps and `set -xv` print around a command.
const BASH_SETUP = 'exec 10>&- 11>&-; { exec 30>&10 31>&11; } >/dev/null 2>&1; exec >/dev/null 2>&1';

class BashProcess {
  /** Rejects if the shell could not start. */
  readonly started: Promise<Session>;
  #session: Session | undefined;
  #closed = false;

  constructor(dir: string, env?: Record<string, string | undefined>) {
    this.started = startBash(dir, env);
    this.started.then((session) => (this.#session = session)).catch(() => (this.#closed = true));
  }

  get closed(): boolean {
    return this.#closed || this.#session?.closed === true;
  }

  async run(
    command: string,
    opts: { timeoutMs: number; signal: AbortSignal | null | undefined; savedOutput: SavedOutput },
  ): Promise<{ output: string; exitCode: number; timedOut: boolean }> {
    const { timeoutMs, signal, savedOutput } = opts;
    const session = await this.started;
    try {
      const answer = await session.exchange((marker) => bashScript(command, marker), {
        maxBytes: BASH_SAVED_OUTPUT_BYTES,
        timeoutMs,
        signal: signal ?? undefined,
      });
      const { stdout, stderr } =
        answer.truncated ? { stdout: answer.stdoutHead, stderr: answer.stderrHead } : answer;
      const exitCode = Number(answer.rest);
      const output = await bashOutput({ stdout, stderr, exitCode, cut: answer.truncated, savedOutput });
      return { output, exitCode, timedOut: false };
    } catch (e) {
      if (!(e instanceof SecureProcessError)) throw e;
      if (this.#closed || e.code === 'closed')
        throw new AnthropicError('bash session terminated', { cause: e });
      // The signal's own reason, so that a caller can tell a cancel from an `AbortSignal.timeout()`.
      if (e.code === 'aborted') throw e.cause;
      if (e.code === 'invalid-argument') throw new AnthropicError(e.message, { cause: e });
      const timedOut = e.code === 'timed-out';
      const exitCode = e.exitCode ?? -1;
      const stderr = e.stderr + (timedOut ? `\ncommand timed out after ${timeoutMs / 1000}s\n` : '');
      const output = await bashOutput({ stdout: e.output, stderr, exitCode, cut: false, savedOutput });
      return { output, exitCode, timedOut };
    }
  }

  /** Never rejects. */
  async close(): Promise<void> {
    this.#closed = true;
    // Without a wait if there is a session, so that the kill comes before this returns.
    const session = this.#session ?? (await this.started.catch(() => undefined));
    await session?.close();
  }
}

/** `env` replaces the environment of this process, which is otherwise passed on without its credentials. */
async function startBash(dir: string, env?: Record<string, string | undefined>): Promise<Session> {
  try {
    const bash = await Programs.notInside([]).at('/bin/bash');
    // PS1, PS2 and TERM are always applied, so that the shell prints nothing of its own between commands.
    // HISTFILE keeps a nested shell off the user's history.
    // With another spelling in PWD, `pwd` would print a path that the file tools refuse.
    const add = { PS1: '', PS2: '', TERM: 'dumb', HISTFILE: '', PWD: path.resolve(dir) };
    const given = Object.entries(env ?? {}).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    );
    const credentials = Object.keys(process.env).filter((name) => /^ANTHROPIC_/i.test(name));
    const session = await Session.start(bash, args`--noprofile --norc`, {
      cwd: TrustedPath.trust(dir),
      env:
        env ?
          { kind: 'exactly', vars: { PATH: BASH_DEFAULT_PATH, ...Object.fromEntries(given), ...add } }
        : { kind: 'host-without', names: credentials, add },
    });
    // The answer has what the shell printed at its start, such as a locale warning.
    await session.exchange((marker) => `${BASH_SETUP}; ${bashReport(marker, '0')}\n`, {
      maxBytes: 0,
      timeoutMs: BASH_START_TIMEOUT_MS,
    });
    return session;
  } catch (e) {
    throw new AnthropicError(`could not start /bin/bash in ${dir}`, { cause: e });
  }
}

function bashScript(command: string, marker: string): string {
  // `eval` survives a syntax error. The braces make it parse the whole command before it runs any of it,
  // and the newlines end a trailing backslash.
  // The assignment keeps `set -e` from taking the status of `false && x` for a failure of `eval`.
  const quoted = command.replace(/'/g, `'\\''`);
  const evaluate = `\\builtin unset __ant_status; { \\builtin eval '{ :\n${quoted}\n\n}\n__ant_status=$?'; }`;
  // </dev/null gives a command that reads stdin EOF. Redirecting both outputs restores them after an `exec >file`.
  // On a group, they also reach an EXIT trap after `set -e`.
  // The status is 1 for a shell that ends here because it could not get its input back.
  const run = `${evaluate} </dev/null >&30 2>&31; ! \\builtin : "\${__ant_status=$?}"`;
  // After `set -m`, an interrupt drops the rest of the line. After the syntax error in `a=(1`, bash 5.3 takes
  // every assignment for a command, so the shell has to end.
  const status = '__ant_status=${__ant_status-$?}';
  return `${run}\n${status} && ${bashReport(marker, '"$__ant_status"')} || \\builtin exit\n`;
}

function bashReport(marker: string, status: string): string {
  // The split keeps a DEBUG trap from printing the marker. `\builtin` skips functions and aliases.
  const report = `\\builtin printf '%s%s%d\\n' ${marker.slice(0, 8)} ${marker.slice(8)} ${status}`;
  return `${report} >&31 && ${report} >&30`;
}

async function bashOutput(opts: {
  stdout: string;
  stderr: string;
  cut: boolean;
  exitCode: number;
  savedOutput: SavedOutput;
}): Promise<string> {
  const { stdout, stderr, exitCode, savedOutput } = opts;
  // A long text loses its end, and the reason for a failure is usually in stderr.
  const [first, second] = exitCode === 0 ? [stdout, stderr] : [stderr, stdout];
  const whole = first + (stderr && '\n') + second;
  const cut = opts.cut || Buffer.byteLength(whole) >= BASH_SAVED_OUTPUT_BYTES;
  if (!cut && whole.length <= BASH_OUTPUT_LIMIT) return whole.replace(/\n+$/, '');

  const kept = whole.slice(0, BASH_OUTPUT_LIMIT).replace(/[\ud800-\udbff]$/, '');
  let cutLines = 1;
  for (let at = whole.indexOf('\n', kept.length); at >= 0; at = whole.indexOf('\n', at + 1)) cutLines++;
  const saved = await savedOutput.replace(whole, cut);
  return `${kept}\n\n... [${cut ? 'at least ' : ''}${cutLines} lines truncated] ${saved}...`;
}

class SavedOutput {
  readonly #liveDirs: Set<string>;
  #root: OwnedRoot | undefined;
  #dir = '';
  #pending: Promise<unknown> = Promise.resolve();

  constructor(liveDirs: Set<string>) {
    this.#liveDirs = liveDirs;
  }

  /** Resolves with the sentence that names the file, which is empty if it could not be written. */
  replace(text: string, cut: boolean): Promise<string> {
    const saved = this.remove().then(async () => {
      const tmp = Root.at(TrustedPath.trust(os.tmpdir()), ROOT_OPTIONS);
      this.#root = await tmp.createRoot(`bash-output-${crypto.randomUUID()}`);
      this.#dir = (await this.#root.pathForSubprocess('')).value;
      this.#liveDirs.add(this.#dir);
      const file = `${crypto.randomUUID()}.txt`;
      const bytes = Buffer.alloc(Math.min(Buffer.byteLength(text), BASH_SAVED_OUTPUT_BYTES));
      // `write` leaves out a character that does not fit whole.
      await this.#root.write(file, bytes.subarray(0, bytes.write(text)), { ifExists: 'refuse' });
      const what = cut ? `First ${BASH_SAVED_OUTPUT_BYTES >> 20} MiB of output` : 'Full output';
      const where = path.join(this.#dir, file);
      return `${what} saved to: ${where} — use read with view_range to read specific portions. `;
    });
    this.#pending = saved.catch(() => {});
    return saved.catch(() => this.remove().then(() => ''));
  }

  remove(): Promise<void> {
    const removed = this.#pending.then(async () => {
      this.#liveDirs.delete(this.#dir);
      await this.#root?.destroy().catch(() => {});
      this.#root = undefined;
    });
    return (this.#pending = removed);
  }
}

/**
 * Runs commands in a persistent shell, each for at most 295 seconds. Once the shell has ended, every call is
 * refused until one passes `restart`.
 */
export function betaBashTool(ctx: AgentToolContext): BetaRunnableTool {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  const { maxBashTimeoutMs } = ctx;
  if (
    maxBashTimeoutMs !== undefined &&
    maxBashTimeoutMs !== null &&
    (!Number.isFinite(maxBashTimeoutMs) || maxBashTimeoutMs <= 0)
  ) {
    throw new RangeError(`maxBashTimeoutMs must be a positive number or null, got ${maxBashTimeoutMs}`);
  }
  const bashCapMs =
    maxBashTimeoutMs === null ? MAX_SET_TIMEOUT_MS
    : maxBashTimeoutMs !== undefined ? Math.min(maxBashTimeoutMs, MAX_SET_TIMEOUT_MS)
    : BASH_TIMEOUT_MS;
  const defaultBashTimeoutMs = Math.min(BASH_TIMEOUT_MS, bashCapMs);
  const shells = new Map<string | undefined, Shell>();
  const shellOf = (thread: BetaToolRunContext['_sessionThread']): Shell => {
    let shell = shells.get(thread?.key);
    if (!shell) shells.set(thread?.key, (shell = new Shell(ctx)));
    // A signal takes the same listener only once.
    thread?.signal.addEventListener('abort', shell.kill, { once: true });
    return shell;
  };
  return betaTool({
    name: 'bash',
    description: 'Run a bash command in a persistent shell. State (cwd, env vars) persists across calls.',
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The command to run' },
        restart: { type: 'boolean', description: 'Restart the persistent shell before running' },
        timeout_ms: { type: 'integer', description: 'Per-call timeout in milliseconds' },
      },
    },
    run: async ({ command, restart, timeout_ms }, context) => {
      const shell = shellOf(context?._sessionThread);
      const prev = shell.tail;
      const gate = promiseWithResolvers<void>();
      shell.tail = gate.promise;
      // Swallow prior rejections — earlier callers got their own error path;
      // we just need to wait for the shell to be free.
      try {
        await prev;
      } catch {
        // ignore
      }
      try {
        context?.signal?.throwIfAborted();
        if (restart) await shell.restart();
        if (!command) {
          if (restart) return 'bash session restarted';
          throw new ToolError('bash: command is required');
        }
        const timeoutMs =
          timeout_ms && timeout_ms > 0 ? Math.min(timeout_ms, bashCapMs) : defaultBashTimeoutMs;
        return await shell.run(command, timeoutMs, context?.signal);
      } catch (e) {
        if (e instanceof ToolError) throw e;
        throw new ToolError(`bash: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        gate.resolve();
      }
    },
    close: async () => {
      const killed = [...shells.values()].map((shell) => shell.kill());
      shells.delete(undefined);
      await Promise.all(killed);
    },
  });
}

const BASH_HOW_TO_RESTART =
  "Call bash with restart set to true to start a new one. It starts in the original working directory, without the old shell's variables, activated environments and background jobs.";
const BASH_SHELL_GONE = `[The shell is gone. ${BASH_HOW_TO_RESTART}]`;
const BASH_COMMAND_NOT_RUN = `[This command did not run, because the shell is gone. ${BASH_HOW_TO_RESTART}]`;

class Shell {
  /** Each call waits for it, so that a restart can't end another call's command. */
  tail: Promise<unknown> = Promise.resolve();
  readonly #ctx: AgentToolContext;
  readonly #savedOutput: SavedOutput;
  #process: BashProcess | undefined;

  constructor(ctx: AgentToolContext) {
    this.#ctx = ctx;
    this.#savedOutput = new SavedOutput(savedOutputDirs(ctx));
  }

  async run(command: string, timeoutMs: number, signal: AbortSignal | null | undefined): Promise<string> {
    const bash = (this.#process ??= new BashProcess(this.#ctx.workdir, this.#ctx.env));
    await bash.started.catch((e) => {
      this.#process = undefined;
      throw e;
    });
    if (bash.closed) throw new ToolError(BASH_COMMAND_NOT_RUN);
    const savedOutput = this.#savedOutput;
    const { output, exitCode } = await bash.run(command, { timeoutMs, signal, savedOutput });
    let text = bash.closed ? `${output || '(no output)'}\n${BASH_SHELL_GONE}` : output;
    const note = await this.#ctx._saveMemoryFiles?.(signal);
    if (note) text = `${text || '(no output)'}\n${note}`;
    if (exitCode !== 0) throw new ToolError(text || '(no output)');
    return text;
  }

  readonly kill = async (): Promise<void> => {
    await Promise.all([this.#process?.close(), this.#savedOutput.remove()]);
  };

  async restart(): Promise<void> {
    await this.kill();
    this.#process = undefined;
  }
}

// ---- fs ------------------------------------------------------------------

export function betaReadTool(ctx: AgentToolContext): BetaRunnableTool {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  return betaTool({
    name: 'read',
    description: 'Read a UTF-8 text, image, or PDF file relative to the workdir.',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string' },
        view_range: {
          type: 'array',
          items: { type: 'integer' },
          description: '[start_line, end_line] 1-indexed inclusive',
        },
      },
      required: ['file_path'],
    },
    run: refusedBy('read', async ({ file_path, view_range }) => {
      if (!file_path) throw new ToolError('read: file_path is required');
      const { root, path: rel } = await locateReadable(ctx, file_path);
      if (view_range?.length && view_range.length !== 2) {
        throw new ToolError('read: view_range must be [start_line, end_line]');
      }
      const mediaType = await sniffMediaType(root, rel, file_path);
      const size = (await root.stat(rel))?.size ?? 0;
      if (mediaType) {
        if (view_range?.length) {
          throw new ToolError('read: view_range is not supported for image/PDF files');
        }
        return await readMedia(root, rel, file_path, size, mediaType, ctx);
      }
      const { maxFileBytes: limit = DEFAULT_MAX_READ_BYTES } = ctx;
      if (limit !== null && size > limit) {
        if (!view_range?.length) {
          throw new ToolError(
            `read: ${file_path} is ${size} bytes, exceeds ${limit}-byte limit. ` +
              'Use the view_range parameter to read specific line ranges, e.g. view_range: [1, 500].',
          );
        }
        const [startLine, endLine] = view_range as [number, number];
        return await readRangeStreaming(root, rel, file_path, startLine, endLine, limit);
      }
      const data = decodeUtf8(await readBytes(root, rel, limit), file_path);
      if (!view_range?.length) return data;
      const [startLine, endLine] = view_range as [number, number];
      const lines = data.split('\n');
      const start = Math.max(0, startLine - 1);
      const end = endLine > 0 ? endLine : lines.length;
      return lines.slice(start, end).join('\n');
    }),
  });
}

async function readBytes(root: Root, rel: string, maxBytes: number | null): Promise<Buffer> {
  const bytes = await root.read(rel, { maxBytes });
  if (!bytes) throw new SecureFSError('not-found', rel);
  return Buffer.from(bytes);
}

type MediaType = BetaBase64ImageSource['media_type'] | BetaBase64PDFSource['media_type'];

async function readMedia(
  root: Root,
  rel: string,
  filePath: string,
  size: number,
  mediaType: MediaType,
  ctx: AgentToolContext,
): Promise<Array<BetaToolResultContentBlockParam>> {
  const {
    maxImageBase64Bytes = DEFAULT_MAX_IMAGE_BASE64_BYTES,
    maxPdfBytes = DEFAULT_MAX_PDF_BYTES,
    maxFileBytes,
  } = ctx;
  // n raw bytes encode to 4*ceil(n/3) base64 bytes.
  const maxImageBytes = Math.floor((maxImageBase64Bytes ?? Infinity) / 4) * 3;
  const limit = Math.min(
    mediaType === 'application/pdf' ? maxPdfBytes ?? Infinity : maxImageBytes,
    maxFileBytes ?? Infinity,
  );
  if (size > limit) {
    throw new ToolError(
      `read: ${filePath} is ${size} bytes, exceeds ${limit}-byte limit for image/PDF files.`,
    );
  }
  const data = (await readBytes(root, rel, limit)).toString('base64');
  return mediaType === 'application/pdf' ?
      [{ type: 'document', source: { type: 'base64', media_type: mediaType, data } }]
    : [{ type: 'image', source: { type: 'base64', media_type: mediaType, data } }];
}

async function sniffMediaType(root: Root, rel: string, filePath: string): Promise<MediaType | undefined> {
  const { value: real } = await root.pathForSubprocess(rel);
  const extensions = [filePath, real].map((name) => path.extname(name).toLowerCase());
  if (!extensions.some((extension) => MEDIA_EXTENSIONS.includes(extension))) return undefined;
  const start = await root.readStream(rel, async ({ chunks }) => {
    for await (const chunk of chunks) return Buffer.from(chunk).toString('latin1', 0, 12);
    return '';
  });
  const head = start ?? '';
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
  if (head.startsWith('RIFF') && head.startsWith('WEBP', 8)) return 'image/webp';
  if (head.startsWith('%PDF-')) return 'application/pdf';
  return undefined;
}

function decodeUtf8(bytes: Buffer, filePath: string): string {
  if (!buffer.isUtf8(bytes)) {
    throw new ToolError(
      `read: ${filePath}: not valid UTF-8 text (binary files are only supported for image/PDF extensions)`,
    );
  }
  return bytes.toString('utf8');
}

/** Returns lines `[startLine, endLine]` of the file at `rel`, capping the selected bytes at `limit`. */
async function readRangeStreaming(
  root: Root,
  rel: string,
  filePath: string,
  startLine: number,
  endLine: number,
  limit: number,
): Promise<string> {
  const lines = new LineRangeCollector(filePath, startLine, endLine, limit);
  if (lines.rangeIsEmpty()) return '';
  // Byte chunks rather than readline: a single huge line must never be buffered
  // whole, so memory stays bounded by `limit` plus one chunk.
  const text = await root.readStream(rel, async ({ chunks }) => {
    for await (const chunk of chunks) {
      lines.collectFrom(chunk);
      if (lines.rangeIsCollected()) break;
    }
    return lines.text();
  });
  return text ?? '';
}

/** Collects the bytes of lines `[startLine, endLine]` from consecutive file chunks, capped at `limit`. */
class LineRangeCollector {
  readonly #filePath: string;
  readonly #startLine: number;
  readonly #endLine: number;
  readonly #start: number;
  readonly #end: number;
  readonly #limit: number;
  #line = 0;
  #collected: Uint8Array[] = [];
  #collectedBytes = 0;

  constructor(filePath: string, startLine: number, endLine: number, limit: number) {
    this.#filePath = filePath;
    this.#startLine = startLine;
    this.#endLine = endLine;
    this.#start = Math.max(0, startLine - 1);
    this.#end = endLine > 0 ? endLine : Infinity;
    this.#limit = limit;
  }

  rangeIsEmpty(): boolean {
    return this.#end <= this.#start;
  }

  rangeIsCollected(): boolean {
    return this.#line >= this.#end;
  }

  collectFrom(chunk: Uint8Array): void {
    let lineStart = 0;
    while (lineStart < chunk.length && !this.rangeIsCollected()) {
      const newline = chunk.indexOf(0x0a, lineStart);
      const lineEnd = newline < 0 ? chunk.length : newline;
      if (this.#line >= this.#start) {
        this.#collect(chunk.subarray(lineStart, lineEnd), newline >= 0);
      }
      if (newline < 0) break;
      this.#line++;
      lineStart = newline + 1;
    }
  }

  #collect(lineBytes: Uint8Array, newlineTerminated: boolean): void {
    this.#collected.push(lineBytes);
    this.#collectedBytes += lineBytes.length;
    if (newlineTerminated && this.#line + 1 < this.#end) {
      this.#collected.push(NEWLINE);
      this.#collectedBytes += NEWLINE.length;
    }
    if (this.#collectedBytes > this.#limit) throw this.#overLimitError();
  }

  #overLimitError(): ToolError {
    if (this.#end - this.#start === 1) {
      return new ToolError(
        `read: line ${this.#start + 1} of ${this.#filePath} alone exceeds ${this.#limit}-byte limit. ` +
          'The read tool cannot return part of a line, so view_range cannot narrow this further.',
      );
    }
    return new ToolError(
      `read: view_range [${this.#startLine}, ${this.#endLine}] of ${this.#filePath} exceeds ${this.#limit}-byte limit. ` +
        'Narrow the view_range to read a smaller portion.',
    );
  }

  text(): string {
    return decodeUtf8(Buffer.concat(this.#collected, this.#collectedBytes), this.#filePath);
  }
}

export function betaWriteTool(ctx: AgentToolContext): BetaRunnableTool {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  return betaTool({
    name: 'write',
    description: 'Write a UTF-8 text file relative to the workdir, creating parent directories as needed.',
    inputSchema: {
      type: 'object',
      properties: { file_path: { type: 'string' }, content: { type: 'string' } },
      required: ['file_path', 'content'],
    },
    run: refusedBy('write', async ({ file_path, content }, context) => {
      if (!file_path) throw new ToolError('write: file_path is required');
      await Root.ensure(TrustedPath.trust(ctx.workdir), ROOT_OPTIONS);
      await writeText('write', ctx, file_path, content ?? '', { signal: context?.signal });
      return `wrote ${Buffer.byteLength(content ?? '')} bytes to ${file_path}`;
    }),
  });
}

async function writeText(
  tool: string,
  ctx: AgentToolContext,
  filePath: string,
  content: string,
  opts: { replacing?: string; signal: AbortSignal | null | undefined },
): Promise<void> {
  const { root, path: rel } = await locate(ctx, filePath);
  const readOnly = trusted([...(ctx.readOnlyRoots ?? []), ...savedOutputDirs(ctx)]);
  if (ctx._writeMemoryFile) {
    const real = await realPath(ctx, filePath);
    const isReadOnly = await insideAny(readOnly);
    try {
      if (!isReadOnly(real) && (await ctx._writeMemoryFile(real, content, opts))) return;
    } catch (e) {
      throw e instanceof ToolError ? new ToolError(`${tool}: ${filePath}: ${e.message}`) : e;
    }
  }
  await root.withReadOnly(readOnly).write(rel, content, { ifExists: 'replace' });
}

export function betaEditTool(ctx: AgentToolContext): BetaRunnableTool {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  return betaTool({
    name: 'edit',
    description:
      'Replace old_string with new_string in a file. old_string must be unique unless replace_all.',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string' },
        old_string: { type: 'string' },
        new_string: { type: 'string' },
        replace_all: { type: 'boolean' },
      },
      required: ['file_path', 'old_string', 'new_string'],
    },
    run: refusedBy('edit', async ({ file_path, old_string, new_string, replace_all }, context) => {
      if (!file_path) throw new ToolError('edit: file_path is required');
      if (!old_string) throw new ToolError('edit: old_string is required');
      const { root, path: rel } = await locate(ctx, file_path);
      const { maxFileBytes: limit = DEFAULT_MAX_FILE_BYTES } = ctx;
      const bytes = await readBytes(root, rel, limit).catch((e) => {
        if (e.code !== 'too-large') throw e;
        throw new ToolError(
          `edit: ${file_path} exceeds ${limit}-byte limit. ` +
            'The edit tool loads the whole file and cannot modify a file this large.',
        );
      });
      if (!buffer.isUtf8(bytes)) {
        throw new ToolError(`edit: ${file_path}: not valid UTF-8 text (cannot edit binary files)`);
      }
      const data = bytes.toString('utf8');
      const count = data.split(old_string).length - 1;
      if (count === 0) throw new ToolError(`edit: old_string not found in ${file_path}`);
      if (replace_all && count > 1 && limit !== null) {
        const size =
          Buffer.byteLength(data) + count * (Buffer.byteLength(new_string) - Buffer.byteLength(old_string));
        if (size > limit) {
          throw new ToolError(
            `edit: ${count} replacements would make ${file_path} ${size} bytes, exceeds ${limit}-byte limit.`,
          );
        }
      }
      let updated: string;
      if (replace_all) {
        updated = data.split(old_string).join(new_string);
      } else {
        if (count > 1)
          throw new ToolError(`edit: old_string appears ${count} times in ${file_path} (must be unique)`);
        // Callback form so `$&`/`$1`/`` $` `` in new_string are inserted
        // literally instead of expanded as replacement patterns.
        updated = data.replace(old_string, () => new_string);
      }
      await writeText('edit', ctx, file_path, updated, { replacing: data, signal: context?.signal });
      return `edited ${file_path} (${replace_all ? count : 1} replacement(s))`;
    }),
  });
}

// ---- search --------------------------------------------------------------

export function betaGlobTool(ctx: AgentToolContext): BetaRunnableTool {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  return betaTool({
    name: 'glob',
    description:
      'Match files under the workdir against a glob pattern. Results are mtime-sorted, newest first.',
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string' },
        path: { type: 'string', description: 'Directory to search in. Defaults to the workdir.' },
      },
      required: ['pattern'],
    },
    run: refusedBy('glob', async ({ pattern, path: searchPath }) => {
      if (!pattern) throw new ToolError('glob: pattern is required');
      if (path.isAbsolute(pattern)) {
        throw new ToolError(
          'glob: absolute pattern not permitted; pass a relative pattern (and optionally path)',
        );
      }
      if (pattern.split(/[\\/{},]/).includes('..')) {
        throw new ToolError('glob: ".." is not permitted in the pattern');
      }
      const { root, path: rel } = await locate(ctx, searchPath || '.');
      const { value: real } = await root.pathForSubprocess(rel);
      const top = searchPath ? real : path.resolve(ctx.workdir);

      // The directories that the pattern starts with are not matched, so one can be a symlink or `node_modules`.
      const normalized = path.posix.normalize(pattern.replaceAll('\\', '/'));
      const [named] = normalized.match(/^([^*?[{(/]+\/)*/)!;
      const patterns = parseGlob(normalized.slice(named.length));
      const dir = path.posix.join(rel, named);
      if ((await root.stat(dir))?.kind !== 'dir') return 'no matches';

      const matches: { path: string; mtimeNs: bigint }[] = [];
      const limits = { ifUnlistable: 'skip', maxEntries: null, maxDepth: WALK_MAX_DEPTH } as const;
      await root.walk(dir, limits, (entry) => {
        if (SKIPPED_WHEN_SEARCHING.test(entry.path)) return 'skip';
        const file = path.posix.relative(dir, entry.path);
        const partsLeft = patterns.flatMap((parts) => unmatchedParts(parts, file.split('/')));
        if (entry.kind === 'file' && partsLeft.includes(0)) {
          matches.push({ path: path.join(top, named, file), mtimeNs: entry.mtimeNs });
        }
        if (matches.length === WALK_MAX_ENTRIES) return 'stop';
        return partsLeft.some((count) => count > 0) ? undefined : 'skip';
      });
      if (matches.length === 0) return 'no matches';
      matches.sort((a, b) => Number(b.mtimeNs - a.mtimeNs));
      return matches
        .slice(0, GLOB_RESULT_LIMIT)
        .map((m) => m.path)
        .join('\n');
    }),
  });
}

/** One for each name of a path, but `**` for any number of names. */
type GlobPart = RegExp | '**';

/** More than one if the pattern has braces. */
function parseGlob(pattern: string): GlobPart[][] {
  if (/[@+?!]\(|\{[^{},.]+\.\.[^{},]+\}|\[:\w+:\]/.test(pattern)) throw new ToolError(GLOB_UNSUPPORTED);
  const patterns = new Set([pattern]);
  for (const p of patterns) {
    if (p.length > GLOB_PATTERN_LIMIT || patterns.size > GLOB_PATTERN_LIMIT) {
      throw new ToolError(`glob: the pattern has more than ${GLOB_PATTERN_LIMIT} characters or alternatives`);
    }
    const [braces] = p.match(/\{[^{},]*,[^{}]*\}/) ?? [];
    if (!braces) continue;
    patterns.delete(p);
    for (const item of braces.slice(1, -1).split(',')) patterns.add(p.replace(braces, () => item));
  }
  return [...patterns].map((p) =>
    path.posix
      .normalize(`./${p}`)
      .replace(/(^|\/)\*\*$/, '$&/*')
      .split('/')
      .map((part) => (part === '**' ? part : nameRegExp(part))),
  );
}

function nameRegExp(glob: string): RegExp {
  const escape = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  const [first, ...rest] = glob.split(/\*+/).map((text) =>
    text.replace(/\[([!^]?)([^\]]+)\]|./gsu, (char, not, set) =>
      set ? `[${not && '^'}${escape(set)}]`
      : char === '?' ? '.'
      : escape(char),
    ),
  );
  // Only the last `*` backtracks, or a pattern with many of them could take forever.
  const stars = rest.map((text, i) => (i < rest.length - 1 ? `(?=(.*?${text}))\\${i + 1}` : `.*${text}`));
  const start = /^[*?[]/.test(glob) ? '^(?!\\.)' : '^';
  const flags = ['darwin', 'win32'].includes(process.platform) ? 'isu' : 'su';
  try {
    return new RegExp(start + first + stars.join('') + '$', flags);
  } catch {
    throw new ToolError(GLOB_UNSUPPORTED);
  }
}

/** For each prefix of the pattern that matches the names, how many of its parts are left. */
function unmatchedParts(parts: GlobPart[], names: string[]): number[] {
  let lengths = new Set([0]);
  for (const name of names) {
    const next = new Set<number>();
    for (const length of lengths) {
      const part = parts[length];
      if (part === '**') {
        lengths.add(length + 1);
        if (!name.startsWith('.')) next.add(length);
      } else if (part?.test(name)) {
        next.add(length + 1);
      }
    }
    lengths = next;
  }
  return [...lengths].map((length) => parts.length - length);
}

/**
 * Searches with the first `rg` on `PATH` that neither is in `workdir` or `allowedRoots` nor is reached through a
 * symlink there, or with a built-in search when there is none. `rg` runs for at most 60 seconds, and of the variables
 * of the process it gets only the locale, `TZ` and `TMPDIR`.
 */
export function betaGrepTool(ctx: AgentToolContext): BetaRunnableTool {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  return betaTool({
    name: 'grep',
    description: 'Search file contents for a regex. Uses ripgrep if available, otherwise a built-in walker.',
    inputSchema: {
      type: 'object',
      properties: { pattern: { type: 'string' }, path: { type: 'string' } },
      required: ['pattern'],
    },
    run: refusedBy('grep', async ({ pattern, path: p }, context) => {
      if (!pattern) throw new ToolError('grep: pattern is required');
      const { root, path: rel } = await locateReadable(ctx, p || '.');
      const searchPath = p ? (await root.pathForSubprocess(rel)).value : path.resolve(ctx.workdir);
      const writable = trusted([ctx.workdir, ...(ctx.allowedRoots ?? [])]);
      const rg = await Programs.notInside(writable)
        .find('rg')
        .catch(() => undefined);
      return (
        (rg && (await runRipgrep(rg, pattern, searchPath, context?.signal))) ??
        runWalkGrep(pattern, root, rel, searchPath, context?.signal)
      );
    }),
  });
}

/** Nothing if `rg` is a script that cannot find its program, such as a version manager's. */
async function runRipgrep(
  rg: Program,
  pattern: string,
  searchPath: string,
  signal?: AbortSignal | null | undefined,
): Promise<string | undefined> {
  // `rg` 13 and older drop every leading `=` of the pattern.
  pattern = pattern.replace(/^=/, '[=]');
  try {
    const result = await run(rg, args`--no-config -n --no-heading --regexp=${pattern} -- ${searchPath}`, {
      cwd: TrustedPath.trust('/'),
      timeoutMs: GREP_TIMEOUT_MS,
      maxBytes: GREP_OUTPUT_LIMIT,
      exits: { 0: 'matches', 1: 'no matches', 126: 'not found', 127: 'not found' },
      signal: signal ?? undefined,
    });
    if (result.exit === 'not found') return undefined;
    if (result.exit === 'truncated') {
      return result.head + `\n[output truncated at ${GREP_OUTPUT_LIMIT} bytes]`;
    }
    return result.exit === 'matches' ? result.stdout : result.exit;
  } catch (e) {
    throw e instanceof SecureProcessError ?
        new ToolError(`grep: ${e.message}\n${e.stderr}${e.output}`.trimEnd())
      : e;
  }
}

// Each search has its own worker, and enough of them at once would use up this process's memory, threads or files.
const grepSlots = new AsyncQueue<void>();
for (let i = 0; i < GREP_MAX_SEARCHES; i++) grepSlots.push();

async function runWalkGrep(
  pattern: string,
  root: Root,
  rel: string,
  searchPath: string,
  signal?: AbortSignal | null | undefined,
): Promise<string> {
  let re: RegExp;
  try {
    re = new RegExp(pattern);
  } catch (e) {
    throw new ToolError(`grep: invalid regex: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (signal?.aborted) throw new ToolError('grep: aborted');
  const { done } = await grepSlots.next(signal ?? undefined);
  if (done) throw new ToolError('grep: aborted');

  const hits: string[] = [];
  let budget = GREP_OUTPUT_LIMIT;
  const push = (line: string): boolean => {
    budget -= line.length + 1;
    if (budget < 0) {
      hits.push(`[output truncated at ${GREP_OUTPUT_LIMIT} bytes]`);
      return false;
    }
    hits.push(line);
    return true;
  };

  const stop = new AbortController();
  const unlink = linkAbort(signal, stop);
  const timer = setTimeout(() => stop.abort(), GREP_TIMEOUT_MS);
  const match = lineMatcher(re, stop.signal);
  const grepPath = async (file: string): Promise<boolean> => {
    const shown = path.join(searchPath, path.posix.relative(rel, file));
    const goOn = await root
      .readStream(file, ({ chunks }) =>
        grepFile(stream.Readable.from(chunks), shown, match, push, stop.signal),
      )
      .catch((e) => {
        if (!(e instanceof SecureFSError)) throw e;
      });
    return goOn ?? true;
  };
  const search = async (): Promise<unknown> => {
    if ((await root.stat(rel))?.kind === 'file') return grepPath(rel);
    let remaining = WALK_MAX_ENTRIES;
    const limits = { ifUnlistable: 'skip', maxEntries: null, maxDepth: WALK_MAX_DEPTH } as const;
    return root.walk(rel, limits, async (entry) => {
      if (SKIPPED_WHEN_SEARCHING.test(entry.path)) return 'skip';
      if (remaining-- <= 0 || stop.signal.aborted) return 'stop';
      return entry.kind === 'file' && !(await grepPath(entry.path)) ? 'stop' : undefined;
    });
  };
  try {
    await Promise.race([search(), events.once(stop.signal, 'abort')]);
    if (signal?.aborted) throw new ToolError('grep: aborted');
    if (stop.signal.aborted) {
      if (hits.length === 0) throw new ToolError(`grep: timed out after ${GREP_TIMEOUT_MS / 1000}s`);
      hits.push(`[the search was cut short after ${GREP_TIMEOUT_MS} ms]`);
    }
  } finally {
    clearTimeout(timer);
    unlink();
    stop.abort();
    grepSlots.push();
  }
  if (hits.length === 0) return 'no matches';
  return hits.join('\n');
}

async function grepFile(
  stream: Readable,
  file: string,
  match: LineMatcher,
  push: (line: string) => boolean,
  signal: AbortSignal,
): Promise<boolean> {
  // An abort closes `rl`, which stops listening for errors while the file may still be read.
  stream.on('error', () => {});
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity, signal });
  // `rl` buffers a line until it ends, and one too long for a string throws outside this `try`.
  stream.on('data', (chunk) => {
    if (chunk.includes('\0')) rl.close();
  });
  try {
    for await (const { numbers, lines } of lineBatches(rl)) {
      const matched = await match(lines);
      for (const [i, line] of lines.entries()) {
        if (matched[i] && !push(`${file}:${numbers[i]}:${line}`)) return false;
      }
      if (matched.length < lines.length) break;
    }
  } finally {
    rl.close();
    stream.destroy();
  }
  return true;
}

async function* lineBatches(
  input: AsyncIterable<string>,
): AsyncGenerator<{ numbers: number[]; lines: string[] }> {
  let i = 0;
  let numbers: number[] = [];
  let lines: string[] = [];
  try {
    for await (const line of input) {
      i++;
      // Cap line length: `pattern` is model-supplied and JS regexes backtrack,
      // so a pathological pattern against a very long line is a ReDoS.
      if (line.length > GREP_MAX_LINE_LENGTH) continue;
      numbers.push(i);
      if (lines.push(line) < GREP_BATCH_LINES) continue;
      yield { numbers, lines };
      numbers = [];
      lines = [];
    }
  } catch {
    // unreadable / binary
  }
  if (lines.length > 0) yield { numbers, lines };
}

/** Says which lines match. The answer ends at the first line that the regex fails on. */
type LineMatcher = (lines: string[]) => Promise<boolean[]>;

/**
 * Matches lines on a worker thread, which leaves this one free and can be terminated while a regex backtracks.
 * Where no worker can start, it matches on this thread, where each batch of lines runs to its end.
 */
function lineMatcher(re: RegExp, signal: AbortSignal): LineMatcher {
  let reply = promiseWithResolvers<boolean[]>();
  const fail = (cause: Error): void => {
    reply.promise.catch(() => {});
    reply.reject(Object.assign(new ToolError(`grep: search failed: ${cause.message}`), { cause }));
  };

  const start = async (): Promise<Worker | null> => {
    try {
      const worker = new worker_threads.Worker(GREP_WORKER_SOURCE, {
        eval: true,
        workerData: re.source,
        // keep this process's credentials and preloads out of the thread
        env: {},
        execArgv: [],
        // otherwise a thread that can't start leaks listeners on this process's streams
        stdout: true,
        stderr: true,
        // the default stack is smaller than the main thread's, and V8 crashes compiling a deeply nested regex on it
        resourceLimits: { stackSizeMb: 8 },
      });
      signal.addEventListener('abort', () => void worker.terminate(), { once: true });
      worker.on('message', (matched: boolean[]) => {
        reply.resolve(matched);
        reply = promiseWithResolvers();
      });
      worker.on('error', fail);
      worker.on('exit', (code) => fail(new AnthropicError(`worker exited with code ${code}`)));
      await reply.promise;
      return worker;
    } catch {
      return null;
    }
  };

  let starting: Promise<Worker | null> | undefined;
  return async (lines) => {
    if (signal.aborted) return [];
    const worker = await (starting ??= start());
    // An abort also ends a worker that is still starting, which must not move the search to this thread.
    if (signal.aborted) return [];
    if (worker) {
      worker.postMessage(lines);
      return reply.promise;
    }

    const matched: boolean[] = [];
    try {
      for (const line of lines) matched.push(re.test(line));
    } catch {
      // the regex overflowed its stack
    }
    return matched;
  };
}

// The first message says that it is ready. The pattern is used only after that, because one that is too deep for
// this thread's stack must not move the search to the main thread. The loop is the one in `lineMatcher`.
const GREP_WORKER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');
let re;
parentPort.on('message', (lines) => {
  re ??= new RegExp(workerData);
  const matched = [];
  try {
    for (const line of lines) matched.push(re.test(line));
  } catch {}
  parentPort.postMessage(matched);
});
parentPort.postMessage([]);
`;

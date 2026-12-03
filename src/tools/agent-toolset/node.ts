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
 * **Node 22+ is required** for this module: the `glob` tool uses the native
 * `fs.glob`, added in Node 22. The rest of the SDK still supports Node 18+; only
 * the agent toolset has this requirement.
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

import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as cp from 'node:child_process';
import * as crypto from 'node:crypto';
import * as readline from 'node:readline';
import { isUtf8 } from 'node:buffer';
import { once } from 'node:events';
import type { Socket } from 'node:net';
import { Worker } from 'node:worker_threads';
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
import { linkAbort } from '../../internal/utils/abort';
import { AsyncQueue } from '../../internal/utils/async-queue';
import { promiseWithResolvers } from '../../internal/utils/promise';
import { sleep } from '../../internal/utils/sleep';
import {
  atomicWriteFile,
  canonicalize,
  confineToRoot,
  containingRoot,
  DIR_CREATE_MODE,
  FILE_CREATE_MODE,
  findExecutable,
  fsErrorMessage,
  isWithin,
  isInside,
  scrubbedShellEnv,
} from './fs-util';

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
const BASH_SAVED_OUTPUT_BYTES = 32 * 1024 * 1024;
const BASH_TIMEOUT_MS = 295_000;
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
const READ_STREAM_CHUNK_BYTES = 64 * 1024;
const NEWLINE = Buffer.from('\n');
const GREP_OUTPUT_LIMIT = 100 * 1024;
const GREP_TIMEOUT_MS = 60_000;
const GREP_MAX_LINE_LENGTH = 2000;
const GREP_BATCH_LINES = 1000;
const GREP_MAX_SEARCHES = 4;
const GLOB_RESULT_LIMIT = 200;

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

const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;

// `fs.glob` is Node 22+. `@types/node` may still target an older line, so the
// surface this module uses is typed locally rather than relying on the ambient
// declaration. At runtime this module requires Node 22 (see the file header).
type GlobFn = (
  pattern: string,
  options: {
    cwd?: string;
    withFileTypes?: boolean;
    exclude?: (entry: fssync.Dirent) => boolean;
  },
) => AsyncIterable<fssync.Dirent>;
const fsGlob = (fs as unknown as { glob: GlobFn }).glob;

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
 *   `workdir` plus any `allowedRoots`. {@link resolvePath} canonicalizes the
 *   target (resolving every symlink, including the leaf) before the check
 *   *and* returns that canonical path for the operation, so a symlink inside
 *   the workdir that points outside it neither passes the check nor gets
 *   followed afterwards — this is a real boundary, not a lexical hint (modulo
 *   the residual TOCTOU noted on {@link resolvePath}). `read` and `grep` also
 *   reach the temporary files where the `bash` tool of the same context object
 *   saves long output.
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
   * memory-store folders. Does **not** constrain {@link betaBashTool}.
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
   * build the combined mapping yourself before passing it.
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
 * session threads overlap. `client.beta.messages.toolRunner` starts a turn's `tool.run` calls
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
 * Resolve `p` against `ctx.workdir`; reject results outside `ctx.workdir` and
 * `ctx.allowedRoots`. Absolute and relative inputs go through the same
 * canonicalise-then-contain check — an absolute path that lands inside a
 * permitted root is accepted, only paths that resolve *outside* all of them
 * are rejected. Every symlink in `p` (including the leaf, even a dangling one)
 * is resolved before the check, and the resolved path is what the tool then
 * operates on, so a symlink inside the workdir that points outside it can
 * neither pass the check nor be followed afterwards. See the trust model on
 * {@link AgentToolContext}.
 *
 * Residual TOCTOU: a component could still be swapped for a symlink between this
 * call and the eventual `fs` operation. Closing that fully needs per-component
 * `O_NOFOLLOW`/`openat`, which Node does not expose ergonomically; the same
 * residual exposure exists in `tools/memory/node` and is why a sandbox is still
 * recommended for the toolset as a whole.
 */
export async function resolvePath(ctx: AgentToolContext, p: string): Promise<string> {
  rejectUnrestrictedPaths(ctx.unrestrictedPaths);
  return confineToRoot(ctx.workdir, p, { allowedRoots: ctx.allowedRoots ?? [] });
}

/**
 * The read-only root `target` falls under, or `undefined`. `target` arrives
 * fully canonicalized (from {@link resolvePath}), so each root is
 * canonicalized too — a root recorded through a symlinked workdir must still
 * match the resolved write target.
 */
async function readOnlyRootFor(ctx: AgentToolContext, target: string): Promise<string | undefined> {
  for (const dir of savedOutputDirs(ctx)) if (await isInside(dir, target)) return dir;
  return containingRoot(ctx.readOnlyRoots ?? [], target, isInside);
}

async function resolveReadablePath(ctx: AgentToolContext, p: string): Promise<string> {
  const real = await canonicalize(path.resolve(ctx.workdir, p)).catch(() => undefined);
  if (real !== undefined && [...savedOutputDirs(ctx)].some((dir) => isWithin(dir, real))) return real;
  return resolvePath(ctx, p);
}

function refusedBy<T>(tool: string, resolved: Promise<T>): Promise<T> {
  return resolved.catch((e: unknown) => {
    throw e instanceof ToolError ? new ToolError(`${tool}: ${e.message}`) : e;
  });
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
   * Runs `command`, for at most 295 seconds by default. A timeout or an abort kills the shell and its
   * background jobs. Output over 30,000 characters is cut, and ends with the path of a file that has the rest.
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
    this.#process.close();
    void this.#savedOutput.remove();
  }
}

// Commands get the pipes from 30 and 31, numbers that scripts rarely use. They are copies of 10 and 11, where the shell
// saves 1 and 2 inside the braces, so the programs that it runs do not get them. The shell's own output drops what
// traps and `set -xv` print around a command, and the NUL ends what it printed at its start, such as a locale warning.
const BASH_SETUP =
  "exec 10>&- 11>&-; { exec 30>&10 31>&11; } >/dev/null 2>&1; exec >/dev/null 2>&1; command printf '\\0' >&31\n";

class BashProcess {
  readonly #proc: cp.ChildProcessWithoutNullStreams;
  /** `undefined` once it is killed, because the number can then be reused. */
  #group: number | undefined;
  /** Kills the group if this process dies. A child of the shell would become a zombie if this process is PID 1. */
  readonly #watchdog: cp.ChildProcess;
  #state: 'live' | 'exited' | 'closed' = 'live';
  #running: RunningCommand | undefined;

  constructor(dir: string, env: Record<string, string | undefined> = scrubbedShellEnv()) {
    this.#proc = cp.spawn('/bin/bash', ['--noprofile', '--norc'], {
      cwd: dir,
      // `env` is the full base environment (the scrubbed process env by
      // default, or the verbatim replacement from `AgentToolContext.env`).
      // PS1/PS2/TERM are shell-control settings that are always applied so
      // the pipe-based sentinel exec parsing works — not part of the
      // user-facing environment. HISTFILE keeps a nested shell off the user's history.
      env: { ...env, PS1: '', PS2: '', TERM: 'dumb', HISTFILE: '' },
      stdio: 'pipe',
      detached: true,
    });
    // If it could not start, the event comes later and crashes this process unless something listens.
    this.#proc.on('error', () => {});
    this.#group = this.#proc.pid;
    if (this.#group === undefined) throw new AnthropicError(`could not start /bin/bash in ${dir}`);
    this.#watchdog = cp
      .spawn('/bin/bash', ['--noprofile', '--norc', '-c', `read; kill -KILL -- -${this.#group}`], {
        cwd: '/',
        env: {},
        stdio: ['pipe', 'ignore', 'ignore'],
        detached: true,
      })
      .on('error', () => {});
    this.#proc.stdout.setEncoding('utf8').on('data', (d: string) => this.#running?.append('stdout', d));
    let isSetUp = false;
    this.#proc.stderr.setEncoding('utf8').on('data', (d: string) => {
      const start = isSetUp ? 0 : d.indexOf('\0') + 1;
      isSetUp ||= start > 0;
      if (isSetUp) this.#running?.append('stderr', d.slice(start));
    });
    // The shell can die before a write.
    this.#proc.stdin.on('error', () => {});
    this.#proc.stdin.write(BASH_SETUP);
    this.#proc.once('exit', () => void this.#onExit());
  }

  get closed(): boolean {
    return this.#state !== 'live';
  }

  async #onExit(): Promise<void> {
    if (this.closed) return;
    this.#state = 'exited';
    // A background job can hold the pipe open.
    await Promise.race([once(this.#proc, 'close').catch(() => {}), sleep(BASH_EXIT_DRAIN_MS)]);
    this.#killGroup();
    this.#running?.done.abort();
  }

  async run(
    command: string,
    opts: { timeoutMs: number; signal: AbortSignal | null | undefined; savedOutput: SavedOutput },
  ): Promise<{ output: string; exitCode: number; timedOut: boolean }> {
    const { timeoutMs, signal } = opts;
    if (this.closed) throw new AnthropicError('bash session terminated');
    // Reject with the signal's own reason, so a caller telling a user cancel
    // apart from an `AbortSignal.timeout()` sees the platform's name intact.
    signal?.throwIfAborted();

    const running = (this.#running = new RunningCommand());
    this.#proc.stdin.write(running.script(command));
    const wake = new AbortController();
    const unlink = [linkAbort(signal, wake), linkAbort(running.done.signal, wake)];
    await sleep(timeoutMs, wake.signal);
    for (const cleanup of unlink) cleanup();
    // After a busy event loop, the timer runs before the pipes are read.
    await new Promise((resolve) => setImmediate(resolve));

    const interrupted = !running.done.signal.aborted;
    const aborted = interrupted && wake.signal.aborted;
    if (interrupted) {
      // After SIGINT in `$(...)`, bash 5.1 and later still run the outer command, with that part empty.
      this.#killGroup();
      await sleep(BASH_EXIT_DRAIN_MS, running.done.signal);
    }
    this.#running = undefined;
    try {
      if (this.#state === 'closed') throw new AnthropicError('bash session terminated');
      if (interrupted) this.close();
      if (aborted) throw signal!.reason;
      const exitCode = interrupted ? -1 : running.exitCode ?? this.#proc.exitCode ?? -1;
      const stderrEnd = interrupted ? `\ncommand timed out after ${timeoutMs / 1000}s\n` : '';
      const output = await running.output(exitCode, stderrEnd, opts.savedOutput);
      return { output, exitCode, timedOut: interrupted };
    } finally {
      await running.close();
    }
  }

  close(): void {
    if (this.#state === 'closed') return;
    this.#state = 'closed';
    this.#running?.done.abort();
    // First, because a shell that reads the end of its input runs its EXIT trap.
    this.#killGroup();
    // A closed pipe ends only the writer, so a script that survived the kill would go on as if that part had failed.
    for (const output of [this.#proc.stdout, this.#proc.stderr] as Socket[]) output.unref();
    this.#proc.stdin.destroy();
    this.#proc.unref();
  }

  #killGroup(): void {
    try {
      // Negative PID targets the process group so the shell's jobs die with it.
      if (this.#group !== undefined) process.kill(-this.#group, 'SIGKILL');
    } catch {
      // Nothing was left of it.
    }
    this.#group = undefined;
    if (this.#watchdog.pid !== undefined) this.#watchdog.kill('SIGKILL');
  }
}

class RunningCommand {
  readonly done = new AbortController();

  // Per-call nonce so a command that prints a fixed marker can't spoof the exit-code framing.
  readonly #sentinel = `__ANT_CMD_${crypto.randomUUID()}_DONE__`;
  readonly #streams = {
    stdout: new CommandStream(this.#sentinel),
    stderr: new CommandStream(this.#sentinel),
  };

  get exitCode(): number | undefined {
    return this.#streams.stdout.status === undefined ? undefined : this.#streams.stderr.status;
  }

  script(command: string): string {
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
    // The split keeps a DEBUG trap from printing the sentinel. `\builtin` skips functions and aliases.
    const report = `\\builtin printf '\\n%s%s%d\\n' ${this.#sentinel.slice(0, 8)} ${this.#sentinel.slice(8)}`;
    return `${run}\n${status} && ${report} "$__ant_status" >&31 && ${report} 0 >&30 || \\builtin exit\n`;
  }

  append(stream: 'stdout' | 'stderr', chunk: string): void {
    this.#streams[stream].append(chunk);
    if (this.exitCode !== undefined) this.done.abort();
  }

  async output(exitCode: number, stderrEnd: string, savedOutput: SavedOutput): Promise<string> {
    const { stdout, stderr } = this.#streams;
    stdout.end();
    stderr.end(stderrEnd);
    // A long text loses its end, and the reason for a failure is usually in stderr.
    const [first, second] = exitCode === 0 ? [stdout, stderr] : [stderr, stdout];
    const separator = stderr.start ? '\n' : '';

    const start = first.start + separator + second.start;
    if (start.length <= BASH_OUTPUT_LIMIT) return start.replace(ANSI_RE, '').replace(/\n+$/, '');

    const kept = startOf(start, BASH_OUTPUT_LIMIT);
    const cutLines = 1 + first.lineBreaks + separator.length + second.lineBreaks - countLineBreaks(kept);
    const saved = await savedOutput.replace([first.texts(), [separator], second.texts()]);
    return `${kept.replace(ANSI_RE, '')}\n\n... [${cutLines} lines truncated] ${saved}...`;
  }

  async close(): Promise<void> {
    await Promise.all([this.#streams.stdout.close(), this.#streams.stderr.close()]);
  }
}

class CommandStream {
  status: number | undefined;
  /** All of the text, or more than `BASH_OUTPUT_LIMIT` characters of it. */
  start = '';
  lineBreaks = 0;

  readonly #sentinel: string;
  /** The end of the text so far, which can be the start of the sentinel. */
  #held = '';
  #rest: { file: Promise<fs.FileHandle>; written: Promise<void>; bytes: number } | undefined;

  constructor(sentinel: string) {
    this.#sentinel = sentinel;
  }

  append(chunk: string): void {
    if (this.status !== undefined) return;
    const text = this.#held + chunk;
    // A background job can print between the newline and the sentinel.
    const match = new RegExp(`\n?${this.#sentinel}(\\d+)\n`).exec(text);
    const output = startOf(text, match?.index ?? text.length - `\n${this.#sentinel}255`.length);
    this.#keep(output);
    this.#held = match ? '' : text.slice(output.length);
    if (match) this.status = Number(match[1]);
  }

  end(last = ''): void {
    this.#keep(this.#held + last);
  }

  #keep(text: string): void {
    this.lineBreaks += countLineBreaks(text);
    if (this.start.length <= BASH_OUTPUT_LIMIT) {
      this.start += text;
      return;
    }
    const rest = (this.#rest ??= { file: openNamelessFile(), written: Promise.resolve(), bytes: 0 });
    if (rest.bytes >= BASH_SAVED_OUTPUT_BYTES) return;
    rest.bytes += Buffer.byteLength(text);
    rest.written = rest.written.then(async () => (await rest.file).appendFile(text));
    // `texts` reports the failure.
    rest.written.catch(() => this.close());
  }

  async *texts(): AsyncGenerator<string> {
    yield this.start;
    if (!this.#rest) return;
    await this.#rest.written;
    yield* (await this.#rest.file).createReadStream({ start: 0, encoding: 'utf8' });
  }

  async close(): Promise<void> {
    const rest = this.#rest;
    await rest?.written.finally(async () => (await rest.file).close()).catch(() => {});
  }
}

async function openNamelessFile(): Promise<fs.FileHandle> {
  const name = path.join(os.tmpdir(), `bash-output-${crypto.randomUUID()}`);
  const file = await fs.open(name, 'wx+', FILE_CREATE_MODE);
  await fs.rm(name, { force: true }).catch(() => {});
  return file;
}

function countLineBreaks(text: string): number {
  let count = 0;
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) count++;
  return count;
}

function startOf(text: string, length: number): string {
  return text.slice(0, Math.max(0, length)).replace(/[\ud800-\udbff]$/, '');
}

class SavedOutput {
  readonly #liveDirs: Set<string>;
  #dir: string | undefined;
  #pending: Promise<unknown> = Promise.resolve();

  constructor(liveDirs: Set<string>) {
    this.#liveDirs = liveDirs;
  }

  /** Resolves with the sentence that names the file, which is empty if it could not be written. */
  replace(parts: (Iterable<string> | AsyncIterable<string>)[]): Promise<string> {
    let bytesLeft = BASH_SAVED_OUTPUT_BYTES;
    async function* bytesThatFit(): AsyncGenerator<Buffer> {
      for (const part of parts) {
        for await (const text of part) {
          const size = Buffer.byteLength(text);
          const room = Buffer.alloc(Math.min(size, bytesLeft));
          // `write` leaves out a character that does not fit whole.
          yield room.subarray(0, room.write(text));
          if ((bytesLeft -= size) < 0) return;
        }
      }
    }
    const saved = this.remove().then(async () => {
      this.#dir = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'bash-output-'));
      this.#liveDirs.add(this.#dir);
      const file = path.join(this.#dir, `${crypto.randomUUID()}.txt`);
      await fs.writeFile(file, bytesThatFit(), { flag: 'wx', mode: FILE_CREATE_MODE });
      const what = bytesLeft < 0 ? `First ${BASH_SAVED_OUTPUT_BYTES >> 20} MiB of output` : 'Full output';
      return `${what} saved to: ${file} — use read with view_range to read specific portions. `;
    });
    this.#pending = saved.catch(() => {});
    return saved.catch(() => this.remove().then(() => ''));
  }

  remove(): Promise<void> {
    const removed = this.#pending.then(async () => {
      if (this.#dir === undefined) return;
      this.#liveDirs.delete(this.#dir);
      await fs.rm(this.#dir, { recursive: true, force: true }).catch(() => {});
      this.#dir = undefined;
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
  /** Each call waits for it, so that writes to stdin can't interleave. */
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
    if (bash.closed) throw new ToolError(BASH_COMMAND_NOT_RUN);
    const savedOutput = this.#savedOutput;
    const { output, exitCode } = await bash.run(command, { timeoutMs, signal, savedOutput });
    let text = bash.closed ? `${output || '(no output)'}\n${BASH_SHELL_GONE}` : output;
    const note = await this.#ctx._saveMemoryFiles?.(signal);
    if (note) text = `${text || '(no output)'}\n${note}`;
    if (exitCode !== 0) throw new ToolError(text || '(no output)');
    return text;
  }

  readonly kill = (): Promise<void> => {
    this.#process?.close();
    return this.#savedOutput.remove();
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
    run: async ({ file_path, view_range }) => {
      if (!file_path) throw new ToolError('read: file_path is required');
      const abs = await refusedBy('read', resolveReadablePath(ctx, file_path));
      if (view_range?.length && view_range.length !== 2) {
        throw new ToolError('read: view_range must be [start_line, end_line]');
      }
      let data: string;
      try {
        // stat() before any open(): the size cap stops a multi-GB file from
        // OOM'ing the runner, and isFile() rejects FIFOs/devices/dirs without
        // opening them (open() on an unconnected FIFO blocks indefinitely).
        const st = await fs.stat(abs);
        if (!st.isFile()) {
          throw new ToolError(`read: ${file_path} is not a regular file`);
        }
        const mediaType = await sniffMediaType(abs, file_path);
        if (mediaType) {
          if (view_range?.length) {
            throw new ToolError('read: view_range is not supported for image/PDF files');
          }
          return await readMedia(abs, file_path, st.size, mediaType, ctx);
        }
        const { maxFileBytes: limit = DEFAULT_MAX_READ_BYTES } = ctx;
        if (limit !== null && st.size > limit) {
          if (!view_range?.length) {
            throw new ToolError(
              `read: ${file_path} is ${st.size} bytes, exceeds ${limit}-byte limit. ` +
                'Use the view_range parameter to read specific line ranges, e.g. view_range: [1, 500].',
            );
          }
          const [startLine, endLine] = view_range as [number, number];
          return await readRangeStreaming(abs, file_path, startLine, endLine, limit);
        }
        data = decodeUtf8(await fs.readFile(abs), file_path);
      } catch (e) {
        if (e instanceof ToolError) throw e;
        throw new ToolError(`read: ${fsErrorMessage(e, file_path)}`);
      }
      if (!view_range?.length) return data;
      const [startLine, endLine] = view_range as [number, number];
      const lines = data.split('\n');
      const start = Math.max(0, startLine - 1);
      const end = endLine > 0 ? endLine : lines.length;
      return lines.slice(start, end).join('\n');
    },
  });
}

type MediaType = BetaBase64ImageSource['media_type'] | BetaBase64PDFSource['media_type'];

async function readMedia(
  abs: string,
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
  const data = await fs.readFile(abs, 'base64');
  return mediaType === 'application/pdf' ?
      [{ type: 'document', source: { type: 'base64', media_type: mediaType, data } }]
    : [{ type: 'image', source: { type: 'base64', media_type: mediaType, data } }];
}

async function sniffMediaType(abs: string, filePath: string): Promise<MediaType | undefined> {
  const extensions = [filePath, abs].map((name) => path.extname(name).toLowerCase());
  if (!extensions.some((extension) => MEDIA_EXTENSIONS.includes(extension))) return undefined;
  const file = await fs.open(abs);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(12), 0, 12, 0);
    const head = buffer.toString('latin1', 0, bytesRead);
    if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
    if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
    if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
    if (head.startsWith('RIFF') && head.startsWith('WEBP', 8)) return 'image/webp';
    if (head.startsWith('%PDF-')) return 'application/pdf';
    return undefined;
  } finally {
    await file.close();
  }
}

function decodeUtf8(bytes: Buffer, filePath: string): string {
  if (!isUtf8(bytes)) {
    throw new ToolError(
      `read: ${filePath}: not valid UTF-8 text (binary files are only supported for image/PDF extensions)`,
    );
  }
  return bytes.toString('utf8');
}

/** Returns lines `[startLine, endLine]` of the file at `abs`, capping the selected bytes at `limit`. */
async function readRangeStreaming(
  abs: string,
  filePath: string,
  startLine: number,
  endLine: number,
  limit: number,
): Promise<string> {
  const lines = new LineRangeCollector(filePath, startLine, endLine, limit);
  if (lines.rangeIsEmpty()) return '';
  // Byte chunks rather than readline: a single huge line must never be buffered
  // whole, so memory stays bounded by `limit` plus one chunk.
  const stream = fssync.createReadStream(abs, { highWaterMark: READ_STREAM_CHUNK_BYTES });
  try {
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      lines.collectFrom(chunk);
      if (lines.rangeIsCollected()) break;
    }
  } finally {
    stream.destroy();
  }
  return lines.text();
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
  #collected: Buffer[] = [];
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

  collectFrom(chunk: Buffer): void {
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

  #collect(lineBytes: Buffer, newlineTerminated: boolean): void {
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
    run: async ({ file_path, content }, context) => {
      if (!file_path) throw new ToolError('write: file_path is required');
      const abs = await refusedBy('write', resolvePath(ctx, file_path));
      const ro = await refusedBy('write', readOnlyRootFor(ctx, abs));
      if (ro !== undefined) {
        throw new ToolError(`write: ${file_path} is inside read-only directory ${ro}`);
      }
      try {
        if (!(await ctx._writeMemoryFile?.(abs, content ?? '', { signal: context?.signal }))) {
          await fs.mkdir(path.dirname(abs), { recursive: true, mode: DIR_CREATE_MODE });
          await atomicWriteFile(abs, content ?? '');
        }
      } catch (e) {
        if (e instanceof ToolError) throw new ToolError(`write: ${file_path}: ${e.message}`);
        throw new ToolError(`write: ${fsErrorMessage(e, file_path)}`);
      }
      return `wrote ${Buffer.byteLength(content ?? '')} bytes to ${file_path}`;
    },
  });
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
    run: async ({ file_path, old_string, new_string, replace_all }, context) => {
      if (!file_path) throw new ToolError('edit: file_path is required');
      if (!old_string) throw new ToolError('edit: old_string is required');
      const abs = await refusedBy('edit', resolvePath(ctx, file_path));
      const ro = await refusedBy('edit', readOnlyRootFor(ctx, abs));
      if (ro !== undefined) {
        throw new ToolError(`edit: ${file_path} is inside read-only directory ${ro}`);
      }
      const { maxFileBytes: limit = DEFAULT_MAX_FILE_BYTES } = ctx;
      let data: string;
      try {
        // stat() before any open() — same guard as `read`: the size cap stops a
        // multi-GB file from OOM'ing the runner, and isFile() rejects
        // FIFOs/devices/dirs without opening them (open() on an unconnected FIFO
        // blocks indefinitely). The edit path is model-controlled, so it needs
        // the same bound `read` already has.
        const st = await fs.stat(abs);
        if (!st.isFile()) {
          throw new ToolError(`edit: ${file_path} is not a regular file`);
        }
        if (limit !== null && st.size > limit) {
          throw new ToolError(
            `edit: ${file_path} is ${st.size} bytes, exceeds ${limit}-byte limit. ` +
              'The edit tool loads the whole file and cannot modify a file this large.',
          );
        }
        const bytes = await fs.readFile(abs);
        if (!isUtf8(bytes)) {
          throw new ToolError(`edit: ${file_path}: not valid UTF-8 text (cannot edit binary files)`);
        }
        data = bytes.toString('utf8');
      } catch (e) {
        if (e instanceof ToolError) throw e;
        throw new ToolError(`edit: ${fsErrorMessage(e, file_path)}`);
      }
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
      try {
        if (!(await ctx._writeMemoryFile?.(abs, updated, { replacing: data, signal: context?.signal }))) {
          await atomicWriteFile(abs, updated);
        }
      } catch (e) {
        if (e instanceof ToolError) throw new ToolError(`edit: ${file_path}: ${e.message}`);
        throw new ToolError(`edit: write: ${fsErrorMessage(e, file_path)}`);
      }
      return `edited ${file_path} (${replace_all ? count : 1} replacement(s))`;
    },
  });
}

// ---- search --------------------------------------------------------------

/**
 * Best-effort: stops `fs.glob` from walking out of the root via a literal or
 * brace-expanded `..`. The realpath post-filter in {@link betaGlobTool} is the
 * boundary; this only avoids the walk.
 */
function patternCanAscend(pattern: string): boolean {
  return pattern.split(/[\\/{},]/).includes('..');
}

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
    run: async ({ pattern, path: searchPath }) => {
      if (!pattern) throw new ToolError('glob: pattern is required');
      if (path.isAbsolute(pattern)) {
        throw new ToolError(
          'glob: absolute pattern not permitted; pass a relative pattern (and optionally path)',
        );
      }
      if (patternCanAscend(pattern)) {
        throw new ToolError('glob: ".." is not permitted in the pattern');
      }
      const root =
        searchPath ? await refusedBy('glob', resolvePath(ctx, searchPath)) : path.resolve(ctx.workdir);
      // Compare canonical against canonical: a workdir that is itself a
      // symlink would otherwise falsely reject every realpath'd match below.
      const realRoot = searchPath ? root : await canonicalize(root);
      const matches: { path: string; mtime: number }[] = [];
      // Bounds the walk for patterns that match, or brace-expand into,
      // enormous trees.
      let remaining = WALK_MAX_ENTRIES;
      try {
        // Native `fs.glob` (Node 22+). `exclude` prunes the noisy dirs the
        // legacy walker skipped; only regular files are collected.
        for await (const entry of fsGlob(pattern, {
          cwd: root,
          withFileTypes: true,
          exclude: (d) => d.name === '.git' || d.name === 'node_modules',
        })) {
          if (remaining-- <= 0) break;
          if (!entry.isFile()) continue;
          const full = path.join(entry.parentPath, entry.name);
          // Drop any match that resolves outside the search root. A pattern
          // that *names* a symlinked directory (the model controls the
          // pattern, and the bash tool in the same session can plant the
          // link) makes `fs.glob` descend through it and report entries with
          // the raw parent path, so a lexical check on `full` alone would
          // pass `root/link_out/secret` even though it lives outside the
          // jail. Resolve-failure (ELOOP, EACCES, a racing unlink) is a deny.
          let real: string;
          try {
            real = await fs.realpath(full);
          } catch {
            continue;
          }
          if (!isWithin(realRoot, real)) continue;
          let mtime = 0;
          try {
            mtime = (await fs.stat(full)).mtimeMs;
          } catch {
            // unreadable — keep it in the list with mtime 0
          }
          matches.push({ path: full, mtime });
        }
      } catch (e) {
        throw new ToolError(`glob: ${e instanceof Error ? e.message : String(e)}`);
      }
      if (matches.length === 0) return 'no matches';
      matches.sort((a, b) => b.mtime - a.mtime);
      return matches
        .slice(0, GLOB_RESULT_LIMIT)
        .map((m) => m.path)
        .join('\n');
    },
  });
}

/**
 * Searches with the first `rg` on `PATH` whose real path is outside `workdir` and `allowedRoots`, or with
 * a built-in search when there is none. `rg` does not get the `ANTHROPIC_*` variables of the process.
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
    run: async ({ pattern, path: p }, context) => {
      if (!pattern) throw new ToolError('grep: pattern is required');
      let searchPath = path.resolve(ctx.workdir);
      if (p) searchPath = await refusedBy('grep', resolveReadablePath(ctx, p));
      const rg = await findExecutable('rg', [ctx.workdir, ...(ctx.allowedRoots ?? [])]);
      return rg ?
          runRipgrep(rg, pattern, searchPath, context?.signal)
        : runWalkGrep(pattern, searchPath, context?.signal);
    },
  });
}

function runRipgrep(
  rg: string,
  pattern: string,
  searchPath: string,
  signal?: AbortSignal | null | undefined,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = cp.spawn(rg, ['--no-config', '-n', '--no-heading', '-e', pattern, '--', searchPath], {
      // A link called `rg` may lead to a program that goes by the name it was started under.
      argv0: 'rg',
      env: scrubbedShellEnv(),
      ...(signal ? { signal } : {}),
    });
    proc.on('error', (e) => {
      if (signal?.aborted) return reject(new ToolError('grep: aborted'));
      reject(new ToolError(`grep: rg failed: ${e.message}`));
    });
    // It could not start, and may have no pipes.
    if (proc.pid === undefined) return;
    let out = '';
    let errOut = '';
    let truncated = false;
    proc.stdout.on('data', (d) => {
      if (truncated) return;
      out += d;
      if (out.length > GREP_OUTPUT_LIMIT) {
        truncated = true;
        out = out.slice(0, GREP_OUTPUT_LIMIT);
        proc.kill('SIGKILL');
      }
    });
    proc.stderr.on('data', (d) => (errOut += d));
    proc.on('close', (code) => {
      if (signal?.aborted) return reject(new ToolError('grep: aborted'));
      if (truncated) return resolve(out + `\n[output truncated at ${GREP_OUTPUT_LIMIT} bytes]`);
      if (code === 0) return resolve(out);
      if (code === 1) return resolve('no matches');
      reject(new ToolError(`grep: rg failed: ${errOut || `exit ${code}`}`));
    });
  });
}

// Each search has its own worker, and enough of them at once would use up this process's memory, threads or files.
const grepSlots = new AsyncQueue<void>();
for (let i = 0; i < GREP_MAX_SEARCHES; i++) grepSlots.push();

async function runWalkGrep(
  pattern: string,
  root: string,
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
  const grepPath = (rel: string) => grepFile(path.join(root, rel), match, push, stop.signal);
  const search = async (): Promise<unknown> => {
    const stat = await fs.stat(root).catch(() => null);
    return stat?.isFile() ? grepPath('') : walk(root, '', grepPath, stop.signal);
  };
  try {
    await Promise.race([search(), once(stop.signal, 'abort')]);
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
  file: string,
  match: LineMatcher,
  push: (line: string) => boolean,
  signal: AbortSignal,
): Promise<boolean> {
  const stream = fssync.createReadStream(file, { encoding: 'utf8' });
  // An abort closes `rl`, which stops listening for errors while the file may still be opening.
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
      const worker = new Worker(GREP_WORKER_SOURCE, {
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

// ---- utils ---------------------------------------------------------------

const WALK_MAX_DEPTH = 40;
const WALK_MAX_ENTRIES = 50_000;

/**
 * Bounded recursive walk. `fn` may return `false` to abort. Only real
 * directories are descended into and only real files are handed to `fn` —
 * symlinks (and devices/fifos/sockets) are skipped entirely so a symlink inside
 * the root cannot be followed out of it.
 */
async function walk(
  root: string,
  rel: string,
  fn: (rel: string) => boolean | void | Promise<boolean | void>,
  signal?: AbortSignal | null | undefined,
): Promise<void> {
  let remaining = WALK_MAX_ENTRIES;
  async function inner(rel: string, depth: number): Promise<boolean> {
    if (depth > WALK_MAX_DEPTH) return true;
    if (signal?.aborted) return false;
    let entries: fssync.Dirent[];
    try {
      entries = await fs.readdir(path.join(root, rel), { withFileTypes: true });
    } catch {
      return true;
    }
    for (const e of entries) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      if (remaining-- <= 0) return false;
      if (signal?.aborted) return false;
      const childRel = rel ? path.join(rel, e.name) : e.name;
      if (e.isDirectory()) {
        if (!(await inner(childRel, depth + 1))) return false;
      } else if (e.isFile()) {
        if ((await fn(childRel)) === false) return false;
      }
      // Symlinks, devices, fifos and sockets are intentionally skipped.
    }
    return true;
  }
  await inner(rel, 0);
}

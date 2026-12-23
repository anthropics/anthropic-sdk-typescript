import { AnthropicError } from '../../core/error';
import type { Anthropic } from '../../client';
import type { BetaSelfHostedWork } from '../../resources/beta/environments/work';
import { loggerFor, type Logger } from '../../internal/utils/log';
import { readEnv } from '../../internal/utils/env';
import { sleep } from '../../internal/utils/sleep';
import { backoff, isFatal4xx, jitter } from '../../internal/utils/backoff';
import { linkAbort, settledOrAborted, withDeadline } from '../../internal/utils/abort';
import { buildHeaders } from '../../internal/headers';
import { guardTracing } from '../../internal/tracing';
import type { BetaRunnableTool } from '../tools/BetaRunnableTool';
import type { BetaToolRunnerRequestOptions } from '../tools/BetaToolRunner';
import { checkToolTimeoutMs, SessionToolRunner } from '../tools/SessionToolRunner';
import { WorkPoller } from './poller';
import { copyClientForHelper } from '../helper-client';
import { checkJSON } from '../internal/check-json';
import { Lease } from '../internal/environments/lease';
import { sessionsTokenFromSecret } from '../internal/environments/sessions-token';
import { WORK_REQUEST_TIMEOUT_MS } from '../internal/environments/stop';
import { checkMaxConcurrentCalls } from '../internal/max-concurrent-calls';
import { withEnvironmentWorkSpan } from '../internal/tracing';
import type { AgentToolContext, MemoryDeleteMode, SessionMemoryStores } from '../../tools/agent-toolset/node';
import { checkMemorySyncInterval } from '../../tools/agent-toolset/sync-interval';
import type { BetaManagedAgentsSession } from '../../resources/beta/sessions/sessions';

export { sessionsTokenFromSecret };

/**
 * Either a fixed tool array or a factory invoked once per claimed session with
 * that session's {@link AgentToolContext} — use the factory form to bind
 * `betaAgentToolset20260401` (or any tool that needs the workdir / session
 * id) to the right session.
 */
export type EnvironmentWorkerTools =
  | Array<BetaRunnableTool>
  | ((ctx: AgentToolContext) => Array<BetaRunnableTool>);

export interface EnvironmentWorkerOptions {
  client: Anthropic;
  /**
   * The self-hosted environment to poll for work. Required by
   * {@link EnvironmentWorker.run}; not used by {@link EnvironmentWorker.handleItem}.
   */
  environmentId?: string;
  /**
   * The environment key authorizes polling, and the calls for an item whose
   * secret has no sessions token. Required by
   * {@link EnvironmentWorker.run}; {@link EnvironmentWorker.handleItem} falls
   * back to `ANTHROPIC_ENVIRONMENT_KEY` and needs a key only when the work
   * item's `secret` yields no sessions token.
   */
  environmentKey?: string;
  /**
   * Tools to expose to each claimed session. Defaults to
   * `betaAgentToolset20260401(ctx)` (the standard `agent_toolset_20260401` set
   * bound to the per-session {@link AgentToolContext}).
   *
   * A `run` that blocks the event loop synchronously also stalls the lease
   * heartbeat, and the worker can lose the lease; keep tools non-blocking (see
   * {@link BetaRunnableTool.run}).
   */
  tools?: EnvironmentWorkerTools;
  /** Base directory for the per-session {@link AgentToolContext}. Defaults to `process.cwd()`. */
  workdir?: string;
  /**
   * @deprecated No longer accepted: the file tools are always confined to
   * `workdir` plus `allowedRoots`, which is neither behavior this flag used to
   * select, so passing either value throws. Remove it; list extra directories
   * in {@link AgentToolContext.allowedRoots}. The property is removed in a
   * future release.
   */
  unrestrictedPaths?: boolean;
  /** Forwarded to the per-session {@link AgentToolContext} (`maxFileBytes`). */
  maxFileBytes?: number | null;
  /** Forwarded to {@link SessionToolRunner} (`maxIdleMs`). */
  maxIdleMs?: number;
  /**
   * Forwarded to {@link SessionToolRunner} (`maxConcurrentCalls`).
   *
   * @default 1
   */
  maxConcurrentCalls?: number | null;
  /**
   * Forwarded to {@link SessionToolRunner} (`toolTimeoutMs`) and to the
   * per-session {@link AgentToolContext} (`maxBashTimeoutMs`). Passing a
   * positive finite number raises or lowers the per-call tool timeout ceiling;
   * `null` disables both the runner timeout and bash's 295-second cap so
   * explicit `timeout_ms` inputs of any positive length are honored.
   */
  toolTimeoutMs?: number | null;
  /**
   * How often (milliseconds) to sync the session's attached memory stores back
   * while it runs — checked after each dispatched tool call, plus one final
   * sync when the session ends cleanly. Defaults to
   * `DEFAULT_MEMORY_SYNC_INTERVAL_MS` (15s); the constructor throws for
   * values below `MIN_MEMORY_SYNC_INTERVAL_MS` (5s). The worker also uploads
   * when the session goes idle. A `write` or `edit` of a memory file fails
   * unless the store saves it. A `bash` call uploads the memory files that
   * changed, and its result names those that are not saved. Every teardown also runs
   * a push-only flush of changed files; that flush and the final sync are
   * each bounded by `MEMORY_FLUSH_TIMEOUT_MS`, and a warning is logged when
   * either bound cuts work off. `null` disables memory download and sync
   * entirely. Memory stores are only touched for work items whose `secret`
   * carries a `sessions_token`; while sync is enabled, an item without one
   * fails when its session has not terminated and has memory stores attached,
   * because those stores cannot be mounted without the token. With `null`
   * the same item runs, without memory, and nothing is logged — turning sync
   * off is the operator's explicit choice.
   */
  memorySyncIntervalMs?: number | null;
  /**
   * Whether local file deletions may delete on the server — see
   * {@link MemoryDeleteMode}. Uploads and pulls are unaffected.
   * Defaults to `"enabled"`.
   */
  memorySyncDeletions?: MemoryDeleteMode;
  /** Forwarded to the {@link WorkPoller}. */
  workerId?: string;
  /** External abort signal; aborting it ends the run. */
  signal?: AbortSignal;
  /**
   * Extra per-request options merged into the read of the session, the
   * work poll/ack/heartbeat/stop calls and the per-session
   * SessionToolRunner's calls. Mirrors what
   * `client.beta.messages.toolRunner` accepts: custom `headers` (e.g. a proxy's
   * auth/routing headers) reach all of them, and the skill and memory requests
   * too. The worker owns the abort signals,
   * so a `signal` here is ignored — use {@link EnvironmentWorkerOptions.signal}.
   */
  requestOptions?: BetaToolRunnerRequestOptions;
}

/**
 * Options for {@link EnvironmentWorker.handleItem}. Every field falls back to the
 * matching `ANTHROPIC_*` environment variable — the ones the
 * `ant beta:worker poll --on-work` command sets for the process it spawns — when not
 * passed explicitly.
 */
export interface HandleItemOptions {
  /** Work item id. Falls back to `ANTHROPIC_WORK_ID`. */
  workId?: string;
  /** Self-hosted environment id. Falls back to `ANTHROPIC_ENVIRONMENT_ID`. */
  environmentId?: string;
  /** Session id. Falls back to `ANTHROPIC_SESSION_ID`. */
  sessionId?: string;
  /**
   * The environment key. Resolution order: this option, then the worker's own
   * `environmentKey`, then `ANTHROPIC_ENVIRONMENT_KEY`. Needed only when
   * `workSecret` is absent or its payload yields no sessions token — with a
   * token-bearing secret the item runs on that token alone.
   */
  environmentKey?: string;
  /**
   * The work item's per-item `secret` payload from the poll response. Falls
   * back to `ANTHROPIC_WORK_SECRET`. Unlike the others it is optional — when
   * present, the sessions token extracted from it is preferred as the Bearer
   * credential for this item's heartbeat / force-stop / skill-download /
   * session calls; when absent (or undecodable) those calls use the
   * environment key.
   */
  workSecret?: string;
  /** External abort signal; aborting it ends the run. Defaults to the constructor's signal. */
  signal?: AbortSignal;
}

type ClaimedWork = Pick<BetaSelfHostedWork, 'id' | 'environment_id' | 'data' | 'secret'>;

/** True when the session has at least one memory store attached. */
function hasMemoryStore(session: BetaManagedAgentsSession): boolean {
  return session.resources.some((r) => r.type === 'memory_store');
}

/**
 * The self-hosted environment runner, composed from the {@link WorkPoller}
 * and the per-session {@link SessionToolRunner}.
 *
 * For each work item it claims the item with a first heartbeat, builds the
 * per-session {@link AgentToolContext}, downloads the skills of the agent and its
 * subagents (`setupSkills`), and runs a {@link SessionToolRunner} for the session
 * while it keeps the lease. Then it cleans up the downloaded skills, force-stops the item
 * unless the lease was lost, and polls again. The item of a session that has already
 * terminated is force-stopped without running any tools.
 *
 * The environment key authorizes polling, and the calls for an item whose secret
 * has no sessions token. When a claimed work item carries a per-item `secret` (a
 * short-lived payload the poll response may populate), the sessions token in it
 * authorizes that item's heartbeat / force-stop / skill-download / session calls.
 *
 * Use {@link EnvironmentWorker.handleItem} if you already hold a claimed work
 * item (e.g. an `ant beta:worker poll --on-work` script handed one to a fresh process) and
 * just want the per-item flow without the poll loop — with no arguments it reads
 * the `ANTHROPIC_*` env vars that command sets.
 *
 * Construct it via `client.beta.environments.work.worker({ ... })` (or
 * `new EnvironmentWorker({ client, ... })` directly).
 *
 * @example
 * ```ts
 * // Long-running daemon: poll for work, serve each session, loop.
 * await client.beta.environments.work
 *   .worker({ environmentId, environmentKey, workdir: '/workspace' })
 *   .run(AbortSignal.timeout(60 * 60_000));
 *
 * // Already-claimed item (e.g. inside `ant beta:worker poll --on-work ...`):
 * await client.beta.environments.work.worker({ workdir: '/workspace' }).handleItem();
 * ```
 */
export class EnvironmentWorker {
  readonly client: Anthropic;
  readonly environmentId: string | undefined;
  readonly environmentKey: string | undefined;
  readonly tools: EnvironmentWorkerTools | undefined;
  readonly workdir: string;
  /** @deprecated Never set; see {@link EnvironmentWorkerOptions.unrestrictedPaths}. */
  readonly unrestrictedPaths: boolean | undefined;
  readonly maxFileBytes: number | null | undefined;
  readonly maxIdleMs: number | undefined;
  readonly toolTimeoutMs: number | null | undefined;
  readonly memorySyncIntervalMs: number | null | undefined;
  readonly memorySyncDeletions: MemoryDeleteMode;
  readonly workerId: string | undefined;
  readonly requestOptions: BetaToolRunnerRequestOptions | undefined;
  readonly #maxConcurrentCalls: number | null | undefined;
  readonly #signal: AbortSignal | undefined;

  constructor(opts: Omit<EnvironmentWorkerOptions, 'unrestrictedPaths'>);
  /** @deprecated `unrestrictedPaths` is no longer accepted — see {@link EnvironmentWorkerOptions.unrestrictedPaths}. */
  constructor(opts: Omit<EnvironmentWorkerOptions, 'unrestrictedPaths'> & { unrestrictedPaths: boolean }); // help language servers see deprecation
  constructor(opts: EnvironmentWorkerOptions) {
    if (opts.unrestrictedPaths !== undefined) {
      throw new AnthropicError(
        'The `unrestrictedPaths` option you passed to EnvironmentWorker (or ' +
          'client.beta.environments.work.worker()) is no longer supported. ' +
          "The worker's file tools (read, write, edit, glob, grep) are now always confined to `workdir` " +
          "plus the session's memory folders. Remove `unrestrictedPaths` from your options; to let the " +
          'file tools reach any other directory, add it to `AgentToolContext.allowedRoots` from a ' +
          '`tools` factory.',
      );
    }
    this.client = opts.client;
    this.environmentId = opts.environmentId;
    this.environmentKey = opts.environmentKey;
    this.tools = opts.tools;
    this.workdir = opts.workdir ?? process.cwd();
    this.maxFileBytes = opts.maxFileBytes;
    this.maxIdleMs = opts.maxIdleMs;
    checkMaxConcurrentCalls(opts.maxConcurrentCalls);
    this.#maxConcurrentCalls = opts.maxConcurrentCalls;
    checkToolTimeoutMs(opts.toolTimeoutMs);
    this.toolTimeoutMs = opts.toolTimeoutMs;
    if (opts.memorySyncIntervalMs != null) {
      checkMemorySyncInterval(opts.memorySyncIntervalMs, 'memorySyncIntervalMs');
    }
    this.memorySyncIntervalMs = opts.memorySyncIntervalMs;
    this.memorySyncDeletions = opts.memorySyncDeletions ?? 'enabled';
    this.workerId = opts.workerId;
    this.requestOptions = opts.requestOptions;
    this.#signal = opts.signal;
  }

  /**
   * Poll the environment and service each claimed session until the supplied
   * signal (or the one passed to the constructor) aborts. Throws if
   * `environmentId` / `environmentKey` were not provided to the constructor.
   */
  async run(signal?: AbortSignal): Promise<void> {
    const { environmentId, environmentKey } = this;
    if (environmentId === undefined || environmentKey === undefined) {
      throw new AnthropicError(
        'EnvironmentWorker.run: environmentId and environmentKey are required to poll for work',
      );
    }
    const externalSignal = signal ?? this.#signal;
    const poller = new WorkPoller({
      client: this.client,
      environmentId,
      environmentKey,
      ...(this.workerId !== undefined ? { workerId: this.workerId } : {}),
      ...(externalSignal ? { signal: externalSignal } : {}),
      ...(this.requestOptions !== undefined ? { requestOptions: this.requestOptions } : {}),
      autoStop: false,
    });

    for await (const work of poller) {
      const workSpan = poller._workSpan;
      try {
        await withEnvironmentWorkSpan(this.client, workSpan, poller.signal, () =>
          this.#handlePolled(work, poller),
        );
      } catch (e) {
        loggerFor(this.client).error('work item failed', { work_id: work.id, error: String(e) });
      }
    }
  }

  async #handlePolled(work: BetaSelfHostedWork, poller: WorkPoller): Promise<void> {
    const itemRun = new WorkItemRun({
      worker: this,
      maxConcurrentCalls: this.#maxConcurrentCalls,
      work,
      environmentKey: poller.environmentKey,
      signal: poller.signal,
    });
    try {
      await itemRun.handle();
    } finally {
      // An error after the lease was lost is a result of losing it, not a failed item.
      if (itemRun.lease.lost.aborted) guardTracing(this.client, () => poller._workSpan?.end());
    }
  }

  /**
   * Service a single, already-claimed work item without the poll loop: claim the
   * item with a first heartbeat, build the per-session {@link AgentToolContext}
   * (workdir from this worker's options), download the skills of the agent and its
   * subagents (`setupSkills`), run a {@link SessionToolRunner} for the session while
   * keeping the lease, and force-stop the work item on exit (whether the runner finishes
   * normally, throws, or the API signals shutdown), unless the lease was lost.
   * A failure after the lease was lost is logged and not thrown.
   *
   * Use this when something else does the claiming — e.g. an `ant beta:worker poll
   * --on-work` script that hands an already-claimed item to a fresh process. The
   * work id / environment id / session id each fall back to `ANTHROPIC_WORK_ID` /
   * `ANTHROPIC_ENVIRONMENT_ID` / `ANTHROPIC_SESSION_ID` (the env vars that
   * command sets) when not passed; the environment key resolves from this
   * option, then the worker's own `environmentKey`, then
   * `ANTHROPIC_ENVIRONMENT_KEY`, and is needed only when the work item's
   * `secret` yields no sessions token — a host that receives only the
   * per-item secret runs without ever holding the key. With no arguments
   * inside that command it just works. Throws a clear error naming the first
   * required value still missing after resolution, and — rather than ever
   * running unauthenticated — when neither a sessions token nor an
   * environment key resolved. Throws `SessionMemoryError` when the
   * session has memory stores attached but they cannot be mounted — the work
   * item carried no sessions token (unless `memorySyncIntervalMs` turned
   * memory off), or a store failed to download. When the session has already
   * terminated, which includes an archived one, nothing is downloaded, no tools
   * run, and `SessionMemoryError` is not thrown. Throws an `APIError` when the
   * API refuses the first heartbeat or a read of the session permanently.
   *
   * `workSecret` is the work item's per-item `secret` payload from the poll
   * response, falling back to `ANTHROPIC_WORK_SECRET`; unlike the others it is
   * optional — when present, the sessions token extracted from it is preferred
   * as the Bearer credential for this item's heartbeat / force-stop / session
   * calls; when absent (or undecodable) those calls use the environment key.
   */
  async handleItem(opts?: HandleItemOptions): Promise<void> {
    const workId = opts?.workId || readEnv('ANTHROPIC_WORK_ID');
    const environmentId = opts?.environmentId || readEnv('ANTHROPIC_ENVIRONMENT_ID');
    const sessionId = opts?.sessionId || readEnv('ANTHROPIC_SESSION_ID');
    const environmentKey =
      opts?.environmentKey || this.environmentKey || readEnv('ANTHROPIC_ENVIRONMENT_KEY');
    const workSecret = opts?.workSecret || readEnv('ANTHROPIC_WORK_SECRET') || null;

    if (!workId) {
      throw new AnthropicError('handleItem: workId is required — pass it or set ANTHROPIC_WORK_ID');
    }
    if (!environmentId) {
      throw new AnthropicError(
        'handleItem: environmentId is required — pass it or set ANTHROPIC_ENVIRONMENT_ID',
      );
    }
    if (!sessionId) {
      throw new AnthropicError('handleItem: sessionId is required — pass it or set ANTHROPIC_SESSION_ID');
    }
    if (!environmentKey && !workSecret) {
      throw new AnthropicError(
        'handleItem: environmentKey is required when there is no work secret — pass it, construct the worker with it, or set ANTHROPIC_ENVIRONMENT_KEY',
      );
    }

    const work: ClaimedWork = {
      id: workId,
      environment_id: environmentId,
      secret: workSecret,
      data: { type: 'session', id: sessionId },
    };
    const itemRun = new WorkItemRun({
      worker: this,
      maxConcurrentCalls: this.#maxConcurrentCalls,
      work,
      environmentKey,
      signal: opts?.signal ?? this.#signal,
    });
    await itemRun.handle();
  }
}

interface WorkItemRunOptions {
  worker: EnvironmentWorker;
  maxConcurrentCalls: number | null | undefined;
  work: ClaimedWork;
  environmentKey: string | undefined;
  signal: AbortSignal | undefined;
}

const READ_BACKOFF_START_MS = 1_000;
const READ_BACKOFF_CAP_MS = 8_000;

type AgentToolset = typeof import('../../tools/agent-toolset/node');

class WorkItemRun {
  readonly lease: Lease;
  readonly #options: WorkItemRunOptions;
  readonly #sessionId: string | undefined;
  readonly #hasSessionsToken: boolean;
  /** Scoped to the item's credential. */
  readonly #client: Anthropic;
  readonly #logger: Logger;
  readonly #logFields: Record<string, unknown>;

  constructor(options: WorkItemRunOptions) {
    const { worker, work, environmentKey } = options;
    const sessionsToken = sessionsTokenFromSecret(work.secret);
    const itemCredential = sessionsToken ?? environmentKey;
    if (itemCredential === undefined) {
      throw new AnthropicError(
        'the work secret carries no sessions token and no environment key is set — provide a work ' +
          'secret whose payload carries a sessions token, or provide the environment key',
      );
    }
    this.#logger = loggerFor(worker.client);
    if (work.secret && sessionsToken === null) {
      this.#logger.warn(
        'work item carried a secret payload but no sessions token could be extracted; ' +
          'falling back to the environment key',
        { work_id: work.id },
      );
    }

    this.#options = options;
    // The queue can have items of types that the generated type does not model.
    this.#sessionId = work.data.type === 'session' ? work.data.id : undefined;
    this.#hasSessionsToken = sessionsToken !== null;
    const scoped = copyClientForHelper(worker.client, {
      authToken: itemCredential,
      helper: 'environments-worker',
    });
    // Skill and memory requests take no request options.
    this.#client = scoped.withOptions({
      defaultHeaders: buildHeaders([scoped._options.defaultHeaders, worker.requestOptions?.headers]),
    });
    this.#logFields = { session_id: this.#sessionId, work_id: work.id };
    this.lease = new Lease(this.#client, work, worker.requestOptions);
  }

  async handle(): Promise<void> {
    await this.lease.holdDuring((stopSignal) => this.#serveSession(stopSignal), this.#options.signal);
  }

  async #serveSession(stopSignal: AbortSignal): Promise<void> {
    const { worker } = this.#options;
    const sessionId = this.#sessionId;
    if (sessionId === undefined) {
      this.#logger.info('skipping a work item that is not for a session', this.#logFields);
      return;
    }

    // Imported here to keep Node builtins out of the static imports of the SDK core.
    const toolset = await import('../../tools/agent-toolset/node');
    let cleanupSkills: () => Promise<void> = async () => {};
    let memory: SessionMemoryStores | undefined;
    let cleanEnd = false;
    try {
      const session = await this.#readSession(sessionId, stopSignal);
      if (session.status === 'terminated') {
        this.#logger.info('skipping the work item of a terminated session', this.#logFields);
        return;
      }

      const ctx: AgentToolContext = {
        workdir: worker.workdir,
        client: this.#client,
        session,
        ...(worker.maxFileBytes !== undefined ? { maxFileBytes: worker.maxFileBytes } : {}),
        ...(worker.toolTimeoutMs !== undefined ? { maxBashTimeoutMs: worker.toolTimeoutMs } : {}),
      };
      memory = this.#memoryStoresFor(session, toolset);
      if (memory) {
        await memory.download(session, stopSignal);
        const { path } = await import('../../internal/node');
        const workdir = path.resolve(worker.workdir) + path.sep;
        // The workdir already covers the ones inside it.
        ctx.allowedRoots = memory.roots.filter((root) => !root.startsWith(workdir));
        ctx.readOnlyRoots = memory.readOnlyRoots;
      }
      try {
        cleanupSkills = await toolset.setupSkills(ctx, stopSignal);
      } catch (e) {
        // In a bundle for browsers the toolset is a stub, and custom tools still run.
        this.#logger.warn('skill setup failed', { ...this.#logFields, error: String(e) });
      }
      if (stopSignal.aborted) return;

      await this.#runTools(sessionId, ctx, memory, toolset, stopSignal);
      cleanEnd = !stopSignal.aborted;
    } catch (e) {
      if (!stopSignal.aborted) throw e;
      this.#logger.info('work item interrupted', { ...this.#logFields, error: String(e) });
    } finally {
      await cleanupSkills();
      if (memory) await this.#saveAndRemoveMemory(memory, cleanEnd, toolset);
    }
  }

  async #readSession(sessionId: string, signal: AbortSignal): Promise<BetaManagedAgentsSession> {
    // A failed read would stop the item, so retry while the lease lasts.
    const read = (signal: AbortSignal) =>
      this.#client.beta.sessions.retrieve(sessionId, {}, { ...this.#options.worker.requestOptions, signal });
    for (let attempt = 0; ; attempt++) {
      try {
        return checkJSON(await withDeadline(WORK_REQUEST_TIMEOUT_MS, read, signal));
      } catch (e) {
        if (isFatal4xx(e) || signal.aborted) throw e;
      }

      const delayMs = backoff(attempt, READ_BACKOFF_START_MS, READ_BACKOFF_CAP_MS);
      await sleep(jitter(delayMs / 2, delayMs), signal);
    }
  }

  #memoryStoresFor(
    session: BetaManagedAgentsSession,
    toolset: AgentToolset,
  ): SessionMemoryStores | undefined {
    const { worker, work } = this.#options;
    if (worker.memorySyncIntervalMs === null) return undefined;
    if (!this.#hasSessionsToken) {
      if (!hasMemoryStore(session)) return undefined;
      throw new toolset.SessionMemoryError(
        `cannot mount the session's memories: the work item carried no sessions token ` +
          `(work_id=${work.id}, session_id=${this.#sessionId}); ` +
          'the memory endpoints reject the environment key, so the poller must issue a per-item ' +
          '`secret` carrying `sessions_token`, or set `memorySyncIntervalMs: null` to run without memory',
      );
    }
    return new toolset.SessionMemoryStores(this.#client, {
      workdir: worker.workdir,
      ...(worker.memorySyncIntervalMs !== undefined ? { syncIntervalMs: worker.memorySyncIntervalMs } : {}),
      syncDeletions: worker.memorySyncDeletions,
    });
  }

  async #runTools(
    sessionId: string,
    ctx: AgentToolContext,
    memory: SessionMemoryStores | undefined,
    { MEMORY_FLUSH_TIMEOUT_MS, betaAgentToolset20260401 }: AgentToolset,
    stopSignal: AbortSignal,
  ): Promise<void> {
    const { worker, maxConcurrentCalls } = this.#options;
    const saves = new BackgroundSaves(stopSignal);
    if (memory) {
      const inTurn = saves.inTurn.bind(saves);
      ctx._writeMemoryFile = (file, content, opts) => memory.writeFile(file, content, { ...opts, inTurn });
      ctx._saveMemoryFiles = (signal) => memory.saveChangedFiles({ signal, inTurn });
    }
    const tools = worker.tools ?? betaAgentToolset20260401;
    const runner = new SessionToolRunner(sessionId, {
      client: this.#client,
      tools: typeof tools === 'function' ? tools(ctx) : tools,
      ...(worker.maxIdleMs !== undefined ? { maxIdleMs: worker.maxIdleMs } : {}),
      ...(maxConcurrentCalls !== undefined ? { maxConcurrentCalls } : {}),
      ...(worker.toolTimeoutMs !== undefined ? { toolTimeoutMs: worker.toolTimeoutMs } : {}),
      ...(worker.requestOptions !== undefined ? { requestOptions: worker.requestOptions } : {}),
      signal: stopSignal,
    });
    const sync: Save = async (serving) => memory?.syncIfDue(serving);
    const flush: Save = (serving) =>
      withDeadline(MEMORY_FLUSH_TIMEOUT_MS, async (deadline) => {
        const stop = new AbortController();
        const unlink = [linkAbort(serving, stop), linkAbort(deadline, stop)];
        await memory?.flushWrites(stop.signal, deadline);
        for (const cleanup of unlink) cleanup();
      });
    runner._worker = {
      sendRetryWindowMs: () => this.lease.ttlMs,
      leaseLost: this.lease.lost,
      onIdle: () => saves.add(flush),
      // A stopped call can have moved memory files away and not put them back.
      onCallStopped: async () => memory?.restoreMissing(),
    };

    try {
      for await (const _ of runner) saves.add(sync);
    } finally {
      await saves.interrupt();
    }
  }

  async #saveAndRemoveMemory(
    memory: SessionMemoryStores,
    cleanEnd: boolean,
    { MEMORY_FLUSH_TIMEOUT_MS }: AgentToolset,
  ): Promise<void> {
    // Only after a clean end, because the final sync sends deletions without waiting to confirm them.
    if (cleanEnd) {
      await this.#saveWithinTimeout((signal) => memory.finish(signal), MEMORY_FLUSH_TIMEOUT_MS, {
        name: 'final memory sync',
        ifCutOff: 'the flush that follows still uploads changed files',
      });
    }
    // Also after the final sync, which may have failed.
    await this.#saveWithinTimeout((signal) => memory.flushWrites(signal), MEMORY_FLUSH_TIMEOUT_MS, {
      name: 'memory flush',
      ifCutOff: 'changed files it had not uploaded yet are not saved',
    });
    await memory.dispose();
  }

  async #saveWithinTimeout(
    save: Save,
    timeoutMs: number,
    { name, ifCutOff }: { name: string; ifCutOff: string },
  ): Promise<void> {
    await withDeadline(timeoutMs, async (signal) => {
      await save(signal);
      if (signal.aborted) {
        this.#logger.warn(`${name} cut off after ${timeoutMs}ms; ${ifCutOff}`, this.#logFields);
      }
    });
  }
}

type Save = (signal: AbortSignal) => Promise<void>;

/** Runs one save at a time. */
class BackgroundSaves {
  readonly #controller = new AbortController();
  readonly #waiting = new Set<Save>();
  #last = Promise.resolve();

  constructor(stopSignal: AbortSignal) {
    linkAbort(stopSignal, this.#controller);
  }

  add(save: Save): void {
    if (this.#waiting.has(save)) return;
    this.#waiting.add(save);
    this.#last = this.#last.then(async () => {
      this.#waiting.delete(save);
      if (!this.#controller.signal.aborted) await save(this.#controller.signal);
    });
  }

  /** Rejects without running `work` if `signal` aborts before the earlier saves are done. */
  inTurn(work: () => Promise<void>, signal: AbortSignal): Promise<void> {
    const earlier = this.#last;
    const done = settledOrAborted(earlier, signal).then(() => {
      signal.throwIfAborted();
      return work();
    });
    this.#last = earlier.then(() => done.catch(() => {}));
    return done;
  }

  async interrupt(): Promise<void> {
    this.#controller.abort();
    await this.#last;
  }
}

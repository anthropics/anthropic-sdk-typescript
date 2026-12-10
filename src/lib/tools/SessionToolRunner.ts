import type { Context } from '@opentelemetry/api';
import { AnthropicError, APIError } from '../../core/error';
import type { Anthropic } from '../../client';
import type {
  BetaManagedAgentsAgentCustomToolUseEvent,
  BetaManagedAgentsAgentToolUseEvent,
  BetaManagedAgentsSessionEvent,
  BetaManagedAgentsSessionEventType,
  BetaManagedAgentsSessionEventsPageCursor,
  BetaManagedAgentsSessionStatusIdleEvent,
  BetaManagedAgentsSessionThreadStatusIdleEvent,
  BetaManagedAgentsSessionThreadStatusTerminatedEvent,
  BetaManagedAgentsStreamSessionEvents,
  BetaManagedAgentsUserCustomToolResultEventParams,
  BetaManagedAgentsUserToolResultEventParams,
} from '../../resources/beta/sessions/events';
import type { BetaManagedAgentsSession } from '../../resources/beta/sessions/sessions';
import type { BetaToolResultContentBlockParam } from '../../resources/beta';
import { castToError } from '../../internal/errors';
import { loggerFor } from '../../internal/utils/log';
import { sleep } from '../../internal/utils/sleep';
import { backoff, isFatal4xx, jitter } from '../../internal/utils/backoff';
import { linkAbort, withDeadline } from '../../internal/utils/abort';
import { AsyncQueue } from '../../internal/utils/async-queue';
import { buildHeaders } from '../../internal/headers';
import { helperHeader } from '../../internal/stainless-helper-header';
import type { RequestOptions } from '../../internal/request-options';
import {
  runRunnableTool,
  toolName,
  type BetaRunnableTool,
  type RunnableToolOutcome,
} from './BetaRunnableTool';
import type { BetaToolRunnerRequestOptions } from './BetaToolRunner';
import { contextManager } from '../../internal/tracing';
import { checkJSON } from '../internal/check-json';
import { checkMaxConcurrentCalls } from '../internal/max-concurrent-calls';
import { withToolUseSpan } from '../internal/tracing';

/** Beta header for the managed-agents API. */
export const MANAGED_AGENTS_BETA = 'managed-agents-2026-04-01';

const STREAM_BACKOFF_START_MS = 500;
const STREAM_BACKOFF_CAP_MS = 10_000;
/** Longer than the timeout of the `bash` tool, so that `bash` reports its own timeout. */
const TOOL_TIMEOUT_MS = 325_000;
/** Extra margin above a tool's requested `timeout_ms` so the tool reports its own timeout first. */
const TOOL_TIMEOUT_MARGIN_MS = 30_000;
/** A tool that has not returned this long after its timeout is left running. */
const TOOL_RETURN_TIMEOUT_MS = 5_000;
/** Node's `setTimeout` caps delays at signed 32-bit int max; reserve `TOOL_RETURN_TIMEOUT_MS`. */
const MAX_RUNNER_TIMEOUT_MS = 2_147_483_647 - TOOL_RETURN_TIMEOUT_MS;

export function checkToolTimeoutMs(value: number | null | undefined): void {
  if (value !== undefined && value !== null && (!Number.isFinite(value) || value <= 0)) {
    throw new RangeError(`toolTimeoutMs must be a positive finite number or null (got ${value})`);
  }
}

function resolveToolTimeoutMs(configured: number | null | undefined, input: unknown): number | null {
  if (configured === null) return null;
  if (configured !== undefined) return Math.min(configured, MAX_RUNNER_TIMEOUT_MS);
  if (input && typeof input === 'object' && 'timeout_ms' in input) {
    const requested = (input as { timeout_ms?: unknown }).timeout_ms;
    if (typeof requested === 'number' && Number.isFinite(requested) && requested > 0) {
      return Math.min(Math.max(TOOL_TIMEOUT_MS, requested + TOOL_TIMEOUT_MARGIN_MS), MAX_RUNNER_TIMEOUT_MS);
    }
  }
  return TOOL_TIMEOUT_MS;
}
/** Keeps a stopping worker within the time that its item's token has left. */
const STOPPED_TOOL_TIMEOUT_MS = 150_000;
/** Each attempt gets twice as long as the one before, so that a large body can pass a slow link. */
const REQUEST_TIMEOUT_MS = 15_000;
const REQUEST_TIMEOUT_CAP_MS = 240_000;
const SEND_BACKOFF_START_MS = 1_000;
const SEND_BACKOFF_CAP_MS = 30_000;
/** How long, from its first attempt, a failing send may delay a runner that is stopping, without a worker. */
const SEND_RETRY_WINDOW_MS = 5 * 60_000;
/** How long a post may delay a runner that the application stopped. */
const DRAIN_TIMEOUT_MS = 30_000;
/** The events that `SessionView.apply` names, except `session.deleted`: a deleted session has no history to read. */
const HISTORY_EVENT_TYPES: BetaManagedAgentsSessionEventType[] = [
  'agent.tool_use',
  'agent.custom_tool_use',
  'agent.tool_result',
  'user.tool_result',
  'user.custom_tool_result',
  'user.tool_confirmation',
  'session.status_idle',
  'session.status_running',
  'session.status_rescheduled',
  'session.status_terminated',
  'session.thread_status_running',
  'session.thread_status_rescheduled',
  'session.thread_status_idle',
  'session.thread_status_terminated',
];

/** Block type accepted in a `user.tool_result` event's content — codegen'd, stays in sync with the API. */
type SessionContentBlock = NonNullable<BetaManagedAgentsUserToolResultEventParams['content']>[number];

/**
 * A tool-call event the runner dispatches against the local registry: either a
 * builtin `agent.tool_use` (answered with `user.tool_result`) or a custom
 * `agent.custom_tool_use` (answered with `user.custom_tool_result`). Server-side
 * `agent.mcp_tool_use` calls are intentionally excluded — the runner does not
 * run them.
 */
type DispatchedToolUseEvent = BetaManagedAgentsAgentToolUseEvent | BetaManagedAgentsAgentCustomToolUseEvent;

/**
 * The result-event params paired with a {@link DispatchedToolUseEvent}: a
 * `user.tool_result` answers an `agent.tool_use`, a `user.custom_tool_result`
 * answers an `agent.custom_tool_use`. The two pairs must be matched exactly.
 */
type DispatchedToolResultParams =
  | BetaManagedAgentsUserToolResultEventParams
  | BetaManagedAgentsUserCustomToolResultEventParams;

export interface SessionToolRunnerOptions {
  client: Anthropic;
  /**
   * Tools to expose to the session, in the same {@link BetaRunnableTool} shape
   * `client.beta.messages.toolRunner` accepts. Use
   * `betaAgentToolset20260401({ workdir })` from
   * `@anthropic-ai/sdk/tools/agent-toolset/node` for the standard
   * `agent_toolset_20260401` set; filter or extend the array to customise.
   */
  tools: Array<BetaRunnableTool>;
  /**
   * How many milliseconds to keep running after the session goes idle with any
   * `stop_reason.type` but `"requires_action"`, with no call left to run.
   * Defaults to {@link DEFAULT_MAX_IDLE_MS} (60s). `0` (or negative) disables it.
   */
  maxIdleMs?: number;
  /**
   * How many calls may run at once. The calls of one session thread run one at a
   * time, unless the session has async tools. Then only its calls of the same agent
   * toolset tool do, and `write` and `edit` count as one tool.
   * `null` sets no limit, and a value below 1 throws a `RangeError`.
   *
   * @default 1
   */
  maxConcurrentCalls?: number | null;
  /**
   * Maximum time (milliseconds) a single tool call may run before the runner
   * aborts it. Defaults to `325_000` ms, or `input.timeout_ms + 30_000` when
   * the call requests a larger `timeout_ms`. Passing a positive number sets an
   * explicit per-call ceiling; `null` disables the runner's per-call timeout.
   */
  toolTimeoutMs?: number | null;
  /** External abort signal. Aborting it has the effect of {@link SessionToolRunner.abort}. */
  signal?: AbortSignal;
  /**
   * Extra per-request options merged into every call this runner issues.
   * Mirrors what `client.beta.messages.toolRunner` accepts, such as custom
   * `headers` for a proxy. A `signal` here is ignored — pass
   * {@link SessionToolRunnerOptions.signal} to abort externally.
   */
  requestOptions?: BetaToolRunnerRequestOptions;
}

/** Default {@link SessionToolRunnerOptions.maxIdleMs}: 60 seconds. */
export const DEFAULT_MAX_IDLE_MS = 60_000;

/**
 * One tool call observed by {@link SessionToolRunner}. Consumers can read either the
 * embedded {@link DispatchedToolCall.event} / {@link DispatchedToolCall.result}
 * blocks or the flat top-level convenience fields.
 */
export interface DispatchedToolCall {
  /**
   * The `agent.tool_use` or `agent.custom_tool_use` event that triggered this
   * dispatch. Read `event.input` for the raw tool input and `event.name` for the
   * tool name; `event.type` distinguishes a builtin tool call from a custom one.
   */
  readonly event: DispatchedToolUseEvent;
  /**
   * The result event for this call: a `user.tool_result` for an `agent.tool_use`,
   * a `user.custom_tool_result` for an `agent.custom_tool_use`. Read
   * `result.content` for the tool's output blocks and `result.is_error` for the
   * error flag.
   *
   * If the API refused the tool's result, the runner posts a short error result
   * in its place. This is that error result when the API accepted it.
   *
   * `undefined` when the tool did not run: the runner does not own the tool name,
   * or the call was denied (see `confirmation`).
   */
  readonly result?: DispatchedToolResultParams;
  /**
   * Flat convenience for `event.id` — the id of the tool-use event this result
   * answers (echoed back as `tool_use_id` / `custom_tool_use_id` on the result).
   */
  readonly toolUseId: string;
  /** Flat convenience for `event.name` — the dispatched tool's name. */
  readonly name: string;
  /** Flat convenience for `result.is_error`, or `false` when there is no `result`. */
  readonly isError: boolean;
  /** Whether the API accepted `result`. `false` when there is no `result`. */
  readonly posted: boolean;
  /**
   * The decision on this call, if it needed one.
   *
   * `'allow'` — the call required user confirmation (the server evaluated
   * its permission to `ask`, e.g. under an `always_ask` policy) and the first
   * `user.tool_confirmation` for it approved it.
   * `'deny'` — the user denied it, or the server itself evaluated the
   * permission to `deny`; the tool was never executed and nothing was posted
   * (`result=undefined`, `posted=false`, `isError=false`).
   * `undefined` — the call needed no confirmation.
   */
  readonly confirmation: 'allow' | 'deny' | undefined;
}

/**
 * The sessions-side counterpart to `client.beta.messages.toolRunner`: an
 * async-iterable that attaches to a managed-agents session, executes the matching
 * tool from `tools` for each `agent.tool_use` or `agent.custom_tool_use` call the
 * session is waiting on, posts the matching result back (`user.tool_result` for the
 * former, `user.custom_tool_result` for the latter), and yields one
 * {@link DispatchedToolCall} per call. It reconnects to the event stream with capped
 * backoff. It does *not* touch the work-item lease — wrap it in an `EnvironmentWorker`
 * if you need heartbeating / force-stop.
 *
 * A call whose `evaluated_permission` is `"ask"` or unrecognized runs only once a
 * `user.tool_confirmation` allows it. A denied call, and a call whose name is not in
 * `tools`, is yielded with `posted=false` and not executed.
 *
 * Calls run one at a time by default. With a higher `maxConcurrentCalls`, calls of
 * different session threads, or of a session with async tools, run concurrently, so
 * every tool must be safe to call concurrently.
 *
 * The `signal` of a running tool is aborted when the session no longer accepts its
 * result, when the runner stops, and after 325 seconds.
 *
 * Iteration ends when the session terminates or is archived or deleted, when the
 * consumer `break`s out of the loop or aborts the runner, or when the session has been
 * idle for `maxIdleMs` after its turn, and each tool's `close()` hook is then called.
 * It throws the `APIError` when the API permanently refuses a read of the session.
 *
 * @example
 * ```ts
 * import { betaAgentToolset20260401 } from '@anthropic-ai/sdk/tools/agent-toolset/node';
 *
 * for await (const call of client.beta.sessions.events.toolRunner(work.data.id, {
 *   tools: [...betaAgentToolset20260401({ workdir }), myTool],
 * })) {
 *   console.log(`${call.name} -> ${call.isError ? 'error' : 'ok'}`);
 * }
 * ```
 */
export class SessionToolRunner implements AsyncIterable<DispatchedToolCall> {
  readonly client: Anthropic;
  readonly sessionId: string;
  readonly tools: ReadonlyArray<BetaRunnableTool>;
  readonly maxIdleMs: number;
  readonly toolTimeoutMs: number | null | undefined;

  #consumed = false;
  readonly #maxConcurrentCalls: number;
  readonly #controller = new AbortController();
  readonly #detachExternal: () => void;
  readonly #requestOptions: BetaToolRunnerRequestOptions | undefined;

  /** @internal */
  _worker?: {
    sendRetryWindowMs: () => number;
    leaseLost: AbortSignal;
    onIdle: () => void;
    onCallStopped: () => Promise<void>;
  };

  constructor(sessionId: string, opts: SessionToolRunnerOptions) {
    const { maxConcurrentCalls = 1, toolTimeoutMs } = opts;
    checkMaxConcurrentCalls(maxConcurrentCalls);
    checkToolTimeoutMs(toolTimeoutMs);
    this.client = opts.client;
    this.sessionId = sessionId;
    this.tools = opts.tools;
    this.maxIdleMs = opts.maxIdleMs ?? DEFAULT_MAX_IDLE_MS;
    this.toolTimeoutMs = toolTimeoutMs;
    this.#maxConcurrentCalls = maxConcurrentCalls ?? Infinity;
    this.#detachExternal = linkAbort(opts.signal, this.#controller);
    this.#requestOptions = opts.requestOptions;
  }

  /** Read-only view of this runner's abort signal. It is also aborted when iteration ends. */
  get signal(): AbortSignal {
    return this.#controller.signal;
  }

  /**
   * Stop the runner, and abort the `signal` of running tools. `for await` waits up to 150 seconds for them,
   * then exits cleanly.
   */
  abort(): void {
    this.#controller.abort();
  }

  async *[Symbol.asyncIterator](): AsyncIterator<DispatchedToolCall> {
    if (this.#consumed) {
      throw new AnthropicError('Cannot iterate over a consumed SessionToolRunner');
    }
    this.#consumed = true;

    // Unbounded, so that a slow consumer never delays a tool.
    const results = new AsyncQueue<DispatchedToolCall>();
    const run = new SessionRun({
      runner: this,
      maxConcurrentCalls: this.#maxConcurrentCalls,
      requestOptions: this.#requestOptions,
      results,
    });
    const finished = run.readUntilStop().finally(() => results.close());
    // A failure is thrown below, which the consumer can reach much later.
    finished.catch(() => {});

    try {
      for (let next = await results.next(); !next.done && !this.signal.aborted; next = await results.next()) {
        yield next.value;
      }
      if (run.refusal && !this.signal.aborted) throw run.refusal;
    } finally {
      this.#controller.abort();
      this.#detachExternal();
      await finished.finally(() => this.#closeTools());
    }
  }

  async #closeTools(): Promise<void> {
    for (const tool of this.tools) {
      try {
        await tool.close?.();
      } catch (e) {
        sessionLog(this)('warn', 'tool.close failed', { tool: toolName(tool), error: String(e) });
      }
    }
  }
}

interface SessionRunOptions {
  runner: SessionToolRunner;
  maxConcurrentCalls: number;
  requestOptions: BetaToolRunnerRequestOptions | undefined;
  results: AsyncQueue<DispatchedToolCall>;
}

class SessionRun {
  /** The error of a read that the API refused permanently. */
  refusal: unknown;

  readonly #options: SessionRunOptions;
  readonly #log: Log;
  readonly #tools: Map<string, BetaRunnableTool>;
  readonly #running: RunningCalls;
  readonly #countdown: IdleCountdown;
  readonly #threadSignals = new ThreadSignals();
  readonly #stopping = new AbortController();
  #view = new SessionView();
  #connected = false;
  #reconnectDelayMs = STREAM_BACKOFF_START_MS;
  /** The connections since the last one that read the whole history. */
  #readAttempts = 0;
  readonly #handled = new Set<string>();
  readonly #held = new Set<string>();
  /** The OpenTelemetry `Context` that was active where the loop started, the parent of each tool span. */
  readonly #otelContext: Context | undefined;

  constructor(options: SessionRunOptions) {
    const { runner } = options;
    this.#options = options;
    this.#log = sessionLog(runner);
    this.#tools = new Map(runner.tools.map((tool) => [toolName(tool), tool]));
    this.#running = new RunningCalls(options.maxConcurrentCalls, this.#stopping.signal, {
      concurrencyGroupOf: (call) => this.#view.concurrencyGroupOf(call),
      afterEach: () => this.#actOnView(),
      onCrash: () => this.#stopping.abort(),
    });
    this.#countdown = new IdleCountdown(runner.maxIdleMs);
    this.#otelContext = runner.client._tracer ? contextManager().active() : undefined;
  }

  async readUntilStop(): Promise<void> {
    this.#log('info', 'session tool runner starting');
    linkAbort(this.#options.runner.signal, this.#stopping);
    try {
      while (!this.#stopping.signal.aborted) {
        await this.#readConnection();
        await sleep(jitter(this.#reconnectDelayMs / 2, this.#reconnectDelayMs), this.#stopping.signal);
        this.#reconnectDelayMs = Math.min(this.#reconnectDelayMs * 2, STREAM_BACKOFF_CAP_MS);
      }
    } finally {
      this.#countdown.countFrom(undefined);
      await this.#running.waitForAll().finally(() => this.#threadSignals.abortIf(() => true));
    }
  }

  async #readConnection(): Promise<void> {
    const { client, sessionId } = this.#options.runner;
    const { sessions } = client.beta;
    const connection = new AbortController();
    const detach = linkAbort(this.#stopping.signal, connection);
    const options = this.#requestOptions(connection.signal);
    const timeoutMs = backoff(this.#readAttempts++, REQUEST_TIMEOUT_MS, REQUEST_TIMEOUT_CAP_MS);
    const inTime = <T>(read: Promise<T>): Promise<T> => {
      const timer = setTimeout(() => connection.abort(), timeoutMs);
      return read.finally(() => clearTimeout(timer));
    };
    try {
      // The stream opens first, so an event that is too new for the history arrives on the stream.
      const stream = await inTime(sessions.events.stream(sessionId, {}, options));
      const readsBegan = performance.now();
      // API ISSUE: archiving a session adds no event to its history, so only the status shows it.
      // The status comes first: a thread that was running then may have made a call by the time it is idle.
      const session = checkJSON(await inTime(sessions.retrieve(sessionId, {}, options)));
      const view = this.#view.withoutEvents(session);
      let page: BetaManagedAgentsSessionEventsPageCursor | undefined = await inTime(
        sessions.events.list(sessionId, { limit: 1000, types: HISTORY_EVENT_TYPES }, options),
      );
      while (page) {
        checkJSON(page['body']);
        for (const ev of page.data) view.apply(ev);
        page = page.hasNextPage() ? await inTime(page.getNextPage()) : undefined;
      }
      this.#readAttempts = 0;

      if (view.ended || session.status === 'terminated') return this.#stop('session terminated');
      // API ISSUE: the newest status event can be an idle while a subagent is still running.
      if (session.status !== 'idle') this.#countdown.recordActivity();

      this.#view = view;
      this.#connected = true;
      this.#countdown.abortAtEnd(connection);
      await this.#readStream(stream, readsBegan, session.status === 'idle');
    } catch (e) {
      if (isFatal4xx(e)) {
        this.#log('error', 'reading the session failed permanently', { error: String(e) });
        this.refusal = e;
        this.#stopping.abort();
      } else if (!this.#stopping.signal.aborted) {
        this.#log('warn', 'reading the session failed, reconnecting', {
          error: String(e),
          backoff_ms: this.#reconnectDelayMs,
        });
      }
    } finally {
      this.#connected = false;
      detach();
      connection.abort();
    }
  }

  async #readStream(
    stream: AsyncIterable<BetaManagedAgentsStreamSessionEvents>,
    readsBegan: number,
    idleWhenRead: boolean,
  ): Promise<void> {
    this.#actOnView();
    // Only reads that began after the countdown ended can confirm that the session is still idle.
    if (this.#countdown.endedBy(readsBegan)) {
      const fields = { max_idle_ms: this.#options.runner.maxIdleMs };
      return this.#stop('session idle after its turn ended; stopping', fields);
    }

    if (idleWhenRead) this.#reportIdle();
    for await (const ev of stream) {
      this.#reconnectDelayMs = STREAM_BACKOFF_START_MS;
      this.#view.apply(ev);
      if (this.#view.ended) return this.#stop('session terminated');
      this.#actOnView();
      if (ev.type === 'session.status_idle') this.#reportIdle();
    }
  }

  #reportIdle(): void {
    if (this.#running.size === 0) this.#options.runner._worker?.onIdle();
  }

  #stop(reason: string, fields?: Record<string, unknown>): void {
    this.#log('info', reason, fields);
    this.#stopping.abort();
  }

  #actOnView(): void {
    if (this.#stopping.signal.aborted) return;

    for (const { id, name } of this.#view.unconfirmedCalls()) {
      if (this.#held.has(id)) continue;
      this.#held.add(id);
      this.#log('info', 'tool call awaiting confirmation; holding', { tool: name, tool_use_id: id });
    }

    for (const { event, confirmation } of this.#view.allowedOrDeniedCalls()) {
      if (this.#handled.has(event.id)) continue;
      const tool = this.#tools.get(event.name);
      if (confirmation === 'deny' || !tool) {
        this.#log('info', 'not executing tool', { tool: event.name, tool_use_id: event.id, confirmation });
        this.#handled.add(event.id);
        this.#yield(event, confirmation, undefined);
      } else if (this.#connected && !this.#view.isBehindUnansweredCall(event, this.#tools)) {
        this.#running.tryStart(event, (signal) => this.#runCall(event, tool, confirmation, signal));
      }
    }

    this.#running.abortToolsIf((callId) => this.#view.isResolved(callId));
    this.#threadSignals.abortIf((thread) => this.#view.hasTerminated(thread) && !this.#running.has(thread));
    this.#countdown.countFrom(this.#running.size === 0 ? this.#view.idleSince : undefined);
  }

  async #runCall(
    call: DispatchedToolUseEvent,
    tool: BetaRunnableTool,
    confirmation: 'allow' | undefined,
    signal: AbortSignal,
  ): Promise<void> {
    // Lets the events read together with the call resolve or deny it, and a consumer's `break` stop the run.
    await sleep(0);
    if (this.#stopping.signal.aborted || signal.aborted) return;
    if (this.#handled.has(call.id) || !this.#view.isWaitingOn(call.id)) return;

    this.#handled.add(call.id);
    // An event of the primary thread names no thread.
    const conversationId =
      this.#options.requestOptions?.openTelemetry?.conversationId ??
      threadOf(call) ??
      this.#view.primaryThreadId;
    const result = await this.#execute(call, tool, conversationId, signal);
    if (this.#view.hasTerminated(threadOf(call))) {
      this.#log('info', 'thread terminated; not posting the result', { tool_use_id: call.id });
      this.#yield(call, confirmation, { result, posted: false });
    } else {
      this.#yield(call, confirmation, await this.#post(call, result, conversationId));
    }
    this.#countdown.recordActivity();
  }

  async #execute(
    call: DispatchedToolUseEvent,
    tool: BetaRunnableTool,
    conversationId: string | undefined,
    signal: AbortSignal,
  ): Promise<DispatchedToolResultParams> {
    const { runner } = this.#options;
    this.#log('info', 'executing tool', { tool: call.name, tool_use_id: call.id });
    const spanOptions = {
      signal,
      conversationId,
      sessionID: runner.sessionId,
      parentContext: this.#otelContext,
    };
    const { sent, isError } = await withToolUseSpan(runner.client, tool, call, spanOptions, async () => {
      const { content, sent, isError } = toSendable(call, await this.#callTool(tool, call, signal));
      // A span keeps a text block whole, so it gets a block that is sent as its JSON as the block itself.
      const recorded =
        !runner.client._tracer ?
          sent
        : sent.map((block, i) => {
            const original = typeof content === 'string' ? undefined : content[i];
            return original && original.type !== 'text' && block.type === 'text' ? original : block;
          });
      return { sent, content: recorded, isError };
    });
    return buildResultEvent(call, sent, isError);
  }

  async #callTool(
    tool: BetaRunnableTool,
    call: DispatchedToolUseEvent,
    signal: AbortSignal,
  ): Promise<RunnableToolOutcome> {
    const toolCtrl = new AbortController();
    const waiting = new AbortController();
    const unlink = [
      linkAbort(signal, toolCtrl),
      linkAbort(this.#stopping.signal, waiting, STOPPED_TOOL_TIMEOUT_MS),
    ];
    let timedOut = false;
    const effectiveTimeoutMs = resolveToolTimeoutMs(this.#options.runner.toolTimeoutMs, call.input);
    const timer =
      effectiveTimeoutMs === null ? undefined : (
        setTimeout(() => {
          timedOut = !signal.aborted;
          toolCtrl.abort();
        }, effectiveTimeoutMs)
      );
    const { sessionId, _worker: worker } = this.#options.runner;
    const thread = threadOf(call);
    try {
      const runContext = {
        toolUse: call,
        toolUseBlock: call,
        signal: toolCtrl.signal,
        _sessionThread: { key: `${sessionId}/${thread ?? ''}`, signal: this.#threadSignals.of(thread) },
      };
      const waitStop =
        effectiveTimeoutMs === null ?
          new Promise<undefined>((resolve) => {
            if (waiting.signal.aborted) {
              resolve(undefined);
            } else {
              waiting.signal.addEventListener('abort', () => resolve(undefined), { once: true });
            }
          })
        : sleep(effectiveTimeoutMs + TOOL_RETURN_TIMEOUT_MS, waiting.signal).then(() => undefined);
      const outcome = await Promise.race([runRunnableTool(tool, { ...call.input }, runContext), waitStop]);
      if (!timedOut && outcome && !(outcome.isError && toolCtrl.signal.aborted)) return outcome;
      await worker?.onCallStopped();
      if (timedOut) return { content: `tool '${call.name}' timed out`, isError: true };
      const content = `tool '${call.name}' was stopped, and may have already done some or all of its work`;
      return { content, isError: true };
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      waiting.abort();
      unlink.forEach((cleanup) => cleanup());
    }
  }

  #post(
    call: DispatchedToolUseEvent,
    result: DispatchedToolResultParams,
    conversationId: string | undefined,
  ): Promise<SentResult> {
    const { runner } = this.#options;
    const abandoned = new AbortController();
    const unlink = [
      linkAbort(runner.signal, abandoned, DRAIN_TIMEOUT_MS),
      linkAbort(runner._worker?.leaseLost, abandoned),
    ];
    const poster = new ResultPoster({
      call,
      send: (event, signal) => {
        const options = { ...this.#requestOptions(signal), openTelemetry: { conversationId } };
        return runner.client.beta.sessions.events.send(runner.sessionId, { events: [event] }, options);
      },
      retryWindowMs: () => runner._worker?.sendRetryWindowMs() ?? SEND_RETRY_WINDOW_MS,
      stopping: this.#stopping.signal,
      abandoned: abandoned.signal,
      log: this.#log,
    });
    return poster.post(result).finally(() => unlink.forEach((cleanup) => cleanup()));
  }

  #yield(
    event: DispatchedToolUseEvent,
    confirmation: 'allow' | 'deny' | undefined,
    sent: SentResult | undefined,
  ): void {
    this.#options.results.push({
      event,
      toolUseId: event.id,
      name: event.name,
      isError: sent?.result.is_error === true,
      posted: false,
      confirmation,
      ...sent,
    });
  }

  #requestOptions(signal: AbortSignal): RequestOptions {
    const { requestOptions } = this.#options;
    return {
      ...requestOptions,
      headers: buildHeaders([helperHeader('session-tool-runner'), requestOptions?.headers]),
      signal,
    };
  }
}

class SessionView {
  /** Only the primary thread exists at the history's first thread status event. */
  primaryThreadId: string | undefined;
  /**
   * When the idle that ended the turn, or a later idle or termination of a thread, was first read.
   * `undefined` unless the newest session status is an idle that ends the turn.
   */
  idleSince: number | undefined;
  ended = false;

  /** For each thread with a status, whether its newest one is a termination. */
  readonly #terminated = new Map<string | undefined, boolean>();
  readonly #seenBefore: ReadonlyMap<string, number>;
  /** When each event was first read, for this view or the ones before it. */
  readonly #seenAt = new Map<string, number>();
  readonly #calls = new Map<string, TrackedCall>();
  readonly #asyncTools: boolean;

  constructor(seenBefore: ReadonlyMap<string, number> = new Map(), asyncTools = false) {
    this.#seenBefore = seenBefore;
    this.#asyncTools = asyncTools;
  }

  withoutEvents(session: BetaManagedAgentsSession): SessionView {
    return new SessionView(this.#seenAt, session.async_tools?.type === 'enabled');
  }

  isWaitingOn(callId: string): boolean {
    return this.#calls.get(callId)?.isWaitedOn() === true;
  }

  /** Whether the session no longer accepts a result for a call that was read. */
  isResolved(callId: string): boolean {
    const call = this.#calls.get(callId);
    return !call || (!!call.threadStopReason && call.threadStopReason !== 'retries_exhausted');
  }

  /** Late input can make a terminated thread run again. */
  hasTerminated(thread: string | undefined): boolean {
    return this.#terminated.get(thread) ?? false;
  }

  concurrencyGroupOf(event: DispatchedToolUseEvent): string | undefined {
    const thread = threadOf(event);
    // A grader sends no status events, and never has async tools.
    if (!this.#asyncTools || !this.#sendsStatus(thread)) return thread;
    if (event.type === 'agent.custom_tool_use') return event.id;
    // API ISSUE: calls that share a shell or change one file can be open together, and no event orders them.
    return `${thread ?? ''}/${event.name === 'edit' ? 'write' : event.name}`;
  }

  isBehindUnansweredCall(event: DispatchedToolUseEvent, tools: ReadonlyMap<string, unknown>): boolean {
    const thread = threadOf(event);
    // A thread that sends no status events never shows that the earlier call stopped waiting.
    if (this.#asyncTools || !this.#sendsStatus(thread)) return false;
    const call = this.#calls.get(event.id)!;
    for (const earlier of this.#calls.values()) {
      if (earlier === call) break;
      // The earlier call may never get a result, so an idle that lists only the later one ends the wait.
      if (earlier.isUnanswered(thread, tools) && earlier.listedAt >= call.listedAt) return true;
    }
    return false;
  }

  /** Oldest first. */
  *allowedOrDeniedCalls(): Generator<{
    event: DispatchedToolUseEvent;
    confirmation: 'allow' | 'deny' | undefined;
  }> {
    for (const call of this.#calls.values()) {
      const { event, confirmation } = call;
      if (!event || this.hasTerminated(threadOf(event))) continue;
      if (call.isDenied()) {
        yield { event, confirmation: 'deny' };
      } else if (call.isWaitedOn() && !call.isUnconfirmed()) {
        yield { event, confirmation };
      }
    }
  }

  *unconfirmedCalls(): Generator<DispatchedToolUseEvent> {
    for (const call of this.#calls.values()) {
      if (call.event && call.isWaitedOn() && call.isUnconfirmed()) yield call.event;
    }
  }

  apply(ev: BetaManagedAgentsSessionEvent | BetaManagedAgentsStreamSessionEvents): void {
    if (ev.type === 'event_start' || ev.type === 'event_delta' || this.#seenAt.has(ev.id)) return;
    const seenAt = this.#seenBefore.get(ev.id) ?? performance.now();
    this.#seenAt.set(ev.id, seenAt);

    switch (ev.type) {
      case 'agent.tool_use':
      case 'agent.custom_tool_use':
        return this.#applyCall(ev);
      case 'user.tool_result':
      case 'agent.tool_result':
        return this.#applyResult(ev.tool_use_id);
      case 'user.custom_tool_result':
        return this.#applyResult(ev.custom_tool_use_id);
      case 'user.tool_confirmation':
        for (const call of this.#callsAmong([ev.tool_use_id])) {
          call.confirmation ??= ev.result === 'allow' ? 'allow' : 'deny';
        }
        return;
      case 'session.status_terminated':
      case 'session.deleted':
        this.ended = true;
        return;
      case 'session.status_idle':
        return this.#applySessionIdle(ev, seenAt);
      case 'session.thread_status_running':
      case 'session.thread_status_rescheduled':
        return this.#applyThreadStatus(ev.session_thread_id, false);
      case 'session.thread_status_idle':
      case 'session.thread_status_terminated':
        this.#applyThreadStatus(ev.session_thread_id, ev.type === 'session.thread_status_terminated');
        return this.#applyThreadIdleOrTerminated(ev, seenAt);
      default:
        if (ev.type.startsWith('session.status_')) this.idleSince = undefined;
    }
  }

  #applyCall(ev: DispatchedToolUseEvent): void {
    const call = this.#calls.get(ev.id) ?? new TrackedCall();
    // Moved to the end, so that the calls stay in the order of their events.
    this.#calls.delete(ev.id);
    this.#calls.set(ev.id, call);
    call.event = ev;
    // With no permission, a call runs only once an idle lists it: the server never lists one it refused.
    if (threadOf(ev) || ev.evaluated_permission) call.sessionWaits = true;
  }

  #applyResult(callId: string): void {
    // A denied call is kept, because it is yielded even when its result is read together with the denial.
    if (!this.#calls.get(callId)?.isDenied()) this.#calls.delete(callId);
  }

  #applySessionIdle(ev: BetaManagedAgentsSessionStatusIdleEvent, seenAt: number): void {
    if (ev.stop_reason.type === 'requires_action') {
      this.idleSince = undefined;
      this.#applyListed(ev.stop_reason.event_ids);
      return;
    }

    this.idleSince = seenAt;
    // After `retries_exhausted` the session still accepts the results of the calls it was waiting on.
    for (const call of this.#calls.values()) {
      call.sessionWaits = ev.stop_reason.type === 'retries_exhausted' && call.sessionWaits === true;
    }
  }

  #sendsStatus(thread: string | undefined): boolean {
    return !thread || this.#terminated.has(thread);
  }

  #applyThreadStatus(thread: string, terminated: boolean): void {
    this.primaryThreadId ??= thread;
    this.#terminated.set(thread, terminated);
  }

  #applyThreadIdleOrTerminated(
    ev: BetaManagedAgentsSessionThreadStatusIdleEvent | BetaManagedAgentsSessionThreadStatusTerminatedEvent,
    seenAt: number,
  ): void {
    // This can make the primary thread run again, so the countdown starts over.
    if (this.idleSince !== undefined) this.idleSince = Math.max(this.idleSince, seenAt);

    // A subagent's results can stay on its own thread, so its idle is the sign, even over a later session idle.
    const stopReason = ev.type === 'session.thread_status_idle' ? ev.stop_reason.type : ev.type;
    for (const call of this.#calls.values()) {
      if (call.event?.session_thread_id === ev.session_thread_id) call.threadStopReason = stopReason;
    }
    if (ev.type === 'session.thread_status_idle' && ev.stop_reason.type === 'requires_action') {
      for (const call of this.#applyListed(ev.stop_reason.event_ids)) call.threadStopReason = undefined;
    }
  }

  #applyListed(ids: string[]): TrackedCall[] {
    const calls = [...this.#callsAmong(ids)];
    for (const call of calls) {
      call.sessionWaits = true;
      call.listedAt = this.#seenAt.size;
    }
    return calls;
  }

  /** A new ID can be that of a later call. */
  *#callsAmong(ids: string[]): Generator<TrackedCall> {
    for (const id of ids) {
      let call = this.#calls.get(id);
      if (!call && !this.#seenAt.has(id)) this.#calls.set(id, (call = new TrackedCall()));
      if (call) yield call;
    }
  }
}

class TrackedCall {
  /** The stream can deliver the events that refer to a call before the call. */
  event: DispatchedToolUseEvent | undefined;
  /**
   * Whether the call was made or listed by an idle since the session last ended a turn.
   * `undefined` until that shows.
   */
  sessionWaits: boolean | undefined;
  /** How many events were read when an idle last listed the call. */
  listedAt = 0;
  /**
   * `undefined` unless the call is a subagent's, and the latest idle or termination of its thread does not
   * list it.
   */
  threadStopReason: string | undefined;
  /** The result of the first confirmation. An unknown result counts as `deny`. */
  confirmation: 'allow' | 'deny' | undefined;

  isWaitedOn(): boolean {
    return this.sessionWaits === true && !this.threadStopReason;
  }

  isDenied(): boolean {
    return !!this.event && (this.event.evaluated_permission === 'deny' || this.confirmation === 'deny');
  }

  isUnconfirmed(): boolean {
    const permission = this.event?.evaluated_permission ?? 'allow';
    return !this.confirmation && permission !== 'allow' && permission !== 'deny';
  }

  /** The session can hold back the result of any other call until the later calls have theirs. */
  isUnanswered(thread: string | undefined, tools: ReadonlyMap<string, unknown>): boolean {
    if (!this.event || threadOf(this.event) !== thread || !tools.has(this.event.name)) return false;
    return (
      !this.isDenied() && (this.sessionWaits === undefined || (this.isWaitedOn() && this.isUnconfirmed()))
    );
  }
}

/** `undefined` for the primary thread, whose events have no thread ID. */
function threadOf(call: DispatchedToolUseEvent): string | undefined {
  return call.session_thread_id || undefined;
}

interface RunningCallsHooks {
  concurrencyGroupOf: (call: DispatchedToolUseEvent) => string | undefined;
  afterEach: () => void;
  onCrash: () => void;
}

/** At most one running call for each concurrency group. */
class RunningCalls {
  readonly #limit: number;
  readonly #hooks: RunningCallsHooks;
  readonly #calls = new Map<
    DispatchedToolUseEvent,
    { controller: AbortController; finished: Promise<void> }
  >();

  constructor(limit: number, abortAll: AbortSignal, hooks: RunningCallsHooks) {
    this.#limit = limit;
    this.#hooks = hooks;
    abortAll.addEventListener('abort', () => this.abortToolsIf(() => true), { once: true });
  }

  get size(): number {
    return this.#calls.size;
  }

  has(thread: string | undefined): boolean {
    return [...this.#calls.keys()].some((call) => threadOf(call) === thread);
  }

  tryStart(call: DispatchedToolUseEvent, run: (signal: AbortSignal) => Promise<void>): void {
    if (this.size >= this.#limit) return;
    const { concurrencyGroupOf } = this.#hooks;
    if ([...this.#calls.keys()].some((running) => concurrencyGroupOf(running) === concurrencyGroupOf(call)))
      return;
    const controller = new AbortController();
    const finished = run(controller.signal).then(() => {
      this.#calls.delete(call);
      this.#hooks.afterEach();
    });
    finished.catch(this.#hooks.onCrash);
    this.#calls.set(call, { controller, finished });
  }

  abortToolsIf(condition: (callId: string) => boolean): void {
    for (const [call, { controller }] of this.#calls) {
      if (condition(call.id)) controller.abort();
    }
  }

  /** Rejects with the error of a call that crashed, once no call is running. */
  async waitForAll(): Promise<void> {
    const running = [...this.#calls.values()].map(({ finished }) => finished);
    await Promise.allSettled(running);
    await Promise.all(running);
  }
}

class ThreadSignals {
  readonly #byThread = new Map<string | undefined, AbortController>();

  of(thread: string | undefined): AbortSignal {
    let controller = this.#byThread.get(thread);
    if (!controller) this.#byThread.set(thread, (controller = new AbortController()));
    return controller.signal;
  }

  abortIf(condition: (thread: string | undefined) => boolean): void {
    for (const [thread, controller] of this.#byThread) {
      if (!condition(thread)) continue;
      controller.abort();
      this.#byThread.delete(thread);
    }
  }
}

class IdleCountdown {
  readonly #maxIdleMs: number;
  #activeAt = performance.now();
  #endsAt = Infinity;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #connection: AbortController | undefined;

  constructor(maxIdleMs: number) {
    this.#maxIdleMs = maxIdleMs > 0 ? maxIdleMs : Infinity;
  }

  abortAtEnd(connection: AbortController): void {
    this.#connection = connection;
  }

  recordActivity(): void {
    this.#activeAt = performance.now();
  }

  countFrom(idleSince: number | undefined): void {
    clearTimeout(this.#timer);
    this.#endsAt = Math.max(idleSince ?? Infinity, this.#activeAt) + this.#maxIdleMs;
    if (this.#endsAt === Infinity) return;
    this.#timer = setTimeout(() => this.#connection?.abort(), Math.max(0, this.#endsAt - performance.now()));
  }

  endedBy(time: number): boolean {
    return this.#endsAt <= time;
  }
}

interface SentResult {
  result: DispatchedToolResultParams;
  posted: boolean;
}

interface ResultPosterOptions {
  call: DispatchedToolUseEvent;
  send: (result: DispatchedToolResultParams, signal: AbortSignal) => PromiseLike<unknown>;
  retryWindowMs: () => number;
  stopping: AbortSignal;
  abandoned: AbortSignal;
  log: Log;
}

/** All its sends share one backoff and one retry window. */
class ResultPoster {
  readonly #options: ResultPosterOptions;
  readonly #beganAt = performance.now();
  #attempts = 0;

  constructor(options: ResultPosterOptions) {
    this.#options = options;
  }

  async post(result: DispatchedToolResultParams): Promise<SentResult> {
    const { call, log } = this.#options;
    const failure = await this.#send(result);
    if (!failure) return { result, posted: true };

    // The call stays open after a refusal, so it needs a result.
    if (failure instanceof APIError && (failure.status === 400 || failure.status === 413)) {
      const text = `The API refused the result of tool '${call.name}': ${failure.message}`;
      const errorResult = buildResultEvent(call, [{ type: 'text', text }], true);
      if (!(await this.#send(errorResult))) return { result: errorResult, posted: true };
    }

    log('error', 'failed to send tool result', { tool_use_id: call.id });
    return { result, posted: false };
  }

  async #send(result: DispatchedToolResultParams): Promise<Error | undefined> {
    const { call, send, abandoned, log } = this.#options;
    while (true) {
      const attempt = this.#attempts++;
      try {
        // The `timeout` request option would start again with each retry of the client.
        const timeoutMs = backoff(attempt, REQUEST_TIMEOUT_MS, REQUEST_TIMEOUT_CAP_MS);
        checkJSON(await withDeadline(timeoutMs, (signal) => send(result, signal), abandoned));
        return undefined;
      } catch (e) {
        log('warn', 'tool result send failed', { tool_use_id: call.id, error: String(e) });
        if (isFatal4xx(e) || !(await this.#waitToRetry(attempt))) return castToError(e);
      }
    }
  }

  async #waitToRetry(attempt: number): Promise<boolean> {
    const { retryWindowMs, stopping, abandoned } = this.#options;
    const backoffMs = backoff(attempt, SEND_BACKOFF_START_MS, SEND_BACKOFF_CAP_MS);
    const delayMs = jitter(backoffMs / 2, backoffMs);
    const retryAt = performance.now() + delayMs;
    await sleep(delayMs, stopping);
    if (!stopping.aborted) return true;

    // Only a stopping run stops retrying, after a last attempt at the end of the window.
    const windowEnd = this.#beganAt + retryWindowMs();
    if (performance.now() >= windowEnd) return false;
    await sleep(Math.max(0, Math.min(retryAt, windowEnd) - performance.now()), abandoned);
    return !abandoned.aborted;
  }
}

/**
 * Build the result event that answers `ev`: a `user.tool_result` for a builtin
 * `agent.tool_use`, a `user.custom_tool_result` for a custom
 * `agent.custom_tool_use`. The two `(use, result)` pairs are distinct API event
 * types and must be matched exactly — a `user.tool_result` does not answer a
 * custom tool call.
 */
function buildResultEvent(
  ev: DispatchedToolUseEvent,
  content: SessionContentBlock[],
  isError: boolean,
): DispatchedToolResultParams {
  if (ev.type === 'agent.custom_tool_use') {
    return { type: 'user.custom_tool_result', custom_tool_use_id: ev.id, is_error: isError, content };
  }
  return { type: 'user.tool_result', tool_use_id: ev.id, is_error: isError, content };
}

function toSendable(
  call: DispatchedToolUseEvent,
  outcome: RunnableToolOutcome,
): RunnableToolOutcome & { sent: SessionContentBlock[] } {
  // A tool written in JavaScript can return anything, whatever the type says.
  const content = outcome.content ?? '';
  try {
    const sent = toSessionContent(content);
    JSON.stringify(sent); // Content that JSON cannot encode would fail every attempt to post it.
    return { ...outcome, content, sent };
  } catch {
    const text = `tool '${call.name}' returned neither a string nor content blocks`;
    return { content: text, isError: true, sent: toSessionContent(text) };
  }
}

// A Messages tool result has more block types than a Sessions one.
function toSessionContent(content: string | Array<BetaToolResultContentBlockParam>): SessionContentBlock[] {
  if (typeof content === 'string') return [{ type: 'text', text: content || '(no output)' }];
  const out = content.map((b): SessionContentBlock => {
    if (b.type === 'text') return { type: 'text', text: b.text || '(no output)' };
    if (b.type === 'image' || b.type === 'document') return b as SessionContentBlock;
    if (b.type === 'search_result') {
      // `citations` is required here and optional in Messages.
      return {
        type: 'search_result',
        source: b.source,
        title: b.title,
        content: b.content.map((c) => ({ type: 'text', text: c.text })),
        citations: { enabled: b.citations?.enabled ?? false },
      };
    }
    return { type: 'text', text: JSON.stringify(b) };
  });
  return out.length > 0 ? out : [{ type: 'text', text: '(no output)' }];
}

type Log = (level: 'info' | 'warn' | 'error', message: string, fields?: Record<string, unknown>) => void;

function sessionLog({ client, sessionId }: SessionToolRunner): Log {
  const logger = loggerFor(client);
  return (level, message, fields) =>
    logger[level](message, { component: 'session-tool-runner', session_id: sessionId, ...fields });
}

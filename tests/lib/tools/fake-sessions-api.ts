/**
 * A fake Sessions API for one session, and `run`, which applies a schedule of server actions against a runner.
 *
 * The fake writes only event sequences and responses that the API can produce. A schedule is a list of steps
 * `[ms, action, ...args]`, where `action` names a method of `FakeSession`. Steps at time 0 happen before the
 * runner attaches. The runner talks to the fake through a real client, on a virtual clock.
 */
import { once } from 'node:events';
import { test, vi } from 'vitest';
import Anthropic, { APIError, type ClientOptions } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import type {
  DispatchedToolCall,
  SessionToolRunnerOptions,
} from '@anthropic-ai/sdk/lib/tools/SessionToolRunner';
import { ToolError } from '@anthropic-ai/sdk/lib/tools/ToolError';
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages';

export const PRIMARY = 'sthr_primary';
export const CHILD = 'sthr_child';
/** A thread whose calls reach the session's log while its status events never do. */
export const GRADER = 'sthr_grader';
export type ThreadId = typeof PRIMARY | typeof CHILD | typeof GRADER;

export const MIN_LATENCY = 1;
export const MAX_BODY = 20_000;
export const IMAGE = {
  type: 'image',
  source: { type: 'base64', media_type: 'image/png', data: 'QUJD' },
} as const;
export const OWNED = ['bash', 'lookup', 'read', 'write', 'edit'];

const STREAM_INACTIVITY_LIMIT = 600_000;
const CONFIRMATION = 'user.tool_confirmation';
const PROCESSED_AT = '2026-01-01T00:00:00Z';

export const MCP = { type: 'agent.mcp_tool_use', mcp_server_name: 'server' };

export type Event = Record<string, any>;
export type Status = number | 'reset' | 'hang' | 'html';
type Kind = 'stream' | 'get' | 'list' | 'send';

export interface Call {
  id: string;
  name: string;
  thread: ThreadId;
  custom: boolean;
  /** The event of a custom call does not show it. */
  permission: string;
  /** The server runs the call, so no client may post its result. */
  byServer: boolean;
  ms: number;
  abortable: boolean;
  /** The API refuses `error_image`, and `huge` is too large. */
  output: 'ok' | 'throw' | 'error_image' | 'huge';
  extra?: Event;
}

export function call(id: string, fields: Partial<Call> = {}): Call {
  const defaults = {
    name: 'bash',
    thread: PRIMARY,
    custom: false,
    permission: 'allow',
    byServer: false,
  } as const;
  return { id, ...defaults, ms: 0, abortable: false, output: 'ok', ...fields };
}

export interface CallState {
  call: Call;
  shownPermission: string | undefined;
  /** A result sent now is dropped. */
  resolved: boolean;
  confirmed: boolean;
  confirmations: Event[];
  results: Set<string>;
  listedBy: Set<string>;
  /** The status events that show that the session or the call's thread no longer waits on it. */
  waitEndedBy: Set<string>;
}

interface Thread {
  status:
    | 'new'
    | 'running'
    | 'rescheduled'
    | 'requires_action'
    | 'retries_exhausted'
    | 'turn_ended'
    | 'terminated';
  /** The calls of the latest model response that the thread has not finished with. */
  batch: string[];
  stopReason: string;
}

export interface Post {
  at: number;
  events: Event[];
  status: Status;
}

/** Times are milliseconds since the runner attached. */
export class Trace {
  steps: Array<[number, ...Action]> = [];
  starts: Array<[number, string]> = [];
  aborts: Array<[number, string]> = [];
  returned: string[] = [];
  requests: Array<{ at: number; kind: Kind; status: Status; url: URL; headers: Headers }> = [];
  posts: Post[] = [];
  yields: Array<[number, DispatchedToolCall]> = [];
  closes: number[] = [];
  ended: number | undefined;
  aborted: number | undefined;
  exited = Infinity;
  error: APIError | undefined;

  get started() {
    return this.starts.map(([, id]) => id);
  }

  get startedAt() {
    return this.starts.map(([at, id]) => `${id}@${roughly(at)! / 1_000}`);
  }

  get abortedAt() {
    return this.aborts.map(([at, id]) => `${id}@${roughly(at)! / 1_000}`);
  }

  get calls() {
    return this.yields.map(([, call]) => call);
  }

  get yielded() {
    return this.calls.map((call) => call.toolUseId);
  }

  get yieldedAt() {
    return this.yields.map(([at, call]) => `${call.toolUseId}@${roughly(at)! / 1_000}`);
  }

  get kinds() {
    return this.requests.map((request) => request.kind);
  }

  times(kind: Kind) {
    return this.requests.filter((request) => request.kind === kind).map((request) => request.at);
  }

  timesRoughly(kind: Kind) {
    return this.times(kind).map(roughly);
  }

  statuses(kind: Kind) {
    return this.requests.filter((request) => request.kind === kind).map((request) => request.status);
  }

  postsOf(id: string) {
    return this.posts.filter((post) => target(post.events[0]!) === id);
  }

  textsSent(id: string): string[] {
    return this.postsOf(id).map((post) => post.events[0]!['content'][0].text);
  }

  headers(name: string) {
    return this.requests.map((request) => request.headers.get(name));
  }
}

export function roughly(ms: number | undefined): number | undefined {
  return ms && Math.round(ms / 50) * 50;
}

export class Disabled extends Error {}

function require(condition: unknown): asserts condition {
  if (!condition) throw new Disabled();
}
export { require as requireEnabled };

type StreamEnd = 'eof' | 'error' | 'reset';
export type CustomResultType = 'user.custom_tool_result' | 'agent.tool_result';

export class Connection {
  delivered = new Set<string>();
  sessionStatus = '';
  retrievedAt = Infinity;
  listedAt = Infinity;
  closedAt = Infinity;
  listed: Event[] = [];
  /** The events that `types` left out of the history. */
  filteredOut = new Set<string>();
  pagedAt = new Map<string, number>();
  inOrder = true;
  streamed = false;
  ended = false;
  queue: Array<Event | StreamEnd> = [];
  #pushed = new AbortController();

  constructor(readonly session: FakeSession) {}

  push(...items: Array<Event | StreamEnd>): void {
    this.queue.push(...items);
    if (items.length) this.#pushed.abort();
  }

  body(signal: AbortSignal): ReadableStream<Uint8Array> {
    const chunks = this.#chunks();
    return new ReadableStream(
      {
        start: (controller) => {
          signal.addEventListener('abort', () => {
            this.close();
            controller.error(signal.reason);
          });
        },
        pull: async (controller) => {
          const next = await chunks.next();
          if (signal.aborted) return;
          if (next.done) controller.close();
          else controller.enqueue(new TextEncoder().encode(next.value));
        },
        cancel: () => this.close(),
      },
      { highWaterMark: 0 },
    );
  }

  async *#chunks(): AsyncGenerator<string> {
    const { session } = this;
    let chunk = '';
    let received = session.inOneChunk && this.queue.length > 0;
    while (true) {
      if (this.queue.length === 0) {
        this.#pushed = new AbortController();
        await sleep(STREAM_INACTIVITY_LIMIT, this.#pushed.signal);
      }
      if (!received) await sleep(MIN_LATENCY);
      if (this.closedAt < Infinity) return;

      const item = this.queue.shift() ?? 'eof';
      if (typeof item === 'string') {
        this.ended = true;
        this.close();
        if (item === 'reset') throw new TypeError('terminated');
        if (item === 'error')
          yield sse('error', { type: 'error', error: { type: 'api_error', message: 'failed' } });
        return;
      }

      this.streamed = true;
      this.delivered.add(item['id']);
      // The history can have shown a later status than this one, which it left out.
      if (this.filteredOut.has(item['id']) && item['type'].startsWith('session.status_'))
        this.inOrder = false;
      if (!session.firstSeen.has(item['id'])) session.firstSeen.set(item['id'], session.now());
      if (!session.usableSince.has(item['id'])) session.usableSince.set(item['id'], session.now());
      session.recordMustStop(['session.status_terminated', 'session.deleted'].includes(item['type']));
      chunk += sse(item['type'], item);
      if (!(session.inOneChunk && typeof this.queue[0] === 'object')) {
        yield chunk;
        chunk = '';
        received = false;
      }
    }
  }

  close(): void {
    const { session } = this;
    if (!session.streams.delete(this)) return;
    session.onClose(this);
    this.closedAt = session.now();
    session.trace.closes.push(this.closedAt);
    this.#pushed.abort();
  }
}

export interface FakeSessionOptions {
  latency?: number;
  pageSize?: number;
  /**
   * Whether the events of custom calls show a permission.
   *
   * @default true
   */
  customPermissions?: boolean;
  /** The history can leave pending input out. */
  listsPending?: boolean;
  /** A thread idles only for a confirmation or a custom call, and the server's results come after the clients'. */
  selfHosted?: boolean;
  /**
   * The `async_tools.type` of the session. With `enabled`, a thread other than the grader makes calls and takes
   * input while other calls are open, and idles only once the server has nothing left to do.
   */
  asyncTools?: string | undefined;
}

export class FakeSession {
  latency: number;
  pageSize: number;
  customPermissions: boolean;
  listsPending: boolean;
  selfHosted: boolean;
  asyncTools: string | undefined;
  trace = new Trace();
  log: Event[] = [];
  pending: Event[] = [];
  calls = new Map<string, CallState>();
  threads: Record<ThreadId, Thread> = { [PRIMARY]: newThread(), [CHILD]: newThread(), [GRADER]: newThread() };
  state: 'live' | 'terminated' | 'deleted' = 'live';
  inOneChunk = false;
  streams = new Set<Connection>();
  /** The latest connection whose history was read to the end. */
  view: Connection | undefined;
  firstSeen = new Map<string, number>();
  /**
   * When the runner could first act on each event. It acts on a history once it has read all of it, and never on
   * one that shows that the session ended.
   */
  usableSince = new Map<string, number>();
  /** When the history was last read to the end after the session was retrieved with a status other than idle. */
  activeAt = 0;
  /** When the runner was told that the session ended, or a read of it was refused permanently. */
  mustStopAt = Infinity;
  misuses: string[] = [];
  retrievedFields: Event = {};
  connectionOf = new WeakMap<Response, Connection>();
  onClose: (stream: Connection) => void = () => {};

  #newest: Connection | undefined;
  #start = performance.now();
  #ids = 0;
  #appends: Event[][] = [];
  #sessionStatus: string | undefined;
  #retrievedStatus: string | undefined;
  #lose = 0;
  #delayed: Event[] | undefined;
  #faults: Partial<Record<Kind, Array<{ status: Status | null; committed: boolean }>>> = {};

  constructor(options: FakeSessionOptions = {}) {
    this.latency = options.latency ?? 0;
    this.pageSize = options.pageSize ?? 1000;
    this.customPermissions = options.customPermissions ?? true;
    this.listsPending = options.listsPending ?? true;
    this.selfHosted = options.selfHosted ?? false;
    this.asyncTools = options.asyncTools;
  }

  isAsync(thread: ThreadId): boolean {
    return this.asyncTools === 'enabled' && thread !== GRADER;
  }

  now(): number {
    return performance.now() - this.#start;
  }

  recordMustStop(mustStop: boolean): void {
    if (mustStop) this.mustStopAt = Math.min(this.mustStopAt, this.now());
  }

  stateOf(id: string): CallState {
    return this.calls.get(id)!;
  }

  startTurn(thread: ThreadId = PRIMARY): void {
    const t = this.threads[thread];
    const primary = this.threads[PRIMARY];
    require(['new', 'turn_ended', 'retries_exhausted'].includes(t.status) && !t.batch.length);
    require(this.#canAct(thread));
    require(thread === PRIMARY || primary.status === 'running');
    require(thread === PRIMARY || !primary.batch.length || this.isAsync(thread));
    if (thread === CHILD && t.status === 'new') {
      this.#append(this.#event('session.thread_created', { session_thread_id: thread, agent_name: 'child' }));
    }
    this.#setStatus(thread, 'running');
    if (thread === PRIMARY) {
      this.sendMessage();
      this.#moveToLog(...this.pending.filter((row) => row['type'] === 'user.message'));
    }
  }

  emitCalls(...calls: Call[]): void {
    const { thread } = calls[0]!;
    const t = this.threads[thread];
    require(t.status === 'running' && (!t.batch.length || this.isAsync(thread)) && this.#canAct(thread));
    require(thread !== GRADER || !calls.some((call) => call.custom));
    const events: Event[] = [];
    for (const call of calls) {
      const shownPermission = this.customPermissions || !call.custom ? call.permission : undefined;
      this.calls.set(call.id, newCallState(call, shownPermission));
      t.batch.push(call.id);
      const event = {
        ...this.#event(call.custom ? 'agent.custom_tool_use' : 'agent.tool_use', {
          name: call.name,
          input: { id: call.id },
        }),
        ...call.extra,
        id: call.id,
        ...(shownPermission && { evaluated_permission: shownPermission }),
        ...(thread !== PRIMARY && { session_thread_id: thread }),
      };
      if (thread === PRIMARY || this.#blockedOn(thread).includes(call.id)) events.push(event);
    }
    this.#append(...events);
  }

  /** `otherIds` are IDs of no tool call. */
  requireAction(thread: ThreadId = PRIMARY, ...otherIds: string[]): void {
    require(['running', 'rescheduled', 'retries_exhausted'].includes(this.threads[thread].status));
    require(this.#idlesOnCalls(thread) && this.#canAct(thread));
    require(!this.isAsync(thread) || this.#blockedOn(thread).length === this.threads[thread].batch.length);
    this.#setStatus(thread, 'requires_action', { otherIds });
  }

  /** The thread runs again, even though it may still need results from clients. */
  resume(thread: ThreadId = PRIMARY): void {
    const t = this.threads[thread];
    const work = this.isAsync(thread) || this.#blockedOn(thread).length < t.batch.length;
    require(((t.status === 'requires_action' && work) || t.status === 'rescheduled') && this.#canAct(thread));
    this.#setStatus(thread, 'running');
  }

  writeServerResult(thread: ThreadId = PRIMARY): void {
    const [id] = this.threads[thread].batch.filter((id) => !this.#blockedOn(thread).includes(id));
    require(id && this.threads[thread].status === 'running' && this.#canAct(thread));
    require(!this.selfHosted || !this.#blockedOn(thread).length);
    if (thread === PRIMARY) this.#writeResult(id);
    else this.#resolve(id);
  }

  /** The thread takes one pending input, which moves to the log under the same ID. */
  processInput(thread: ThreadId = PRIMARY): void {
    const t = this.threads[thread];
    const blockedOn = this.#blockedOn(thread);
    require(blockedOn.length && ['running', 'requires_action', 'retries_exhausted'].includes(t.status));
    require(this.#canAct(thread));
    if (this.isAsync(thread)) return this.#processInputOfAnyCall(thread);
    const head = this.stateOf(blockedOn[0]!);
    const confirming = !['allow', 'deny'].includes(head.call.permission) && !head.confirmed;
    const row = this.pending.find(
      (row) =>
        blockedOn.includes(target(row)) &&
        (row['type'] === CONFIRMATION) === confirming &&
        (target(row) === head.call.id || this.stateOf(target(row)).call.permission === 'allow'),
    );
    require(row);
    this.#take(row);
    const stillBlockedOn = this.#blockedOn(thread);
    if (
      t.status === 'retries_exhausted' ||
      (t.status !== 'running' && stillBlockedOn.length < blockedOn.length)
    ) {
      this.#setStatus(
        thread,
        this.#idlesOnCalls(thread) && !head.call.byServer ? 'requires_action' : 'running',
      );
    }
  }

  #processInputOfAnyCall(thread: ThreadId): void {
    const row = this.pending.find((row) => {
      if (!this.#blockedOn(thread).includes(target(row))) return false;
      const { call, confirmed } = this.stateOf(target(row));
      return (row['type'] === CONFIRMATION) === (call.permission !== 'allow' && !confirmed);
    });
    require(row);
    if (this.threads[thread].status !== 'running') this.#setStatus(thread, 'running');
    this.#take(row);
  }

  #take(row: Event): void {
    this.#moveToLog(row);
    if (row['type'] !== CONFIRMATION) this.#resolve(target(row));
    else if (row['result'] === 'allow') this.stateOf(target(row)).confirmed = true;
    else this.#writeResult(target(row));
  }

  /** The script that made the call ends, or the server withdraws the call, while its thread keeps running. */
  closeCall(id: string, customResultType: CustomResultType): void {
    const thread = this.calls.get(id)?.call.thread;
    require(thread && this.isAsync(thread) && this.threads[thread].batch.includes(id));
    require(this.threads[thread].status === 'running' && this.#canAct(thread));
    this.#writeResult(id, { customResultType });
  }

  reschedule(thread: ThreadId = PRIMARY): void {
    require(['running', 'requires_action'].includes(this.threads[thread].status));
    require(thread !== GRADER && this.#canAct(thread));
    this.#setStatus(thread, 'rescheduled');
  }

  exhaustRetries(thread: ThreadId = PRIMARY): void {
    require(['running', 'requires_action', 'rescheduled'].includes(this.threads[thread].status));
    require(thread !== GRADER && this.#canAct(thread));
    this.#setStatus(thread, 'retries_exhausted');
  }

  continueWithoutResults(thread: ThreadId = PRIMARY): void {
    const t = this.threads[thread];
    require(t.batch.length && ['running', 'requires_action'].includes(t.status) && this.#canAct(thread));
    require(!this.isAsync(thread));
    t.batch = [];
    this.#setStatus(thread, 'running');
  }

  endTurn(thread: ThreadId = PRIMARY, stopReason = 'end_turn'): void {
    const t = this.threads[thread];
    require(t.status === 'running' && !t.batch.length && this.#canAct(thread));
    t.stopReason = stopReason;
    this.#setStatus(thread, 'turn_ended');
  }

  /** The session's status says that the turn ended, though the subagent is running or requires action. */
  emitEarlyEndTurn(): void {
    require(this.threads[PRIMARY].status === 'turn_ended' && this.state === 'live');
    require(['running', 'requires_action'].includes(this.threads[CHILD].status));
    this.#sessionStatus = undefined;
    this.#append(this.#statusEvent('session.status_', 'idle', 'end_turn'));
  }

  updateSessionStatus(): void {
    require(this.state === 'live' && this.threads[PRIMARY].status !== 'new');
    this.#append(...this.#sessionEvents(PRIMARY));
  }

  emitOtherEvent(type: string): void {
    require(this.state === 'live');
    this.#append(this.#event(type));
  }

  setRetrievedStatus(status: string | undefined): void {
    this.#retrievedStatus = status;
  }

  /** The message is listed as pending until a turn starts, which may never happen. */
  sendMessage(): void {
    require(this.state === 'live');
    this.#accept(PRIMARY, { type: 'user.message', content: [{ type: 'text', text: 'hi' }] });
  }

  confirm(id: string, result: string): void {
    const state = this.calls.get(id);
    require(this.state === 'live' && state?.shownPermission && this.#logged(id));
    require(!['allow', 'deny'].includes(state.shownPermission));
    state.confirmations.push(
      this.#accept(state.call.thread, { type: CONFIRMATION, tool_use_id: id, result }),
    );
    state.resolved ||= state.confirmations[0]!['result'] !== 'allow';
  }

  sendResult(id: string): void {
    const state = this.calls.get(id);
    require(state && this.#logged(id));
    const custom = state.call.custom ? 'custom_' : '';
    const event = { type: `user.${custom}tool_result`, [`${custom}tool_use_id`]: id, content: [] };
    require(this.#send(event).body['data']?.length);
  }

  /** The log shows no interrupt of only a subagent. */
  interrupt(thread?: typeof PRIMARY | typeof CHILD): void {
    require(this.state === 'live' && this.threads[PRIMARY].status !== 'new');
    const interrupted: ThreadId[] =
      thread === CHILD ? [CHILD]
      : thread === PRIMARY ? [GRADER, PRIMARY]
      : [GRADER, CHILD, PRIMARY];
    const stale = !thread && this.threads[CHILD].status === 'requires_action' ? this.#blockedOn(CHILD) : [];
    for (const { batch } of interrupted.map((id) => this.threads[id])) {
      const confirmations = this.pending.filter(
        (r) => batch.includes(target(r)) && r['type'] === CONFIRMATION,
      );
      for (const id of [...batch]) {
        const result = this.pending.find((row) => target(row) === id && row['type'] !== CONFIRMATION);
        if (result) {
          this.#moveToLog(result);
          this.#resolve(id);
        } else {
          const asUser = this.asyncTools === 'enabled';
          this.#writeResult(id, {
            customResultType: asUser ? 'user.custom_tool_result' : 'agent.tool_result',
          });
        }
      }
      this.#moveToLog(...confirmations);
    }
    if (thread !== CHILD) {
      this.#moveToLog(...this.pending.filter((row) => row['type'] === 'user.message'));
      this.#append(this.#event('user.interrupt'));
    }
    for (const id of interrupted) {
      if (['new', 'turn_ended', 'terminated'].includes(this.threads[id].status)) continue;
      this.threads[id].stopReason = 'end_turn';
      this.#setStatus(id, 'turn_ended', { sessionToo: false });
    }
    if (stale.length) {
      // The session's status lags the subagent's.
      this.#append(this.#statusEvent('session.status_', 'idle', 'requires_action', stale));
      this.#sessionStatus = undefined;
    }
    this.#append(...this.#sessionEvents(thread ?? PRIMARY));
  }

  /** The subagent's thread is archived or fails. No result is written, and the log may not show it. */
  terminateThread(visible = true): void {
    require(this.state === 'live' && !['new', 'terminated'].includes(this.threads[CHILD].status));
    this.threads[CHILD].batch = [];
    this.#setStatus(CHILD, 'terminated', { visible });
  }

  resumeTerminatedThread(): void {
    require(this.state === 'live' && this.threads[CHILD].status === 'terminated');
    this.#setStatus(CHILD, 'running');
  }

  terminate(): void {
    require(this.state === 'live');
    this.#setStatus(PRIMARY, 'terminated', { sessionToo: false });
    this.#append(this.#event('session.status_terminated'));
    this.#end('terminated', []);
  }

  /** Only streams that are open now can show it. They may not, and then they stay open. */
  archive(published = true): void {
    require(this.state === 'live' && this.status() === 'idle');
    this.#end('terminated', published ? [this.#event('session.status_terminated')] : undefined);
  }

  delete(published = true): void {
    require(this.state !== 'deleted' && ['idle', 'terminated'].includes(this.status()));
    this.#end('deleted', published ? [this.#event('session.deleted')] : undefined);
  }

  lose(appends = 1): void {
    this.#lose += appends;
  }

  duplicate(appends = 1): void {
    for (const stream of this.streams) {
      const queued = stream.queue.flatMap((item) => (typeof item === 'string' ? [] : [item['id']]));
      const sent = new Set([...stream.delivered, ...queued]);
      stream.push(
        ...this.#appends.slice(-appends).flatMap((append) => append.filter((e) => sent.has(e['id']))),
      );
    }
  }

  /** Streams get the next append after the one that follows it, unless that puts a result before its call. */
  reorder(): void {
    this.#delayed ??= [];
  }

  /** The runner reads all the events that are waiting on a stream at once, and its first read does not wait. */
  deliverInOneChunk(): void {
    this.inOneChunk = true;
  }

  closeStream(how: StreamEnd = 'eof'): void {
    for (const stream of this.streams) stream.push(how);
  }

  /**
   * The next requests of `kind` get `status`, a connection error for `reset`, no response for `hang`,
   * or the page of a proxy for `html`.
   * `null` lets one through.
   */
  fail(kind: Kind, status: Status | null, times = 1, committed = false): void {
    (this.#faults[kind] ??= []).push(...Array.from({ length: times }, () => ({ status, committed })));
  }

  status(): string {
    const statuses = Object.values(this.threads).map((thread) => thread.status);
    if (this.state !== 'live') return 'terminated';
    if (this.#retrievedStatus) return this.#retrievedStatus;
    if (statuses.includes('running')) return 'running';
    return statuses.includes('rescheduled') ? 'rescheduling' : 'idle';
  }

  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const signal = init.signal ?? new AbortController().signal;
    const kind = KINDS[`${init.method ?? 'GET'} ${url.pathname}`]!;
    const at = this.now();
    await sleep(this.latency / 2, signal);
    signal.throwIfAborted();

    const { status: fault, committed } = this.#faults[kind]?.shift() ?? { status: null, committed: false };
    const response = fault === null || committed ? this.#respond(kind, url, String(init.body)) : undefined;
    const status = fault ?? response!.status;
    this.trace.requests.push({ at, kind, status, url, headers: new Headers(init.headers) });
    if (kind === 'send') this.trace.posts.push({ at, events: JSON.parse(String(init.body)).events, status });
    await (status === 'hang' ? once(signal, 'abort') : sleep(this.latency / 2 + MIN_LATENCY, signal));
    if (signal.aborted && response?.body instanceof Connection) this.streams.delete(response.body);
    signal.throwIfAborted();

    this.recordMustStop(kind !== 'send' && isFatal(status));
    if (status === 'html') return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
    if (typeof status !== 'number') throw new TypeError('fetch failed');
    const { body } = response && fault === null ? response : error(status, 'injected');
    if (body instanceof Connection) {
      const stream = new Response(body.body(signal), { headers: { 'content-type': 'text/event-stream' } });
      this.connectionOf.set(stream, body);
      return stream;
    }
    if (kind === 'list' && status === 200) this.#recordPageRead(body);
    return Response.json(body, { status });
  };

  #respond(kind: Kind, url: URL, body: string): { status: number; body: Event } {
    if (this.state === 'deleted') return error(404, 'Session not found');
    if (kind === 'stream') {
      if (this.streams.size) this.misuses.push('opened a second event stream');
      this.#newest = new Connection(this);
      this.streams.add(this.#newest);
      return { status: 200, body: this.#newest };
    }
    if (!this.#newest) this.misuses.push('used the session before it opened a stream');
    if (kind === 'send') {
      return body.length > MAX_BODY ?
          error(413, 'Request is too large')
        : this.#send(JSON.parse(body).events[0]);
    }

    const newest = this.#newest ?? new Connection(this);
    if (kind === 'get') {
      newest.sessionStatus = this.status();
      newest.retrievedAt = this.now() - this.latency / 2;
      const asyncTools = this.asyncTools && { async_tools: { type: this.asyncTools } };
      const session = { id: 'sesn_1', type: 'session', status: this.status(), ...asyncTools };
      return { status: 200, body: { ...session, ...this.retrievedFields } };
    }
    const start = Number(url.searchParams.get('page') ?? 0);
    const end = start + Math.min(Number(url.searchParams.get('limit') ?? 20), this.pageSize);
    const types = url.searchParams.getAll('types[]');
    const asked = (event: Event) => !types.length || types.includes(event['type']);
    const log = this.log.filter(asked);
    for (const event of this.log) if (!asked(event)) newest.filteredOut.add(event['id']);
    const last = end >= log.length;
    const page = [...log.slice(start, end), ...(last && this.listsPending ? this.pending.filter(asked) : [])];
    newest.listed = [...(start ? newest.listed : []), ...page];
    return { status: 200, body: { data: page, next_page: last ? null : String(end) } };
  }

  #recordPageRead(page: Event): void {
    const newest = this.#newest!;
    for (const event of page['data']) newest.pagedAt.set(event.id, this.now());
    if (page['next_page'] !== null) return;

    this.view = newest;
    const terminated = newest.listed.some((event) => event['type'] === 'session.status_terminated');
    const ended = newest.sessionStatus === 'terminated' || terminated;
    this.recordMustStop(ended);
    newest.listedAt = this.now();
    if (newest.sessionStatus !== 'idle') this.activeAt = this.now();
    for (const { id } of newest.listed) {
      newest.delivered.add(id);
      if (!this.firstSeen.has(id)) this.firstSeen.set(id, newest.pagedAt.get(id)!);
      if (!ended && !this.usableSince.has(id)) this.usableSince.set(id, this.now());
    }
  }

  #send(event: Event): { status: number; body: Event } {
    const state = this.calls.get(target(event));
    const content: Event[] = event['content'] ?? [];
    if (this.state !== 'live') return error(400, 'Cannot send events to archived session');
    if (content.some((block) => block['text'] === '' || (event['is_error'] && block['type'] !== 'text'))) {
      return error(400, 'Invalid content');
    }
    if (
      !state ||
      state.call.byServer ||
      state.call.custom !== (event['type'] === 'user.custom_tool_result') ||
      this.threads[state.call.thread].status === 'terminated'
    ) {
      return error(400, 'The id does not match any tool use event');
    }
    if (state.resolved) return { status: 200, body: { data: [] } };
    if (state.call.permission !== 'allow' && !state.confirmations.length) {
      return error(400, 'The tool use is not allowed');
    }
    state.resolved = true;
    const row = this.#accept(state.call.thread, event);
    state.results.add(row['id']);
    return { status: 200, body: { data: [row] } };
  }

  #event(type: string, fields: Event = {}): Event {
    return { id: `sevt_${this.#ids++}`, type, processed_at: PROCESSED_AT, ...fields };
  }

  #logged(id: string): boolean {
    return this.log.some((event) => event['id'] === id);
  }

  #canAct(thread: ThreadId): boolean {
    const grading = ['running', 'requires_action'].includes(this.threads[GRADER].status);
    return this.state === 'live' && !(thread === PRIMARY && grading);
  }

  #blockedOn(thread: ThreadId): string[] {
    return this.threads[thread].batch.filter((id) => {
      const { call, confirmed } = this.stateOf(id);
      return call.permission !== 'deny' && (!call.byServer || (call.permission !== 'allow' && !confirmed));
    });
  }

  #idlesOnCalls(thread: ThreadId): boolean {
    return this.#blockedOn(thread).some((id) => {
      const { call, confirmed } = this.stateOf(id);
      return !this.selfHosted || call.custom || (call.permission !== 'allow' && !confirmed);
    });
  }

  #accept(thread: ThreadId, event: Event): Event {
    const { processed_at: _, ...row } = this.#event(event['type'], event);
    if (thread !== PRIMARY) row['session_thread_id'] = thread;
    this.pending.push(row);
    return row;
  }

  #moveToLog(...rows: Event[]): void {
    this.pending = this.pending.filter((row) => !rows.includes(row));
    this.#append(...rows.map((row) => ({ ...row, processed_at: PROCESSED_AT })));
  }

  #resolve(id: string): void {
    const state = this.stateOf(id);
    const thread = this.threads[state.call.thread];
    state.resolved = true;
    thread.batch.splice(thread.batch.indexOf(id), 1);
    this.pending = this.pending.filter((row) => target(row) !== id);
  }

  /** The log shows the result that closes a subagent's call only with async tools. */
  #writeResult(id: string, options: { customResultType?: CustomResultType } = {}): void {
    const state = this.stateOf(id);
    const { customResultType = state.shownPermission && 'user.custom_tool_result' } = options;
    const { thread } = state.call;
    this.#resolve(id);
    if (thread !== PRIMARY && !(this.isAsync(thread) && this.#logged(id))) return;
    const event =
      state.call.custom && customResultType === 'user.custom_tool_result' ?
        this.#event('user.custom_tool_result', { custom_tool_use_id: id })
      : state.call.extra === MCP ? this.#event('agent.mcp_tool_result', { mcp_tool_use_id: id })
      : this.#event('agent.tool_result', { tool_use_id: id });
    state.results.add(event['id']);
    this.#append({ ...event, ...(thread !== PRIMARY && { session_thread_id: thread }) });
  }

  #setStatus(
    thread: ThreadId,
    status: Thread['status'],
    { otherIds = [] as string[], visible = true, sessionToo = true } = {},
  ): void {
    const t = this.threads[thread];
    t.status = status;
    const events: Event[] = [];
    if (thread === GRADER && status === 'turn_ended') events.push(this.#event('span.outcome_evaluation_end'));
    if (visible && thread !== GRADER && (status !== 'rescheduled' || thread === PRIMARY)) {
      const stopReason =
        status === 'turn_ended' ? t.stopReason
        : status === 'requires_action' || status === 'retries_exhausted' ? status
        : undefined;
      const ids = [...this.#blockedOn(thread), ...otherIds];
      const event = this.#statusEvent('session.thread_status_', status, stopReason, ids);
      events.push({ ...event, session_thread_id: thread, agent_name: 'agent' });
    }
    const session = sessionToo ? this.#sessionEvents(thread, otherIds) : [];
    this.#append(...(status === 'running' ? [...session, ...events] : [...events, ...session]));
  }

  /** The session's status follows the statuses of all threads, or only the primary thread's if that failed. */
  #sessionEvents(thread: ThreadId, otherIds: string[] = []): Event[] {
    const threads = [PRIMARY, CHILD, GRADER] as const;
    const blockedOn = threads
      .filter((id) => this.threads[id].status === 'requires_action')
      .flatMap((id) => this.#blockedOn(id));
    const primary = this.threads[PRIMARY];
    const session: [status: string, stopReason?: string, ids?: string[]] =
      primary.status === 'retries_exhausted' ? ['idle', 'retries_exhausted']
      : this.status() !== 'idle' ? [primary.status === 'rescheduled' ? 'rescheduled' : 'running']
      : blockedOn.length ? ['idle', 'requires_action', [...blockedOn, ...otherIds]]
      : ['idle', primary.stopReason];
    const idle = session[0] === 'idle';
    if (JSON.stringify(session) === this.#sessionStatus || (!idle && thread !== PRIMARY)) return [];
    this.#sessionStatus = JSON.stringify(session);
    return [
      ...(idle ? [this.#event('session.usage')] : []),
      this.#statusEvent('session.status_', ...session),
    ];
  }

  #statusEvent(prefix: string, status: string, stopReason?: string, ids: string[] = []): Event {
    if (!stopReason) return this.#event(prefix + status);
    // The API does not promise that the IDs are in the order of the calls.
    const eventIds = stopReason === 'requires_action' ? { event_ids: [...ids].reverse() } : {};
    return this.#event(prefix + 'idle', { stop_reason: { type: stopReason, ...eventIds } });
  }

  #append(...events: Event[]): void {
    if (!events.length) return;
    this.log.push(...events);
    for (const event of events) this.#recordWaits(event);
    if (this.#lose) {
      this.#lose--;
    } else if (this.#delayed?.length === 0) {
      this.#delayed = events;
    } else {
      this.#appends.push(events);
      const delayed = this.#delayed ?? [];
      this.#delayed = undefined;
      const answered = events.filter((event) => event['type'].endsWith('tool_result')).map(target);
      const inOrder = !delayed.length || delayed.some((event) => answered.includes(event['id']));
      for (const stream of this.streams) {
        stream.inOrder &&= inOrder;
        stream.push(...(inOrder ? [...delayed, ...events] : [...events, ...delayed]));
      }
    }
  }

  #recordWaits(event: Event): void {
    const { id: eventId, type, stop_reason: stopReason = {}, session_thread_id: thread } = event;
    const endsTurn =
      type === 'session.status_idle' && !['requires_action', 'retries_exhausted'].includes(stopReason.type);
    const stopsThread = ['session.thread_status_idle', 'session.thread_status_terminated'].includes(type);
    for (const [id, state] of this.calls) {
      if (stopReason.event_ids?.includes(id)) {
        state.listedBy.add(eventId);
      } else if (endsTurn || (stopsThread && thread === state.call.thread && thread !== PRIMARY)) {
        state.waitEndedBy.add(eventId);
      }
    }
  }

  #end(state: 'terminated' | 'deleted', published: Event[] | undefined): void {
    this.state = state;
    if (!published) return;
    for (const stream of this.streams) stream.push(...published, 'eof');
  }
}

function newThread(): Thread {
  return { status: 'new', batch: [], stopReason: 'end_turn' };
}

function newCallState(call: Call, shownPermission: string | undefined): CallState {
  const ids = { results: new Set<string>(), listedBy: new Set<string>(), waitEndedBy: new Set<string>() };
  return { call, shownPermission, resolved: false, confirmed: false, confirmations: [], ...ids };
}

const KINDS: Record<string, Kind> = {
  'GET /v1/sessions/sesn_1': 'get',
  'GET /v1/sessions/sesn_1/events/stream': 'stream',
  'GET /v1/sessions/sesn_1/events': 'list',
  'POST /v1/sessions/sesn_1/events': 'send',
};

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function error(status: number, message: string) {
  return { status, body: { type: 'error', error: { type: 'error', message } } };
}

export function target(event: Event): string {
  return event['tool_use_id'] ?? event['custom_tool_use_id'] ?? event['mcp_tool_use_id'] ?? '';
}

export function isFatal(status: Status): boolean {
  return typeof status === 'number' && status >= 400 && status < 500 && ![408, 409, 429].includes(status);
}

export function tool(
  name: string,
  run: BetaRunnableTool['run'],
  close?: BetaRunnableTool['close'],
): BetaRunnableTool & BetaTool {
  return { name, input_schema: { type: 'object' }, parse: (input) => input, run, ...(close && { close }) };
}

export function defaultTools(session: FakeSession, observer: Observer): BetaRunnableTool[] {
  const run: BetaRunnableTool['run'] = async ({ id }: { id: string }, context) => {
    const { ms, abortable, output } = session.stateOf(id).call;
    observer.toolStarted?.(session, id);
    session.trace.starts.push([session.now(), id]);
    const onAbort = () => {
      observer.toolAborted?.(session, id);
      session.trace.aborts.push([session.now(), id]);
    };
    context?.signal?.addEventListener('abort', onAbort);
    const signal = (abortable && context?.signal) || undefined;
    await sleep(ms, signal);
    context?.signal?.removeEventListener('abort', onAbort);
    session.trace.returned.push(id);
    signal?.throwIfAborted();
    if (output === 'throw') throw new Error('failed');
    if (output === 'error_image') throw new ToolError([IMAGE]);
    return output === 'huge' ? 'x'.repeat(MAX_BODY) : `ran ${id}`;
  };
  return OWNED.map((name) => tool(name, run));
}

type ServerAction = keyof {
  [K in keyof FakeSession as FakeSession[K] extends (...args: never[]) => void ? K : never]: true;
};
export type Action =
  | { [K in ServerAction]: [K, ...Parameters<FakeSession[K]>] }[ServerAction]
  | ['abort']
  | ['setLeaseTtl', number]
  | ['waitUntil', (trace: Trace) => boolean];
/** The first of the candidate actions that the API can take is applied. */
export type Step = [number, ...Action] | [number, (session: FakeSession) => Iterable<Action>];

export function eachNamed<T extends unknown[]>(cases: Record<string, T>) {
  return test.each(Object.entries(cases).map(([name, values]): [string, ...T] => [name, ...values]));
}

export function timed(at: number, actions: Action[]): Step[] {
  return actions.map((action) => [at, ...action]);
}

export function running(thread: ThreadId, at = 0): Step[] {
  return timed(at, thread === PRIMARY ? [['startTurn']] : [['startTurn'], ['startTurn', thread]]);
}

export function requiringAction(calls: Call[], at = 0): Step[] {
  const { thread } = calls[0]!;
  return [...running(thread, at), [at, 'emitCalls', ...calls], [at, 'requireAction', thread]];
}

export function apply(session: FakeSession, [name, ...args]: Action): void {
  (session as any)[name](...args);
}

export interface Observer {
  toolStarted?(session: FakeSession, id: string): void;
  toolAborted?(session: FakeSession, id: string): void;
  yielded?(session: FakeSession, call: DispatchedToolCall): void;
  streamClosed?(session: FakeSession, stream: Connection): void;
  beforeStep?(session: FakeSession): void;
  finished?(session: FakeSession): void;
}

export type RunnerOptions = Omit<SessionToolRunnerOptions, 'client'>;

export interface RunOptions<Runner> extends FakeSessionOptions, Partial<Omit<RunnerOptions, 'signal'>> {
  until?: number;
  consumerMs?: number;
  consumer?: (runner: Runner) => Promise<unknown>;
  runner?: (client: Anthropic, sessionId: string, options: RunnerOptions) => Runner;
  /** The default of 1 makes each jittered delay its longest. */
  random?: number;
  skipDisabled?: boolean;
  observer?: Observer;
  clock?: 'virtual' | 'real';
  clientOptions?: ClientOptions;
}

export async function run<Runner = ReturnType<typeof toolRunner>>(
  steps: Step[],
  options: RunOptions<Runner> = {},
): Promise<Trace> {
  const random = vi.spyOn(Math, 'random').mockReturnValue(options.random ?? 1);
  try {
    const main = () => runOnCurrentClock(steps, options);
    return await (options.clock === 'real' ? main() : onVirtualClock(main));
  } finally {
    random.mockRestore();
  }
}

function toolRunner(client: Anthropic, sessionId: string, options: RunnerOptions) {
  return client.beta.sessions.events.toolRunner(sessionId, options);
}

async function runOnCurrentClock(steps: Step[], options: RunOptions<any>): Promise<Trace> {
  const { until = 1_000_000, observer = {}, runner: build = toolRunner } = options;
  const session = new FakeSession(options);
  session.onClose = (stream) => observer.streamClosed?.(session, stream);
  const { trace } = session;
  const aborter = new AbortController();
  const exited = new AbortController();
  const client = new Anthropic({
    baseURL: 'http://api.test',
    apiKey: 'api_key',
    fetch: session.fetch,
    maxRetries: 0,
    streamIdleTimeout: null, // the fake sends no keepalives
    logLevel: 'off',
    ...options.clientOptions,
  });
  const tools = options.tools ?? defaultTools(session, observer);
  const runner = build(client, 'sesn_1', { ...options, tools, signal: aborter.signal });
  let leaseTtl: number | undefined;
  // Without a TTL the runner uses its own window, as it does without a worker.
  const leaseLost = new AbortController().signal;
  runner._worker = {
    sendRetryWindowMs: () => leaseTtl!,
    leaseLost,
    onIdle: () => {},
    onCallStopped: async () => {},
  };

  const applyStep = ([at, ...step]: Step) => {
    for (const action of typeof step[0] === 'function' ? step[0](session) : [step as Action]) {
      try {
        if (action[0] === 'abort') {
          trace.aborted ??= session.now();
          aborter.abort();
        } else if (action[0] === 'setLeaseTtl') {
          leaseTtl = action[1];
        } else {
          apply(session, action);
        }
        trace.steps.push([at, ...action]);
        return;
      } catch (e) {
        if (!(e instanceof Disabled && options.skipDisabled)) throw e;
      }
    }
  };

  const applyLiveSteps = async () => {
    const live = [...steps, [until, 'abort'] satisfies Step].filter(([at]) => at > 0);
    for (const step of live.sort(([a], [b]) => a - b)) {
      if (step[0] > session.now()) await sleep(step[0] - session.now(), exited.signal);
      if (step[1] === 'waitUntil') {
        while (!step[2](trace) && session.now() < until && !exited.signal.aborted) await sleep(10);
        continue;
      }
      if (exited.signal.aborted) return;
      observer.beforeStep?.(session);
      applyStep(step);
    }
  };

  const record = async (calls: AsyncIterable<DispatchedToolCall>) => {
    for await (const call of calls) {
      observer.yielded?.(session, call);
      trace.yields.push([session.now(), call]);
      if (options.consumerMs) await sleep(options.consumerMs, aborter.signal);
    }
  };

  const consume = async () => {
    try {
      await (options.consumer ?? record)(runner);
    } catch (e) {
      if (!(e instanceof APIError)) throw e;
      trace.error = e;
    } finally {
      exited.abort();
    }
    if (!aborter.signal.aborted) trace.ended = session.now();
    trace.exited = session.now();
    // A tool can outlive a runner that stopped waiting for it.
    while (trace.returned.length < trace.starts.length) await sleep(1_000);
    observer.finished?.(session);
  };

  steps.filter(([at]) => at === 0).forEach(applyStep);
  await Promise.all([applyLiveSteps(), consume()]);
  if (session.streams.size) session.misuses.push('left an event stream open');
  if (session.misuses.length) throw new Error(`The runner ${session.misuses.join(', ')}`);
  return trace;
}

/**
 * Runs `main` on a clock that jumps to the next timer when every promise is waiting for one. The clock does not
 * advance while a file or a child process is in use, so that they take no time.
 */
export async function onVirtualClock<T>(main: () => Promise<T>): Promise<T> {
  const activeResources = () => process.getActiveResourcesInfo().filter((type) => type !== 'Timeout').length;
  const activeAtStart = activeResources();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  try {
    let settled = false;
    const result = main().finally(() => (settled = true));
    result.catch(() => {});
    while (true) {
      await new Promise((resolve) => setImmediate(resolve));
      if (settled) break;
      if (activeResources() > activeAtStart) continue;
      if (vi.getTimerCount() === 0) throw new Error('The run waits for something that no timer will cause');
      vi.advanceTimersToNextTimer();
    }
    const value = await result;
    vi.advanceTimersByTime(MIN_LATENCY);
    if (vi.getTimerCount() > 0) throw new Error('The run left a timer that would keep the process alive');
    return value;
  } finally {
    vi.useRealTimers();
  }
}

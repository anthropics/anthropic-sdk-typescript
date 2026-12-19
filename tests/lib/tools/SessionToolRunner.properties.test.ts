import { isDeepStrictEqual } from 'node:util';
import { fc, test } from '@fast-check/vitest';
import Anthropic, { APIError } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import type { BetaToolRunContext } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import type { DispatchedToolCall } from '@anthropic-ai/sdk/lib/tools/SessionToolRunner';
import {
  CHILD,
  GRADER,
  MCP,
  MIN_LATENCY,
  OWNED,
  PRIMARY,
  call,
  isFatal,
  requiringAction,
  run,
  running,
  target,
  timed,
  type Action,
  type Call,
  type CallState,
  type Connection,
  type CustomResultType,
  type Event,
  type FakeSession,
  type Observer,
  type Post,
  type RunOptions,
  type RunnerOptions,
  type Step,
  type ThreadId,
  type Trace,
} from './fake-sessions-api';

/** Long enough after the last step for inactive streams to close, faults to end and every call to finish. */
const RECOVERY_MS = 6_500_000;
const DRAIN_MS = 30_000;
const TIMEOUT_MS = 120_000;

function times<const T>(count: number, ...items: T[]): T[] {
  return Array.from({ length: count }, () => items).flat();
}

const toolsetCallArb = fc.record({
  name: fc.constantFrom(...times(3, 'bash'), 'read', 'write', 'edit'),
  permission: fc.constantFrom(...times(6, 'allow'), 'ask', 'deny', 'a_future_permission'),
  ms: fc.constantFrom(3_000, 0, 1_000, 10_000, 30_000, 400_000),
  abortable: fc.boolean(),
  output: fc.constantFrom('ok', 'ok', 'throw', 'error_image', 'huge'),
});
const otherCallArb = fc.constantFrom<Partial<Call>[]>(
  ...times(4, { name: 'lookup', custom: true, ms: 1_000 }),
  { name: 'other_clients_tool', custom: true },
  { name: 'other_clients_tool', permission: 'ask' },
  // The agent has no tool of this name, so the server refuses the call.
  { name: 'no_such_tool', custom: true, permission: 'deny' },
  { name: 'lookup', custom: true, permission: 'deny' },
  { name: 'web_fetch', byServer: true },
  { name: 'web_search', byServer: true, permission: 'ask' },
  { name: 'lookup', byServer: true, permission: 'ask', extra: MCP },
);

type Template =
  | Action
  | ['emitCalls', ThreadId]
  | ['confirm', string]
  | ['sendResult']
  | ['closeCall', CustomResultType];

const THREADS = [PRIMARY, PRIMARY, CHILD, CHILD, GRADER] as const;
const PROGRESS: Template[] = [
  ...THREADS.flatMap((thread): Template[] => [
    ...times<Template>(3, ['emitCalls', thread], ['requireAction', thread], ['processInput', thread]),
    ['startTurn', thread],
    ['resume', thread],
    ['writeServerResult', thread],
    ['endTurn', thread],
  ]),
  ...times<Template>(4, ['startTurn', CHILD]),
  ...['allow', 'allow', 'deny', 'a_future_result'].map((result): Template => ['confirm', result]),
  ['sendResult'],
  ['closeCall', 'user.custom_tool_result'],
  ['closeCall', 'agent.tool_result'],
];
const UNUSUAL_ACTIONS: Action[] = [
  ['interrupt'],
  ['interrupt', CHILD],
  ['interrupt', PRIMARY],
  ...times<Action>(2, ['reschedule', PRIMARY], ['reschedule', CHILD]),
  ...times<Action>(4, ['exhaustRetries', PRIMARY], ['exhaustRetries', CHILD]),
  ...times(3, 'refusal', 'budget_reached', 'a_future_stop_reason').map(
    (stopReason): Action => ['endTurn', PRIMARY, stopReason],
  ),
  ['terminateThread', true],
  ['terminateThread', false],
  ...times<Action>(4, ['resumeTerminatedThread']),
  ...times<Action>(3, ['continueWithoutResults'], ['continueWithoutResults', CHILD]),
  ...times<Action>(20, ['emitEarlyEndTurn']),
  ['requireAction', PRIMARY, 'sevt_not_a_call'],
  ['updateSessionStatus'],
  ['sendMessage'],
  ...times<Action>(2, ['setRetrievedStatus', undefined]),
  ['setRetrievedStatus', 'a_future_status'],
  ['emitOtherEvent', 'session.updated'],
  ['emitOtherEvent', 'user.interrupt'],
  ['emitOtherEvent', 'session.status_of_the_future'],
];
const PUBLISHED_ENDINGS: Action[] = [['terminate'], ['archive'], ['delete']];
const ENDINGS: Action[] = [...PUBLISHED_ENDINGS, ['archive', false], ['delete', false]];
const RECONNECTS: Action[] = [
  ['closeStream', 'eof'],
  ['closeStream', 'error'],
  ['closeStream', 'reset'],
  ['duplicate', 1],
  ['duplicate', 3],
  ['duplicate', 6],
];
const REQUEST_KINDS = ['stream', 'list', 'get', 'send'] as const;
const FAULTS: Action[] = [
  ...RECONNECTS,
  ['lose', 1],
  ['lose', 2],
  ['reorder'],
  ...REQUEST_KINDS.flatMap((kind): Action[] => [
    ['fail', kind, 503, 2],
    ['fail', kind, 'reset', 2],
  ]),
  ['fail', 'send', 503, 1, true],
  ['fail', 'send', 'reset', 1, true],
  ['fail', 'send', 'hang', 1],
  ['fail', 'send', 'hang', 3],
  ['fail', 'stream', 503, 6],
  ...times<Action>(2, ['fail', 'send', 503, 6]),
];
const RARE: Action[] = [...ENDINGS, ['abort'], ...REQUEST_KINDS.map((kind): Action => ['fail', kind, 403])];
const WITH_SUBAGENT: Action[] = [['startTurn'], ['startTurn', CHILD]];
const firstActionsArb = fc.constantFrom<Action[][]>(
  [],
  WITH_SUBAGENT,
  [...WITH_SUBAGENT, ['exhaustRetries']],
  [...WITH_SUBAGENT, ['endTurn'], ['emitEarlyEndTurn']],
);

type Kind = [weight: number, ...templates: Template[]];

function scheduleArb(kinds: Kind[], gaps: number[]): fc.Arbitrary<Step[]> {
  const distinct = [...new Set(kinds.flatMap(([, ...templates]) => templates.map(String)))];
  const third = Math.floor(distinct.length / 3);
  // Without some of the actions, a schedule stays longer in states that they would end.
  const leftOutArb = fc.subarray(distinct, { minLength: third, maxLength: third });
  const stepArb = fc.record({
    templates: fc.oneof(
      ...kinds.map(([weight, ...templates]) => ({
        arbitrary: fc.array(fc.constantFrom(...templates), { minLength: 1, maxLength: 60, size: 'max' }),
        weight,
      })),
    ),
    calls: fc.array(fc.oneof(toolsetCallArb, otherCallArb), { minLength: 1, maxLength: 4 }),
    callsBack: fc.nat({ max: 4 }),
  });
  return fc
    .record({
      leftOut: leftOutArb,
      firstActions: firstActionsArb,
      inHistory: fc.array(stepArb, { maxLength: 10 }),
      live: fc.array(fc.tuple(fc.constantFrom(...gaps), stepArb), {
        minLength: 20,
        maxLength: 40,
        size: 'max',
      }),
    })
    .map(({ leftOut, firstActions, inHistory, live }) => {
      let at = 0;
      const steps = [...inHistory.map((step) => [0, step] as const), ...live].map(([gap, step]): Step => {
        const templates = step.templates.filter((template) => !leftOut.includes(String(template)));
        return [(at += gap), (session) => templates.map((template) => fillIn(template, step, session))];
      });
      return [...timed(0, firstActions), ...steps];
    });
}

function fillIn(
  template: Template,
  { calls, callsBack }: { calls: Partial<Call>[]; callsBack: number },
  session: FakeSession,
): Action {
  const id = [...session.calls.keys()].reverse()[callsBack] ?? '';
  switch (template[0]) {
    case 'emitCalls': {
      const thread = template[1] as ThreadId;
      return ['emitCalls', ...calls.map((c, n) => call(`call_${session.calls.size + n}`, { ...c, thread }))];
    }
    case 'confirm':
      return ['confirm', id, template[1]];
    case 'sendResult':
      return ['sendResult', id];
    case 'closeCall':
      return ['closeCall', id, template[1] as CustomResultType];
    default:
      return template;
  }
}

const endingArb = fc
  .record({
    queued: fc.tuple(fc.nat({ max: 2 }), fc.nat({ max: 2 })),
    last: fc.oneof(
      fc.constantFrom(...UNUSUAL_ACTIONS),
      fc.constantFrom(...ENDINGS),
      fc.constantFrom(...RARE),
      fc.constant<Action>(['abort']),
    ),
  })
  .map(({ queued, last }) => (at: number): Step[] => {
    const queueing = ([PRIMARY, CHILD] as const).flatMap((thread, i): Action[] => {
      const ids = Array.from({ length: queued[i]! }, (_, n) => `last_${n}_${thread}`);
      const calls = ids.map((id) => call(id, { thread, ms: 10_000 }));
      return [...(calls.length ? [['emitCalls', ...calls] satisfies Action] : []), ['requireAction', thread]];
    });
    return [...timed(at, queueing), ...timed(at + 5_000, [last])];
  });

const reconnectsArb = fc
  .array(fc.option(fc.constantFrom(...RECONNECTS), { freq: 2 }), { maxLength: 60, size: 'max' })
  .map(
    (actions) =>
      (steps: Step[]): Step[] =>
        steps.flatMap(([at], i) => {
          const action = actions[i];
          return action ? timed(at + 10_000, [action]) : [];
        }),
  );

const ORACLE_DEFAULTS = { maxIdleMs: 20_000, retryWindowMs: 300_000, until: 100_000, maxCalls: 1 };

class Oracle implements Observer {
  violations: string[] = [];
  readonly #options: typeof ORACLE_DEFAULTS;
  readonly #closed: Connection[] = [];
  readonly #readsAfterCountdown = new Set<Connection>();

  constructor(options: Partial<typeof ORACLE_DEFAULTS> = {}) {
    this.#options = { ...ORACLE_DEFAULTS, ...options };
  }

  toolStarted(session: FakeSession, id: string): void {
    const { call, confirmations } = session.stateOf(id);
    const allowed = call.permission === 'allow' || confirmations[0]?.['result'] === 'allow';
    const running = unposted(session);
    this.#check(session, allowed, `ran ${id}, which the server does not allow`);
    this.#check(session, runnable(session).includes(id), `ran ${id}, which is not waited on and confirmed`);
    this.#check(
      session,
      this.#withinLimits(session, running, id),
      `ran ${id} over a limit on concurrent calls`,
    );
    this.#check(session, stoppingSince(session) === Infinity, `ran ${id} while stopping`);
    this.#check(session, session.view!.closedAt >= session.now(), `ran ${id} while disconnected`);
    if (upToDate(session)) {
      this.#check(session, this.#startable(session, running).includes(id), `ran ${id} before an older call`);
    }
  }

  toolAborted(session: FakeSession, id: string): void {
    const startedAt = session.trace.starts.find(([, started]) => started === id)![0];
    const timedOut = session.now() === startedAt + 325_000;
    if (!session.view!.inOrder || timedOut || stoppingSince(session) < Infinity) return;
    this.#check(session, resolved(session, id), `aborted ${id}, whose result the session accepts`);
  }

  yielded(session: FakeSession, call: DispatchedToolCall): void {
    const id = call.toolUseId;
    const state = session.stateOf(id);
    const ran = unyielded(session).includes(id);
    // A call that ran was allowed, even if the history no longer has its confirmation.
    const permission = ran ? 'allow' : permissionOf(session, state);
    const confirmation = (state.shownPermission ?? 'allow') === 'allow' ? undefined : permission;
    let expected = { result: undefined as Event | undefined, isError: false, posted: false, confirmation };
    this.#check(session, call.event.id === id && call.name === state.call.name, `wrong event for ${id}`);
    this.#check(session, session.trace.aborted === undefined, `yielded ${id} after an abort`);
    if (ran) {
      const posts = session.trace.postsOf(id);
      // The runner can have decided not to post just before it read the newest events.
      const terminated = [Infinity, session.now()].some((time) => threadTerminated(session, state, time));
      this.#check(session, posts.length > 0 || terminated, `did not post the result of ${id}`);
      const posted = posts[posts.length - 1]?.status === 200;
      const result: Event = posts[posted ? posts.length - 1 : 0]?.events[0] ?? call.result!;
      expected = { result, isError: result['is_error'], posted, confirmation };
    } else {
      const unowned = permission === 'allow' && !OWNED.includes(call.name);
      const expectedNow = unhandled(session).includes(state);
      this.#check(session, expectedNow, `yielded ${id}, which is not waited on or was handled`);
      this.#check(session, stoppingSince(session) === Infinity, `yielded ${id} while stopping`);
      this.#check(
        session,
        permission === 'deny' || unowned,
        `skipped ${id}, which is unconfirmed or should run`,
      );
    }
    const { result, isError, posted } = call;
    const actual = { result, isError, posted, confirmation: call.confirmation };
    const violation = `yielded ${JSON.stringify(actual)} for ${id} instead of ${JSON.stringify(expected)}`;
    this.#check(session, isDeepStrictEqual(actual, expected), violation);
  }

  streamClosed(session: FakeSession, stream: Connection): void {
    this.#closed.push(stream);
    const forTheCountdown = stream === session.view && !stream.ended && stoppingSince(session) === Infinity;
    if (!forTheCountdown || !stream.inOrder) return;

    const end = this.#countdownEnd(session);
    const onTime = session.now() === Math.max(end, stream.listedAt);
    this.#check(session, onTime, `closed the stream, but the countdown ends at ${end}`);
    if (stream.retrievedAt >= end) this.#readsAfterCountdown.add(stream);
  }

  beforeStep(session: FakeSession): void {
    const { view } = session;
    if (stoppingSince(session) < session.now()) {
      this.#check(
        session,
        !executing(session).length,
        `has not aborted ${executing(session)} while stopping`,
      );
    }
    if (session.trace.exited <= session.now() || stoppingSince(session) < Infinity) return;
    if (view && session.streams.has(view) && view.inOrder) {
      this.#check(
        session,
        session.now() <= this.#countdownEnd(session),
        'read the stream past the countdown',
      );
    }
    if (!upToDate(session)) return;

    for (const state of unhandled(session)) {
      const permission = permissionOf(session, state);
      const waits =
        permission === 'unconfirmed' || (permission === 'allow' && OWNED.includes(state.call.name));
      this.#check(session, waits, `has not yielded ${state.call.id}`);
    }
    for (const id of executing(session))
      this.#check(session, !resolved(session, id), `has not aborted ${id}`);
    const startable = session.streams.has(view!) ? this.#startable(session, unyielded(session)) : [];
    this.#check(session, !startable.length, `has not started ${startable}`);
  }

  finished(session: FakeSession): void {
    const { trace } = session;
    const reads = trace.requests.filter((request) => request.kind !== 'send');
    for (const id of new Set(trace.started)) this.#checkPosts(session, id);
    const onlyForStarted = trace.posts.every((post) => trace.started.includes(target(post.events[0]!)));
    this.#check(session, onlyForStarted, 'posted for a call that did not run');
    const yieldedAll = trace.aborted !== undefined || !unyielded(session).length;
    this.#check(session, yieldedAll, 'did not yield a call it ran');
    const lastExit = Math.max(abandonedAt(session), ...trace.started.map((id) => abandonedAt(session, id)));
    this.#check(session, trace.exited <= lastExit, 'waited too long after an abort');
    const refused = reads.some(
      (request) => isFatal(request.status) && request.at < (trace.aborted ?? Infinity),
    );
    this.#check(session, refused || !trace.error, 'threw an error without a refused read');
    this.#check(
      session,
      !refused || !!trace.error || trace.aborted !== undefined,
      'did not throw the error of a refused read',
    );

    this.#checkReconnects(session);
    const readInTime = reads.every((request) => request.at <= stoppingSince(session));
    this.#check(session, readInTime, 'read the session while stopping');

    if (trace.ended !== undefined && stoppingSince(session) === Infinity) this.#checkIdleStop(session);
    if (trace.aborted === this.#options.until) this.#checkRunUntilTheEnd(session);
  }

  #check(session: FakeSession, holds: boolean, violation: string): void {
    if (!holds) this.violations.push(`${session.now()}ms: ${violation}`);
  }

  #withinLimits(session: FakeSession, running: string[], id: string): boolean {
    const concurrencyGroupOf = (callId: string) => {
      const { thread, custom, name } = session.stateOf(callId).call;
      if (!session.isAsync(thread)) return thread;
      return custom ? callId : `${thread} ${['write', 'edit'].includes(name) ? 'files' : name}`;
    };
    return (
      running.length < this.#options.maxCalls &&
      !running.map(concurrencyGroupOf).includes(concurrencyGroupOf(id))
    );
  }

  /** The calls of `running` start at the same instant, and so in any order. */
  #startable(session: FakeSession, running: string[]): string[] {
    const starting: string[] = [];
    for (const id of runnable(session)) {
      if (this.#withinLimits(session, [...running, ...starting], id)) starting.push(id);
    }
    return starting;
  }

  #countdownEnd(session: FakeSession): number {
    const events = session.log.filter((event) => session.view!.delivered.has(event['id']));
    const idle = turnEndingIdle(events);
    if (!idle || !this.#options.maxIdleMs || unyielded(session).length) return Infinity;

    const stops = events
      .slice(events.indexOf(idle))
      .filter((event) => /_(idle|terminated)$/.test(event['type']))
      .map((event) => session.firstSeen.get(event['id'])!);
    const finished = session.trace.yields.filter(([, call]) => call.result).map(([at]) => at);
    return Math.max(...stops, ...finished, session.activeAt) + this.#options.maxIdleMs;
  }

  #nextAttempt(session: FakeSession, posts: Post[]): number | undefined {
    const [first, last] = [posts[0]!, posts[posts.length - 1]!];
    const timeout = Math.min(15_000 * 2 ** (posts.length - 1), 240_000);
    const failed = last.at + (last.status === 'hang' ? timeout : session.latency + MIN_LATENCY);
    if (isRefusal(last, first)) return failed;
    if (last.status === 200 || isFatal(last.status)) return undefined;

    const retry = failed + Math.min(1_000 * 2 ** (posts.length - 1), 30_000);
    const windowEnd = first.at + this.#options.retryWindowMs;
    const stopping = Math.max(failed, stoppingSince(session));
    if (retry <= stopping) return retry;
    return stopping < windowEnd ? Math.min(retry, windowEnd) : undefined;
  }

  #checkPosts(session: FakeSession, id: string): void {
    const posts = session.trace.postsOf(id);
    const type = session.stateOf(id).call.custom ? 'user.custom_tool_result' : 'user.tool_result';
    const { call } = session.stateOf(id);
    const postAt = firstPostDue(session, id);
    const skipped = wasEverTerminated(session, call.thread);
    const alone = (posts.length > 0 || skipped) && posts.every((post) => post.events.length === 1);
    this.#check(session, alone, `did not post the result of ${id} alone`);
    const firstPostAt = posts[0]?.at ?? postAt;
    this.#check(
      session,
      Math.abs(firstPostAt - postAt) <= 10,
      `posted for ${id} at ${firstPostAt}, not ${postAt}`,
    );
    const rightType = posts.every((post) => post.events[0]!['type'] === type);
    this.#check(session, rightType, `wrong result type for ${id}`);
    for (let n = 1; n < posts.length; n++) {
      const [before, after] = [posts[n - 1]!, posts[n]!];
      const changed = !isDeepStrictEqual(before.events, after.events);
      this.#check(session, changed === isRefusal(before, posts[0]!), `changed the result of ${id}`);
      const due = this.#nextAttempt(session, posts.slice(0, n));
      this.#check(
        session,
        after.at === due,
        `posted the result of ${id} again at ${after.at} instead of ${due}`,
      );
    }
    // The drain begins at the first post, which can be up to 10ms after `firstPostDue`.
    const drainFrom = Math.min(posts[0]?.at ?? Infinity, firstPostDue(session, id) + 10);
    const abandoned = Math.max(session.trace.aborted ?? Infinity, drainFrom) + DRAIN_MS;
    const inTime = posts.every((post) => post.at <= abandoned);
    this.#check(session, inTime, `posted the result of ${id} too long after an abort`);
    const next = (posts.length && this.#nextAttempt(session, posts)) || Infinity;
    const done = next + session.latency / 2 >= abandoned;
    this.#check(session, done, `stopped retrying the result of ${id}`);
  }

  #checkReconnects(session: FakeSession): void {
    const closed = [...this.#closed];
    const opens = session.trace.requests.filter((request) => request.kind === 'stream');
    let backoff = 500;
    for (let n = 1; n < opens.length; n++) {
      const [before, after] = [opens[n - 1]!, opens[n]!];
      const stream = before.status === 200 ? closed.shift() : undefined;
      if (stream?.streamed) backoff = 500;
      const due = (stream?.closedAt ?? before.at + session.latency + MIN_LATENCY) + backoff;
      this.#check(session, after.at === due, `reconnected at ${after.at} instead of ${due}`);
      const afterCountdown = !!stream && this.#readsAfterCountdown.has(stream);
      this.#check(session, !afterCountdown, 'did not stop after a read that began after the countdown');
      backoff = Math.min(2 * backoff, 10_000);
    }
  }

  #checkIdleStop(session: FakeSession): void {
    const { sessionStatus, retrievedAt, inOrder } = session.view!;
    this.#check(session, sessionStatus === 'idle', 'stopped while the session was running');
    const noneLeft = !inOrder || !runnable(session).length;
    this.#check(session, noneLeft, 'stopped with a call left to run');
    const { kinds } = session.trace;
    this.#check(session, kinds[kinds.length - 1] === 'list', 'stopped without reading the history again');
    this.#check(session, retrievedAt >= this.#countdownEnd(session), 'stopped early');
  }

  #checkRunUntilTheEnd(session: FakeSession): void {
    const live = session.state === 'live' && session.mustStopAt === Infinity;
    this.#check(session, live, 'did not stop when the session ended');
    const yieldedInTime = !unyielded(session).length;
    this.#check(session, upToDate(session) && yieldedInTime, 'did not read every event and yield every call');
    const idle = turnEndingIdle(session.log) && session.status() === 'idle' && !runnable(session).length;
    this.#check(session, !(idle && this.#options.maxIdleMs), 'did not stop when idle');
  }
}

function wasGiven(session: FakeSession, ids: Iterable<string>): boolean {
  return [...ids].some((id) => session.view?.delivered.has(id));
}

function stoppingSince(session: FakeSession): number {
  return Math.min(session.mustStopAt, session.trace.aborted ?? Infinity);
}

function firstPostDue(session: FakeSession, id: string): number {
  const { call } = session.stateOf(id);
  const startedAt = session.trace.starts.find(([, started]) => started === id)![0];
  const abortedAt = session.trace.aborts.find(([, aborted]) => aborted === id)?.[0] ?? Infinity;
  const givenUpAt = Math.min(startedAt + 330_000, stoppingSince(session) + 150_000);
  return Math.min(startedAt + call.ms, call.abortable ? abortedAt : Infinity, givenUpAt);
}

function abandonedAt(session: FakeSession, id?: string): number {
  const postAt = id === undefined ? 0 : firstPostDue(session, id) + 10;
  return Math.max(session.trace.aborted ?? Infinity, postAt) + DRAIN_MS;
}

function executing({ trace }: FakeSession): string[] {
  const aborted = trace.aborts.map(([, id]) => id);
  return trace.started.filter((id) => !trace.returned.includes(id) && !aborted.includes(id));
}

function resolved(session: FakeSession, id: string): boolean {
  const { results, listedBy, waitEndedBy } = session.stateOf(id);
  const newest = session.log
    .filter((event) => 'session_thread_id' in event && wasGiven(session, [event['id']]))
    .filter((event) => listedBy.has(event['id']) || waitEndedBy.has(event['id']))
    .pop();
  const stopped = waitEndedBy.has(newest?.['id']) && newest?.['stop_reason']?.type !== 'retries_exhausted';
  return wasGiven(session, results) || stopped;
}

function upToDate({ view, log }: FakeSession): boolean {
  return !!view?.inOrder && log.every(({ id }) => view.delivered.has(id) || view.filteredOut.has(id));
}

function permissionOf(session: FakeSession, state: CallState): string {
  const { shownPermission = 'allow', confirmations } = state;
  if (['allow', 'deny'].includes(shownPermission)) return shownPermission;
  const known = confirmations.find((row) => wasGiven(session, [row['id']]));
  if (!known) return 'unconfirmed';
  return known['result'] === 'allow' ? 'allow' : 'deny';
}

function unhandled(session: FakeSession): CallState[] {
  const handled = [...session.trace.started, ...session.trace.yielded];
  return [...session.calls.values()].filter(
    (state) =>
      !handled.includes(state.call.id) &&
      state.call.extra !== MCP &&
      wasGiven(session, [state.call.id]) &&
      (waitedOn(session, state) || denied(session, state)),
  );
}

function waitedOn(session: FakeSession, state: CallState): boolean {
  const known = !!state.shownPermission || state.call.thread !== PRIMARY || wasGiven(session, state.listedBy);
  return known && !wasGiven(session, state.results) && !waitEnded(session, state);
}

function denied(session: FakeSession, state: CallState): boolean {
  const { view } = session;
  if (!view || permissionOf(session, state) !== 'deny') return false;
  if (!view.inOrder) return true;

  const events = [...session.log, ...session.pending].filter((event) => view.delivered.has(event['id']));
  const firstInput = events.find((event) => target(event) === state.call.id);
  const beforeResult = state.shownPermission === 'deny' || !state.results.has(firstInput?.['id']);
  return beforeResult && !threadTerminated(session, state);
}

function threadTerminated(session: FakeSession, state: CallState, usableBefore = Infinity): boolean {
  const { view } = session;
  if (!view?.inOrder) return wasEverTerminated(session, state.call.thread);
  const statuses = [...session.log, ...session.pending].filter(
    (event) =>
      view.delivered.has(event['id']) &&
      (session.usableSince.get(event['id']) ?? Infinity) < usableBefore &&
      event['type'].startsWith('session.thread_status_') &&
      event['session_thread_id'] === state.call.thread,
  );
  return statuses.pop()?.['type'] === 'session.thread_status_terminated';
}

function wasEverTerminated({ log }: FakeSession, thread: ThreadId): boolean {
  return log.some(
    (event) => event['type'] === 'session.thread_status_terminated' && event['session_thread_id'] === thread,
  );
}

function waitEnded({ view, log }: FakeSession, { listedBy, waitEndedBy }: CallState): boolean {
  if (!view?.inOrder) return false;
  const events = log.filter(({ id }) => view.delivered.has(id) && (listedBy.has(id) || waitEndedBy.has(id)));
  const byThread = events.filter((event) => 'session_thread_id' in event);
  return [events.pop(), byThread.pop()].some((event) => waitEndedBy.has(event?.['id']));
}

function runnable(session: FakeSession): string[] {
  return unhandled(session)
    .filter((state) => OWNED.includes(state.call.name) && permissionOf(session, state) === 'allow')
    .filter((state) => !behindUnansweredCall(session, state))
    .map((state) => state.call.id);
}

function behindUnansweredCall(session: FakeSession, state: CallState): boolean {
  const { view } = session;
  if (!view?.inOrder || session.isAsync(state.call.thread)) return false;
  const events = session.log.filter((event) => view.delivered.has(event['id']));
  const ids = events.map((event) => event['id']);
  const { thread } = state.call;
  const hasStatus = events.some(
    (event) => event['type'].startsWith('session.thread_status_') && event['session_thread_id'] === thread,
  );
  if (thread !== PRIMARY && !hasStatus) return false;

  const listedAt = ({ listedBy }: CallState) => Math.max(-1, ...[...listedBy].map((id) => ids.indexOf(id)));
  const unanswered = (other: CallState) => {
    if (other.call.extra === MCP || !OWNED.includes(other.call.name)) return false;
    if (wasGiven(session, other.results) || waitEnded(session, other)) return false;
    if (!waitedOn(session, other)) {
      return events
        .slice(ids.indexOf(other.call.id))
        .filter((event) => event['type'] === 'session.status_idle')
        .every((event) => event['stop_reason'].type === 'requires_action');
    }
    return permissionOf(session, other) === 'unconfirmed';
  };
  const calls = [...session.calls.values()];
  return calls
    .slice(0, calls.indexOf(state))
    .filter((other) => other.call.thread === thread && ids.includes(other.call.id))
    .some((other) => listedAt(other) >= listedAt(state) && unanswered(other));
}

function isRefusal(post: Post, first: Post): boolean {
  return (post.status === 400 || post.status === 413) && isDeepStrictEqual(post.events, first.events);
}

function unposted(session: FakeSession): string[] {
  return unyielded(session).filter((id) => {
    const status = session.trace.postsOf(id).pop()?.status;
    return status === undefined || !(status === 200 || isFatal(status));
  });
}

function unyielded({ trace }: FakeSession): string[] {
  return trace.started.filter((id) => !trace.yielded.includes(id));
}

function turnEndingIdle(events: Event[]): Event | undefined {
  const newest = events.filter((event) => event['type'].startsWith('session.status_')).pop();
  const stopReason = newest?.['stop_reason']?.type ?? 'requires_action';
  return stopReason === 'requires_action' ? undefined : newest;
}

function observable({ starts, aborts, posts, yields, ended }: Trace) {
  return {
    starts,
    aborts,
    posts,
    yields: yields.map(([at, call]) => [at, { ...call, event: call.event.id }]),
    ended,
  };
}

const faultyScheduleArb = scheduleArb(
  [
    [40, ...PROGRESS],
    [12, ...UNUSUAL_ACTIONS],
    [8, ...FAULTS],
    [1, ...RARE],
  ],
  [...times(4, 250, 1_000, 5_000), 30_000, 700_000],
);
const serverArb = fc.constantFrom(
  ...times(2, {}, { asyncTools: 'enabled' }),
  { asyncTools: 'disabled' },
  { selfHosted: true },
);
const optionsArb = fc.record({
  maxIdleMs: fc.constantFrom(20_000, 20_000, 3_000, 0),
  maxConcurrentCalls: fc.constantFrom(1, 2, null),
  latency: fc.constantFrom(0, 500, 2_000),
  pageSize: fc.constantFrom(8, 1_000),
  customPermissions: fc.boolean(),
  listsPending: fc.constantFrom(true, true, false),
});
const leaseTtlArb = fc.constantFrom(300_000, 10_000);

test.prop([faultyScheduleArb, endingArb, serverArb, optionsArb, leaseTtlArb], { numRuns: 450 })(
  'the oracle finds no violation in any schedule of actions and faults',
  async (scheduled, ending, server, options, leaseTtl) => {
    const [end] = scheduled[scheduled.length - 1]!;
    const until = end + RECOVERY_MS;
    const maxCalls = options.maxConcurrentCalls ?? Infinity;
    const oracle = new Oracle({ maxIdleMs: options.maxIdleMs, retryWindowMs: leaseTtl, until, maxCalls });

    const trace = await run([[0, 'setLeaseTtl', leaseTtl], ...scheduled, ...ending(end)], {
      ...server,
      ...options,
      until,
      skipDisabled: true,
      observer: oracle,
    });

    expect(oracle.violations, JSON.stringify(trace.steps)).toEqual([]);
  },
  TIMEOUT_MS,
);

// A reconnect must tell the runner nothing new, so the history has no pending input and every ending is published.
const faultlessScheduleArb = scheduleArb(
  [
    [40, ...PROGRESS],
    [12, ...UNUSUAL_ACTIONS],
    [1, ...PUBLISHED_ENDINGS],
  ],
  [40_000],
);

test.prop([faultlessScheduleArb, reconnectsArb, fc.constantFrom(undefined, 'enabled')], { numRuns: 200 })(
  'reconnects and repeated events change nothing that is observable',
  async (steps, reconnects, asyncTools) => {
    const until = steps[steps.length - 1]![0] + 500_000;
    const options = { skipDisabled: true, maxIdleMs: 0, listsPending: false, until, asyncTools };
    const plain = await run(steps, options);
    // A queued call waits for the reconnect, which takes at most 10 seconds.
    const delaysNoCall = ([at]: Step) => plain.starts.every(([start]) => start < at || start > at + 11_000);
    const added = reconnects(plain.steps).filter(delaysNoCall);

    const reconnected = await run([...plain.steps, ...added], options);

    expect(observable(reconnected), JSON.stringify([plain.steps, added])).toEqual(observable(plain));
  },
  TIMEOUT_MS,
);

describe('the oracle', () => {
  type EventParams = Anthropic.Beta.Sessions.BetaManagedAgentsEventParams;
  type ScriptedAction =
    | ['connect' | 'close']
    | ['sleep', number]
    | ['call', id: string, abort?: boolean]
    | ['post', EventParams];

  class Scripted {
    #connection = new AbortController();

    constructor(
      readonly client: Anthropic,
      readonly sessionId: string,
      readonly options: RunnerOptions,
    ) {}

    async perform(actions: ScriptedAction[]) {
      for (const [action, ...args] of actions) {
        try {
          await (this as any)[action](...args);
        } catch (e) {
          if (!(e instanceof APIError)) throw e;
        }
      }
      this.close();
    }

    async connect() {
      const { sessions } = this.client.beta;
      this.#connection = new AbortController();
      await sessions.events.stream(this.sessionId, {}, { signal: this.#connection.signal });
      await sessions.retrieve(this.sessionId);
      await sessions.events.list(this.sessionId, { limit: 1000 });
    }

    close = () => this.#connection.abort();
    sleep = sleep;
    call(id: string, abort = false) {
      const controller = new AbortController();
      const called = this.options.tools[0]!.run({ id }, { signal: controller.signal } as BetaToolRunContext);
      if (abort) controller.abort();
      return called;
    }
    post = (event: EventParams) => this.client.beta.sessions.events.send(this.sessionId, { events: [event] });
  }

  function performing(...actions: ScriptedAction[]): RunOptions<Scripted> {
    return { runner: (...args) => new Scripted(...args), consumer: (scripted) => scripted.perform(actions) };
  }

  function yielding(copies: Partial<DispatchedToolCall>[], delay = 0): RunOptions<unknown> {
    async function* runner(client: Anthropic, sessionId: string, options: RunnerOptions) {
      for await (const call of client.beta.sessions.events.toolRunner(sessionId, options)) {
        await sleep(delay);
        for (const fields of copies) yield { ...call, ...fields };
      }
    }
    return { runner, maxIdleMs: 20_000 };
  }

  async function violations(steps: Step[], options: RunOptions<any>, maxCalls = 1): Promise<string> {
    const oracle = new Oracle({ maxCalls });
    await run(steps, { until: 100_000, observer: oracle, ...options });
    return oracle.violations.join('\n');
  }

  const [A, B, A_FOR_10S] = [call('a'), call('b'), call('a', { ms: 10_000 })];
  const [ASK_A, DENY_A] = [call('a', { permission: 'ask' }), call('a', { permission: 'deny' })];
  const CHILD_A = call('a', { thread: CHILD });
  const UNOWNED_A = call('a', { name: 'other_clients_tool' });
  const APPS_A = { ...UNOWNED_A, custom: true };
  const DENIED_A: Step[] = [...requiringAction([ASK_A]), [0, 'confirm', 'a', 'deny']];
  const DENIED_CHILD_A: Step[] = [
    ...requiringAction([{ ...ASK_A, thread: CHILD }]),
    [0, 'confirm', 'a', 'deny'],
  ];
  const RESUMED_AS_CHILD_A_ENDS: Step[] = [
    ...requiringAction([{ ...CHILD_A, ms: 3_000 }]),
    [1_000, 'terminateThread'],
    [3_002, 'resumeTerminatedThread'],
  ];
  const RESUMED_WHILE_DISCONNECTED: Step[] = [
    ...requiringAction([{ ...CHILD_A, ms: 2_004 }]),
    [1_000, 'terminateThread'],
    [1_500, 'closeStream'],
    [1_501, 'resumeTerminatedThread'],
  ];
  const RESUMED_BEFORE_THE_LAST_PAGE: Step[] = [...RESUMED_WHILE_DISCONNECTED, [1_502, 'interrupt', PRIMARY]];
  const ENDED_TURN = timed(0, [['startTurn'], ['endTurn']]);
  const TWO_THREADS: Step[] = [...requiringAction([call('c', { thread: CHILD })]), [0, 'emitCalls', A, B]];
  const CONNECT: ScriptedAction = ['connect'];
  const CLOSE: ScriptedAction = ['close'];
  const SLEEP_100S: ScriptedAction = ['sleep', 100_000];
  const CALL_A: ScriptedAction = ['call', 'a'];
  const CALL_B: ScriptedAction = ['call', 'b'];
  const CALL_C: ScriptedAction = ['call', 'c'];
  const RESULT_OF_A = { type: 'user.tool_result', tool_use_id: 'a' } as const;
  const POST_A: ScriptedAction = ['post', RESULT_OF_A];

  test.each<[violation: string, steps: Step[], actions: ScriptedAction[]]>([
    ['ran a, which the server does not allow', requiringAction([ASK_A]), [CONNECT, CALL_A]],
    ['ran a, which is not waited on', [...requiringAction([A]), [0, 'interrupt']], [CONNECT, CALL_A]],
    [
      'ran a, which is not waited on',
      [...requiringAction([CHILD_A]), [0, 'terminateThread']],
      [CONNECT, CALL_A],
    ],
    ['ran b over a limit on concurrent calls', requiringAction([A, B]), [CONNECT, CALL_A, CALL_B]],
    ['ran a while stopping', [...requiringAction([A]), [0, 'archive']], [CONNECT, CALL_A]],
    ['ran b before an older call', requiringAction([A, B]), [CONNECT, CALL_B]],
    ['ran b, which is not waited on', requiringAction([ASK_A, B]), [CONNECT, CALL_B]],
    ['has not started b', [...requiringAction([APPS_A, B]), [1_000, 'sendMessage']], [CONNECT, SLEEP_100S]],
    ['has not started a', [...requiringAction([A]), [1_000, 'sendMessage']], [CONNECT, SLEEP_100S]],
    [
      'has not started a',
      [...running(PRIMARY), [0, 'emitCalls', { ...A, name: 'lookup', custom: true }], [1_000, 'sendMessage']],
      [CONNECT, SLEEP_100S],
    ],
    ['aborted a, whose result the session accepts', requiringAction([A]), [CONNECT, ['call', 'a', true]]],
    [
      'has not aborted a',
      [...requiringAction([A_FOR_10S]), [0, 'sendResult', 'a'], [1_000, 'sendMessage']],
      [CONNECT, CALL_A],
    ],
    [
      'has not aborted a while stopping',
      [...requiringAction([A_FOR_10S]), [0, 'archive'], [1_000, 'closeStream']],
      [CONNECT, CALL_A],
    ],
    [
      'posted the result of a too long after an abort',
      [...requiringAction([A]), [1_000, 'abort']],
      [CONNECT, CALL_A, ['sleep', 40_000], POST_A],
    ],
    ['waited too long after an abort', [[1_000, 'abort']], [CONNECT, ['sleep', 40_000]]],
    ['did not throw the error of a refused read', [[0, 'fail', 'list', 403]], [CONNECT]],
    ['posted for a call that did not run', requiringAction([A]), [CONNECT, POST_A]],
    ['did not post the result of a alone', requiringAction([A]), [CONNECT, CALL_A]],
    [
      'wrong result type for a',
      requiringAction([A]),
      [CONNECT, CALL_A, ['post', { type: 'user.custom_tool_result', custom_tool_use_id: 'a' }]],
    ],
    [
      'changed the result of a',
      [...requiringAction([A]), [0, 'fail', 'send', 503]],
      [CONNECT, CALL_A, POST_A, ['sleep', 1_000], ['post', { ...RESULT_OF_A, is_error: true }]],
    ],
    ['read the session while stopping', [[0, 'archive']], [CONNECT, CLOSE, ['sleep', 500], CONNECT]],
    ['reconnected at', [], [CONNECT, CLOSE, CONNECT]],
    ['did not stop when the session ended', [[1_000, 'archive', false]], [CONNECT, SLEEP_100S]],
    ['did not read every event and yield every call', [[1_000, 'startTurn']], [CONNECT, SLEEP_100S]],
    ['stopped while the session was running', running(PRIMARY), [CONNECT]],
    ['stopped with a call left to run', requiringAction([A]), [CONNECT]],
    ['stopped without reading the history again', ENDED_TURN, [CONNECT, POST_A]],
    [
      'did not stop after a read that began after the countdown',
      ENDED_TURN,
      [CONNECT, ['sleep', 20_000], CLOSE, ['sleep', 500], CONNECT, CLOSE, ['sleep', 1_000], CONNECT],
    ],
  ])('reports the wrong action: %s', async (violation, steps, actions) => {
    expect(await violations(steps, performing(...actions))).toContain(violation);
  });

  test.each<[violation: string, maxCalls: number, actions: ScriptedAction[]]>([
    ['ran a over a limit on concurrent calls', 1, [CONNECT, CALL_C, CALL_A]],
    ['ran b over a limit on concurrent calls', 3, [CONNECT, CALL_A, CALL_B]],
    ['ran a before an older call', 1, [CONNECT, CALL_A]],
    ['ran b before an older call', 3, [CONNECT, CALL_B]],
    ['has not started a', 2, [CONNECT, CALL_C, SLEEP_100S]],
  ])('reports the wrong action with calls of two threads: %s', async (violation, maxCalls, actions) => {
    expect(await violations(TWO_THREADS, performing(...actions), maxCalls)).toContain(violation);
  });

  test.each([
    [CALL_C, CALL_A],
    [CALL_A, CALL_C],
  ])('lets the calls of two threads start in the order %s, %s', async (first, second) => {
    expect(await violations(TWO_THREADS, performing(CONNECT, first, second), 2)).not.toContain('ms: ran ');
  });

  test.each<[violation: string, steps: Step[], options: RunOptions<unknown>]>([
    ['yielded a, which is not waited on or was handled', requiringAction([A]), yielding([{}, {}])],
    ['wrong event for a', requiringAction([A]), yielding([{ name: 'other' }])],
    ['for a instead of', requiringAction([A]), yielding([{ posted: false }])],
    ['did not yield a call it ran', [...requiringAction([A]), [1_000, 'terminate']], yielding([])],
    ['has not yielded a', [...requiringAction([UNOWNED_A]), [1_000, 'sendMessage']], yielding([])],
    ['has not yielded a', [...DENIED_A, [0, 'processInput'], [1_000, 'sendMessage']], yielding([])],
    [
      'has not yielded a',
      [...requiringAction([DENY_A, B]), [0, 'interrupt'], [1_000, 'sendMessage']],
      yielding([]),
    ],
    [
      'yielded a, which is not waited on or was handled',
      [...DENIED_CHILD_A, [1_000, 'terminateThread']],
      yielding([{}], 5_000),
    ],
    ['did not post the result of a', RESUMED_AS_CHILD_A_ENDS, yielding([{}], 1)],
    ['did not post the result of a', RESUMED_BEFORE_THE_LAST_PAGE, { ...yielding([{}], 1), pageSize: 1 }],
    ['yielded a after an abort', [...requiringAction([A]), [1_000, 'abort']], yielding([{}], 5_000)],
    [
      'yielded a while stopping',
      [...requiringAction([UNOWNED_A]), [1_000, 'terminate']],
      yielding([{}], 5_000),
    ],
  ])('reports the wrong yield: %s', async (violation, steps, options) => {
    expect(await violations(steps, options)).toContain(violation);
  });

  test('lets a tool run at the instant of an abort', async () => {
    const steps = [...requiringAction([A_FOR_10S]), ...timed(1_000, [['abort'], ['sendMessage']])];

    expect(await violations(steps, performing(CONNECT, CALL_A))).not.toContain('has not aborted');
  });

  test('expects no call to run once events are reordered after the last read', async () => {
    const resolved = [...requiringAction([CHILD_A]), ...timed(0, [['terminateThread'], ['interrupt']])];
    const steps = [...resolved, ...timed(1_000, [['reorder'], ['interrupt'], ['interrupt']])];

    expect(await violations(steps, performing(CONNECT, ['sleep', 2_000]))).not.toContain('left to run');
  });

  test.each<[string, Step[], RunOptions<unknown>]>([
    [
      'expects no yield for a denial that follows the result of the call',
      [...DENIED_A, [0, 'interrupt'], [1_000, 'sendMessage']],
      yielding([]),
    ],
    [
      'accepts an unposted result when the thread resumes as the call ends',
      RESUMED_AS_CHILD_A_ENDS,
      { maxIdleMs: 20_000 },
    ],
    [
      'accepts an unposted result when the history with the resume is read to the end as the call ends',
      RESUMED_BEFORE_THE_LAST_PAGE,
      { maxIdleMs: 20_000, pageSize: 1 },
    ],
    [
      'accepts an unposted result when the history with the resume shows that the session ended',
      [...RESUMED_WHILE_DISCONNECTED, [1_502, 'terminate']],
      { maxIdleMs: 20_000 },
    ],
    [
      'expects the confirmation that a call ran with once the history has lost it',
      [
        ...requiringAction([{ ...ASK_A, ms: 10_000 }]),
        [0, 'confirm', 'a', 'allow'],
        ...timed(1_000, [['resume'], ['closeCall', 'a', 'agent.tool_result'], ['closeStream']]),
      ],
      { asyncTools: 'enabled', maxIdleMs: 20_000 },
    ],
  ])('%s', async (_, steps, options) => {
    expect(await violations(steps, options)).toBe('');
  });

  test.each<[violation: string, steps: Step[], options: RunOptions<unknown>]>([
    ['closed the stream, but the countdown ends at 20', ENDED_TURN, { maxIdleMs: 10_000 }],
    ['stopped early', ENDED_TURN, { maxIdleMs: 10_000 }],
    ['read the stream past the countdown', [...ENDED_TURN, [30_000, 'sendMessage']], { maxIdleMs: 40_000 }],
    ['did not stop when idle', ENDED_TURN, { maxIdleMs: 0 }],
    ['skipped a, which is unconfirmed or should run', requiringAction([A]), { tools: [] }],
    [
      'posted the result of a again at 50',
      [...requiringAction([A]), [0, 'fail', 'send', 503]],
      { random: 0 },
    ],
    [
      'stopped retrying the result of a',
      [...requiringAction([A]), [0, 'setLeaseTtl', 10_000], [0, 'fail', 'send', 503, 99], [1_000, 'abort']],
      {},
    ],
  ])('reports a runner with other settings than it expects: %s', async (violation, steps, options) => {
    expect(await violations(steps, options)).toContain(violation);
  });

  test.each<[string, Step[]]>([
    ['a call is listed again after the last reads', [[26_200, 'updateSessionStatus']]],
    [
      'a resolved call is listed and the idle of its thread was lost',
      timed(5_000, [['lose', 2], ['interrupt']]),
    ],
  ])('checks the runner against the events it was given when %s', async (_, then) => {
    const earlyEnd = [...requiringAction([CHILD_A]), ...timed(0, [['endTurn'], ['emitEarlyEndTurn']])];

    expect(await violations([...earlyEnd, ...then], { maxIdleMs: 20_000, latency: 1_000 })).toBe('');
  });
});

describe('the arbitraries', () => {
  const otherEvents = ['x', 'y', 'z'].map((type): Action => ['emitOtherEvent', type]);
  const otherEventsScheduleArb = scheduleArb([[1, ...otherEvents]], [1_000]);
  const progressScheduleArb = scheduleArb([[1, ...PROGRESS]], [1_000]);

  test.prop([otherEventsScheduleArb], { numRuns: 10 })(
    'a schedule applies only actions of its kinds after its first steps',
    async (steps) => {
      const trace = await run(steps, { until: 100_000 });

      const live = trace.steps.filter(([at]) => 0 < at && at < 100_000).map(([, action]) => action);
      expect(new Set(live)).toEqual(new Set(['emitOtherEvent']));
    },
  );

  test.prop([progressScheduleArb], { numRuns: 10 })(
    'a schedule gives each call its own ID',
    async (steps) => {
      const trace = await run(steps, { until: 100_000, skipDisabled: true, tools: [] });

      const calls = trace.steps.flatMap(([, action, ...args]) =>
        action === 'emitCalls' ? (args as Call[]) : [],
      );
      expect(new Set(calls.map(({ id }) => id)).size).toBe(calls.length);
    },
  );
});

test.each<[string, Step]>([
  ['no start', [0, 'sendResult', 'a']],
  ['another post', [0, 'fail', 'send', 503]],
  ['an end', [5_000, 'terminate']],
])('a run that differs by %s is observably different', async (_, difference) => {
  const plain = await run(requiringAction([call('a')]));

  const other = await run([...requiringAction([call('a')]), difference]);

  expect(observable(other)).not.toEqual(observable(plain));
});

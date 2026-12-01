import { isDeepStrictEqual } from 'node:util';
import { fc, test } from '@fast-check/vitest';
import { PRIMARY, call, type Call } from '../tools/fake-sessions-api';
import {
  ENVIRONMENT_KEY,
  secretOf,
  type Action,
  type FakeApi,
  type Fault,
  type Request,
  type Trace,
} from './fake-work-api';
import { failing, requiringAction, run, type RunOptions, type Step } from './schedules';
import {
  ACK,
  CALL,
  CLAIM,
  FIRST_RESPONSE_LOST,
  HEARTBEAT,
  POLL,
  READ,
  REQUEUED,
  SECOND_RESPONSE_LOST,
  STOP,
  scripted,
  sleeping,
  type ScriptedAction,
} from './scripted-worker';

const WORKERS = ['a', 'b'];
/** Long enough after the last fault for every backoff to finish. */
const RECOVERY_MS = 400_000;
const TEST_TIMEOUT_MS = 120_000;

const INTERVAL = 30_000;
const REQUEST_TIMEOUT = 30_000;
const CLAIM_TIMEOUT = 300_000;
const STOP_TIMEOUT = 60_000;
const SLACK = 100;

function times<const T>(count: number, ...items: T[]): T[] {
  return Array.from({ length: count }, () => items).flat();
}

function failures(kinds: string[], faults: Fault[], counts: number[], applied = [false]): Action[] {
  return WORKERS.flatMap((worker) =>
    kinds.flatMap((kind) =>
      faults.flatMap((fault) =>
        counts.flatMap((count) => applied.map((a): Action => ['fail', worker, kind, fault, count, a])),
      ),
    ),
  );
}

// A schedule fills in the calls of `emitCalls`.
const PROGRESS: Action[] = [['message'], ['emitCalls'], ['requireAction'], ['processInput'], ['endTurn']];
const UNUSUAL_ACTIONS: Action[] = [
  ['stopFromOutside', true],
  ['stopFromOutside', false],
  ['userInput'],
  ['expireLease'],
  ['interrupt'],
  ['closeStream'],
];
const FAULTS: Action[] = [
  ...failures(['ack', 'heartbeat', 'heartbeat', 'stop'], ['reset', 'hang', 503], [1, 2, 5], [false, true]),
  ...failures(['ack', 'heartbeat', 'stop'], [401, 409, 429], [1, 4]),
  ...failures(['poll'], ['reset', 503, 429], [1, 3], [false, true]),
  ...failures(['get', 'list', 'send', 'stream'], ['reset', 503], [3]),
  ...WORKERS.flatMap((worker) =>
    times(8, 20_000, 100_000, 400_000).map((ms): Action => ['disconnect', worker, ms]),
  ),
];
const RARE: Action[] = [
  ...WORKERS.map((worker): Action => ['cancel', worker]),
  ['blockEventLoop', 40_000],
  ['blockEventLoop', 400_000],
  ['expireTokens', 0],
  ['expireTokens', 200_000],
  ...failures(['heartbeat', 'get', 'list'], [403], [1]),
  ['terminate'],
  ['delete'],
];

const variantArb = fc
  .record({
    ttlSeconds: fc.constantFrom(300, 300, 60, 20),
    // Slow polls keep long schedules fast.
    emptyPollMs: fc.constant(12_000),
    issuesTokens: fc.constantFrom(true, true, false),
    acceptsEarlierHeartbeat: fc.boolean(),
    rejectsEarlierTokens: fc.boolean(),
    pollClaims: fc.constantFrom(false, false, true),
    stopsBeforeTokenExpiry: fc.boolean(),
    requeuesUnfinished: fc.boolean(),
  })
  .filter((variant) => variant.rejectsEarlierTokens || !variant.pollClaims);

function scheduleArb(
  kinds: Array<{ actions: Action[]; weight: number }>,
  gaps: number[],
): fc.Arbitrary<Step[]> {
  const stepArb = fc.record({
    candidates: fc.oneof(
      ...kinds.map(({ actions, weight }) => ({
        arbitrary: fc.array(fc.constantFrom(...actions), { minLength: 8, maxLength: 8 }),
        weight,
      })),
    ),
    calls: fc.array(fc.record({ ms: fc.constantFrom(0, 3_000, 40_000, 160_000), abortable: fc.boolean() }), {
      minLength: 1,
      maxLength: 3,
    }),
  });
  return fc
    .record({
      first: fc.array(stepArb, { maxLength: 6 }),
      live: fc.array(fc.tuple(fc.constantFrom(...gaps), stepArb), {
        minLength: 15,
        maxLength: 30,
        size: 'max',
      }),
    })
    .map(({ first, live }) => {
      let at = 0;
      return [...first.map((step) => [0, step] as const), ...live].map(
        ([gap, { candidates, calls }]): Step => {
          const filledIn = (api: FakeApi) =>
            calls.map((c, n) => call(`call_${api.session.calls.size + n}`, c));
          return [
            (at += gap),
            (api) =>
              candidates.map((a): Action => (a[0] === 'emitCalls' ? ['emitCalls', ...filledIn(api)] : a)),
          ];
        },
      );
    });
}

type Outcome = 'extended' | 'lost' | 'stopping' | 'stopped' | 'unknown';

class ItemRun {
  readonly worker: string;
  readonly cancelledAt: number;
  readonly heartbeats: Request[];
  readonly stops: Request[];
  readonly sessionRequests: Request[];
  readonly starts: Trace['starts'];

  constructor(
    readonly trace: Trace,
    readonly poll: Request,
    readonly requests: Request[],
    readonly endedAt: number,
  ) {
    this.worker = poll.client;
    this.cancelledAt = trace.cancelledAt[this.worker] ?? Infinity;
    this.heartbeats = this.#of('heartbeat');
    this.stops = this.#of('stop');
    this.sessionRequests = this.#of('get', 'list', 'send', 'stream');
    this.starts = trace.starts.filter(
      ({ at, worker }) => worker === this.worker && poll.at < at && at <= endedAt,
    );
  }

  *violations(): Generator<string> {
    yield* this.#wrongCredentials();
    if (this.#of('ack').at(-1)?.status !== 200) {
      if (this.requests.some(({ kind }) => kind !== 'ack')) yield 'used an item without an ack';
      return;
    }
    if (!this.heartbeats.length) {
      if (this.sessionRequests.length || this.starts.length) yield 'used an item without a heartbeat';
      if (this.endedAt < this.cancelledAt) yield 'sent no heartbeat for an acked item';
      return;
    }
    yield* this.#workWithoutLease();
    yield* this.#wrongHeartbeats();
    yield* this.stops.length ? this.#wrongStops() : this.#missingStop();
  }

  *#wrongCredentials(): Generator<string> {
    const token = [...this.trace.api.tokens.keys()].find(
      (token) => secretOf(token) === this.poll.body.secret,
    );
    for (const { kind, credential } of this.requests) {
      const expected = token && kind !== 'ack' ? token : ENVIRONMENT_KEY;
      if (credential !== expected) yield `wrong credential for ${kind}`;
    }
  }

  *#workWithoutLease(): Generator<string> {
    const claimedAt = this.#firstAt('extended');
    if (this.sessionRequests.some(({ at }) => at < claimedAt)) yield 'used the session before the claim';
    const leaseEndedAt = Math.min(this.#firstAt('lost', 'stopping', 'stopped'), this.cancelledAt);
    for (const { at, id } of this.starts) {
      if (at < claimedAt) yield `ran ${id} before the claim`;
      if (at > leaseEndedAt + SLACK) yield `ran ${id} after the lease ended`;
      if (at > Math.max(this.#expiresAt(at), this.#blockedUntil(at)) + REQUEST_TIMEOUT + SLACK) {
        yield `ran ${id} after the lease expired`;
      }
    }
  }

  *#wrongHeartbeats(): Generator<string> {
    const leaseEndedAt = this.#firstAt('lost', 'stopping', 'stopped');
    if (this.heartbeats.at(-1)!.at >= leaseEndedAt) yield 'sent a heartbeat after the lease ended';
    for (const [i, heartbeat] of this.heartbeats.entries()) {
      const nextAt = this.heartbeats[i + 1]?.at ?? this.stops[0]?.at ?? this.endedAt;
      const dueAt = this.#nextHeartbeatDueAt(heartbeat);
      const notDueAfter = Math.min(leaseEndedAt, this.cancelledAt, this.#expiresAt(dueAt));
      if (nextAt > Math.max(dueAt, this.#blockedUntil(nextAt)) + SLACK && notDueAfter > dueAt) {
        yield `no heartbeat at ${(dueAt / 1000).toFixed(1)}`;
      }
    }
  }

  *#wrongStops(): Generator<string> {
    const [first, last] = [this.stops[0]!, this.stops.at(-1)!];
    const latest = this.heartbeats.at(-1)!;
    if (latest.at > first.at) yield 'sent a heartbeat after the stop';
    if (first.at >= this.#firstAt('lost')) yield 'stopped an item that it does not hold';
    const lostAt =
      Math.max(this.#expiresAt(first.at), this.#blockedUntil(first.at)) + REQUEST_TIMEOUT + SLACK;
    if (Math.min(first.at, this.cancelledAt, this.#firstAt('stopping', 'stopped')) > lostAt) {
      yield 'stopped after the lease expired';
    }
    if (!this.stops.every(({ sent }) => isDeepStrictEqual(sent, { force: true }))) {
      yield 'stopped without force';
    }
    if (last.at > Math.max(first.at + STOP_TIMEOUT, this.#blockedUntil(last.at)) + SLACK) {
      yield 'stopped too late';
    }
    const stoppedRetrying = ['reset', 'hang', 409, 429, 503].includes(last.status) && this.stops.length < 6;
    if (stoppedRetrying && this.endedAt < first.at + STOP_TIMEOUT - SLACK) yield 'stopped retrying the stop';
  }

  *#missingStop(): Generator<string> {
    const latest = this.heartbeats.at(-1)!;
    if (this.#outcome(latest) === 'lost') return;
    // Heartbeats end with a cancel, and the lease can then expire while a tool still runs.
    const couldExtend = latest.status === 200 && this.endedAt < this.cancelledAt;
    if (couldExtend || this.endedAt < this.#expiresAt(this.endedAt) - SLACK) {
      yield 'neither stopped the item nor lost the lease';
    }
  }

  #of(...kinds: string[]): Request[] {
    return this.requests.filter(({ kind }) => kinds.includes(kind));
  }

  #outcome({ status, body }: Request): Outcome {
    if (status === 200) return body.lease_extended ? 'extended' : body.state;
    return [401, 403, 412].includes(status as number) ? 'lost' : 'unknown';
  }

  #firstAt(...outcomes: Outcome[]): number {
    const heartbeats = this.heartbeats.filter((heartbeat) => outcomes.includes(this.#outcome(heartbeat)));
    return Math.min(...heartbeats.map(({ respondedAt }) => respondedAt));
  }

  #expiresAt(now: number): number {
    const extension = this.heartbeats
      .filter((heartbeat) => this.#outcome(heartbeat) === 'extended' && heartbeat.respondedAt <= now)
      .at(-1);
    return extension ?
        extension.at + extension.body.ttl_seconds * 1000
      : this.heartbeats[0]!.at + CLAIM_TIMEOUT;
  }

  #nextHeartbeatDueAt({ at, status, body, respondedAt }: Request): number {
    if (status === 200) return Math.max(at + Math.min(body.ttl_seconds * 500, INTERVAL), respondedAt);
    return respondedAt + INTERVAL;
  }

  #blockedUntil(now: number): number {
    return Math.max(0, ...this.trace.blocked.filter(({ start }) => start <= now).map(({ end }) => end));
  }
}

function itemRuns(trace: Trace, worker: string): ItemRun[] {
  const requests = trace.requests.filter(({ client }) => client === worker);
  const polls = [...requests.keys()].filter((i) => requests[i]!.kind === 'poll');
  return polls.flatMap((start, n) => {
    const [poll, ...rest] = requests.slice(start, polls[n + 1]);
    if (poll!.status !== 200 || !poll!.body) return [];
    return new ItemRun(trace, poll!, rest, requests[polls[n + 1]!]?.at ?? trace.exited[worker]!);
  });
}

function violations(trace: Trace): string[] {
  const found = Object.entries(trace.errors).map(([worker, error]) => `${worker} threw ${error}`);
  for (const worker of Object.keys(trace.exited)) {
    for (const itemRun of itemRuns(trace, worker)) {
      for (const violation of itemRun.violations()) {
        found.push(`${worker}, polled at ${itemRun.poll.at}: ${violation}`);
      }
    }
  }

  const extensions = trace.of('heartbeat').filter(({ body }) => body?.lease_extended);
  for (const delivery of new Set(extensions.map((extension) => extension.delivery))) {
    const holders = extensions
      .filter((extension) => extension.delivery === delivery)
      .map(({ client }) => client);
    if (new Set(holders).size > 1) found.push(`two workers held delivery ${delivery}`);
  }
  return found;
}

function* unfinished(api: FakeApi, workers: string[]): Generator<string> {
  const { trace, item, session } = api;
  for (const worker of workers.filter((worker) => !(worker in trace.cancelledAt))) {
    const latest = trace
      .of('poll', 'heartbeat')
      .filter(({ client }) => client === worker)
      .at(-1)!;
    if (latest.at < api.now() - INTERVAL - SLACK) yield `${worker} neither polls nor holds the item`;
    if (latest.kind === 'poll' && item.state === 'queued' && item.inQueue) {
      yield `${worker} did not poll the queued item`;
    }
    const toolRuns = session.trace.returned.length < session.trace.starts.length;
    const batch = api.sessionWaitsForResult && !toolRuns ? session.threads[PRIMARY].batch : [];
    if (latest.kind === 'heartbeat' && !batch.every((id) => session.stateOf(id).results.size)) {
      yield `${worker} did not post results for the calls`;
    }
  }
}

async function runAndCheck(steps: Step[], { workers = WORKERS, ...options }: RunOptions = {}) {
  const end = Math.max(0, ...steps.map(([at]) => at));
  const found: string[] = [];
  const look = (api: FakeApi) => {
    found.push(...unfinished(api, workers));
    return [];
  };

  const trace = await run([...steps, [end + 1_000, 'clearFaults'], [end + RECOVERY_MS - 1_000, look]], {
    until: end + RECOVERY_MS,
    workers,
    skipDisabled: true,
    ...options,
  });

  return { trace, found: [...found, ...violations(trace)] };
}

const faultyScheduleArb = scheduleArb(
  [
    { actions: PROGRESS, weight: 12 },
    { actions: UNUSUAL_ACTIONS, weight: 6 },
    { actions: FAULTS, weight: 8 },
    { actions: RARE, weight: 1 },
  ],
  [...times(3, 250, 1_000, 5_000, 20_000), 61_000, 330_000],
);
const optionsArb = fc.record({
  variant: variantArb,
  maxIdleMs: fc.constantFrom(20_000, 20_000, 3_000, 0),
  latency: fc.constantFrom(0, 500, 2_000),
  random: fc.constantFrom(0, 0.5, 1),
});

test.prop([faultyScheduleArb, optionsArb], { numRuns: 150 })(
  'the oracle finds no violation in any schedule of actions and faults',
  async (steps, options) => {
    const { trace, found } = await runAndCheck(steps, options);

    expect(found, JSON.stringify(trace.steps)).toEqual([]);
  },
  TEST_TIMEOUT_MS,
);

describe('the oracle and the generator', () => {
  const SLEEP_UNTIL_CANCELLED = sleeping(999);
  const CALL_EXISTS = requiringAction([call('a')]);
  const SECOND_REFUSED = failing('heartbeat', 403, { after: 1 });

  test.each<[string, Step[], ScriptedAction[]]>([
    ['wrong credential for get', [], [...CLAIM, ['readWithKey']]],
    ['used an item without an ack', failing('ack', 'reset'), CLAIM],
    ['used an item without a heartbeat', [], [POLL, ACK, READ]],
    ['sent no heartbeat for an acked item', [], [POLL, ACK, STOP]],
    ['used the session before the claim', [], [POLL, ACK, READ, HEARTBEAT]],
    ['ran a before the claim', CALL_EXISTS, [POLL, ACK, CALL, HEARTBEAT]],
    [
      'ran a after the lease ended',
      [...CALL_EXISTS, [5_000, 'stopFromOutside']],
      [...CLAIM, sleeping(9), HEARTBEAT, sleeping(1), CALL],
    ],
    [
      'ran a after the lease ended',
      [...CALL_EXISTS, ...SECOND_REFUSED],
      [...CLAIM, HEARTBEAT, sleeping(1), CALL],
    ],
    ['sent a heartbeat after the lease ended', failing('heartbeat', 401), [...CLAIM, HEARTBEAT]],
    ['ran a after the lease expired', CALL_EXISTS, [...CLAIM, sleeping(331), CALL]],
    ['sent a heartbeat after the lease ended', REQUEUED, [...CLAIM, sleeping(9), HEARTBEAT, HEARTBEAT]],
    ['no heartbeat at 30.0', [], [...CLAIM, sleeping(31), HEARTBEAT]],
    ['no heartbeat at 30.0', failing('heartbeat', 503), [...CLAIM, sleeping(31), HEARTBEAT]],
    [
      'sent a heartbeat after the lease ended',
      SECOND_RESPONSE_LOST,
      [...CLAIM, HEARTBEAT, HEARTBEAT, HEARTBEAT],
    ],
    ['sent a heartbeat after the stop', [], [...CLAIM, STOP, HEARTBEAT]],
    ['stopped an item that it does not hold', REQUEUED, [...CLAIM, sleeping(9), HEARTBEAT, STOP]],
    ['stopped after the lease expired', [], [...CLAIM, sleeping(331), STOP]],
    ['stopped without force', [], [...CLAIM, ['stop', false]]],
    ['stopped too late', failing('stop', 503), [...CLAIM, STOP, sleeping(61), STOP]],
    ['stopped retrying the stop', failing('stop', 503), [...CLAIM, STOP]],
    ['neither stopped the item nor lost the lease', [], CLAIM],
    [
      'neither stopped the item nor lost the lease',
      failing('heartbeat', 503, { after: 1 }),
      [...CLAIM, READ, HEARTBEAT, sleeping(299)],
    ],
    ['a threw Error: failed', [], [POLL, ['do', () => Promise.reject(new Error('failed'))]]],
    ['a neither polls nor holds the item', [], [...CLAIM, SLEEP_UNTIL_CANCELLED]],
    ['a did not poll the queued item', [], [sleeping(390), POLL, SLEEP_UNTIL_CANCELLED]],
    ['a did not post results for the calls', CALL_EXISTS, [sleeping(390), ...CLAIM, SLEEP_UNTIL_CANCELLED]],
  ])('the oracle reports "%s" (%#)', async (violation, steps, script) => {
    const { found } = await runAndCheck(steps, { workers: ['a'], work: scripted(...script) });

    expect(found.join('\n')).toContain(violation);
  });

  test('the oracle reports two holders', async () => {
    const { found } = await runAndCheck([], { work: scripted(POLL, ['heartbeatUnconditionally']) });

    expect(found).toContain('two workers held delivery 0');
  });

  test.each<[string, Step[], ScriptedAction[]]>([
    ['served the item', CALL_EXISTS, [...CLAIM, READ, CALL, STOP]],
    ['got no response to its claim', FIRST_RESPONSE_LOST, [...CLAIM, HEARTBEAT]],
    ['got no response to a later heartbeat', SECOND_RESPONSE_LOST, [...CLAIM, HEARTBEAT, HEARTBEAT]],
    ['lost the lease', REQUEUED, [...CLAIM, sleeping(9), HEARTBEAT]],
    ['dropped an item whose ack failed', failing('ack', 'reset'), [POLL, ACK]],
    ['was refused', SECOND_REFUSED, [...CLAIM, HEARTBEAT]],
    [
      'had its event loop blocked',
      [...CALL_EXISTS, [5_000, 'blockEventLoop', 400_000]],
      [...CLAIM, sleeping(9), CALL, HEARTBEAT, STOP],
    ],
  ])('the oracle accepts a worker that %s', async (_, steps, script) => {
    const trace = await run(steps, { work: scripted(...script) });

    expect(violations(trace)).toEqual([]);
  });

  test.prop([scheduleArb([{ actions: PROGRESS, weight: 1 }], [1_000])], { numRuns: 10 })(
    'a schedule applies only actions of its kinds and gives each call its own ID',
    async (steps) => {
      const trace = await run(steps, { until: 31_000, skipDisabled: true });

      const names = trace.steps.map(([, name]) => name);
      const calls = trace.steps.flatMap(([, name, ...args]) =>
        name === 'emitCalls' ? (args as Call[]) : [],
      );
      expect([...PROGRESS.map(([name]) => name), 'cancel']).toEqual(expect.arrayContaining(names));
      expect(new Set(calls.map(({ id }) => id)).size).toBe(calls.length);
    },
  );
});

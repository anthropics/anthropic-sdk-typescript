import { getEventListeners } from 'node:events';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import Anthropic, { AnthropicError, AuthenticationError } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import { EnvironmentWorker } from '@anthropic-ai/sdk/lib/environments';
import { sessionsTokenFromSecret } from '@anthropic-ai/sdk/lib/environments/worker';
import type { AgentToolContext } from '@anthropic-ai/sdk/tools/agent-toolset/node';
import { CHILD, call, roughly, tool } from '../tools/fake-sessions-api';
import {
  ENVIRONMENT_KEY,
  SESSION,
  encoded,
  secretOf,
  skill,
  type Action,
  type Fault,
  type Trace,
  type Variant,
} from './fake-work-api';
import {
  DISPATCHED,
  ENDED_TURN,
  IDS,
  NO_CLIENT_RETRIES,
  capturing,
  failing,
  requeuedAndClaimed,
  requiringAction,
  run,
  type RunOptions,
  type Step,
  type WorkerOptions,
} from './schedules';
import { FIRST_RESPONSE_LOST } from './scripted-worker';

const A = call('a');
const B = call('b');
const ABORTABLE_A_FOR_40S = call('a', { ms: 40_000, abortable: true });
const CANCELLED: Step = [5_000, 'cancel', 'a'];
const STOPPING: Step = [5_000, 'stopFromOutside'];
const STOPPED: Step = [5_000, 'stopFromOutside', true];
const ONE_SKILL: Step = [0, 'attachSkills', 'one'];
const TWO_SKILLS: Step = [0, 'attachSkills', 'one', 'two'];
const RESULT_FAILS = [...requiringAction([A]), ...failing('send', 503, { times: 100 })];
const HANDLING = { handleItem: IDS };
const LOGGING_INFO = { clientOptions: { logLevel: 'info' } } as const;

const NO_CLEAR_RESPONSE: Fault[] = ['reset', 'hang', 'endless', 500, 503];
const VARIANTS: Partial<Variant>[] = [
  {},
  { issuesTokens: false },
  { acceptsEarlierHeartbeat: true },
  { rejectsEarlierTokens: true },
  { rejectsEarlierTokens: true, acceptsEarlierHeartbeat: true },
  { rejectsEarlierTokens: true, pollClaims: true },
];

function acceptsRepeatedHeartbeat(variant: Partial<Variant>) {
  return variant.acceptsEarlierHeartbeat || variant.pollClaims;
}

function workKinds(trace: Trace): string[] {
  const requests = trace.of('poll', 'ack', 'heartbeat', 'stop');
  return requests.filter((request) => request.kind !== 'poll' || request.body).map(({ kind }) => kind);
}

function pollsAfter(trace: Trace, at: number) {
  return trace.timesRoughly('poll').filter((time) => time! > at);
}

function subagent(version: string, ...skills: string[]) {
  return { type: 'agent', skills: skills.map((id) => skill(id, version)) };
}

function predefined(...skills: string[]) {
  return { type: 'enabled', predefined_agents: [subagent('2', ...skills)] };
}

function brokenTools(): never {
  throw new Error('the tools could not start');
}

let tmp: string;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-test-'));
  for (const name of ['WORK_ID', 'ENVIRONMENT_ID', 'SESSION_ID', 'ENVIRONMENT_KEY', 'WORK_SECRET']) {
    vi.stubEnv(`ANTHROPIC_${name}`, undefined);
  }
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('serving an item', () => {
  test.each(VARIANTS)(
    'the item is claimed, served and force-stopped when the session is idle: %j',
    async (variant) => {
      const steps: Step[] = [...requiringAction([A]), [1_000, 'processInput'], [2_000, 'endTurn']];

      const trace = await run(steps, { variant, maxIdleMs: 10_000 });

      expect(workKinds(trace)).toEqual(['poll', 'ack', 'heartbeat', 'stop']);
      expect(trace.started).toEqual([['a', 'a']]);
      expect(trace.of('stop')[0]!.sent).toEqual({ force: true });
      expect(trace.timesRoughly('stop')).toEqual([12_250]);
    },
  );

  describe.each<Fault>(['html', 'half_json'])('after a 200 with %s', (fault) => {
    test.each([
      ['poll', ['poll', 'ack', 'heartbeat', 'stop']],
      ['ack', ['poll', 'ack', 'poll', 'ack', 'heartbeat', 'stop']],
      ['heartbeat', ['poll', 'ack', 'heartbeat', 'heartbeat', 'stop']],
      ['send', ['poll', 'ack', 'heartbeat', 'stop']],
    ] as const)('the %s is sent again', async (kind, kinds) => {
      const steps: Step[] = [...requiringAction([A]), ...failing(kind, fault), [20_000, 'terminate']];

      const trace = await run(steps);

      expect(trace.statuses(kind).slice(0, 2)).toEqual([fault, 200]);
      expect(workKinds(trace)).toEqual(kinds);
      expect(trace.started).toEqual([['a', 'a']]);
      expect(trace.logged).not.toContain('work/undefined/ack');
      expect(trace.errors).toEqual({});
    });
  });

  test.each<Action>([['terminate'], ['archive'], ['delete'], ['cancel', 'a']])(
    'the item is stopped after %s',
    async (...ending) => {
      const trace = await run([...ENDED_TURN, [5_000, ...ending]]);

      expect(trace.timesRoughly('stop')).toEqual([5_000]);
      expect(trace.errors).toEqual({});
    },
  );

  test.each<[string, (worker: EnvironmentWorker, signal: AbortSignal) => Promise<void>, Step[]]>([
    ['run()', (worker, signal) => worker.run(signal), []],
    ['handleItem()', (worker, signal) => worker.handleItem({ ...IDS, signal }), [DISPATCHED]],
  ])("the signal given to %s ends it, and not the worker's", async (_, start, steps) => {
    const work = (client: Anthropic, { signal, ...options }: WorkerOptions) =>
      start(new EnvironmentWorker({ client, ...options, signal: AbortSignal.abort() }), signal!);

    const trace = await run(steps, { work, until: 20_000 });

    expect(trace.timesRoughly('stop')).toEqual([20_000]);
  });

  test.each<Action>([['cancel', 'a'], ['terminate']])(
    'the signal of the running call is aborted after %s',
    async (...ending) => {
      const trace = await run([...requiringAction([ABORTABLE_A_FOR_40S, B]), [20_000, ...ending]]);

      expect(trace.started).toEqual([['a', 'a']]);
      expect(trace.timesRoughly('send')[0]).toBe(20_000);
      expect(trace.timesRoughly('stop')).toEqual([20_000]);
    },
  );

  test.each<[string, Step[], RunOptions]>([
    ['the tools factory throws', [], { tools: brokenTools }],
    ['the read of the session is refused', failing('get', 403), {}],
    ['the runner is refused', failing('list', 403), {}],
  ])('the item is stopped and polling continues when %s', async (_, steps, options) => {
    const trace = await run([...requiringAction([A]), ...steps], options);

    expect(workKinds(trace)).toEqual(['poll', 'ack', 'heartbeat', 'stop']);
    expect(pollsAfter(trace, 5_000)).not.toEqual([]);
    expect(trace.errors).toEqual({});
  });

  test.each([{ type: 'healthcheck', id: SESSION }, { id: SESSION }, { type: 'a_future_type' }])(
    'an item with the data %j is stopped and polling continues',
    async (data) => {
      const trace = await run([[0, 'enqueue', SESSION, data]], { until: 9_000 });

      expect(trace.kinds.slice(0, 5)).toEqual(['poll', 'ack', 'heartbeat', 'stop', 'poll']);
      expect(trace.logs).toEqual([]);
    },
  );

  test('the failure of an item is logged', async () => {
    const trace = await run([], { tools: brokenTools, until: 5_000 });

    expect(trace.logged).toContain('the tools could not start');
  });

  test('run() resolves when an item fails after the signal was aborted', async () => {
    const trace = await run(failing('heartbeat', 403), { latency: 1_000, until: 2_500 });

    expect(trace.statuses('heartbeat')).toEqual([403]);
    expect(trace.errors).toEqual({});
  });

  test('run() rejects when polling is refused', async () => {
    const trace = await run([], { environmentKey: 'wrong' });

    expect(trace.errors['a']).toBeInstanceOf(AuthenticationError);
  });

  test('handling an item leaves no listener on the signal', async () => {
    const { signal } = new AbortController();

    await run([DISPATCHED, ...ENDED_TURN], { handleItem: { ...IDS, signal }, maxIdleMs: 1_000 });

    expect(getEventListeners(signal, 'abort')).toEqual([]);
  });
});

describe('claiming', () => {
  test.each<Fault>(['reset', 'hang', 'bug', 408, 409, 429, 503])(
    'nothing is read or run until a heartbeat succeeds after %s',
    async (fault) => {
      const trace = await run([...requiringAction([A]), ...failing('heartbeat', fault, { times: 2 })]);

      expect(trace.kinds.slice(0, 6).join()).toBe('poll,ack,heartbeat,heartbeat,heartbeat,get');
      expect(trace.started).toEqual([['a', 'a']]);
    },
  );

  test.each<[string, Step[], RunOptions, string]>([
    ['run() is already cancelled', [[0, 'cancel', 'a']], {}, ''],
    ['handleItem() is already cancelled', [DISPATCHED, [0, 'cancel', 'a']], HANDLING, 'stop'],
    ['the ack fails', failing('ack', 403), { until: 3_000 }, 'poll,ack,poll'],
    ['the ack is cancelled', failing('ack', 'hang'), { until: 5_000 }, 'poll,ack'],
    ['another worker claimed it first', [[0, 'otherWorkerClaims']], HANDLING, 'heartbeat'],
    ['it is stopped', [DISPATCHED, [0, 'stopFromOutside', true]], HANDLING, 'heartbeat,stop'],
    ['it is stopping', [DISPATCHED, [0, 'stopFromOutside']], HANDLING, 'heartbeat,stop'],
    ['the claim is cancelled', [], { latency: 1_000, until: 2_700 }, 'poll,ack,heartbeat,stop'],
    ['a failed claim is cancelled', failing('heartbeat', 503), { until: 300 }, 'poll,ack,heartbeat,stop'],
    ['the response to the claim is lost', FIRST_RESPONSE_LOST, HANDLING, 'heartbeat,heartbeat'],
  ])(
    'an item that is never served is stopped only if the worker may hold it: %s',
    async (_, steps, options, kinds) => {
      const trace = await run([...requiringAction([A]), ...steps], { ...options, ...LOGGING_INFO });

      expect(trace.kinds.join()).toBe(kinds);
      expect(trace.errors).toEqual({});
      expect(trace.logged).not.toContain('work item interrupted');
    },
  );

  test('the claim is tried for 300 seconds and the item is not stopped', async () => {
    const steps: Step[] = [...requiringAction([A]), DISPATCHED, [0, 'fail', 'a', 'heartbeat', 503, 999]];

    const trace = await run(steps, { ...HANDLING, until: 999_000 });

    expect(new Set(trace.kinds)).toEqual(new Set(['heartbeat']));
    expect(roughly(trace.exited['a'])).toBe(300_000);
  });
});

describe('keeping the lease', () => {
  test.each([
    { ttlSeconds: 300, times: [0, 30_000, 60_000] },
    { ttlSeconds: 60, times: [0, 30_000, 60_000] },
    { ttlSeconds: 20, times: [0, 10_000, 20_000] },
    { ttlSeconds: 1, times: [0, 500, 1_000] },
  ])(
    'with a TTL of $ttlSeconds seconds, heartbeats are sent at $times, counted from when one is sent',
    async ({ ttlSeconds, times }) => {
      const trace = await run([DISPATCHED], { ...HANDLING, variant: { ttlSeconds }, latency: 400 });

      expect(trace.timesRoughly('heartbeat').slice(0, 3)).toEqual(times);
    },
  );

  test('each heartbeat expects the time that the one before returned', async () => {
    const trace = await run([], { until: 70_000, maxIdleMs: 0 });

    const [first, second] = trace.of('heartbeat').map(({ body }) => body.last_heartbeat);
    expect(trace.of('heartbeat').map(({ expected }) => expected)).toEqual(['NO_HEARTBEAT', first, second]);
  });

  describe.each([
    { random: 0, times: [30_000, 30_500, 31_500, 33_500, 37_500, 45_500, 60_500, 75_500] },
    { random: 1, times: [30_000, 31_000, 33_000, 37_000, 45_000, 61_000, 91_000, 121_000] },
  ])('with a jitter of $random', ({ random, times }) => {
    test.each<Fault>(['reset', 'bug', 408, 409, 429, 500])(
      'a heartbeat that failed with %s is repeated with a backoff of at most 30 seconds',
      async (fault) => {
        const trace = await run(failing('heartbeat', fault, { after: 1, times: 7 }), { random });

        expect(trace.timesRoughly('heartbeat').slice(1, 9)).toEqual(times);
        expect(trace.timesRoughly('stop')).toEqual([200_000]);
      },
    );
  });

  test.each<Fault>(['hang', 'endless'])(
    'a heartbeat with a response that is a %s times out after 30 seconds',
    async (fault) => {
      const trace = await run(failing('heartbeat', fault, { after: 1 }));

      expect(trace.timesRoughly('heartbeat').slice(1, 3)).toEqual([30_000, 60_500]);
    },
  );

  describe.each(VARIANTS.filter(acceptsRepeatedHeartbeat))('%j', (variant) => {
    test.each(NO_CLEAR_RESPONSE)(
      'the lease is kept when the response to a heartbeat was lost to %s',
      async (fault) => {
        const lost = failing('heartbeat', fault, { after: 1, applied: true });

        const trace = await run([...lost, ...requiringAction([A], 100_000)], { variant });

        expect(trace.started).toEqual([['a', 'a']]);
        expect(trace.timesRoughly('stop')).toEqual([200_000]);
      },
    );
  });

  test.each<[string, Step[]]>([
    ['between heartbeats', [[10_000, 'blockEventLoop', 400_000]]],
    ['during a backoff', [...failing('heartbeat', 503, { at: 5_000 }), [30_200, 'blockEventLoop', 400_000]]],
  ])('the lease is kept when the event loop was blocked past the TTL %s', async (_, steps) => {
    const trace = await run([...steps, ...requiringAction([A], 40_000)], { until: 100_000 });

    expect(trace.started).toEqual([['a', 'a']]);
  });
});

describe('losing the lease', () => {
  test.each([3_600_000, -3_600_000])(
    'a change of the system time by %s ms does not move the heartbeats or the expiry',
    async (byMs) => {
      const steps: Step[] = [
        DISPATCHED,
        [35_000, 'fail', 'a', 'heartbeat', 503, 999],
        [500, 'changeSystemTime', byMs],
        [60_200, 'changeSystemTime', byMs],
      ];

      const trace = await run(steps, { ...HANDLING, latency: 1_000, maxIdleMs: 0, until: 999_000 });

      expect(trace.timesRoughly('heartbeat').slice(0, 3)).toEqual([0, 30_000, 60_000]);
      expect(roughly(trace.exited['a'])).toBe(330_000);
    },
  );

  test.each(VARIANTS)('the item is not stopped when it was queued again: %j', async (variant) => {
    const steps: Step[] = [DISPATCHED, STOPPED, [6_000, 'message']];

    const trace = await run(steps, { variant, handleItem: { ...IDS, workSecret: secretOf('token_0') } });

    expect(trace.statuses('heartbeat')).toEqual([200, 412]);
    expect(trace.kinds).not.toContain('stop');
    expect(roughly(trace.exited['a'])).toBe(30_000);
  });

  describe.each<Partial<Variant>>([{}, { acceptsEarlierHeartbeat: true }, { rejectsEarlierTokens: true }])(
    '%j',
    (variant) => {
      describe.each([false, true])('after a heartbeat with applied=%s', (applied) => {
        test.each<Fault>(['reset', 'hang', 500, 503])(
          'and %s, the lease of another worker is not extended',
          async (fault) => {
            const failed = failing('heartbeat', fault, { after: 1, applied });

            const trace = await run([...failed, ...requeuedAndClaimed(30_200)], { variant });

            expect(trace.statuses('heartbeat')).toEqual([200, fault, 412]);
            expect(trace.api.item).toMatchObject({ state: 'active', holder: 'other' });
          },
        );
      });
    },
  );

  describe.each(VARIANTS.filter((variant) => !acceptsRepeatedHeartbeat(variant)))('%j', (variant) => {
    test.each(NO_CLEAR_RESPONSE)(
      'the item is dropped without a stop when the response to a heartbeat was lost to %s',
      async (fault) => {
        const lost = failing('heartbeat', fault, { after: 1, applied: true });

        const trace = await run([...lost, ...requiringAction([A], 100_000)], { variant });

        expect(trace.statuses('heartbeat')).toEqual([200, fault, 412]);
        expect(trace.kinds).not.toContain('stop');
        expect(trace.started).toEqual([]);
      },
    );
  });

  test.each([300, 100])(
    'the lease is lost %s seconds, its TTL, after the last heartbeat that succeeded was sent',
    async (ttlSeconds) => {
      const steps: Step[] = [DISPATCHED, [35_000, 'fail', 'a', 'heartbeat', 503, 999]];
      const variant = { ttlSeconds };

      const trace = await run(steps, { ...HANDLING, variant, latency: 2_000, until: 999_000 });

      expect(roughly(trace.exited['a'])).toBe(30_000 + ttlSeconds * 1000);
      expect(trace.kinds).not.toContain('stop');
    },
  );

  test.each<[string, Step[], number[]]>([
    ['lost', requeuedAndClaimed(5_000), []],
    ['stopping', [STOPPING], [30_000]],
    ['stopped', [STOPPED], [30_000]],
    ['refused', failing('heartbeat', 403, { after: 1 }), []],
  ])(
    'the running call is stopped and no other starts when the lease ends as %s',
    async (_, ending, stops) => {
      const trace = await run([...requiringAction([ABORTABLE_A_FOR_40S, B]), ...ending]);

      expect(trace.started).toEqual([['a', 'a']]);
      expect(trace.timesRoughly('send')).toEqual(stops);
      expect(trace.of('send').flatMap(({ sent }) => sent.events)).toMatchObject(
        stops.map(() => ({ content: [{ text: expect.stringContaining("tool 'bash' was stopped") }] })),
      );
      expect(trace.timesRoughly('heartbeat')).toEqual([0, 30_000]);
      expect(trace.timesRoughly('stop')).toEqual(stops);
      expect(pollsAfter(trace, 1_000)[0]).toBe(30_000);
    },
  );
});

describe('being stopped or refused', () => {
  test.each([400, 401, 403, 404, 412])('the item is not stopped when a heartbeat gets %s', async (status) => {
    const trace = await run(failing('heartbeat', status, { after: 1 }));

    expect(workKinds(trace)).toEqual(['poll', 'ack', 'heartbeat', 'heartbeat']);
    expect(pollsAfter(trace, 1_000)[0]).toBe(30_000);
  });

  test.each([
    { at: 0, status: 401, errors: [{ status: 401 }] },
    { at: 0, status: 403, errors: [{ status: 403 }] },
    { at: 5_000, status: 401, errors: [] },
    { at: 5_000, status: 403, errors: [] },
    { at: 5_000, status: 412, errors: [] },
  ])(
    'handleItem() rejects with the refusal of the first heartbeat only: $status after $at',
    async ({ at, status, errors }) => {
      const trace = await run([DISPATCHED, [at, 'fail', 'a', 'heartbeat', status]], HANDLING);

      expect(Object.values(trace.errors)).toMatchObject(errors);
      expect(trace.statuses('heartbeat').at(-1)).toBe(status);
      expect(trace.kinds).not.toContain('stop');
    },
  );
});

describe('stopping the item', () => {
  test.each([
    { ending: STOPPING, heartbeats: [0, 30_000], stoppedAt: 100_000 },
    { ending: CANCELLED, heartbeats: [0], stoppedAt: 75_000 },
  ])('a late stop at $stoppedAt is sent without a heartbeat', async ({ ending, heartbeats, stoppedAt }) => {
    const close = () => sleep(70_000);

    const trace = await run([ending], { tools: [tool('bash', async () => '', close)] });

    expect(trace.timesRoughly('heartbeat')).toEqual(heartbeats);
    expect(trace.timesRoughly('stop')).toEqual([stoppedAt]);
  });

  test.each([
    { ms: 59_000, kinds: ['send', 'stop'] },
    { ms: 61_000, kinds: [] },
  ])(
    'after a cancel, a tool that ends at $ms of a 60-second lease is followed by $kinds',
    async ({ ms, kinds }) => {
      const steps = [...requiringAction([call('a', { ms })]), CANCELLED];

      const trace = await run(steps, { variant: { ttlSeconds: 60 } });

      expect(trace.of('send', 'stop').map(({ kind }) => kind)).toEqual(kinds);
    },
  );

  test.each([
    { ms: 179_000, posted: 'ran a', stoppedAt: 179_000 },
    { ms: 320_000, posted: "tool 'bash' was stopped", stoppedAt: 180_000 },
  ])(
    'after the lease ends at 30000 for an expiring token, a tool that ends at $ms allows a stop at $stoppedAt',
    async ({ ms, posted, stoppedAt }) => {
      const steps: Step[] = [...requiringAction([call('a', { ms })]), [1_000, 'expireTokens', 300_000]];

      const trace = await run(steps, { variant: { stopsBeforeTokenExpiry: true }, until: 310_000 });

      expect(trace.api.session.trace.textsSent('a')).toEqual([expect.stringContaining(posted)]);
      expect(trace.of('send', 'stop')).toMatchObject([{ status: 200 }, { status: 200 }]);
      expect(trace.timesRoughly('stop')).toEqual([stoppedAt]);
    },
  );

  test('a worker cancelled during the backoff of a heartbeat stops the item at once', async () => {
    const trace = await run(failing('heartbeat', 503, { at: 5_000, times: 999 }), { until: 30_200 });

    expect(trace.timesRoughly('heartbeat')).toEqual([0, 30_000]);
    expect(trace.timesRoughly('stop')).toEqual([30_200]);
  });

  test('a worker cancelled during a heartbeat does not stop an item that the response shows as lost', async () => {
    const steps: Step[] = [DISPATCHED, ...requeuedAndClaimed(5_000)];

    const trace = await run(steps, { ...HANDLING, latency: 2_000, until: 30_500 });

    expect(trace.statuses('heartbeat')).toEqual([200, 412]);
    expect(trace.kinds).not.toContain('stop');
  });

  test.each([
    { after: 0, until: 500 },
    { after: 1, until: 30_500 },
  ])('a worker cancelled at $until waits 5 seconds for a heartbeat', async ({ after, until }) => {
    const trace = await run([DISPATCHED, ...failing('heartbeat', 'hang', { after })], { ...HANDLING, until });

    expect(trace.timesRoughly('stop')).toEqual([until + 5_000]);
  });

  test.each<[Fault, number, number]>([
    ['reset', 6, 20_500],
    ['hang', 5, 65_000],
    ['endless', 1, 65_000],
    ['bug', 1, 5_000],
    [403, 1, 5_000],
    [503, 6, 20_500],
  ])('a stop that fails with %s is tried %s times, until %s, and logged', async (fault, tries, exit) => {
    const steps = [DISPATCHED, ...failing('stop', fault, { times: 99 })];

    const trace = await run(steps, { ...HANDLING, until: 5_000, ...NO_CLIENT_RETRIES });

    expect(trace.of('stop')).toHaveLength(tries);
    expect(roughly(trace.exited['a'])).toBe(exit);
    expect(trace.errors).toEqual({});
    expect(trace.logged).toContain('stop failed');
  });

  test('a stop that gets a 409 is not logged', async () => {
    const trace = await run([DISPATCHED, ...failing('stop', 409, { times: 99 })], {
      ...HANDLING,
      until: 5_000,
    });

    expect(trace.statuses('stop')).toContain(409);
    expect(trace.logged).not.toContain('stop failed');
  });
});

describe('retrying results', () => {
  test.each<[Step, number, number[]]>([
    [[5_000, 'terminate'], 10_000, [10_000]],
    [[20_000, 'terminate'], 15_500, [20_000]],
    [[5_000, 'cancel', 'a'], 7_500, []],
    [[20_000, 'cancel', 'a'], 15_500, [20_000]],
  ])('after %j, a failing result is not retried after the lease TTL', async (ending, lastAttempt, stops) => {
    const trace = await run([...RESULT_FAILS, ending], { variant: { ttlSeconds: 10 }, ...NO_CLIENT_RETRIES });

    expect(trace.timesRoughly('send').at(-1)).toBe(lastAttempt);
    expect(trace.timesRoughly('stop')).toEqual(stops);
  });

  test.each<[string, Step, number]>([
    ['30 seconds after the worker was cancelled', CANCELLED, 35_000],
    ['30 seconds after the lease ended', STOPPING, 60_000],
  ])('a failing result is retried for %s', async (_, ending, stoppedAt) => {
    const trace = await run([...RESULT_FAILS, ending], {
      variant: { ttlSeconds: 100 },
      ...NO_CLIENT_RETRIES,
    });

    expect(trace.timesRoughly('stop')).toEqual([stoppedAt]);
  });

  test.each<Fault>([503, 'hang'])('a result that fails with %s is dropped with the lease', async (fault) => {
    const steps = [
      ...requiringAction([A]),
      ...failing('send', fault, { times: 100 }),
      ...requeuedAndClaimed(5_000),
    ];

    const trace = await run(steps, NO_CLIENT_RETRIES);

    expect(trace.timesRoughly('send').at(-1)).toBe(15_500);
    expect(pollsAfter(trace, 1_000)[0]).toBe(30_000);
  });

  test.each<[string, Step]>([
    ['for a retry', [500, 'terminate']],
    ['when the runner stops', [32_000, 'cancel', 'a']],
  ])('the retry window shrinks with the lease TTL %s', async (_, stop) => {
    const trace = await run([...RESULT_FAILS, [20_000, 'setTtl', 40], stop], NO_CLIENT_RETRIES);

    expect(trace.timesRoughly('send')).toEqual([0, 500, 1_500, 3_500, 7_500, 15_500, 30_500, 40_000]);
  });
});

describe('reading the session', () => {
  test.each<Fault>(['reset', 'cut_off', 429, 503])(
    'a read that failed with %s is repeated',
    async (fault) => {
      const trace = await run([...requiringAction([A]), [0, 'fail', 'a', 'get', fault, 9]]);

      expect(trace.started).toEqual([['a', 'a']]);
    },
  );

  test.each([
    { random: 0, times: [0, 500, 1_500, 3_500, 7_500, 11_500] },
    { random: 0.999_999, times: [0, 1_000, 3_000, 7_000, 15_000, 23_000] },
  ])('with a jitter of $random, a failing read is sent at $times', async ({ random, times }) => {
    const steps = [DISPATCHED, ...failing('get', 503, { times: 5 })];

    const trace = await run(steps, { ...HANDLING, ...NO_CLIENT_RETRIES, random });

    expect(trace.timesRoughly('get').slice(0, 6)).toEqual(times);
  });

  test.each<Fault>(['hang', 'endless'])('after %s, a read is repeated in 30 seconds', async (fault) => {
    const trace = await run([DISPATCHED, ...failing('get', fault, { times: 2 })], {
      ...HANDLING,
      random: 0,
    });

    expect(trace.timesRoughly('get').slice(0, 3)).toEqual([0, 30_500, 61_500]);
  });

  test('a web page in place of the session is a failed read', async () => {
    const trace = await run([DISPATCHED, ONE_SKILL, ...failing('get', 'html')], {
      ...HANDLING,
      until: 5_000,
    });

    expect(trace.kinds.slice(0, 4)).toEqual(['heartbeat', 'get', 'get', 'skill']);
  });

  test.each<[string, Fault, Step, number]>([
    ['the lease ends', 503, STOPPING, 30_000],
    ['the lease ends', 'cut_off', STOPPING, 30_000],
    ['the worker is cancelled', 503, CANCELLED, 5_000],
    ['the worker is cancelled', 'endless', CANCELLED, 5_000],
  ])('the read ends without an error when %s, after %s', async (_, fault, ending, stoppedAt) => {
    const trace = await run([DISPATCHED, [0, 'fail', 'a', 'get', fault, 999], ending], HANDLING);

    expect(trace.timesRoughly('stop')).toEqual([stoppedAt]);
    expect(trace.errors).toEqual({});
  });

  test.each([undefined, secretOf('token_0')])(
    'the item of a terminated session is stopped without setup, with the secret %s',
    async (workSecret) => {
      const steps: Step[] = [DISPATCHED, ONE_SKILL, [0, 'attachMemory', {}, tmp], [0, 'terminate']];

      const trace = await run(steps, { handleItem: { ...IDS, workSecret }, tools: brokenTools });

      expect(trace.kinds).toEqual(['heartbeat', 'get', 'stop']);
      expect(trace.errors).toEqual({});
    },
  );

  test.each(['rescheduling', 'running', 'idle', 'a_future_status'])(
    'the calls of a session that is %s run',
    async (status) => {
      const trace = await run([...requiringAction([A]), [0, 'setRetrievedStatus', status]], { until: 5_000 });

      expect(trace.started).toEqual([['a', 'a']]);
    },
  );
});

describe('tools and skills', () => {
  test('the tools factory is called for each item with a context of its own', async () => {
    const contexts: AgentToolContext[] = [];
    const given = { workdir: tmp, maxFileBytes: 9 };

    await run([...ENDED_TURN, [70_000, 'message']], {
      ...given,
      maxIdleMs: 1_000,
      tools: capturing(contexts),
    });

    expect(contexts).toMatchObject(Array(2).fill({ ...given, session: { id: SESSION } }));
    expect(contexts[0]).not.toBe(contexts[1]);
  });

  test('the workdir is the current directory at construction by default', async () => {
    const contexts: AgentToolContext[] = [];
    const atConstruction = process.cwd();
    const work = (client: Anthropic, options: WorkerOptions) => {
      const worker = new EnvironmentWorker({ client, ...options });
      vi.spyOn(process, 'cwd').mockReturnValue(tmp);
      return worker.run();
    };

    await run([], { until: 1_000, tools: capturing(contexts), workdir: undefined, work });

    expect(contexts).toMatchObject([{ workdir: atConstruction }]);
  });

  test('the default tools are the agent toolset in the workdir', async () => {
    fs.writeFileSync(path.join(tmp, 'note.txt'), 'hello');
    const read = call('a', { name: 'read', extra: { input: { file_path: 'note.txt' } } });

    const trace = await run(requiringAction([read]), { until: 5_000, tools: undefined, workdir: tmp });

    expect(trace.of('send')[0]!.init.body).toContain('hello');
  });

  test('skills are available to the tools and removed afterward', async () => {
    const skills = path.join(tmp, 'skills');
    const tools = [tool('bash', async () => fs.readdirSync(skills).join())];

    const trace = await run([...requiringAction([A]), TWO_SKILLS], { until: 5_000, tools, workdir: tmp });

    expect(trace.of('send')[0]!.init.body).toContain('one,two');
    expect(fs.readdirSync(skills)).toEqual([]);
  });

  describe.each<[string, Step, number]>([
    ['the lease ends', STOPPING, 30_000],
    ['the worker is cancelled', CANCELLED, 5_000],
  ])('when %s', (_, ending, stoppedAt) => {
    test.each<[string, Fault]>([
      ['skill', 'hang'],
      ['skill_content', 'hang'],
      ['skill_content', 'endless'],
    ])('a %s request that is a %s is interrupted and the skills are removed', async (kind, fault) => {
      const steps = [TWO_SKILLS, ...failing(kind, fault, { after: 1 }), ending];
      const tools = vi.fn(() => []);

      const trace = await run(steps, { until: 60_000, workdir: tmp, tools });

      expect(trace.timesRoughly('stop')).toEqual([stoppedAt]);
      expect(fs.readdirSync(path.join(tmp, 'skills'))).toEqual([]);
      expect(tools).not.toHaveBeenCalled();
      expect(trace.logged).not.toContain('failed to download skill');
    });
  });

  test('the calls run when a skill cannot be downloaded', async () => {
    const trace = await run([...requiringAction([A]), ONE_SKILL, ...failing('skill', 403)], { until: 5_000 });

    expect(trace.started).toEqual([['a', 'a']]);
  });

  test.each<[unknown, string[]]>([
    [
      {
        type: 'coordinator',
        agents: [subagent('2', 'two', 'one'), { type: 'advisor' }, subagent('3', 'two', 'three')],
      },
      ['one/latest', 'two/2', 'three/3'],
    ],
    [
      { type: 'multiagent_20261001', subagents: predefined('two'), workflows: predefined('one', 'three') },
      ['one/latest', 'two/2', 'three/2'],
    ],
    [
      { type: 'multiagent_20261001', subagents: { type: 'disabled' }, workflows: predefined('three') },
      ['one/latest', 'three/2'],
    ],
    [{ type: 'a_future_type' }, ['one/latest']],
  ])(
    'the skills of subagents are downloaded once, after those of the agent: %j',
    async (multiagent, downloaded) => {
      const trace = await run([ONE_SKILL, [0, 'setMultiagent', multiagent]], { until: 5_000 });

      expect(trace.of('skill').map(({ url }) => url.pathname)).toEqual(
        downloaded.map((name) => `/v1/skills/${name.replace('/', '/versions/')}`),
      );
    },
  );

  test('heartbeats continue while skills download', async () => {
    const trace = await run([ONE_SKILL, ...failing('skill_content', 'hang')], { until: 70_000 });

    expect(trace.timesRoughly('heartbeat')).toEqual([0, 30_000, 60_000]);
  });
});

describe('credentials and headers', () => {
  test('each request has the credential for its kind and names the helper that sends it', async () => {
    const trace = await run([...requiringAction([A]), ONE_SKILL], { until: 5_000 });

    expect(
      trace.requests.map((r) => `${r.kind} ${r.credential} ${r.headers.get('x-stainless-helper')}`),
    ).toEqual([
      'poll env_key environments-work-poller',
      'ack env_key environments-work-poller',
      'heartbeat token_0 environments-worker',
      'get token_0 environments-worker',
      'skill token_0 environments-worker',
      'skill_content token_0 environments-worker',
      'stream token_0 environments-worker, session-tool-runner',
      'get token_0 environments-worker, session-tool-runner',
      'list token_0 environments-worker, session-tool-runner',
      'send token_0 environments-worker, session-tool-runner',
      'stop token_0 environments-worker',
    ]);
  });

  test.each<[string, unknown]>([
    ['null', null],
    ['absent', undefined],
    ['empty', ''],
    ['not a string', 7],
    ['not base64', '!!! not base64 !!!'],
    ['not ASCII', 'é'],
    ['not text', Buffer.from([0xff, 0xfe, 0xfd]).toString('base64url')],
    ['not JSON', Buffer.from('plain text').toString('base64url')],
    ['null JSON', encoded(null)],
    ['not an object', encoded(['token_0'])],
    ['without a token', encoded({ other_token: 'token_0' })],
    ['with an empty token', encoded({ sessions_token: '' })],
    ['with a token that is not a string', encoded({ sessions_token: 7 })],
  ])('the item uses the environment key when its secret is %s', async (_, secret) => {
    const trace = await run([...requiringAction([A]), [0, 'setSecret', secret]], { until: 5_000 });

    expect(trace.started).toEqual([['a', 'a']]);
    expect(trace.valuesOf('authorization')).toEqual([`Bearer ${ENVIRONMENT_KEY}`]);
  });

  const PAYLOAD = Buffer.from(JSON.stringify({ sessions_token: 'token_0', x: '>>>???' }));

  test.each([
    PAYLOAD.toString('base64url'),
    PAYLOAD.toString('base64url') + '==',
    PAYLOAD.toString('base64'),
  ])('sessionsTokenFromSecret() finds the token in %s', (secret) => {
    expect(sessionsTokenFromSecret(secret)).toBe('token_0');
  });

  test.each([
    { secret: 'not a payload', warned: true },
    { secret: secretOf(''), warned: true },
    { secret: null, warned: false },
    { secret: secretOf('token_0'), warned: false },
  ])('the secret $secret is warned about: $warned', async ({ secret, warned }) => {
    const trace = await run([[0, 'setSecret', secret]], { until: 5_000 });

    expect(trace.logged.includes('no sessions token could be extracted')).toBe(warned);
  });

  test.each([secretOf('token_0'), 'not a payload'])('the secret %s is never logged', async (secret) => {
    const steps: Step[] = [[0, 'setSecret', secret], ...failing('list', 403), ...failing('stop', 403)];

    const trace = await run(steps, { until: 5_000, ...LOGGING_INFO });

    expect(trace.logged).not.toContain(secret);
    expect(trace.logged).not.toContain('token_0');
  });

  test('the API key and custom credentials of the client are never sent', async () => {
    const defaultHeaders = { Authorization: 'Bearer other', 'X-Api-Key': 'other' };

    const trace = await run(requiringAction([A]), { until: 5_000, clientOptions: { defaultHeaders } });

    expect(trace.valuesOf('authorization')).toEqual([`Bearer ${ENVIRONMENT_KEY}`, 'Bearer token_0']);
    expect(trace.valuesOf('x-api-key')).toEqual([null]);
  });

  test('every request has the headers of requestOptions, and polls name the given worker', async () => {
    const options = { requestOptions: { headers: { 'x-trace-id': 'trace' } }, workerId: 'worker_7' };
    const memory: Step = [0, 'attachMemory', { 'note.md': 'v1' }, path.join(tmp, 'notes')];

    const trace = await run([ONE_SKILL, memory, ...requiringAction([A])], { until: 5_000, ...options });

    expect(trace.kinds).toEqual(expect.arrayContaining(['skill', 'skill_content', 'memory_read', 'send']));
    expect(trace.valuesOf('x-trace-id')).toEqual(['trace']);
    expect(trace.valuesOf('anthropic-worker-id')).toEqual(['worker_7', null]);
  });

  test('the signal of requestOptions is ignored', async () => {
    const requestOptions = { signal: AbortSignal.abort() };

    const trace = await run(requiringAction([A]), { until: 5_000, requestOptions });

    expect(trace.started).toEqual([['a', 'a']]);
    expect(trace.api.item.state).toBe('stopped');
  });
});

describe('handleItem()', () => {
  test('serves one item without polling', async () => {
    const steps: Step[] = [DISPATCHED, ...requiringAction([A]), [1_000, 'processInput'], [2_000, 'endTurn']];

    const trace = await run(steps, { ...HANDLING, maxIdleMs: 5_000 });

    expect(trace.started).toEqual([['a', 'a']]);
    expect(workKinds(trace)).toEqual(['heartbeat', 'stop']);
    expect(trace.cancelledAt).toEqual({});
  });

  test.each([
    { handleItem: {}, variables: IDS },
    { handleItem: { workId: '', environmentId: '', sessionId: '' }, variables: IDS },
    { handleItem: IDS, variables: { workId: 'other', environmentId: 'other', sessionId: 'other' } },
  ])('takes the IDs from its options or else the environment: %j', async ({ handleItem, variables }) => {
    vi.stubEnv('ANTHROPIC_WORK_ID', variables.workId);
    vi.stubEnv('ANTHROPIC_ENVIRONMENT_ID', variables.environmentId);
    vi.stubEnv('ANTHROPIC_SESSION_ID', variables.sessionId);

    const trace = await run([DISPATCHED, ...requiringAction([A])], { handleItem, environmentId: 'other' });

    expect(trace.started).toEqual([['a', 'a']]);
  });

  test.each([
    { option: { environmentKey: 'option' }, ofWorker: 'worker', key: 'variable', credential: 'option' },
    { option: {}, ofWorker: 'worker', key: 'variable', credential: 'worker' },
    { option: {}, key: 'variable', credential: 'variable' },
    { option: { environmentKey: '' }, ofWorker: 'worker', key: 'variable', credential: 'worker' },
    { option: { environmentKey: '' }, ofWorker: '', key: 'variable', credential: 'variable' },
    { option: { workSecret: secretOf('option') }, secret: secretOf('variable'), credential: 'option' },
    { option: { environmentKey: 'option' }, secret: secretOf('variable'), credential: 'variable' },
    { option: { workSecret: '' }, secret: secretOf('variable'), credential: 'variable' },
    { option: { workSecret: secretOf('option') }, credential: 'option' },
    { option: { workSecret: 'not a payload' }, ofWorker: 'worker', credential: 'worker' },
  ])('picks its credential: %j', async ({ option, ofWorker, key, secret, credential }) => {
    vi.stubEnv('ANTHROPIC_ENVIRONMENT_KEY', key);
    vi.stubEnv('ANTHROPIC_WORK_SECRET', secret);

    const trace = await run([], { handleItem: { ...IDS, ...option }, environmentKey: ofWorker });

    expect(trace.valuesOf('authorization')).toEqual([`Bearer ${credential}`]);
  });

  test.each([
    [{ workId: undefined }, 'workId is required — pass it or set ANTHROPIC_WORK_ID'],
    [{ environmentId: '' }, 'environmentId is required — pass it or set ANTHROPIC_ENVIRONMENT_ID'],
    [{ sessionId: undefined }, 'sessionId is required — pass it or set ANTHROPIC_SESSION_ID'],
    [{}, 'environmentKey is required when there is no work secret'],
    [{ environmentKey: '' }, 'environmentKey is required when there is no work secret'],
    [{ workSecret: 'not a payload' }, 'carries no sessions token and no environment key is set'],
    [{ workSecret: 'x', environmentKey: '' }, 'carries no sessions token and no environment key is set'],
    [{ workSecret: secretOf('') }, 'carries no sessions token and no environment key is set'],
  ])('rejects without a request when given %j', async (option, message) => {
    const trace = await run([], { handleItem: { ...IDS, ...option }, environmentKey: undefined });

    expect(trace.errors['a']).toBeInstanceOf(AnthropicError);
    expect(String(trace.errors['a'])).toContain(message);
    expect(trace.requests).toEqual([]);
  });

  test.each<[string, Step[], RunOptions, object]>([
    ['the session was deleted', [[0, 'delete']], {}, { status: 404 }],
    ['the tools factory throws', [], { tools: brokenTools }, { message: 'the tools could not start' }],
    ['the runner is refused', failing('list', 403), {}, { status: 403 }],
  ])('stops the item and rejects when %s', async (_, steps, options, error) => {
    const trace = await run([DISPATCHED, ...steps], { ...HANDLING, ...options });

    expect(trace.errors['a']).toMatchObject(error);
    expect(trace.api.item.state).toBe('stopped');
  });

  test.each<[string, Step[]]>([
    ['the lease is lost', requeuedAndClaimed(5_000)],
    ['the item is stopping', [STOPPING]],
  ])('resolves when %s', async (_, steps) => {
    const trace = await run([DISPATCHED, ...steps], HANDLING);

    expect(trace.cancelledAt).toEqual({});
    expect(trace.errors).toEqual({});
  });

  test.each([
    { refused: 'stop', at: 15_000 },
    { refused: 'heartbeat', at: 28_500 },
  ])('logs a failure when its credential has ended, as a $refused shows', async ({ refused, at }) => {
    const steps: Step[] = [
      DISPATCHED,
      [at, 'fail', 'a', 'stream', 404],
      [at, 'fail', 'a', refused, 401],
      [at, 'closeStream'],
    ];

    const trace = await run(steps, { ...HANDLING, latency: 2_000 });

    expect(trace.cancelledAt).toEqual({});
    expect(trace.errors).toEqual({});
    expect(trace.logged).toMatch(/work item failed after its lease was lost.*404/);
  });
});

describe('options', () => {
  test.each(['environmentId', 'environmentKey'])('run() needs %s', async (missing) => {
    const trace = await run([], { [missing]: undefined });

    expect(String(trace.errors['a'])).toContain('environmentId and environmentKey are required');
    expect(trace.requests).toEqual([]);
  });

  test.each([true, false])('unrestrictedPaths=%s is rejected', (unrestrictedPaths) => {
    const client = new Anthropic({ apiKey: 'key' });

    expect(() => new EnvironmentWorker({ client, unrestrictedPaths })).toThrow('is no longer supported');
    expect(() => client.beta.environments.work.worker({ unrestrictedPaths })).toThrow('no longer supported');
  });

  test.each([
    { maxIdleMs: undefined, stoppedAt: 60_250 },
    { maxIdleMs: 7_000, stoppedAt: 7_250 },
    { maxIdleMs: 0, stoppedAt: 200_000 },
  ])('with maxIdleMs=$maxIdleMs, an idle item is stopped at $stoppedAt', async ({ maxIdleMs, stoppedAt }) => {
    const trace = await run(ENDED_TURN, { maxIdleMs });

    expect(trace.timesRoughly('stop')).toEqual([stoppedAt]);
  });

  test.each([3_600_000, -3_600_000])(
    'a change of the system time by %s ms does not move the stop of an idle item',
    async (byMs) => {
      const trace = await run([...ENDED_TURN, [5_000, 'changeSystemTime', byMs], [6_000, 'closeStream']]);

      expect(trace.timesRoughly('stop')).toEqual([60_500]);
    },
  );

  test.each([
    { maxConcurrentCalls: undefined, startedAt: 40_000 },
    { maxConcurrentCalls: 2, startedAt: 1_000 },
    { maxConcurrentCalls: null, startedAt: 1_000 },
  ])(
    'with maxConcurrentCalls=$maxConcurrentCalls, the call of a second thread starts at $startedAt',
    async ({ maxConcurrentCalls, startedAt }) => {
      const first = requiringAction([call('a', { thread: CHILD, ms: 40_000 })]);

      const trace = await run([...first, [1_000, 'emitCalls', B]], { maxConcurrentCalls, until: 60_000 });

      expect(trace.starts.map(({ at }) => roughly(at))).toEqual([0, startedAt]);
    },
  );

  test('maxConcurrentCalls below 1 is rejected', () => {
    const client = new Anthropic({ apiKey: 'key' });

    expect(() => new EnvironmentWorker({ client, maxConcurrentCalls: 0 })).toThrow(RangeError);
  });

  test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'invalid toolTimeoutMs %s is rejected with RangeError',
    (toolTimeoutMs) => {
      const client = new Anthropic({ apiKey: 'key' });

      expect(() => new EnvironmentWorker({ client, toolTimeoutMs })).toThrow(RangeError);
    },
  );

  test('toolTimeoutMs is forwarded to AgentToolContext.maxBashTimeoutMs and SessionToolRunner', async () => {
    const contexts: AgentToolContext[] = [];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-timeout-'));
    try {
      await run([...ENDED_TURN, [70_000, 'message']], {
        workdir: tmp,
        toolTimeoutMs: 600_000,
        maxIdleMs: 1_000,
        tools: capturing(contexts),
      });

      expect(contexts).toMatchObject(
        Array(2).fill({ workdir: tmp, maxBashTimeoutMs: 600_000, session: { id: SESSION } }),
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('toolTimeoutMs controls when long-running calls are stopped by the worker runner', async () => {
    const allowed = await run(requiringAction([call('a', { ms: 500_000 })]), {
      ...HANDLING,
      toolTimeoutMs: 600_000,
      until: 700_000,
    });

    expect(allowed.timesRoughly('send')).toEqual([500_000]);
    expect(allowed.of('send')[0]!.init.body).toContain('ran a');

    const capped = await run(requiringAction([call('a', { ms: 500_000, abortable: true })]), {
      ...HANDLING,
      toolTimeoutMs: 400_000,
      until: 700_000,
    });

    expect(capped.timesRoughly('send')).toEqual([400_000]);
    expect(capped.of('send')[0]!.init.body).toContain('timed out');
  });
});

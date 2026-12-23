import { getEventListeners } from 'node:events';
import Anthropic, { AnthropicError } from '@anthropic-ai/sdk';
import { backoff, jitter, isStatus, is4xx, isFatal4xx } from '@anthropic-ai/sdk/lib/environments';
import { APIError } from '@anthropic-ai/sdk/core/error';
import { roughly } from '../tools/fake-sessions-api';
import { ENVIRONMENT, ENVIRONMENT_KEY, SESSION, secretOf, type Fault } from './fake-work-api';
import { NO_CLIENT_RETRIES, failing, runPoller, type RunPollerOptions, type Step } from './schedules';

const UUID = '[0-9a-f-]{36}';

function throwing(): never {
  throw new Error('the loop body failed');
}

function defaultWorkerId(): string {
  const { work } = new Anthropic({ apiKey: 'key' }).beta.environments;
  return work.poller({ environmentId: ENVIRONMENT, environmentKey: ENVIRONMENT_KEY }).workerId;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('polling', () => {
  test('items are acked and then yielded in order', async () => {
    const trace = await runPoller([], { items: ['one', 'two'], drain: true, autoStop: false });

    expect(trace.yielded).toEqual(['one', 'two']);
    expect(trace.kinds).toEqual(['poll', 'ack', 'poll', 'ack', 'poll']);
  });

  test('a yielded item has the secret of the poll', async () => {
    const trace = await runPoller([[0, 'setSecret', 'the secret']], { drain: true });

    expect(trace.items).toMatchObject([{ secret: 'the secret' }]);
  });

  test.each([
    { random: 0, times: [0, 1_100, 2_200] },
    { random: 1, times: [0, 3_100, 6_200] },
  ])('with a jitter of $random, empty polls are sent at $times', async ({ random, times }) => {
    const trace = await runPoller([], { items: [], random });

    expect(trace.timesRoughly('poll').slice(0, 3)).toEqual(times);
  });

  test.each<Fault>(['reset', 'bug', 408, 409, 429, 500])(
    'a poll that failed with %s is repeated with backoff',
    async (fault) => {
      const trace = await runPoller(failing('poll', fault, { times: 7 }), {
        until: 200_000,
        ...NO_CLIENT_RETRIES,
      });

      expect(trace.timesRoughly('poll').slice(0, 8)).toEqual([
        0, 2_000, 6_000, 14_000, 30_000, 62_000, 122_000, 182_000,
      ]);
      expect(trace.yielded).toEqual([SESSION]);
    },
  );

  test('jitter adds up to a second to the backoff', async () => {
    const trace = await runPoller(failing('poll', 500, { times: 2 }), { random: 1, ...NO_CLIENT_RETRIES });

    expect(trace.timesRoughly('poll').slice(0, 3)).toEqual([0, 3_000, 8_000]);
  });

  test.each([
    { response: 'an empty poll', items: [], times: [0, 2_000, 3_100, 5_100] },
    { response: 'an item', items: [SESSION], times: [0, 2_000, 2_000, 4_000] },
  ])('the backoff starts over after $response', async ({ items, times }) => {
    const steps = [500, null, 500].map((fault): Step => [0, 'fail', 'a', 'poll', fault]);

    const trace = await runPoller(steps, { items, ...NO_CLIENT_RETRIES });

    expect(trace.timesRoughly('poll').slice(0, 4)).toEqual(times);
  });

  test.each([400, 401])('a poll that gets %s throws', async (status) => {
    const trace = await runPoller(failing('poll', status));

    expect(trace.errors['a']).toMatchObject({ status });
    expect(trace.kinds).toEqual(['poll']);
  });

  test.each([
    { options: {}, params: { block_ms: '999' } },
    { options: { blockMs: null, reclaimOlderThanMs: null }, params: {} },
    { options: { blockMs: 0 }, params: { block_ms: '0' } },
    { options: { blockMs: 5, reclaimOlderThanMs: 7 }, params: { block_ms: '5', reclaim_older_than_ms: '7' } },
  ])('with $options, a poll has the parameters $params', async ({ options, params }) => {
    const trace = await runPoller([], { items: [], drain: true, ...options });

    const { beta, ...sent } = Object.fromEntries(trace.requests[0]!.url.searchParams);
    expect(sent).toEqual(params);
  });

  test.each([
    { workerId: 'worker_7', sent: '^worker_7$' },
    { workerId: '', sent: `${UUID}$` },
  ])('with workerId=$workerId, a poll names the worker $sent', async ({ workerId, sent }) => {
    const trace = await runPoller([], { items: [], drain: true, workerId });

    expect(trace.valuesOf('anthropic-worker-id')[0]).toMatch(new RegExp(sent));
  });

  test.each([
    { hostname: 'host', id: `^host-${UUID}$` },
    { hostname: undefined, id: `^${UUID}$` },
  ])('with HOSTNAME=$hostname, each poller has a worker ID $id of its own', ({ hostname, id }) => {
    vi.stubEnv('HOSTNAME', hostname);

    expect(defaultWorkerId()).toMatch(new RegExp(id));
    expect(defaultWorkerId()).not.toBe(defaultWorkerId());
  });

  test('an idle poller logs once and then every 5 minutes, whatever the system time', async () => {
    const steps: Step[] = [
      [100_000, 'changeSystemTime', 3_600_000],
      [700_000, 'enqueue', 'one'],
    ];

    const trace = await runPoller(steps, { items: [], until: 800_000, clientOptions: { logLevel: 'info' } });

    expect(trace.logs.filter((log) => log.includes('idle')).map((log) => log.split(' {')[0])).toEqual([
      'idle; polling for work',
      'still polling; idle for 301s',
      'still polling; idle for 601s',
      'idle; polling for work',
    ]);
  });
});

describe('ending the iteration', () => {
  test.each<[string, Step[], RunPollerOptions]>([
    ['a poll', failing('poll', 'hang'), {}],
    ['the backoff after a failed poll', failing('poll', 500, { times: 99 }), {}],
    ['the wait after an empty poll', [], { items: [] }],
    ['an ack', failing('ack', 'hang'), {}],
    ['the backoff after a failed ack', failing('ack', 403, { times: 99 }), {}],
  ])('the signal ends it without an error during %s', async (_, steps, options) => {
    const trace = await runPoller(steps, { until: 500, ...NO_CLIENT_RETRIES, ...options });

    expect(roughly(trace.exited['a'])).toBe(500);
    expect(trace.yielded).toEqual([]);
    expect(trace.errors).toEqual({});
  });

  test.each(['poll', 'ack'])('an aborted %s is not logged as a failure', async (kind) => {
    const trace = await runPoller(failing(kind, 'hang'), { until: 500 });

    expect(trace.logs).toEqual([]);
  });

  test('a signal that is already aborted ends it before the first poll', async () => {
    const trace = await runPoller([[0, 'cancel', 'a']]);

    expect(trace.requests).toEqual([]);
  });

  test('abort() ends it after the current item', async () => {
    const trace = await runPoller([], { items: ['one', 'two'], body: (poller) => poller.abort() });

    expect(trace.kinds).toEqual(['poll', 'ack', 'stop']);
    expect(trace.cancelledAt).toEqual({});
  });

  test('abort() detaches a poller cancelled before its first poll', () => {
    const { work } = new Anthropic({ apiKey: 'key' }).beta.environments;
    const { signal } = new AbortController();
    const poller = work.poller({ environmentId: ENVIRONMENT, environmentKey: ENVIRONMENT_KEY, signal });

    poller.abort();

    expect(poller.signal.aborted).toBe(true);
    expect(getEventListeners(signal, 'abort')).toEqual([]);
  });

  test('no listener is left on the signal', async () => {
    const { signal } = new AbortController();

    await runPoller([], { signal, drain: true });

    expect(getEventListeners(signal, 'abort')).toEqual([]);
  });

  test('a poller cannot be iterated twice', async () => {
    const trace = await runPoller([], { body: (poller) => poller[Symbol.asyncIterator]().next() });

    expect(trace.errors['a']).toBeInstanceOf(AnthropicError);
    expect(String(trace.errors['a'])).toContain('Cannot iterate over a consumed WorkPoller');
  });
});

describe('acks', () => {
  describe.each([false, true])('with applied=%s', (applied) => {
    test.each<Fault>(['reset', 'hang', 'bug', 400, 401, 403, 404, 409, 429, 503])(
      'an item whose ack fails with %s is not yielded or stopped, and polling continues',
      async (fault) => {
        const steps = failing('ack', fault, { times: 99, applied });

        const trace = await runPoller(steps, { drain: true, ...NO_CLIENT_RETRIES });

        expect(trace.yielded).toEqual([]);
        expect(trace.kinds.slice(0, 3)).toEqual(['poll', 'ack', 'poll']);
        expect(trace.kinds).not.toContain('stop');
        expect(trace.errors).toEqual({});
      },
    );
  });

  test('polls back off while acks fail', async () => {
    const trace = await runPoller(failing('ack', 503, { times: 3 }), {
      items: ['one', 'two', 'three'],
      drain: true,
      ...NO_CLIENT_RETRIES,
    });

    expect(trace.timesRoughly('poll').slice(0, 4)).toEqual([0, 2_000, 6_000, 14_000]);
  });

  test('an item of an unknown type is yielded', async () => {
    const trace = await runPoller([[0, 'enqueue', 'one', { type: 'a_future_type' }]], {
      items: [],
      drain: true,
    });

    expect(trace.yielded).toEqual(['one']);
  });

  test('an ack that gets no response times out after 30 seconds', async () => {
    const trace = await runPoller(failing('ack', 'hang'), { drain: true });

    expect(roughly(trace.of('ack')[0]!.respondedAt)).toBe(30_000);
  });
});

describe('stops', () => {
  test('an item is force-stopped after the loop body', async () => {
    const trace = await runPoller([], { drain: true, bodyMs: 7_000 });

    expect(trace.kinds).toEqual(['poll', 'ack', 'stop', 'poll']);
    expect(trace.of('stop')[0]!.sent).toEqual({ force: true });
    expect(trace.timesRoughly('stop')).toEqual([7_000]);
  });

  test.each<[string, string, RunPollerOptions]>([
    ['stopped', 'the body throws', { body: throwing }],
    ['stopped', 'the body breaks', { body: () => 'break' }],
    ['stopped', 'the signal is aborted', { bodyMs: 9_000, until: 5_000 }],
    ['starting', 'the body throws without autoStop', { body: throwing, autoStop: false }],
    ['starting', 'the next item is polled without autoStop', { drain: true, autoStop: false }],
  ])('the item is %s after %s', async (state, _, options) => {
    const trace = await runPoller([], options);

    expect(trace.api.item.state).toBe(state);
  });

  test.each([
    { secret: secretOf('token_0'), credential: 'token_0' },
    { secret: 'not a payload', credential: ENVIRONMENT_KEY },
    { secret: null, credential: ENVIRONMENT_KEY },
  ])('the item with the secret $secret is stopped with $credential', async ({ secret, credential }) => {
    const trace = await runPoller([[0, 'setSecret', secret]], { drain: true });

    expect(trace.of('stop').map((stop) => [stop.credential, stop.status])).toEqual([[credential, 200]]);
  });

  test('a stop with an expired token is repeated without force with the environment key', async () => {
    const trace = await runPoller([[1_000, 'expireTokens', 0]], { drain: true, bodyMs: 7_000 });

    expect(trace.of('stop').map((stop) => [stop.credential, stop.status])).toEqual([
      ['token_0', 401],
      [ENVIRONMENT_KEY, 200],
    ]);
    expect(trace.api.item.state).toBe('stopping');
    expect(trace.logged).not.toContain('token_0');
  });

  test.each<Fault>(['reset', 'hang', 403, 404, 503])(
    'a stop that failed with %s is not repeated with the environment key',
    async (fault) => {
      const trace = await runPoller(failing('stop', fault, { times: 99 }), { drain: true });

      expect([...new Set(trace.of('stop').map((stop) => stop.credential))]).toEqual(['token_0']);
    },
  );

  test('a stop that gets no response times out after 10 seconds', async () => {
    const trace = await runPoller(failing('stop', 'hang'), { drain: true });

    expect(roughly(trace.of('stop')[0]!.respondedAt)).toBe(10_000);
  });

  test.each<Fault>(['reset', 'hang', 429, 503])('a stop that failed with %s is repeated', async (fault) => {
    const trace = await runPoller(failing('stop', fault, { times: 3 }), {
      drain: true,
      ...NO_CLIENT_RETRIES,
    });

    expect(trace.api.item.state).toBe('stopped');
  });

  test.each<Fault>(['reset', 'hang', 'bug', 401, 403, 503])(
    'polling continues after a stop that always fails with %s',
    async (fault) => {
      const trace = await runPoller(failing('stop', fault, { times: 99 }), {
        items: ['one', 'two'],
        until: 90_000,
      });

      expect(trace.yielded).toEqual(['one', 'two']);
    },
  );
});

describe('credentials and headers', () => {
  test('every request names the poller and has the headers of requestOptions, but no API key', async () => {
    const requestOptions = { headers: { 'x-trace-id': 'trace' } };

    const trace = await runPoller([], { drain: true, requestOptions });

    expect(trace.kinds).toEqual(['poll', 'ack', 'stop', 'poll']);
    expect(trace.valuesOf('x-stainless-helper')).toEqual(['environments-work-poller']);
    expect(trace.valuesOf('x-trace-id')).toEqual(['trace']);
    expect(trace.valuesOf('x-api-key')).toEqual([null]);
  });

  test('the signal of requestOptions is ignored', async () => {
    const trace = await runPoller([], { drain: true, requestOptions: { signal: AbortSignal.abort() } });

    expect(trace.api.item.state).toBe('stopped');
  });

  test('the client keeps its own retries', async () => {
    const trace = await runPoller(failing('poll', 500, { at: 1_000 }), {
      bodyMs: 2_000,
      until: 4_000,
      clientOptions: { maxRetries: 1 },
    });

    expect(trace.timesRoughly('poll').slice(1, 3)).toEqual([2_000, 2_500]);
  });
});

describe('backoff', () => {
  const cases: { description: string; attempt: number; want: number }[] = [
    { description: 'first attempt yields the 1s base delay', attempt: 0, want: 1000 },
    { description: 'second attempt doubles to 2s', attempt: 1, want: 2000 },
    { description: 'third attempt doubles again to 4s', attempt: 2, want: 4000 },
    {
      description: 'large attempt count is clamped to the 60s cap rather than overflowing',
      attempt: 20,
      want: 60_000,
    },
  ];
  for (const tc of cases) {
    test(tc.description, () => {
      expect(backoff(tc.attempt)).toBe(tc.want);
    });
  }
});

describe('jitter', () => {
  test('result always falls within [low, high) so callers can rely on the bound', () => {
    for (let i = 0; i < 200; i++) {
      const v = jitter(1000, 3000);
      expect(v).toBeGreaterThanOrEqual(1000);
      expect(v).toBeLessThan(3000);
    }
  });
});

describe('isStatus / is4xx', () => {
  function makeErr(status: number): APIError {
    return Object.assign(Object.create(APIError.prototype) as APIError, { status });
  }

  const cases: { description: string; err: unknown; status: number; wantIs: boolean; want4xx: boolean }[] = [
    {
      description: 'an APIError with matching status is detected by both helpers',
      err: makeErr(409),
      status: 409,
      wantIs: true,
      want4xx: true,
    },
    {
      description: 'a 5xx APIError is not 4xx and does not match a 409 check',
      err: makeErr(503),
      status: 409,
      wantIs: false,
      want4xx: false,
    },
    {
      description: 'a plain Error is never treated as an APIError',
      err: new Error('boom'),
      status: 500,
      wantIs: false,
      want4xx: false,
    },
  ];
  for (const tc of cases) {
    test(tc.description, () => {
      expect(isStatus(tc.err, tc.status)).toBe(tc.wantIs);
      expect(is4xx(tc.err)).toBe(tc.want4xx);
    });
  }
});

describe('isFatal4xx', () => {
  function makeErr(status: number): APIError {
    return Object.assign(Object.create(APIError.prototype) as APIError, { status });
  }

  const cases: { description: string; err: unknown; want: boolean }[] = [
    { description: '409 is retried like the core client does, not fatal', err: makeErr(409), want: false },
    { description: '408 request timeout is not fatal', err: makeErr(408), want: false },
    { description: '429 rate limit is not fatal', err: makeErr(429), want: false },
    { description: '400 stays fatal', err: makeErr(400), want: true },
    { description: '401 bad credential stays fatal', err: makeErr(401), want: true },
    { description: '403 stays fatal', err: makeErr(403), want: true },
    { description: '404 missing environment stays fatal', err: makeErr(404), want: true },
    { description: '412 lease reclaimed stays fatal', err: makeErr(412), want: true },
    { description: '422 stays fatal', err: makeErr(422), want: true },
    { description: 'a 5xx is not a 4xx at all', err: makeErr(500), want: false },
    { description: 'a non-API error is never classified as fatal 4xx', err: new Error('boom'), want: false },
  ];
  for (const tc of cases) {
    test(tc.description, () => {
      expect(isFatal4xx(tc.err)).toBe(tc.want);
    });
  }
});

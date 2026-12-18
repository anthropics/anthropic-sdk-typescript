import { getEventListeners } from 'node:events';
import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import Anthropic, { NotFoundError, type ClientOptions, type Middleware } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import { SessionToolRunner, type DispatchedToolCall } from '@anthropic-ai/sdk/lib/tools/SessionToolRunner';
import { ToolError } from '@anthropic-ai/sdk/lib/tools/ToolError';
import type { BetaManagedAgentsAgentToolConfig } from '@anthropic-ai/sdk/resources/beta/agents';
import type {
  BetaManagedAgentsSessionEventType,
  BetaManagedAgentsSessionStatusIdleEvent,
  BetaManagedAgentsSessionThreadStatusIdleEvent,
  BetaManagedAgentsStreamSessionEvents,
} from '@anthropic-ai/sdk/resources/beta/sessions/events';
import { betaBashTool } from '@anthropic-ai/sdk/tools/agent-toolset/node';
import {
  CHILD,
  GRADER,
  IMAGE,
  MCP,
  MIN_LATENCY,
  PRIMARY,
  call,
  eachNamed,
  requiringAction,
  roughly,
  run,
  running,
  timed,
  tool,
  type Action,
  type Call,
  type RunOptions,
  type Step,
  type ThreadId,
} from './fake-sessions-api';

const A = call('a');
const B = call('b');
const A_FOR_3S = call('a', { ms: 3_000 });
const A_FOR_10S = call('a', { ms: 10_000 });
const ASK_A = call('a', { permission: 'ask' });
const ASK_B = call('b', { permission: 'ask' });
const CUSTOM_A = call('a', { name: 'lookup', custom: true });
const CUSTOM_B = call('b', { name: 'lookup', custom: true });
const CHILD_A = call('a', { thread: CHILD });
const CHILD_B = call('b', { thread: CHILD });
const CHILD_A_FOR_10S = call('a', { thread: CHILD, ms: 10_000 });
const CHILD_CUSTOM_A = { ...CUSTOM_A, thread: CHILD } as const;
const CHILD_ASK_A = call('a', { thread: CHILD, permission: 'ask' });
const UNOWNED_A = call('a', { name: 'other_clients_tool' });
const UNOWNED_B = call('b', { name: 'other_clients_tool' });
const UNOWNED_CHILD_A = call('a', { name: 'other_clients_tool', thread: CHILD });
const APPS_A = call('a', { name: 'other_clients_tool', custom: true });
const MCP_ASK_A = call('a', { name: 'lookup', byServer: true, permission: 'ask', extra: MCP });
const DENY_A = call('a', { permission: 'deny' });
const CHILD_C_FOR_20S = call('c', { thread: CHILD, ms: 20_000 });
const TIMED_OUT = "tool 'bash' timed out";
const NOT_CONTENT = "tool 'bash' returned neither a string nor content blocks";
const STOPPED = "tool 'bash' was stopped, and may have already done some or all of its work";
const ARCHIVED =
  "The API refused the result of tool 'bash': 400 Cannot send events to archived session (path: /v1/sessions/sesn_1/events, type: error)";
const NOT_JSON_BLOCK = { type: 'a_future_block', value: BigInt(1) };
const ENDED_TURN = timed(0, [['startTurn'], ['endTurn']]);
const DENIED_IN_CHILD: Step[] = [...requiringAction([CHILD_ASK_A]), [0, 'confirm', 'a', 'deny']];
const FAILING_POST_OF_A: Step[] = [...requiringAction([A]), [0, 'fail', 'send', 503, 100]];
const IDLE_WHILE_A_SUBAGENT_RUNS: Step[] = [...running(CHILD), [0, 'exhaustRetries']];
const C_AND_D_THEN_A_AND_B: Step[] = [
  ...requiringAction([CHILD_C_FOR_20S, call('d', { thread: CHILD })]),
  [0, 'emitCalls', A_FOR_10S, B],
];
const WITH_BROKEN_LOGGER: ClientOptions = {
  logger: {
    ...console,
    warn(message) {
      throw new Error(`could not log: ${message}`);
    },
  },
  logLevel: 'warn',
};
const IN_HISTORY_OR_LIVE = [
  { where: 'in the history', at: 0 },
  { where: 'on the stream', at: 1_000 },
];

async function breakOnTheFirstCall(runner: SessionToolRunner) {
  for await (const _ of runner) break;
}

const text = (text: unknown) => ({ type: 'text', text });
const returning = (value: unknown) => async () => value as string;
const emitting = (...calls: Call[]): Step[] => [...running(calls[0]!.thread), [1_000, 'emitCalls', ...calls]];
const readWith = (call: Call, end: Action) => [
  ...running(PRIMARY),
  ...timed(1_000, [['deliverInOneChunk'], ['emitCalls', call], end]),
];
const answering = (result: string): Action[] => [['confirm', 'a', result], ['processInput']];
const throwing = (error: unknown) => async () => Promise.reject(error);

async function untilDone(runner: AsyncIterable<DispatchedToolCall>) {
  for await (const _ of runner);
}

describe('running calls', () => {
  describe.each(IN_HISTORY_OR_LIVE)('$where', ({ at }) => {
    test.each([
      { kind: 'builtin', call: A, result: { type: 'user.tool_result', tool_use_id: 'a' } },
      {
        kind: 'custom',
        call: CUSTOM_A,
        result: { type: 'user.custom_tool_result', custom_tool_use_id: 'a' },
      },
    ])('a $kind call that the session waits on runs, and its result is posted', async ({ call, result }) => {
      const trace = await run(requiringAction([call], at), { tools: [tool(call.name, returning('done'))] });

      expect(trace.posts.map((post) => post.events)).toEqual([
        [{ ...result, is_error: false, content: [text('done')] }],
      ]);
    });
  });

  test.each([A, CUSTOM_A])('a $name call that ran is yielded with its event and result', async (call) => {
    const trace = await run(requiringAction([call]));

    expect(trace.calls).toStrictEqual([
      {
        event: expect.objectContaining({ id: call.id, input: { id: call.id } }),
        result: trace.posts[0]!.events[0],
        toolUseId: call.id,
        name: call.name,
        isError: false,
        posted: true,
        confirmation: undefined,
      },
    ]);
  });

  test('calls run one at a time, oldest first', async () => {
    const childCalls = [call('c', { thread: CHILD, ms: 5_000 }), call('d', { thread: CHILD })];

    const trace = await run([
      ...running(CHILD),
      [0, 'emitCalls', { ...ASK_A, ms: 1_000 }, B],
      [1_000, 'emitCalls', ...childCalls],
      ...timed(2_000, answering('allow')),
    ]);

    expect(trace.startedAt).toEqual(['c@1', 'a@6', 'b@7', 'd@7']);
  });

  test('a slow consumer does not delay tools', async () => {
    const calls = Array.from({ length: 200 }, (_, n) => call(`call_${n}`));

    const trace = await run(requiringAction(calls), { consumerMs: 500_000, until: 10_000 });

    expect(trace.started).toHaveLength(200);
  });
});

describe('concurrent calls', () => {
  test.each([2, null, Infinity])(
    'with a limit of %s, calls of different threads run concurrently, and in order inside a thread',
    async (maxConcurrentCalls) => {
      const trace = await run(C_AND_D_THEN_A_AND_B, { maxConcurrentCalls });

      expect(trace.startedAt).toEqual(['c@0', 'a@0', 'b@10', 'd@20']);
    },
  );

  test.each([
    { limit: 1, startedAt: ['c@0', 'a@20', 'g@30'] },
    { limit: 2, startedAt: ['c@0', 'a@0', 'g@10'] },
    { limit: null, startedAt: ['c@0', 'a@0', 'g@1'] },
  ])('a call over a limit of $limit waits for a running call', async ({ limit, startedAt }) => {
    const twoThreads: Step[] = [...requiringAction([CHILD_C_FOR_20S]), [0, 'emitCalls', A_FOR_10S]];
    const thirdThread = timed(1_000, [
      ['continueWithoutResults'],
      ['startTurn', GRADER],
      ['emitCalls', call('g', { thread: GRADER })],
    ]);

    const trace = await run([...twoThreads, ...thirdThread], { maxConcurrentCalls: limit });

    expect(trace.startedAt).toEqual(startedAt);
  });

  test('a call whose thread ID is null is a call of the primary thread', async () => {
    const calls = [A_FOR_10S, call('b', { extra: { session_thread_id: null } })];

    const trace = await run(requiringAction(calls), { maxConcurrentCalls: 2 });

    expect(trace.startedAt).toEqual(['a@0', 'b@10']);
  });

  test('a failing post delays only the calls of its thread', async () => {
    const steps: Step[] = [
      ...requiringAction([CHILD_A, CHILD_B]),
      [0, 'fail', 'send', 503],
      [500, 'emitCalls', call('c')],
    ];

    const trace = await run(steps, { maxConcurrentCalls: 2 });

    expect(trace.startedAt).toEqual(['a@0', 'c@0.5', 'b@1']);
  });

  test.each(['terminate', 'abort'] as const)(
    'after %s, running calls are posted and no queued call starts',
    async (stop) => {
      const trace = await run([...C_AND_D_THEN_A_AND_B, [1_000, stop]], { maxConcurrentCalls: 2 });

      expect(trace.started).toEqual(['c', 'a']);
      expect([trace.textsSent('a')[0], trace.textsSent('c')[0]]).toEqual(['ran a', 'ran c']);
    },
  );

  test('the countdown starts when the last of the running calls has finished', async () => {
    const steps: Step[] = [...C_AND_D_THEN_A_AND_B, [16_000, 'interrupt']];

    const trace = await run(steps, { maxConcurrentCalls: 2, maxIdleMs: 5_000 });

    expect(roughly(trace.ended)).toBe(25_500);
  });

  test.each([0, -1, NaN])('a limit of %s is rejected when the runner is built', (maxConcurrentCalls) => {
    const { events } = new Anthropic({ apiKey: 'api_key' }).beta.sessions;

    expect(() => events.toolRunner('sesn_1', { tools: [], maxConcurrentCalls })).toThrow(RangeError);
  });
});

describe.skipIf(process.platform === 'win32')('shells of the bash tool', () => {
  let workdir: string;

  beforeEach(async () => {
    workdir = await fs.mkdtemp(path.join(os.tmpdir(), 'session-tool-runner-'));
  });

  afterEach(() => fs.rm(workdir, { recursive: true }));

  function runUntilYielded(
    ids: string[],
    steps: Step[],
    maxConcurrentCalls: number | null,
    tools = [betaBashTool({ workdir })],
  ) {
    const consumer = async (runner: SessionToolRunner) => {
      const left = new Set(ids);
      for await (const call of runner) if (left.delete(call.toolUseId) && !left.size) break;
    };
    return run(steps, { clock: 'real', until: 4_000, tools, consumer, maxConcurrentCalls });
  }

  const bash = (id: string, command: string, thread: ThreadId = PRIMARY) =>
    call(id, { thread, extra: { input: { command, timeout_ms: 5_000 } } });
  const posted = (id: string): Action => ['waitUntil', (trace) => trace.postsOf(id).length > 0];

  test.each([1, 2, null])('with a limit of %s, threads do not share a shell', async (maxConcurrentCalls) => {
    const childCall = bash('c', 'X=child; touch done', CHILD);
    const primaryCall = bash('a', 'until [ -e done ]; do sleep 0.01; done; echo ${X:-unset}');
    const steps: Step[] = [...requiringAction([childCall]), [0, 'emitCalls', primaryCall]];

    const trace = await runUntilYielded(['a'], steps, maxConcurrentCalls);

    expect(trace.textsSent('a')).toEqual(['unset']);
  });

  test('a resumed thread keeps its shell between calls', async () => {
    const steps: Step[] = [
      ...running(CHILD),
      ...timed(0, [['terminateThread'], ['resumeTerminatedThread']]),
      [0, 'emitCalls', bash('c', 'X=kept', CHILD)],
      ...timed(100, [posted('c'), ['continueWithoutResults', CHILD]]),
      [100, 'emitCalls', bash('d', 'echo ${X:-lost}', CHILD)],
    ];

    const trace = await runUntilYielded(['d'], steps, 2);

    expect(trace.textsSent('d')).toEqual(['kept']);
  });

  test("a restart replaces only the shell of the call's thread", async () => {
    const before = bash('c', 'X=stale; until [ -e set ]; do sleep 0.01; done', CHILD);
    const restart = call('d', { thread: CHILD, extra: { input: { restart: true } } });
    const after = bash('e', 'touch done; echo ${X:-fresh}', CHILD);
    const setX = bash('a', 'X=kept; touch set; until [ -e done ]; do sleep 0.01; done');
    const steps: Step[] = [
      ...requiringAction([before, restart, after]),
      [0, 'emitCalls', setX, bash('b', 'echo $X')],
    ];

    const trace = await runUntilYielded(['e', 'b'], steps, 2);

    expect([trace.textsSent('e'), trace.textsSent('b')]).toEqual([['fresh'], ['kept']]);
  });

  test('the shell of a thread is closed when the thread terminates', async () => {
    const childCall = bash('c', 'echo $$ > pid', CHILD);
    const closed = 'until [ -s pid ] && ! kill -0 $(cat pid) 2>/dev/null; do sleep 0.01; done; echo closed';
    const steps: Step[] = [
      ...requiringAction([childCall]),
      [0, 'emitCalls', bash('a', closed)],
      ...timed(100, [posted('c'), ['terminateThread']]),
    ];

    const trace = await runUntilYielded(['a'], steps, 2);

    expect(trace.textsSent('a')).toEqual(['closed']);
  });

  test('the shell of a terminated thread stays open until the result of its call is posted', async () => {
    const steps: Step[] = [
      ...requiringAction([bash('c', 'X=kept', CHILD)]),
      [0, 'fail', 'send', 503],
      ...timed(100, [posted('c'), ['terminateThread'], ['resumeTerminatedThread']]),
      [100, 'emitCalls', bash('d', 'echo ${X:-lost}', CHILD)],
    ];

    const trace = await runUntilYielded(['d'], steps, 2);

    expect(trace.textsSent('d')[0]).toBe('kept');
  });

  const NOT_RUN = [expect.stringMatching(/^\[This command did not run, because the shell is gone\./)];
  const restarting = (id: string, command: string, thread: ThreadId = PRIMARY) =>
    call(id, { thread, extra: { input: { command, restart: true } } });

  test('an interrupted command stops at once, and later commands wait for a restart', async () => {
    const started: Action = ['waitUntil', () => existsSync(path.join(workdir, 'started'))];
    const steps = [
      ...requiringAction([bash('a', 'X=kept; sleep 60 > started; X=finished')]),
      ...timed(100, [started, ['interrupt'], ['startTurn']]),
      ...timed(100, [
        ['emitCalls', bash('b', 'true'), bash('c', 'true'), restarting('d', 'echo ${X:-lost}')],
      ]),
    ];

    const trace = await runUntilYielded(['d'], steps, 1);

    expect(['a', 'b', 'c', 'd'].map((id) => trace.textsSent(id))).toEqual([
      [STOPPED],
      NOT_RUN,
      NOT_RUN,
      ['lost'],
    ]);
  });

  test('a thread that runs again after it terminated is refused until it restarts its shell', async () => {
    const steps: Step[] = [
      ...requiringAction([bash('c', 'X=stale', CHILD)]),
      [500, 'terminateThread'],
      [600, 'resumeTerminatedThread'],
      [600, 'emitCalls', bash('d', 'true', CHILD), restarting('e', 'echo ${X:-fresh}', CHILD)],
    ];

    const trace = await runUntilYielded(['e'], steps, 2);

    expect([trace.textsSent('d'), trace.textsSent('e')]).toEqual([NOT_RUN, ['fresh']]);
  });

  test('a second runner with the same tools is refused until it restarts the shell', async () => {
    const tools = [betaBashTool({ workdir })];
    await runUntilYielded(['a'], requiringAction([bash('a', 'X=stale')]), 1, tools);

    const steps = requiringAction([bash('b', 'true'), restarting('c', 'echo ${X:-fresh}')]);
    const trace = await runUntilYielded(['c'], steps, 1, tools);

    expect([trace.textsSent('b'), trace.textsSent('c')]).toEqual([NOT_RUN, ['fresh']]);
  });

  test('the second shell of a thread is closed when the thread terminates again', async () => {
    const closed = 'until [ -s pid ] && ! kill -0 $(cat pid) 2>/dev/null; do sleep 0.01; done; echo closed';
    const steps: Step[] = [
      ...requiringAction([bash('c', 'true', CHILD)]),
      [0, 'emitCalls', bash('a', closed)],
      [500, 'terminateThread'],
      [600, 'resumeTerminatedThread'],
      [600, 'emitCalls', restarting('d', 'echo $$ > pid', CHILD)],
      ...timed(700, [posted('d'), ['terminateThread']]),
    ];

    const trace = await runUntilYielded(['a'], steps, 2);

    expect(trace.textsSent('a')).toEqual(['closed']);
  });

  eachNamed<[Step[]]>({
    'the shell of a thread': [requiringAction([bash('a', 'echo $$')])],
    'the second shell of a thread': [
      [
        ...requiringAction([bash('c', 'true', CHILD)]),
        [500, 'terminateThread'],
        [600, 'resumeTerminatedThread'],
        [600, 'emitCalls', restarting('a', 'echo $$', CHILD)],
      ],
    ],
  })('%s is closed when iteration ends', async (_, steps) => {
    const trace = await runUntilYielded(['a'], steps, 1);

    const pid = Number(trace.textsSent('a')[0]);
    await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow());
  });

  test('closing the tool closes the shell of a thread', async () => {
    const shell = betaBashTool({ workdir });
    const consumer = async (runner: SessionToolRunner) => {
      for await (const _ of runner) {
        await shell.close!();
        const pid = Number(await fs.readFile(path.join(workdir, 'pid'), 'utf8'));
        await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow());
        break;
      }
    };

    const steps = requiringAction([bash('a', 'echo $$ > pid')]);
    const trace = await run(steps, { clock: 'real', until: 4_000, tools: [shell], consumer });

    expect(trace.textsSent('a')).toEqual(['(no output)']);
  });
});

describe('which calls the session waits on', () => {
  eachNamed<[Call, boolean]>({
    allowed: [A, true],
    'allowed custom': [CUSTOM_A, true],
    "subagent's custom": [CHILD_CUSTOM_A, true],
    "subagent's custom, with no permission": [CHILD_CUSTOM_A, false],
    "grader's": [call('a', { thread: GRADER }), true],
  })('an %s call runs before any idle lists it', async (_, call, customPermissions) => {
    const trace = await run(emitting(call), { customPermissions });

    expect(trace.startedAt).toEqual(['a@1']);
  });

  eachNamed<[Call, before: Action[], idle: Action[], startedAt: string]>({
    'an idle of its thread': [CUSTOM_A, [], [['requireAction', PRIMARY, 'sevt_not_a_call']], 'a@2'],
    'an idle of the session': [CUSTOM_A, [], [['lose'], ['requireAction']], 'a@3'],
    'an idle that is read before the call': [CUSTOM_A, [['reorder']], [['requireAction']], 'a@2'],
    'an idle, for a builtin call': [call('a', { permission: '' }), [], [['requireAction']], 'a@2'],
  })(
    'a call of the primary thread with no permission runs when it is listed by %s',
    async (_, call, before, idle, startedAt) => {
      const steps = [
        ...running(CHILD),
        ...timed(1_000, [...before, ['emitCalls', call]]),
        ...timed(2_000, idle),
        [3_000, 'endTurn', CHILD] as Step,
      ];

      const trace = await run(steps, { customPermissions: false });

      expect(trace.startedAt).toEqual([startedAt]);
    },
  );

  describe.each(['enabled', undefined])('with async tools %s', (asyncTools) => {
    test.each([{}, { evaluated_permission: null }])(
      'a custom call with the permission %j runs only once an idle lists it',
      async (extra) => {
        const options = { asyncTools, customPermissions: false };
        const steps = emitting({ ...CUSTOM_A, extra });

        const unlisted = await run(steps, options);
        const listed = await run([...steps, [5_000, 'requireAction']], options);

        expect(unlisted.yielded).toEqual([]);
        expect(listed.startedAt).toEqual(['a@5']);
      },
    );
  });

  test('a custom call that no idle listed runs after the retries were exhausted', async () => {
    const trace = await run([...running(PRIMARY), [0, 'emitCalls', CUSTOM_A], [0, 'exhaustRetries']]);

    expect(trace.calls).toMatchObject([{ toolUseId: 'a', posted: true }]);
  });

  eachNamed<[Action[]]>({
    running: [[['resume']]],
    rescheduled: [[['reschedule']]],
    retries_exhausted: [[['exhaustRetries']]],
    'requires_action again': [[['reschedule'], ['requireAction']]],
  })('a listed call still runs after the status becomes %s', async (_, then) => {
    const byServer = call('x', { name: 'web_fetch', byServer: true });

    const trace = await run([...requiringAction([byServer, A_FOR_10S, CUSTOM_B]), ...timed(1_000, then)]);

    expect(trace.startedAt).toEqual(['a@0', 'b@10']);
  });

  test('a listed call still runs after another thread idles on its own calls', async () => {
    const trace = await run([
      ...running(CHILD),
      [0, 'emitCalls', call('x', { permission: 'deny' }), A_FOR_10S, CUSTOM_B],
      [0, 'requireAction'],
      [1_000, 'resume'],
      [2_000, 'emitCalls', call('c', { thread: CHILD, permission: 'ask' })],
      [2_000, 'requireAction', CHILD],
    ]);

    expect(trace.startedAt).toEqual(['a@0', 'b@10']);
  });

  describe.each(IN_HISTORY_OR_LIVE)('$where', ({ at }) => {
    eachNamed<[Call]>({
      'refused custom': [call('x', { name: 'lookup', custom: true, permission: 'deny' })],
      'refused unknown custom': [call('x', { name: 'no_such_tool', custom: true, permission: 'deny' })],
      MCP: [call('x', { name: 'lookup', byServer: true, extra: MCP })],
    })('a %s call is neither run nor yielded', async (_, call) => {
      const trace = await run(requiringAction([call, A], at), { customPermissions: false });

      expect(trace.yielded).toEqual(['a']);
    });

    const endTurn = (reason: string): Action[] => [['continueWithoutResults'], ['endTurn', PRIMARY, reason]];
    const primary = [A_FOR_10S, B];
    const child = [CHILD_A_FOR_10S, CHILD_B];
    const grader = [call('a', { thread: GRADER, ms: 10_000 }), call('b', { thread: GRADER })];

    eachNamed<[Call[], Action[]]>({
      "another client's result": [primary, [['sendResult', 'b'], ['processInput']]],
      "another client's custom result": [
        [A_FOR_10S, CUSTOM_B],
        [['sendResult', 'b'], ['processInput']],
      ],
      'an interrupt': [primary, [['interrupt']]],
      'an end_turn idle': [primary, endTurn('end_turn')],
      'a refusal idle': [primary, endTurn('refusal')],
      'a budget_reached idle': [primary, endTurn('budget_reached')],
      'an idle with an unknown stop reason': [primary, endTurn('a_future_reason')],
      'an interrupt that includes its subagent': [child, [['interrupt']]],
      'an interrupt of its subagent': [child, [['interrupt', CHILD]]],
      'the termination of its subagent': [child, [['terminateThread']]],
      'a retries_exhausted idle of its subagent': [child, [['exhaustRetries', CHILD]]],
      'an idle of its subagent on another call': [
        child,
        [
          ['continueWithoutResults', CHILD],
          ['emitCalls', call('c', { thread: CHILD })],
          ['requireAction', CHILD],
        ],
      ],
      'an interrupt of its grader': [grader, [['interrupt']]],
    })('a queued call is neither run nor yielded after %s', async (_, calls, resolve) => {
      const trace = await run([...requiringAction(calls), ...timed(at, resolve)]);

      expect(trace.started).not.toContain('b');
      expect(trace.yielded).not.toContain('b');
    });
  });

  eachNamed<[Step[]]>({
    'a pending result': [[...requiringAction([A]), [0, 'sendResult', 'a']]],
    'a pending custom result': [[...requiringAction([CUSTOM_A]), [0, 'sendResult', 'a']]],
    'an allow after it was resolved': [
      [
        ...requiringAction([CHILD_ASK_A]),
        [1_000, 'interrupt', CHILD],
        [2_000, 'confirm', 'a', 'allow'],
        [3_000, 'closeStream'],
      ],
    ],
    'an interrupt that is read with it': [readWith(A, ['interrupt'])],
    'an interrupt that is read with a custom call': [readWith(CUSTOM_A, ['interrupt'])],
    'an end_turn idle in the history, with no idle that lists it': [
      [...running(PRIMARY), ...timed(0, [['emitCalls', CUSTOM_A], ['continueWithoutResults'], ['endTurn']])],
    ],
    'a termination that is read with it': [readWith(A, ['terminate'])],
  })('a call that is resolved before it starts is neither run nor yielded: %s', async (_, steps) => {
    const trace = await run(steps);

    expect(trace.started).toEqual([]);
    expect(trace.yielded).toEqual([]);
  });

  test('a call that is interrupted while it runs is posted and yielded', async () => {
    const trace = await run([...requiringAction([A_FOR_3S]), [1_000, 'interrupt']]);

    expect(trace.calls).toMatchObject([{ isError: false, posted: true }]);
  });
});

describe('calls of subagents', () => {
  describe.each(IN_HISTORY_OR_LIVE)('$where', ({ at }) => {
    test("an interrupt of the primary thread leaves a subagent's calls to run", async () => {
      const trace = await run([
        ...running(CHILD),
        [0, 'emitCalls', CHILD_A_FOR_10S, CHILD_B],
        [at, 'interrupt', PRIMARY],
      ]);

      expect(trace.startedAt).toEqual(['a@0', 'b@10']);
    });

    test("a subagent's call runs when its thread lists it again", async () => {
      const trace = await run([
        [0, 'deliverInOneChunk'],
        ...requiringAction([CHILD_A], at),
        [at, 'exhaustRetries', CHILD],
        [5_000, 'requireAction', CHILD],
      ]);

      expect(trace.startedAt).toEqual(['a@5']);
    });
  });

  eachNamed<[Action[], Action]>({
    session: [[['requireAction', CHILD], ['emitEarlyEndTurn']], ['updateSessionStatus']],
    thread: [
      [['emitEarlyEndTurn'], ['startTurn']],
      ['requireAction', CHILD],
    ],
  })("after an early end_turn, a subagent's call runs when a %s idle lists it", async (_, early, idle) => {
    const trace = await run([
      ...running(CHILD),
      [0, 'emitCalls', CHILD_A],
      [0, 'endTurn'],
      ...timed(0, early),
      [5_000, ...idle],
    ]);

    expect(trace.startedAt).toEqual(['a@5']);
  });

  test("a session idle that lags an interrupt does not run a subagent's call", async () => {
    const trace = await run([
      ...requiringAction([CHILD_A, CHILD_B]),
      [0, 'emitCalls', call('c', { ms: 1_000 })],
      [0, 'requireAction'],
      [0, 'exhaustRetries', CHILD],
      [500, 'lose'],
      [500, 'requireAction', CHILD],
      [2_000, 'interrupt'],
    ]);

    expect(trace.started).toEqual(['c']);
  });
});

describe('confirmations', () => {
  describe.each<[string, Step[]]>([
    ['listed', [[1_000, 'requireAction']]],
    ['unlisted', []],
  ])('%s', (_, listing) => {
    eachNamed<[Call]>({
      builtin: [ASK_A],
      custom: [{ ...CUSTOM_A, permission: 'ask' }],
      'unknown permission': [call('a', { permission: 'a_future_permission' })],
    })('an unconfirmed call runs once it is allowed: %s', async (_, call) => {
      const steps = [...emitting(call), ...listing, ...timed(5_000, answering('allow'))];

      const trace = await run(steps);

      expect(trace.startedAt).toEqual(['a@5']);
      expect(trace.calls[0]!.confirmation).toBe('allow');
    });
  });

  test.each(['deny', 'a_future_result'])('a call confirmed with %s is yielded as denied', async (result) => {
    const trace = await run([...requiringAction([ASK_A]), ...timed(5_000, answering(result))]);

    expect(trace.started).toEqual([]);
    expect(trace.yieldedAt).toEqual(['a@5']);
    expect(trace.calls[0]!.confirmation).toBe('deny');
  });

  test.each([
    { first: 'allow', second: 'deny', started: ['a'] },
    { first: 'deny', second: 'allow', started: [] },
  ])('$first and then $second is $first', async ({ first, second, started }) => {
    const trace = await run([
      ...requiringAction([ASK_A]),
      [0, 'confirm', 'a', first],
      [0, 'confirm', 'a', second],
    ]);

    expect(trace.calls).toMatchObject([{ confirmation: first }]);
    expect(trace.started).toEqual(started);
  });
});

describe('calls with nothing to run', () => {
  const unownedAsk = call('a', { name: 'other_clients_tool', permission: 'ask' });
  const denyAndEndTheTurn: Action[] = [...answering('deny'), ['endTurn']];

  eachNamed<[Step[], string | undefined]>({
    "another client's": [requiringAction([UNOWNED_A]), undefined],
    'server-run': [requiringAction([call('a', { name: 'web_fetch', byServer: true }), ASK_B]), undefined],
    "another client's allowed": [[...requiringAction([unownedAsk]), [0, 'confirm', 'a', 'allow']], 'allow'],
    'user-denied': [[...requiringAction([ASK_A]), [0, 'confirm', 'a', 'deny']], 'deny'],
    'server-denied': [requiringAction([DENY_A, ASK_B]), 'deny'],
  })('%s call is yielded with no result, and nothing is posted', async (_, steps, confirmation) => {
    const trace = await run(steps);

    expect(trace.calls).toStrictEqual([
      {
        event: expect.anything(),
        toolUseId: 'a',
        name: expect.anything(),
        isError: false,
        posted: false,
        confirmation,
      },
    ]);
    expect(trace.posts).toEqual([]);
  });

  eachNamed<[Step[], string]>({
    'by the user in the history': [[...requiringAction([ASK_A]), ...timed(0, denyAndEndTheTurn)], 'a@0'],
    'by the server in the history': [[...requiringAction([DENY_A, B]), [0, 'interrupt']], 'a@0'],
    'in a subagent that ended its turn': [
      [...DENIED_IN_CHILD, [0, 'processInput', CHILD], [0, 'endTurn', CHILD]],
      'a@0',
    ],
    'in a terminated subagent that runs again': [
      [...DENIED_IN_CHILD, [0, 'terminateThread'], [5_000, 'resumeTerminatedThread']],
      'a@5',
    ],
    'after another thread terminated': [
      [...running(CHILD), ...timed(0, [['terminateThread'], ['emitCalls', DENY_A], ['interrupt']])],
      'a@0',
    ],
    'during a reconnect': [
      [...requiringAction([ASK_A]), [5_000, 'closeStream'], ...timed(5_200, denyAndEndTheTurn)],
      'a@5.5',
    ],
    'by a confirmation that the stream lost': [
      [
        ...requiringAction([ASK_A]),
        ...timed(5_000, [['lose'], ...denyAndEndTheTurn]),
        [9_000, 'closeStream'],
      ],
      'a@9.5',
    ],
  })('a call denied %s is yielded once, though the session no longer waits on it', async (_, steps, at) => {
    const trace = await run([...steps, [30_000, 'closeStream']]);

    expect(trace.yieldedAt).toEqual([at]);
    expect(trace.calls[0]!.confirmation).toBe('deny');
  });

  eachNamed<[Step[]]>({
    'its thread terminated': [[...DENIED_IN_CHILD, [0, 'terminateThread']]],
    'its result came first': [[...requiringAction([ASK_A]), [0, 'interrupt'], [0, 'confirm', 'a', 'deny']]],
    'it is an MCP call': [[...requiringAction([MCP_ASK_A]), ...timed(1_000, answering('deny'))]],
  })('a denied call is not yielded when %s', async (_, steps) => {
    const trace = await run(steps);

    expect(trace.yielded).toEqual([]);
  });

  test('calls with nothing to run are yielded at once while a tool runs', async () => {
    const ask = call('ask', { name: 'other_clients_tool', permission: 'ask' });
    const unowned = call('unowned', { name: 'other_clients_tool' });
    const denied = call('denied', { name: 'lookup', custom: true, permission: 'deny' });
    const steps: Step[] = [
      ...requiringAction([CHILD_A_FOR_10S]),
      [1_000, 'emitCalls', ask, unowned, denied],
      [1_000, 'requireAction'],
      [2_000, 'confirm', 'ask', 'allow'],
      [2_000, 'processInput'],
    ];

    const trace = await run(steps);

    expect(trace.yieldedAt).toEqual(['unowned@1', 'denied@1', 'ask@2', 'a@10']);
  });

  test("another client's call with no permission is yielded when an idle lists it", async () => {
    const trace = await run([...emitting(APPS_A), [5_000, 'requireAction']], { customPermissions: false });

    expect(trace.yieldedAt).toEqual(['a@5']);
  });
});

describe('the order of the calls of a thread', () => {
  const serversA = call('a', { name: 'web_search', byServer: true });
  const refusedA = { ...CUSTOM_A, permission: 'deny' };

  describe.each(IN_HISTORY_OR_LIVE)('$where', ({ at }) => {
    describe.each([PRIMARY, CHILD] as const)('in %s', (thread) => {
      eachNamed<[Call, Action, string[]]>({
        'is allowed': [ASK_A, ['confirm', 'a', 'allow'], ['a@5', 'b@5']],
        'is denied': [ASK_A, ['confirm', 'a', 'deny'], ['b@5']],
        'with an unknown permission is denied': [
          call('a', { permission: 'a_future_permission' }),
          ['confirm', 'a', 'deny'],
          ['b@5'],
        ],
      })('a call waits until an earlier call %s', async (_, earlier, answer, startedAt) => {
        const calls = [earlier, B].map((c) => ({ ...c, thread }));

        const trace = await run([
          ...requiringAction(calls, at),
          ...timed(5_000, [answer, ['processInput', thread]]),
        ]);

        expect(trace.startedAt).toEqual(startedAt);
      });

      eachNamed<[Call]>({
        'an unconfirmed built-in tool that the server runs': [{ ...serversA, permission: 'ask' }],
        'an unconfirmed MCP tool': [MCP_ASK_A],
        "another client's built-in tool": [UNOWNED_A],
        "another client's unconfirmed built-in tool": [{ ...UNOWNED_A, permission: 'ask' }],
        "another client's custom tool": [APPS_A],
      })('a call does not wait for a listed call to %s', async (_, earlier) => {
        const calls = [earlier, B].map((c) => ({ ...c, thread }));

        const trace = await run(requiringAction(calls, at));

        expect(trace.startedAt).toEqual([`b@${at / 1_000}`]);
      });
    });
  });

  const newTurnWith = (b: Call) =>
    timed(1_000, [
      ['startTurn', b.thread],
      ['emitCalls', b],
    ]);

  describe.each([PRIMARY, CHILD] as const)('in %s of a self-hosted session', (thread) => {
    const mcpB = call('b', { name: 'lookup', byServer: true, extra: MCP });
    const progress = (): Action[] => [
      ['processInput', thread],
      ['writeServerResult', thread],
      ['requireAction', thread],
      ['endTurn', thread],
      ['endTurn'],
    ];

    eachNamed<[Call[], Action[], string[]]>({
      'a built-in tool that the server runs': [[serversA, B], [], ['b']],
      'an MCP tool': [[A, mcpB, call('c')], [], ['a', 'c']],
      'an MCP tool that is allowed': [[MCP_ASK_A, B], [['confirm', 'a', 'allow']], ['b']],
      "one of the runner's tools that is allowed": [[ASK_A, B], [['confirm', 'a', 'allow']], ['a', 'b']],
    })('the turn ends when a call follows a call to %s', async (_, calls, input, started) => {
      const steps: Step[] = [
        ...emitting(...calls.map((c) => ({ ...c, thread }))),
        ...timed(5_000, input),
        ...Array.from({ length: 20 }, (_, n): Step => [2_000 + n * 1_000, progress]),
      ];

      const trace = await run(steps, { selfHosted: true, skipDisabled: true });

      expect(trace.started).toEqual(started);
      expect(trace.ended).toBeDefined();
    });
  });

  eachNamed<[Step[]]>({
    'that was denied': [emitting(DENY_A, B)],
    'that comes later': [emitting(B, ASK_A)],
    'of another thread': [[...requiringAction([CHILD_ASK_A]), [1_000, 'emitCalls', B]]],
    'of a thread with no status events': [emitting({ ...ASK_A, thread: GRADER }, { ...B, thread: GRADER })],
    'that the server runs': [emitting(serversA, B)],
    'that the server ran and dropped': [
      [
        ...running(PRIMARY),
        ...timed(1_000, [['emitCalls', serversA], ['continueWithoutResults'], ['emitCalls', B]]),
      ],
    ],
    "to another client's custom tool that no idle has listed": [emitting(APPS_A, B)],
    'with a result from the server': [
      [...running(CHILD), [0, 'emitCalls', ASK_A], [0, 'interrupt', PRIMARY], ...newTurnWith(B)],
    ],
    'of a turn that ended': [
      [...requiringAction([ASK_A]), [0, 'continueWithoutResults'], [0, 'endTurn'], ...newTurnWith(B)],
    ],
    'that its thread stopped waiting on': [
      [...requiringAction([CHILD_ASK_A]), [0, 'interrupt', CHILD], ...newTurnWith(CHILD_B)],
    ],
  })('a call does not wait for a call %s', async (_, steps) => {
    const trace = await run(steps);

    expect(trace.startedAt).toEqual(['b@1']);
  });

  eachNamed<[Action[]]>({
    after: [[]],
    before: [[['reorder']]],
  })(
    'a call runs once an idle that is read %s it leaves out an earlier unconfirmed call',
    async (_, order) => {
      const trace = await run([
        ...requiringAction([ASK_A]),
        ...timed(1_000, [['continueWithoutResults'], ...order, ['emitCalls', B]]),
        [5_000, 'requireAction'],
      ]);

      expect(trace.startedAt).toEqual(['b@5']);
    },
  );

  test('a call waits for an earlier call that waits for an idle to list it', async () => {
    const steps: Step[] = [...emitting(CUSTOM_A, B), [5_000, 'requireAction']];

    const trace = await run(steps, { customPermissions: false });

    expect(trace.startedAt).toEqual(['a@5', 'b@5']);
  });

  eachNamed<[Action[], Action]>({
    refused: [[['emitCalls', refusedA, B]], ['requireAction']],
    'refused, when the idle arrives first': [[['reorder'], ['emitCalls', refusedA, B]], ['requireAction']],
    'refused before the retries were exhausted': [[['emitCalls', refusedA, B]], ['exhaustRetries']],
  })('a call runs once an idle leaves out an earlier call that was %s', async (_, before, idle) => {
    const steps: Step[] = [...running(PRIMARY), ...timed(1_000, before), [5_000, ...idle]];

    const trace = await run(steps, { customPermissions: false });

    expect(trace.startedAt).toEqual(['b@5']);
  });

  test('calls with nothing to run are yielded behind an unanswered call', async () => {
    const trace = await run(requiringAction([ASK_A, UNOWNED_B, call('c', { permission: 'deny' })]));

    expect(trace.yieldedAt).toEqual(['b@0', 'c@0']);
  });

  test('a call behind an unanswered call does not keep the runner from stopping', async () => {
    const trace = await run([...requiringAction([ASK_A, B]), [0, 'exhaustRetries']]);

    expect(trace.started).toEqual([]);
    expect(roughly(trace.ended)).toBe(60_500);
  });
});

describe('async tools', () => {
  const ENABLED = { asyncTools: 'enabled', maxConcurrentCalls: null };
  const for10s = (call: Call) => ({ ...call, ms: 10_000 });
  const named = (id: string, name: string, thread: ThreadId = PRIMARY) => call(id, { name, thread });
  const allowingA = (thread: ThreadId): Step[] => [
    ...emitting({ ...ASK_A, thread }, named('b', 'read', thread)),
    [2_000, 'requireAction', thread],
    ...timed(5_000, [
      ['confirm', 'a', 'allow'],
      ['processInput', thread],
      ['processInput', thread],
    ]),
  ];

  const starts = eachNamed<[Step[], enabled: string[], otherwise: string[]]>({
    'a custom call': [emitting(CUSTOM_A), ['a@1'], ['a@1']],
    'a call after a custom call': [emitting(for10s(CUSTOM_A), B), ['a@1', 'b@1'], ['a@1', 'b@11']],
    'bash of two threads': [
      [...running(CHILD), [0, 'emitCalls', A_FOR_10S], [0, 'emitCalls', CHILD_B]],
      ['a@0', 'b@0'],
      ['a@0', 'b@0'],
    ],
    'a call after an unconfirmed call': [allowingA(PRIMARY), ['b@1', 'a@5'], ['a@5', 'b@5']],
    "a subagent's call after an unconfirmed call": [allowingA(CHILD), ['b@1', 'a@5'], ['a@5', 'b@5']],
    'two custom calls': [requiringAction([for10s(CUSTOM_A), CUSTOM_B]), ['a@0', 'b@0'], ['a@0', 'b@10']],
    'bash and a custom call': [requiringAction([A_FOR_10S, CUSTOM_B]), ['a@0', 'b@0'], ['a@0', 'b@10']],
    'bash and read': [requiringAction([A_FOR_10S, named('b', 'read')]), ['a@0', 'b@0'], ['a@0', 'b@10']],
    "a subagent's bash and write": [
      requiringAction([CHILD_A_FOR_10S, named('b', 'write', CHILD)]),
      ['a@0', 'b@0'],
      ['a@0', 'b@10'],
    ],
    "a running subagent's call before an end_turn": [
      [
        ...running(CHILD),
        ...timed(0, [['emitCalls', CHILD_A], ['endTurn'], ['emitEarlyEndTurn']]),
        [5_000, 'requireAction', CHILD],
      ],
      ['a@5'],
      ['a@5'],
    ],
  });

  starts('with async tools, the start of %s', async (_, steps, enabled) => {
    const trace = await run(steps, { ...ENABLED, skipDisabled: true });

    expect(trace.startedAt).toEqual(enabled);
  });

  describe.each(['disabled', 'a_future_type', undefined])('with the type %s', (asyncTools) => {
    starts('the start of %s', async (_, steps, _enabled, otherwise) => {
      const trace = await run(steps, { asyncTools, maxConcurrentCalls: null, skipDisabled: true });

      expect(trace.startedAt).toEqual(otherwise);
    });
  });

  test.each(['enabled', 'disabled'])('the type %s adds no request', async (asyncTools) => {
    const trace = await run(requiringAction([CUSTOM_A]), { asyncTools, until: 10_000 });

    expect(trace.kinds).toEqual(['stream', 'get', 'list', 'send']);
  });

  eachNamed<[Call, Call]>({
    'bash and bash': [A, B],
    'write and edit': [named('a', 'write'), named('b', 'edit')],
    "a subagent's bash and bash": [CHILD_A, CHILD_B],
    "a grader's write and bash": [named('a', 'write', GRADER), named('b', 'bash', GRADER)],
  })('%s run one at a time', async (_, a, b) => {
    const trace = await run(requiringAction([for10s(a), b]), ENABLED);

    expect(trace.startedAt).toEqual(['a@0', 'b@10']);
  });

  test.each([
    { limit: {}, startedAt: ['a@0', 'b@10', 'c@20'] },
    { limit: { maxConcurrentCalls: 2 }, startedAt: ['a@0', 'b@0', 'c@10'] },
  ])('calls start oldest first with a limit of $limit', async ({ limit, startedAt }) => {
    const calls = ['a', 'b', 'c'].map((id) => for10s({ ...CUSTOM_A, id }));

    const trace = await run(requiringAction(calls), { asyncTools: 'enabled', ...limit });

    expect(trace.startedAt).toEqual(startedAt);
  });

  test('a call does not wait for an earlier call of a busy tool', async () => {
    const trace = await run(emitting(A_FOR_10S, B, named('c', 'read')), ENABLED);

    expect(trace.startedAt).toEqual(['a@1', 'c@1', 'b@11']);
  });

  test.each([
    { permission: 'allow', startedAt: ['a@1'] },
    { permission: 'ask', startedAt: [] },
    { permission: 'deny', startedAt: [] },
  ])(
    'a custom call follows the permission $permission before any idle',
    async ({ permission, startedAt }) => {
      const trace = await run(emitting({ ...CUSTOM_A, permission }), ENABLED);

      expect(trace.startedAt).toEqual(startedAt);
    },
  );

  eachNamed<[Call, Action]>({
    'a user.custom_tool_result': [CUSTOM_A, ['closeCall', 'a', 'user.custom_tool_result']],
    'an agent.tool_result for a custom call': [CUSTOM_A, ['closeCall', 'a', 'agent.tool_result']],
    'an agent.tool_result': [A, ['closeCall', 'a', 'agent.tool_result']],
  })('only the call that the server closes with %s is aborted', async (_, a, close) => {
    const steps = [...requiringAction([for10s(a), for10s(CUSTOM_B)]), ...timed(2_000, [['resume'], close])];

    const trace = await run(steps, ENABLED);

    expect(trace.abortedAt).toEqual(['a@2']);
  });

  describe.each([
    { kind: 'custom', closed: CHILD_CUSTOM_A, result: 'user.custom_tool_result' },
    { kind: 'builtin', closed: CHILD_A, result: 'agent.tool_result' },
  ] as const)("a subagent's $kind call that the server closes", ({ closed, result }) => {
    const close: Step = [2_000, 'closeCall', 'a', result];

    test('is aborted while it runs, and its error is posted as stopped', async () => {
      const calls = [{ ...for10s(closed), abortable: true }, for10s(named('b', 'read', CHILD))];

      const trace = await run([...emitting(...calls), close], ENABLED);

      expect(trace.abortedAt).toEqual(['a@2']);
      expect(trace.textsSent('a')).toEqual([expect.stringContaining('was stopped')]);
      expect(trace.calls[0]).toMatchObject({ toolUseId: 'a', posted: true });
    });

    eachNamed<[Step[]]>({
      'on the stream': [[close]],
      'after a reconnect': [[[2_000, 'lose'], close, [3_000, 'closeStream']]],
    })('is neither run nor yielded if it was queued and its result is read %s', async (_, closing) => {
      const steps = [...emitting(for10s(CHILD_B), closed), ...closing];

      const trace = await run(steps, { asyncTools: 'enabled' });

      expect(trace.started).toEqual(['b']);
      expect(trace.yielded).toEqual(['b']);
    });
  });

  test('an interrupt aborts every running call', async () => {
    const calls = [A_FOR_10S, for10s(CUSTOM_B), for10s({ ...CUSTOM_A, id: 'c' })];

    const trace = await run([...requiringAction(calls), [2_000, 'interrupt']], ENABLED);

    expect(trace.abortedAt).toEqual(['a@2', 'b@2', 'c@2']);
  });

  eachNamed<[Call[], Action[]]>({
    'the server closes it': [[A_FOR_10S, B], [['closeCall', 'b', 'agent.tool_result']]],
    'its subagent idles without it': [
      [CHILD_A_FOR_10S, CHILD_B],
      [['lose'], ['closeCall', 'b', 'agent.tool_result'], ['requireAction', CHILD]],
    ],
    'its subagent terminates': [[CHILD_A_FOR_10S, CHILD_B], [['terminateThread']]],
    'its grader is interrupted': [
      [for10s(named('a', 'bash', GRADER)), named('b', 'bash', GRADER)],
      [['interrupt']],
    ],
  })('a queued call does not run after %s', async (_, calls, resolve) => {
    const trace = await run([...emitting(...calls), ...timed(2_000, resolve)], ENABLED);

    expect(trace.started).toEqual(['a']);
  });

  test('the signal of a terminated thread is aborted once all its calls have finished', async () => {
    const abortedAt: number[] = [];
    const sleeping = (name: string, ms: number) =>
      tool(name, async (_, context) => {
        context!._sessionThread!.signal.onabort = () => abortedAt.push(roughly(performance.now())!);
        await sleep(ms);
        return 'done';
      });
    const steps: Step[] = [...emitting(CHILD_A, named('b', 'read', CHILD)), [2_000, 'terminateThread']];

    await run(steps, { ...ENABLED, tools: [sleeping('bash', 3_000), sleeping('read', 6_000)] });

    expect(abortedAt).toEqual([7_000]);
  });
});

describe('tools', () => {
  const document = { type: 'document', title: 'doc' };
  const searchResult = { type: 'search_result', source: 'src', title: 'hit', content: [text('body')] };
  const citing = (enabled: boolean) => ({ ...searchResult, citations: { enabled } });
  const toolReference = { type: 'tool_reference', tool_name: 'météo' };

  eachNamed<[unknown, unknown]>({
    'a string': ['hello', [text('hello')]],
    'an empty string': ['', [text('(no output)')]],
    undefined: [undefined, [text('(no output)')]],
    null: [null, [text('(no output)')]],
    whitespace: [' \n', [text(' \n')]],
    'no blocks': [[], [text('(no output)')]],
    'an empty text and an image': [
      [text(''), IMAGE],
      [text('(no output)'), IMAGE],
    ],
    'a text with other fields': [[{ ...text(' '), cache_control: { type: 'ephemeral' } }], [text(' ')]],
    'a document': [[document], [document]],
    'a search result': [[citing(true)], [citing(true)]],
    'a search result with no citations': [[searchResult], [citing(false)]],
    'a block that a session does not take': [[toolReference], [text(JSON.stringify(toolReference))]],
  })('%s is posted as session content', async (_, returned, posted) => {
    const trace = await run(requiringAction([A]), { tools: [tool('bash', returning(returned))] });

    expect(trace.calls).toMatchObject([{ isError: false, posted: true }]);
    expect(trace.calls[0]!.result!.content).toEqual(posted);
  });

  eachNamed<[() => Promise<string>, string]>({
    'throws an error': [throwing(new Error('nope')), 'Error: nope'],
    'throws a ToolError': [throwing(new ToolError([{ type: 'text', text: 'mine' }])), 'mine'],
    'throws a block that is not JSON': [throwing(new ToolError([NOT_JSON_BLOCK as never])), NOT_CONTENT],
    'returns a number': [returning(5), NOT_CONTENT],
    'returns a block that is not in an array': [returning(text('not in an array')), NOT_CONTENT],
    'returns null for a block': [returning([null]), NOT_CONTENT],
    'returns a block that is not JSON': [returning([NOT_JSON_BLOCK]), NOT_CONTENT],
    'returns a text block that is not JSON': [returning([text(BigInt(1))]), NOT_CONTENT],
    'returns an image block that is not JSON': [
      returning([{ type: 'image', source: BigInt(1) }]),
      NOT_CONTENT,
    ],
  })('a tool that %s posts an error result', async (_, failing, message) => {
    const trace = await run(requiringAction([A]), { tools: [tool('bash', failing)] });

    expect(trace.calls).toMatchObject([
      { isError: true, posted: true, result: { content: [text(message)] } },
    ]);
  });

  test('a tool gets the parsed input and the event', async () => {
    const run_ = vi.fn(returning('ok'));
    const parsing = { ...tool('bash', run_), parse: (input: unknown) => ({ parsed: input }) };

    const trace = await run(requiringAction([A]), { tools: [parsing] });

    const { event } = trace.calls[0]!;
    expect(run_.mock.calls).toMatchObject([
      [{ parsed: { id: 'a' } }, { toolUse: event, toolUseBlock: event, signal: expect.any(AbortSignal) }],
    ]);
  });

  test("a tool gets a shallow copy of the event's input", async () => {
    const clear = tool('bash', async (input) => {
      delete input.nested.x;
      delete input.nested;
      return 'ok';
    });

    const trace = await run(requiringAction([call('a', { extra: { input: { nested: { x: 1 } } } })]), {
      tools: [clear],
    });

    expect(trace.calls[0]!.event.input).toEqual({ nested: {} });
  });

  test('the last of two tools with one name runs', async () => {
    const tools = [tool('bash', returning('first')), tool('bash', returning('last'))];

    const trace = await run(requiringAction([A]), { tools });

    expect(trace.textsSent('a')).toEqual(['last']);
  });

  test.each([
    { ms: 500_000, abortable: true, yieldedAt: 'a@325' },
    { ms: 328_000, abortable: false, yieldedAt: 'a@328' },
  ])('a tool is aborted after 325 seconds, and times out at $yieldedAt', async ({ yieldedAt, ...fields }) => {
    const trace = await run(requiringAction([call('a', fields)]));

    expect(trace.abortedAt).toEqual(['a@325']);
    expect(trace.yieldedAt).toEqual([yieldedAt]);
    expect(trace.calls).toMatchObject([
      { isError: true, posted: true, result: { content: [text(TIMED_OUT)] } },
    ]);
  });

  test("a tool is not timed out before the bash tool's own 295 seconds and its interrupts", async () => {
    const trace = await run(requiringAction([call('a', { ms: 300_000 })]));

    expect(trace.calls).toMatchObject([{ isError: false }]);
  });

  test.each([
    { when: 'before', at: 323_000, ms: 326_000, posted: 'ran a' },
    { when: 'after', at: 327_000, ms: 329_000, posted: TIMED_OUT },
  ])('a tool that is interrupted $when 325 seconds posts $posted', async ({ at, ms, posted }) => {
    const trace = await run([...requiringAction([call('a', { ms })]), [at, 'interrupt']]);

    expect(trace.textsSent('a')).toEqual([posted]);
  });

  test('a tool call requesting a larger timeout_ms is not cut off at 325 seconds', async () => {
    const trace = await run(
      requiringAction([call('a', { ms: 600_000, extra: { input: { id: 'a', timeout_ms: 600_000 } } })]),
      { until: 700_000 },
    );

    expect(trace.abortedAt).toEqual([]);
    expect(trace.calls).toMatchObject([{ isError: false, posted: true }]);
  });

  test('a tool call that exceeds its requested timeout_ms + margin is timed out', async () => {
    const trace = await run(
      requiringAction([
        call('a', { ms: 700_000, abortable: true, extra: { input: { id: 'a', timeout_ms: 600_000 } } }),
      ]),
      { until: 700_000 },
    );

    expect(trace.abortedAt).toEqual(['a@630']);
    expect(trace.calls).toMatchObject([
      { isError: true, posted: true, result: { content: [text(TIMED_OUT)] } },
    ]);
  });

  test('explicit toolTimeoutMs overrides both the 325s default and larger input.timeout_ms', async () => {
    const trace = await run(
      requiringAction([
        call('a', {
          ms: 700_000,
          abortable: true,
          extra: { input: { id: 'a', timeout_ms: 3_100_000 } },
        }),
      ]),
      { toolTimeoutMs: 600_000, until: 700_000 },
    );

    expect(trace.abortedAt).toEqual(['a@600']);
    expect(trace.calls).toMatchObject([
      { isError: true, posted: true, result: { content: [text(TIMED_OUT)] } },
    ]);
  });

  test('toolTimeoutMs: null disables the runner per-call timeout while keeping abort()', async () => {
    const trace = await run(requiringAction([call('a', { ms: 1_000_000 })]), {
      toolTimeoutMs: null,
      until: 1_100_000,
    });

    expect(trace.abortedAt).toEqual([]);
    expect(trace.calls).toMatchObject([{ isError: false, posted: true }]);
  });

  test.each([0, -100, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid toolTimeoutMs %s with RangeError',
    (toolTimeoutMs) => {
      const client = new Anthropic({ apiKey: 'api_key' });
      expect(() =>
        client.beta.sessions.events.toolRunner('sesn_1', {
          tools: [tool('bash', returning(''))],
          toolTimeoutMs,
        }),
      ).toThrow(RangeError);
    },
  );
});

describe('the signal of a running tool', () => {
  const abortable = { ms: 10_000, abortable: true };
  const [a, childA] = [call('a', abortable), call('a', { ...abortable, thread: CHILD })];

  eachNamed<[Call, Action[]]>({
    'an interrupt': [a, [['interrupt']]],
    "another client's result": [a, [['sendResult', 'a'], ['processInput']]],
    'an interrupt of its subagent': [childA, [['interrupt', CHILD]]],
    'an idle of its subagent on another call': [
      childA,
      [
        ['continueWithoutResults', CHILD],
        ['emitCalls', call('b', { thread: CHILD, permission: 'ask' })],
        ['requireAction', CHILD],
      ],
    ],
    'the end of the session': [a, [['terminate']]],
    'an abort': [a, [['abort']]],
  })('is aborted after %s, and its error is posted as stopped', async (_, call, then) => {
    const trace = await run([...requiringAction([call]), ...timed(1_000, then)]);

    expect(trace.abortedAt).toEqual(['a@1']);
    expect(trace.textsSent('a')[0]).toBe(STOPPED);
  });

  test.each(['enabled', undefined])(
    'is aborted after an interrupt that comes before any idle, with async tools %s',
    async (asyncTools) => {
      const trace = await run([...emitting({ ...CUSTOM_A, ...abortable }), [2_000, 'interrupt']], {
        asyncTools,
      });

      expect(trace.abortedAt).toEqual(['a@2']);
      expect(trace.calls).toMatchObject([{ isError: true, posted: true }]);
    },
  );

  test('a call of a terminated thread waits until the thread has a newer status', async () => {
    const steps: Step[] = [
      ...running(CHILD),
      [1_000, 'terminateThread'],
      ...timed(2_000, [['lose'], ['resumeTerminatedThread']]),
      [3_000, 'emitCalls', childA, call('unowned', { thread: CHILD, name: 'other_clients_tool' })],
      [5_000, 'requireAction', CHILD],
    ];

    const trace = await run(steps, { until: 20_000 });

    expect(trace.startedAt).toEqual(['a@5']);
    expect(trace.yieldedAt[0]).toBe('unowned@5');
    expect(trace.statuses('send')).toEqual([200]);
  });

  test('is aborted after the termination of its subagent, and nothing is posted', async () => {
    const trace = await run([...requiringAction([childA]), [1_000, 'terminateThread']]);

    expect(trace.abortedAt).toEqual(['a@1']);
    expect(trace.posts).toEqual([]);
    expect(trace.calls).toMatchObject([{ posted: false, result: { content: [text(STOPPED)] } }]);
  });

  eachNamed<[Action[]]>({
    'reads an interrupt': [[['lose', 9], ['interrupt']]],
    'is refused': [[['fail', 'stream', 401]]],
  })('is aborted when a reconnect %s', async (_, then) => {
    const trace = await run([...requiringAction([a]), ...timed(1_000, [...then, ['closeStream']])]);

    expect(trace.abortedAt).toEqual(['a@1.5']);
  });

  eachNamed<[Step[]]>({
    'an idle lists the call': [
      [...running(CHILD), [0, 'emitCalls', childA], [1_000, 'requireAction', CHILD]],
    ],
    'the primary thread is interrupted': [[...requiringAction([childA]), [1_000, 'interrupt', PRIMARY]]],
    'the turn ends early': [[...requiringAction([childA]), [0, 'endTurn'], [1_000, 'emitEarlyEndTurn']]],
    'the primary thread exhausts its retries': [[...requiringAction([a]), [1_000, 'exhaustRetries']]],
    'its subagent exhausts its retries': [[...requiringAction([childA]), [1_000, 'exhaustRetries', CHILD]]],
    'another thread terminates': [[...running(CHILD), [0, 'emitCalls', a], [1_000, 'terminateThread']]],
    'the runner reconnects': [[...requiringAction([a]), [1_000, 'closeStream']]],
  })('is not aborted when %s', async (_, steps) => {
    const trace = await run(steps);

    expect(trace.aborts).toEqual([]);
    expect(trace.calls).toMatchObject([{ isError: false, posted: true }]);
  });

  test('is not aborted when the call of another thread is resolved', async () => {
    const steps: Step[] = [...C_AND_D_THEN_A_AND_B, [1_000, 'interrupt', CHILD]];

    const trace = await run(steps, { maxConcurrentCalls: 2 });

    expect(trace.abortedAt).toEqual(['c@1']);
  });

  test('is not aborted after the tool has returned', async () => {
    const signals: AbortSignal[] = [];
    const bash = tool('bash', async (_, context) => String(signals.push(context!.signal!)));

    await run([...requiringAction([A]), [0, 'fail', 'send', 503], [500, 'interrupt']], { tools: [bash] });

    expect(signals).toMatchObject([{ aborted: false }]);
  });
});

describe('a tool that does not return after its signal is aborted', () => {
  const neverReturns = tool('bash', () => new Promise(() => {}));
  const tools = [neverReturns, tool('lookup', returning('ran'))];
  const b = call('b', { name: 'lookup' });

  eachNamed<[Step[], string[], string]>({
    'times out': [requiringAction([A, b]), ['a@330', 'b@330'], TIMED_OUT],
    'is stopped after an interrupt': [
      [...requiringAction([A]), [1_000, 'interrupt'], ...timed(2_000, [['startTurn'], ['emitCalls', b]])],
      ['a@330', 'b@330'],
      STOPPED,
    ],
  })('%s, and the next call runs', async (_, steps, yieldedAt, posted) => {
    const trace = await run(steps, { tools });

    expect(trace.yieldedAt).toEqual(yieldedAt);
    expect(trace.calls[0]).toMatchObject({
      isError: true,
      posted: true,
      result: { content: [text(posted)] },
    });
  });

  test.each([
    { stop: 'terminate', at: 1_000, posted: [STOPPED, ARCHIVED], exited: 151_000 },
    { stop: 'abort', at: 1_000, posted: [STOPPED], exited: 151_000 },
    { stop: 'abort', at: 178_000, posted: [STOPPED], exited: 328_000 },
    { stop: 'abort', at: 200_000, posted: [STOPPED], exited: 330_000 },
    { stop: 'abort', at: 326_000, posted: [TIMED_OUT], exited: 330_000 },
  ] as const)(
    'is awaited until $exited after $stop at $at, and iteration ends',
    async ({ stop, at, posted, exited }) => {
      const trace = await run([...requiringAction([A]), [at, stop]], { tools });

      expect(trace.textsSent('a')).toEqual(posted);
      expect(roughly(trace.exited)).toBe(exited);
    },
  );

  test('keeps its result when it returns within 150 seconds of an abort', async () => {
    const trace = await run([...requiringAction([call('a', { ms: 150_000 })]), [1_000, 'abort']]);

    expect(trace.textsSent('a')).toEqual(['ran a']);
  });

  test.each([
    { output: 'ok', posted: 'ran a' },
    { output: 'throw', posted: STOPPED },
  ] as const)('holds back the next call until it ends with $output', async ({ output, posted }) => {
    const steps: Step[] = [
      ...requiringAction([call('a', { ms: 10_000, output })]),
      [1_000, 'interrupt'],
      ...timed(2_000, [['startTurn'], ['emitCalls', B]]),
    ];

    const trace = await run(steps);

    expect(trace.textsSent('a')).toEqual([posted]);
    expect(trace.startedAt).toEqual(['a@0', 'b@10']);
  });

  test('posts nothing when it throws after it was given up', async () => {
    const steps: Step[] = [
      ...requiringAction([call('a', { ms: 400_000, output: 'throw' })]),
      [1_000, 'interrupt'],
    ];

    const trace = await run(steps, { maxIdleMs: 0 });

    expect(trace.textsSent('a')).toEqual([STOPPED]);
  });
});

describe('posting results', () => {
  describe.each([
    { random: 0, attempts: [0, 500, 1_500, 3_500, 7_500, 15_500, 30_500, 45_500] },
    { random: 1, attempts: [0, 1_000, 3_000, 7_000, 15_000, 31_000, 61_000, 91_000] },
  ])('when Math.random() is $random', ({ random, attempts }) => {
    test.each([408, 409, 429, 500, 503, 'reset'] as const)(
      'a post that fails with %s is retried with backoff',
      async (status) => {
        const trace = await run([...requiringAction([A]), [0, 'fail', 'send', status, 7]], { random });

        expect(trace.timesRoughly('send')).toEqual(attempts);
        expect(trace.calls[0]!.posted).toBe(true);
      },
    );
  });

  test('a post that gets no response has 15 seconds, and then twice as long up to 240', async () => {
    const trace = await run([...requiringAction([A]), [0, 'fail', 'send', 'hang', 6]], { until: 1_000_000 });

    expect(trace.timesRoughly('send')).toEqual([0, 16_000, 48_000, 112_000, 240_000, 496_000, 766_000]);
    expect(trace.calls[0]!.posted).toBe(true);
  });

  test("the 15 seconds of a post include the client's own retries", async () => {
    const steps: Step[] = [...requiringAction([A]), [0, 'fail', 'send', 503], [0, 'fail', 'send', 'hang']];

    const trace = await run(steps, { clientOptions: { maxRetries: 2 } });

    expect(trace.statuses('send')).toEqual([503, 'hang', 200]);
    expect(trace.timesRoughly('send').at(-1)).toBe(16_000);
  });

  test.each([
    {
      name: 'a body that is not JSON',
      status: 413,
      body: 'Too large',
      message: '413 Too large (path: /v1/sessions/sesn_1/events)',
    },
    {
      name: 'details that hold more than the code',
      status: 400,
      body: JSON.stringify({
        type: 'error',
        error: {
          type: 'invalid_request_error',
          message: 'An image is too large',
          details: {
            error_code: 'image_dimensions_too_large',
            max_side_length_pixels: 8000,
            paths: ['events.0.content.0'],
          },
        },
        request_id: 'req_1',
      }),
      message: [
        '400 An image is too large (error_code: image_dimensions_too_large, request_id: req_1, path: /v1/sessions/sesn_1/events, type: invalid_request_error)',
        '',
        '{',
        '  "error_code": "image_dimensions_too_large",',
        '  "max_side_length_pixels": 8000,',
        '  "paths": [',
        '    "events.0.content.0"',
        '  ]',
        '}',
      ].join('\n'),
    },
  ])('the error result for a refusal with $name has the message of the error', async (refusal) => {
    const refuse: Middleware = async (request, next) =>
      String(request.body).includes('ran a') ?
        new Response(refusal.body, { status: refusal.status })
      : next(request);

    const trace = await run(requiringAction([A]), { clientOptions: { middleware: [refuse] } });

    expect(trace.textsSent('a')).toEqual([`The API refused the result of tool 'bash': ${refusal.message}`]);
  });

  test('a failed post is retried past the retry window while the runner is attached', async () => {
    const trace = await run([...requiringAction([A]), [0, 'fail', 'send', 503, 20]]);

    expect(trace.calls[0]!.posted).toBe(true);
  });

  test.each([401, 403, 404, 422])(
    'a post refused with %s is not repeated, and the next call runs',
    async (status) => {
      const trace = await run([...requiringAction([A, B]), [0, 'fail', 'send', status]]);

      expect(trace.statuses('send')).toEqual([status, 200]);
      expect(trace.calls).toMatchObject([{ posted: false }, { posted: true }]);
    },
  );

  test.each([
    {
      call: call('a', { output: 'error_image' }),
      message:
        "The API refused the result of tool 'bash': 400 Invalid content (path: /v1/sessions/sesn_1/events, type: error)",
    },
    {
      call: call('a', { name: 'lookup', custom: true, output: 'huge' }),
      message:
        "The API refused the result of tool 'lookup': 413 Request is too large (path: /v1/sessions/sesn_1/events, type: error)",
    },
  ])('a refused $call.output result is replaced with an error result', async ({ call, message }) => {
    const trace = await run(requiringAction([call]));

    const [refused, accepted] = trace.posts.map((post) => post.events[0]);
    expect(accepted).toEqual({ ...refused, is_error: true, content: [text(message)] });
    expect(trace.calls).toMatchObject([{ result: accepted, isError: true, posted: true }]);
  });

  test('the error result is sent at once, and retried with the backoff of a second failure', async () => {
    const trace = await run([...requiringAction([A]), [0, 'fail', 'send', 400], [0, 'fail', 'send', 503]]);

    expect(trace.posts[2]!.events).toEqual(trace.posts[1]!.events);
    expect(trace.timesRoughly('send')).toEqual([0, 0, 2_000]);
  });

  test('the original result is yielded when the error result is refused too', async () => {
    const trace = await run([...requiringAction([A]), [0, 'fail', 'send', 400, 2]]);

    expect(trace.posts).toHaveLength(2);
    expect(trace.calls).toMatchObject([{ result: trace.posts[0]!.events[0], isError: false, posted: false }]);
  });

  eachNamed<[Action[], number, number, number]>({
    'before the end of the default window': [[], 5_000, 300_000, 300_000],
    'before the end of the lease TTL': [[['setLeaseTtl', 10_000]], 5_000, 10_000, 10_000],
    'after the end of the lease TTL': [[['setLeaseTtl', 10_000]], 20_000, 15_000, 20_000],
    'after the end of the default window': [[], 400_000, 391_000, 400_000],
  })(
    'when the session ends %s, a failing post is retried until the window ends',
    async (_, lease, stopAt, lastAttempt, exited) => {
      const trace = await run([
        ...requiringAction([A]),
        ...timed(0, lease),
        [0, 'fail', 'send', 503, 100],
        [stopAt, 'terminate'],
      ]);

      expect(trace.timesRoughly('send').at(-1)).toBe(lastAttempt);
      expect(roughly(trace.exited)).toBe(exited);
      expect(trace.calls).toMatchObject([{ posted: false }]);
    },
  );

  test.each([
    { stopAt: 500, shrunk: 40_000, attempts: [0, 1_000, 3_000, 7_000, 15_000, 31_000, 40_000] },
    { stopAt: 25_000, shrunk: 28_000, attempts: [0, 1_000, 3_000, 7_000, 15_000, 28_000] },
  ])('the retry window follows a lease TTL that shrinks to $shrunk', async ({ stopAt, shrunk, attempts }) => {
    const trace = await run([
      ...requiringAction([A]),
      [0, 'fail', 'send', 503, 100],
      [20_000, 'setLeaseTtl', shrunk],
      [stopAt, 'terminate'],
    ]);

    expect(trace.timesRoughly('send')).toEqual(attempts);
  });

  test('the error result shares the retry window of the refused result', async () => {
    const trace = await run([
      ...requiringAction([A]),
      [0, 'setLeaseTtl', 10_000],
      [0, 'fail', 'send', 503, 3],
      [0, 'fail', 'send', 400],
      [0, 'fail', 'send', 503, 100],
      [500, 'terminate'],
    ]);

    expect(roughly(trace.exited)).toBe(10_000);
  });

  test('the retry window starts at the first attempt, and its last attempt can be replaced', async () => {
    const steps: Step[] = [
      ...requiringAction([A]),
      [0, 'setLeaseTtl', 10_000],
      [0, 'fail', 'send', 503, 3],
      [0, 'fail', 'send', 400],
      [7_000, 'terminate'],
    ];

    const trace = await run(steps, { latency: 2_000 });

    expect(trace.timesRoughly('send')).toEqual([6_000, 9_000, 13_000, 16_000, 18_000]);
  });
});

describe('connections', () => {
  test('the runner opens the stream, then reads the session and the history', async () => {
    const trace = await run(requiringAction([A]), { pageSize: 4, until: 10_000 });

    expect(trace.kinds).toEqual(['stream', 'get', 'list', 'list', 'send']);
  });

  test('the history is asked for in pages of 1000 events of the types the runner acts on', async () => {
    const trace = await run([], { until: 10_000 });

    const { searchParams } = trace.requests[2]!.url;
    expect(searchParams.get('limit')).toBe('1000');
    const asked = Object.entries(IN_HISTORY_READ).flatMap(([type, read]) => (read ? [type] : []));
    expect(searchParams.getAll('types[]').sort()).toEqual(asked.sort());
  });

  test.each([
    { kind: 'stream', retryCounts: ['0', '1', '0', '0', '0'] },
    { kind: 'get', retryCounts: ['0', '0', '1', '0', '0'] },
    { kind: 'list', retryCounts: ['0', '0', '0', '1', '0'] },
    { kind: 'send', retryCounts: ['0', '0', '0', '0', '1'] },
  ] as const)('a $kind request is retried as the client is configured to', async ({ kind, retryCounts }) => {
    const steps: Step[] = [...requiringAction([A]), [0, 'fail', kind, 503]];

    const trace = await run(steps, { clientOptions: { maxRetries: 1 }, until: 10_000 });

    expect(trace.headers('x-stainless-retry-count')).toEqual(retryCounts);
  });

  describe.each(['stream', 'get', 'list'] as const)('when a %s request fails', (kind) => {
    test.each([429, 500, 'reset'] as const)(
      'with %s, the runner reconnects with backoff before anything runs',
      async (status) => {
        const steps: Step[] = [[0, 'fail', kind, status, 7], ...requiringAction([A], 1_000)];

        const trace = await run(steps, { until: 100_000 });

        expect(trace.timesRoughly('stream')).toEqual([0, 500, 1_500, 3_500, 7_500, 15_500, 25_500, 35_500]);
        expect(trace.startedAt).toEqual(['a@35.5']);
      },
    );

    test('with no response, it has 15 seconds, and then twice as long up to 240', async () => {
      const steps: Step[] = [[0, 'fail', kind, 'hang', 6], ...requiringAction([A], 1_000)];

      const trace = await run(steps, { until: 1_000_000 });

      const connections = [0, 15_500, 46_500, 108_500, 232_500, 480_500, 730_500];
      expect(trace.timesRoughly('stream').slice(0, 7)).toEqual(connections);
      expect(trace.startedAt).toEqual(['a@730.5']);
    });

    test.each([400, 401, 403, 404, 422])('with %s, iteration throws the error', async (status) => {
      const trace = await run([...requiringAction([A]), [0, 'fail', kind, status]]);

      expect(trace.error?.status).toBe(status);
      expect(roughly(trace.ended)).toBe(0);
      expect(trace.kinds.at(-1)).toBe(kind);
    });
  });

  describe.each<[string, Action[], string]>([
    ['the stream is closed', [], 'b@10.3'],
    ['the stream cannot be opened', [['fail', 'stream', 503, 2]], 'b@13.3'],
    ['the history cannot be read', [['fail', 'list', 503, 2]], 'b@13.3'],
  ])('while %s', (_, faults, startedLater) => {
    test.each<[string, Action[], string[]]>([
      ['waits for the history', [], [startedLater]],
      ['that was interrupted does not run', [['interrupt']], []],
      ['of a terminated session does not run', [['terminate']], []],
    ])('a queued call %s', async (_, actions, started) => {
      const steps = [
        ...requiringAction([call('a', { ms: 10_000 }), B]),
        ...timed(9_800, [...faults, ['closeStream'], ...actions]),
      ];

      const trace = await run(steps, { until: 60_000 });

      expect(trace.startedAt).toEqual(['a@0', ...started]);
    });
  });

  test.each<[string, Action[]]>([
    ['session', [['fail', 'get', 'html']]],
    ['history', [['fail', 'list', 'html']]],
    [
      'second page of the history',
      [
        ['fail', 'list', null],
        ['fail', 'list', 'html'],
      ],
    ],
  ])('a web page in place of the %s is a failed read', async (_, faults) => {
    const steps = [
      ...requiringAction([call('a', { ms: 10_000, abortable: true })]),
      ...timed(1_000, [...faults, ['closeStream']]),
    ];

    const trace = await run(steps, { pageSize: 2, until: 20_000 });

    expect(trace.statuses('stream')).toHaveLength(3);
    expect(trace.textsSent('a')).toEqual(['ran a']);
  });

  test('an error that is not an API error reconnects', async () => {
    let streams = 0;
    const middleware: Middleware = async (request, next) => {
      if (request.url.includes('/stream') && streams++ === 0) throw new Error('local');
      return next(request);
    };

    const trace = await run(requiringAction([A], 5_000), {
      clientOptions: { middleware: [middleware] },
      until: 10_000,
    });

    expect(trace.startedAt).toEqual(['a@5']);
  });

  test('the backoff can be as short as half', async () => {
    const trace = await run([[0, 'fail', 'stream', 503, 7]], { until: 100_000, random: 0 });

    expect(trace.timesRoughly('stream')).toEqual([0, 250, 750, 1_750, 3_750, 7_750, 12_750, 17_750]);
  });

  test('a refused read is thrown after the running call is yielded and the tools are closed', async () => {
    const order: string[] = [];
    const consumer = async (runner: SessionToolRunner) => {
      try {
        for await (const call of runner) order.push(`yielded, posted: ${call.posted}`);
      } catch (e) {
        order.push(`threw ${(e as object).constructor.name}`);
      }
    };
    const slow = () => sleep(3_000).then(() => 'ok');
    const tools = [tool('bash', slow, () => void order.push('closed'))];
    const steps = [...requiringAction([A]), ...timed(1_000, [['fail', 'list', 403], ['closeStream']])];

    await run(steps, { tools, consumer });

    expect(order).toEqual(['yielded, posted: true', 'closed', 'threw PermissionDeniedError']);
  });

  eachNamed<[Step[], RunOptions<SessionToolRunner>]>({
    'breaks out of the loop': [[], { consumer: breakOnTheFirstCall }],
    'aborts the runner': [[[2_000, 'abort']], {}],
  })('a refused read is not thrown to a consumer that %s', async (_, then, options) => {
    const refused = timed(1_000, [['fail', 'stream', 403], ['closeStream']]);

    const trace = await run([...requiringAction([A_FOR_3S]), ...refused, ...then], options);

    expect(trace.statuses('stream')).toEqual([200, 403]);
    expect(trace.error).toBeUndefined();
  });

  test('the stream of a failed connection is closed before the backoff', async () => {
    const trace = await run([[0, 'fail', 'get', 503]], { until: 10_000 });

    expect(trace.timesRoughly('stream')).toEqual([0, 500]);
    expect(roughly(trace.closes[0])).toBe(0);
  });

  test.each(['eof', 'error', 'reset'] as const)(
    'the backoff after %s starts over when the stream delivers an event',
    async (how) => {
      const steps: Step[] = [
        [1_000, 'closeStream', how],
        [2_000, 'closeStream', how],
        [4_000, 'startTurn'],
        [5_000, 'closeStream', how],
      ];

      const trace = await run(steps, { until: 10_000 });

      expect(trace.timesRoughly('stream')).toEqual([0, 1_500, 3_000, 5_500]);
    },
  );

  test('the backoff starts over when the stream delivers an event that the history had', async () => {
    const steps: Step[] = [
      [0, 'fail', 'stream', 503, 2],
      [7_600, 'startTurn'],
      [20_000, 'closeStream'],
    ];

    const trace = await run(steps, { until: 25_000, latency: 2_000 });

    expect(trace.timesRoughly('stream')).toEqual([0, 2_500, 5_500, 20_500]);
  });

  test('nothing runs from a partly read history', async () => {
    const secondPageFails = timed(0, [
      ['fail', 'list', null],
      ['fail', 'list', 500],
    ]);

    const trace = await run([...requiringAction([A]), [0, 'interrupt'], ...secondPageFails], { pageSize: 4 });

    expect(trace.started).toEqual([]);
  });

  test('a call that finishes during a history read is not followed by a call from its first pages', async () => {
    const steps: Step[] = [...requiringAction([A_FOR_10S, B]), [7_000, 'interrupt'], [10_000, 'closeStream']];

    const trace = await run(steps, { latency: 1_000, pageSize: 3 });

    expect(trace.started).toEqual(['a']);
  });
});

describe('lost, repeated, reordered and batched events', () => {
  test('a call that the stream lost runs after the next reconnect', async () => {
    const trace = await run([
      ...running(PRIMARY),
      [1_000, 'lose'],
      [1_000, 'emitCalls', A],
      [2_000, 'requireAction'],
      [30_000, 'closeStream'],
    ]);

    expect(trace.startedAt).toEqual(['a@30.5']);
  });

  eachNamed<[Call]>({
    ran: [A],
    "is another client's": [UNOWNED_A],
    'was denied': [DENY_A],
  })('a call that %s is not handled again after a reconnect', async (_, handled) => {
    const keepsTheThreadWaiting = call('x', { permission: 'ask' });

    const trace = await run([
      ...requiringAction([handled, keepsTheThreadWaiting]),
      [0, 'fail', 'send', 403],
      [5_000, 'closeStream'],
    ]);

    expect(trace.yielded).toEqual(['a']);
  });

  test('repeated events neither run a resolved call nor change the status', async () => {
    const steps: Step[] = [
      ...requiringAction([A_FOR_10S]),
      [1_000, 'continueWithoutResults'],
      [1_000, 'startTurn', CHILD],
      [2_000, 'emitCalls', CHILD_B],
      [2_000, 'requireAction', CHILD],
      [3_000, 'interrupt'],
      [9_000, 'duplicate', 9],
      [9_000, 'closeStream', 'reset'],
    ];

    const trace = await run(steps, { latency: 500 });

    expect(trace.started).toEqual(['a']);
    expect(roughly(trace.ended)).toBe(74_500);
  });

  test('a call runs when a late idle that omits it is read with the idle that lists it', async () => {
    const earlierCall = call('x', { thread: CHILD });
    const lateIdle: Action[] = [
      ['reorder'],
      ['requireAction', CHILD],
      ['lose'],
      ['continueWithoutResults', CHILD],
      ['emitCalls', CHILD_A],
    ];
    const steps: Step[] = [
      ...running(CHILD),
      [0, 'emitCalls', earlierCall],
      ...timed(1_000, [['deliverInOneChunk'], ...lateIdle, ['requireAction', CHILD]]),
    ];
    const bash = tool('bash', async (_, context) => `aborted: ${context!.signal!.aborted}`);

    const trace = await run(steps, { tools: [bash] });

    expect(trace.textsSent('a')).toEqual(['aborted: false']);
  });

  test.each(['allow', 'deny'])(
    'a confirmation to %s that arrives before its call decides it',
    async (result) => {
      const early: Action[] = [['reorder'], ['emitCalls', ASK_A], ...answering(result)];

      const trace = await run([...running(PRIMARY), ...timed(1_000, early)]);

      expect(trace.yieldedAt).toEqual(['a@1']);
      expect(trace.calls[0]!.confirmation).toBe(result);
    },
  );

  test('calls that an idle lists before they arrive run in the order of their events', async () => {
    const trace = await run([
      ...requiringAction([call('c', { thread: CHILD, ms: 10_000 })]),
      [1_000, 'reorder'],
      [1_000, 'emitCalls', A, B],
      [2_000, 'requireAction'],
    ]);

    expect(trace.started).toEqual(['c', 'a', 'b']);
  });

  test('a call with nothing to run is yielded when the event that resolves it is read with it', async () => {
    const trace = await run(readWith(UNOWNED_A, ['interrupt']));

    expect(trace.yielded).toEqual(['a']);
  });
});

describe('the end of the session', () => {
  eachNamed<[Action, number]>({
    terminates: [['terminate'], 1_000],
    'is archived': [['archive'], 1_000],
    'is deleted': [['delete'], 1_000],
    'is archived, unseen until the inactive stream closes': [['archive', false], 600_500],
  })('iteration ends with no error when the session %s', async (_, end, ended) => {
    const trace = await run([...requiringAction([ASK_A]), [1_000, ...end]], { maxIdleMs: 0 });

    expect(roughly(trace.ended)).toBe(ended);
    expect(trace.error).toBeUndefined();
  });

  test('a 404 is thrown when the session is deleted with no event', async () => {
    const trace = await run([...requiringAction([ASK_A]), [1_000, 'delete', false]], { maxIdleMs: 0 });

    expect(roughly(trace.ended)).toBe(600_500);
    expect(trace.error).toBeInstanceOf(NotFoundError);
  });

  test.each([
    { end: 'terminate', requests: ['stream', 'get', 'list'] },
    { end: 'archive', requests: ['stream', 'get', 'list'] },
    { end: 'delete', requests: ['stream'] },
  ] as const)('after $end, nothing runs and one connection ends iteration', async ({ end, requests }) => {
    const trace = await run([
      ...requiringAction([A, UNOWNED_B, call('c', { permission: 'deny' })]),
      [0, end],
    ]);

    expect(roughly(trace.ended)).toBe(0);
    expect(trace).toMatchObject({ kinds: requests, started: [], yielded: [] });
  });

  test('nothing runs when the session ends between the reads of a connection', async () => {
    const steps: Step[] = [...requiringAction([A]), [4_000, 'lose', 2], [4_000, 'terminate']];

    const trace = await run(steps, { latency: 2_000 });

    expect(trace.started).toEqual([]);
    expect(roughly(trace.ended)).toBe(6_000);
  });

  eachNamed<[Action[], statuses: number[], yieldedAt: string[]]>({
    'the session ends': [[['archive']], [400, 400], ['a@3']],
    'a read is refused': [[['fail', 'stream', 401], ['closeStream']], [200], ['a@3']],
    'an abort': [[['abort']], [200], []],
  })('after %s, the running call is posted and no queued call starts', async (_, stop, statuses, yields) => {
    const trace = await run([...requiringAction([A_FOR_3S, B]), ...timed(1_000, stop)]);

    expect(trace.started).toEqual(['a']);
    expect(trace.textsSent('a')[0]).toBe('ran a');
    expect(trace.statuses('send')).toEqual(statuses);
    expect(trace.yieldedAt).toEqual(yields);
    expect(roughly(trace.exited)).toBe(3_000);
  });

  test('only the running call is yielded once a reconnect finds the session ended', async () => {
    const trace = await run([
      ...requiringAction([CHILD_A_FOR_10S]),
      ...timed(1_000, [['lose', 9], ['emitCalls', UNOWNED_B], ['requireAction']]),
      ...timed(2_000, [['archive', false], ['closeStream']]),
    ]);

    expect(trace.yielded).toEqual(['a']);
  });

  eachNamed<[Action, number]>({
    'finds the session ended': [['archive', false], 1_500 - MIN_LATENCY],
    'is refused': [['fail', 'list', 403], 1_500],
  })('a queued call does not start when a call finishes as a reconnect %s', async (_, stop, ms) => {
    const trace = await run([
      ...requiringAction([call('a', { ms }), B]),
      [1_000, ...stop],
      [1_000, 'closeStream'],
    ]);

    expect(trace.times('send').at(-1), 'the last post and the last read should tie').toBe(
      trace.times('list').at(-1),
    );
    expect(trace.started).toEqual(['a']);
  });
});

// The times include the backoff before the last connection.
describe('the idle stop', () => {
  const endedTurnThen = (type: string): Step[] => [...ENDED_TURN, [30_000, 'emitOtherEvent', type]];

  async function expectIdleStop(_: string, steps: Step[], ended: number) {
    const trace = await run(steps);

    expect(roughly(trace.ended)).toBe(ended);
  }

  describe.each(IN_HISTORY_OR_LIVE)('$where', ({ at }) => {
    test.each<Action>([
      ['endTurn', PRIMARY, 'end_turn'],
      ['endTurn', PRIMARY, 'refusal'],
      ['endTurn', PRIMARY, 'budget_reached'],
      ['endTurn', PRIMARY, 'a_future_reason'],
      ['exhaustRetries'],
    ])('the runner reads the session again and stops maxIdleMs after %s %s %s', async (...end) => {
      const trace = await run([...running(PRIMARY), [at, ...end]], { maxIdleMs: 30_000 });

      expect(trace.kinds).toEqual(['stream', 'get', 'list', 'stream', 'get', 'list']);
      expect(trace.timesRoughly('stream')).toEqual([0, at + 30_500]);
      expect(roughly(trace.ended)).toBe(at + 30_500);
    });
  });

  test('the runner stops when idle on a real clock', async () => {
    const trace = await run(ENDED_TURN, { clock: 'real', maxIdleMs: 1, until: 4_000 });

    expect(trace.ended).toBeDefined();
  });

  test.each([0, -1])('a maxIdleMs of %s keeps the runner attached to an idle session', async (maxIdleMs) => {
    const trace = await run(ENDED_TURN, { maxIdleMs, until: 500_000 });

    expect(trace.ended).toBeUndefined();
    expect(trace.times('stream')).toEqual([0]);
  });

  eachNamed<[Step[], number?]>({
    'no events': [[]],
    "another client's call": [requiringAction([UNOWNED_A])],
    'a new turn that the stream lost': [[...ENDED_TURN, [30_000, 'lose', 2], [30_000, 'startTurn']]],
    'an unknown status event': [endedTurnThen('session.status_of_the_future'), 500_000],
    // The history leaves an unknown status out, so the status of the session shows it.
    'an unknown status event and a reconnect': [
      [...endedTurnThen('session.status_of_the_future'), [30_000, 'setRetrievedStatus', 'of_the_future']],
    ],
    'an unknown retrieved status': [[...ENDED_TURN, [30_000, 'setRetrievedStatus', 'of_the_future']]],
    'an unconfirmed call': [requiringAction([ASK_A])],
    'an unconfirmed call that is listed again': [
      [...requiringAction([ASK_A]), [1_000, 'exhaustRetries'], [5_000, 'requireAction']],
    ],
    'an unconfirmed call when a subagent terminates': [
      [
        ...requiringAction([CHILD_A]),
        ...timed(1_000, [['interrupt', CHILD], ['emitCalls', ASK_B], ['requireAction']]),
        [5_000, 'terminateThread'],
      ],
    ],
  })('the runner stays attached to a session with %s', async (_, steps, until = 2_000_000) => {
    const trace = await run(steps, { until });

    expect(trace.ended).toBeUndefined();
  });

  eachNamed<[Action[]]>({
    running: [[['startTurn']]],
    rescheduled: [[['lose'], ['startTurn'], ['reschedule']]],
  })('there is no countdown while the session is %s', async (_, work) => {
    const trace = await run([...ENDED_TURN, ...timed(30_000, work)], { until: 500_000 });

    expect(trace.times('stream')).toEqual([0]);
  });

  eachNamed<[Step[], number]>({
    'an interrupted call': [[...requiringAction([A_FOR_3S]), [1_000, 'interrupt']], 63_500],
    'queued calls': [
      [...requiringAction([A_FOR_10S, call('b', { ms: 100_000 })]), [1_000, 'exhaustRetries']],
      170_500,
    ],
    'a failing post': [
      [...requiringAction([A]), [0, 'fail', 'send', 503, 7], [500, 'exhaustRetries']],
      151_500,
    ],
  })('the countdown starts after %s', expectIdleStop);

  test('the countdown starts when the page with the idle is read', async () => {
    const aSecondPage = Array.from({ length: 9 }, (): Step => [0, 'emitOtherEvent', 'session.updated']);

    const trace = await run([...ENDED_TURN, ...aSecondPage], { latency: 2_000, pageSize: 8 });

    expect(trace.timesRoughly('stream')).toEqual([0, 66_500]);
  });

  eachNamed<[Step[], number]>({
    'a new turn': [[...ENDED_TURN, [30_000, 'startTurn'], [40_000, 'endTurn']], 100_500],
    'a lost turn is read': [
      [...ENDED_TURN, [30_000, 'lose', 9], [30_000, 'startTurn'], [40_000, 'endTurn']],
      121_500,
    ],
    'a lost idle is read, though a later termination was read before it': [
      [
        ...running(CHILD),
        ...timed(1_000, [['endTurn', CHILD], ['lose'], ['endTurn'], ['terminateThread']]),
        [30_000, 'closeStream'],
      ],
      91_500,
    ],
    'a subagent terminates': [
      [...requiringAction([CHILD_A]), [0, 'interrupt'], [30_000, 'terminateThread']],
      90_500,
    ],
    'a subagent ends its turn': [[...IDLE_WHILE_A_SUBAGENT_RUNS, [90_000, 'endTurn', CHILD]], 150_500],
    'a subagent requires action': [
      [
        ...IDLE_WHILE_A_SUBAGENT_RUNS,
        [20_000, 'emitCalls', UNOWNED_CHILD_A],
        [30_000, 'requireAction', CHILD],
      ],
      90_500,
    ],
    'the session is retrieved as running': [
      [...IDLE_WHILE_A_SUBAGENT_RUNS, [30_000, 'closeStream'], [40_000, 'terminateThread', false]],
      91_500,
    ],
  })('the countdown starts over after %s', expectIdleStop);

  eachNamed<[Step[], number]>({
    'a session.updated event': [endedTurnThen('session.updated'), 60_500],
    'a user.interrupt event': [endedTurnThen('user.interrupt'), 60_500],
    'a workflow event': [endedTurnThen('workflow_run.status_running'), 60_500],
    'an unknown event': [endedTurnThen('a.future_event'), 60_500],
    'a pending message': [[...ENDED_TURN, [30_000, 'sendMessage']], 60_500],
    'a reconnect': [[...ENDED_TURN, [30_000, 'closeStream']], 61_000],
    'an unknown status event that a reconnect leaves out': [
      [...endedTurnThen('session.status_of_the_future'), [40_000, 'closeStream']],
      61_000,
    ],
    'repeated events': [[...ENDED_TURN, [30_000, 'duplicate', 9]], 60_500],
    'reordered events that the history has in order': [
      [
        ...requiringAction([CHILD_A]),
        [1_000, 'reorder'],
        [1_000, 'terminateThread'],
        [2_000, 'endTurn'],
        [30_000, 'closeStream'],
      ],
      63_000,
    ],
    "another client's call": [[...requiringAction([UNOWNED_A]), [1_000, 'exhaustRetries']], 61_500],
    'a call that no idle lists': [[...emitting(CUSTOM_A), [1_000, 'exhaustRetries']], 61_500],

    "a subagent's call that is read with its result": [
      [
        ...IDLE_WHILE_A_SUBAGENT_RUNS,
        [0, 'deliverInOneChunk'],
        ...timed(30_000, [
          ['emitCalls', CHILD_A],
          ['sendResult', 'a'],
          ['processInput', CHILD],
        ]),
        [31_000, 'terminateThread', false],
      ],
      60_500,
    ],
    "a subagent's call for another client": [
      [
        ...IDLE_WHILE_A_SUBAGENT_RUNS,
        [30_000, 'emitCalls', UNOWNED_CHILD_A],
        [31_000, 'terminateThread', false],
      ],
      60_500,
    ],
    'a subagent that runs again': [
      [
        ...requiringAction([CHILD_A]),
        [0, 'exhaustRetries'],
        [10_000, 'processInput', CHILD],
        [11_000, 'terminateThread', false],
      ],
      60_500,
    ],
  })('the countdown goes on through %s', expectIdleStop);

  eachNamed<[Step[], number]>({
    'the last connection fails': [[...ENDED_TURN, [30_000, 'fail', 'stream', 503, 3]], 67_500],
    'an outage spans the end of the countdown': [
      [...ENDED_TURN, ...timed(59_000, [['fail', 'list', 503, 2], ['closeStream']])],
      62_500,
    ],
  })('the stop waits for a connection that succeeds when %s', expectIdleStop);

  test.each([
    { began: 'before', closed: 60_000, retrieved: [2_000, 62_500, 69_500], ended: 73_500 },
    { began: 'after', closed: 64_000, retrieved: [2_000, 66_500], ended: 70_500 },
  ])(
    'only reads that began after the end of the countdown stop the runner (began $began)',
    async ({ closed, retrieved, ended }) => {
      const trace = await run([...ENDED_TURN, [closed, 'closeStream']], { latency: 2_000 });

      expect(trace.timesRoughly('get')).toEqual(retrieved);
      expect(roughly(trace.ended)).toBe(ended);
    },
  );

  test('a call made between the last reads before an idle stop runs', async () => {
    const steps: Step[] = [
      ...IDLE_WHILE_A_SUBAGENT_RUNS,
      [70_000, 'emitCalls', CHILD_A],
      [70_000, 'requireAction', CHILD],
    ];

    const trace = await run(steps, { latency: 2_000 });

    expect(trace.started).toEqual(['a']);
  });

  test('a call that reaches the stream during the last reads does not delay the idle stop', async () => {
    const steps: Step[] = [
      ...ENDED_TURN,
      [0, 'deliverInOneChunk'],
      [72_000, 'startTurn'],
      [72_000, 'emitCalls', A],
    ];

    const trace = await run(steps, { latency: 2_000 });

    expect(trace.timesRoughly('list').at(-1)).toBe(70_500);
    expect(roughly(trace.ended)).toBe(72_500);
    expect(trace.started).toEqual([]);
  });

  test('a short maxIdleMs does not reconnect without backoff while a subagent runs', async () => {
    const trace = await run(IDLE_WHILE_A_SUBAGENT_RUNS, { maxIdleMs: 1, until: 30_000 });

    expect(trace.timesRoughly('stream')).toEqual([0, 500, 1_500, 3_500, 7_500, 15_500, 25_500]);
  });
});

describe('aborting and cleaning up', () => {
  describe.each(IN_HISTORY_OR_LIVE)('$where', ({ at }) => {
    test.each([
      { first: 'ran', calls: [A, B], started: ['a'] },
      { first: 'had nothing to run', calls: [A, UNOWNED_B], started: [] },
    ])('no call starts after a break on a call that $first', async ({ calls, started }) => {
      const steps: Step[] = [[0, 'deliverInOneChunk'], ...requiringAction(calls, at)];

      const trace = await run(steps, { consumer: breakOnTheFirstCall });

      expect(trace.started).toEqual(started);
    });
  });

  test('calls that the consumer has not read yet are not yielded after an abort', async () => {
    const trace = await run([...requiringAction([A, B]), [1_000, 'abort']], { consumerMs: 5_000 });

    expect(trace.yielded).toEqual(['a']);
  });

  const withBackoff = [0, 1_000, 3_000, 7_000, 15_000, 31_000];

  eachNamed<[Step[], number[]]>({
    'a failing post': [FAILING_POST_OF_A, withBackoff],
    'a post that gets no response': [
      [...requiringAction([A]), [0, 'fail', 'send', 'hang', 100]],
      [0, 16_000],
    ],
    'a failing post to a session that has ended': [[...FAILING_POST_OF_A, [500, 'terminate']], withBackoff],
  })('an aborted runner waits 30 seconds for %s, and posts nothing later', async (_, steps, sends) => {
    const trace = await run([...steps, [5_000, 'abort']]);

    expect(trace.exited).toBe(35_000);
    expect(trace.timesRoughly('send')).toEqual(sends);
  });

  test('a break reaches the running tool, whose result is posted', async () => {
    const steps: Step[] = [
      ...requiringAction([call('a', { thread: CHILD, ms: 10_000, abortable: true })]),
      [1_000, 'emitCalls', UNOWNED_B],
    ];

    const trace = await run(steps, { consumer: breakOnTheFirstCall });

    expect(trace.posts).toMatchObject([{ status: 200, events: [{ tool_use_id: 'a', is_error: true }] }]);
    expect(roughly(trace.exited)).toBe(1_000);
  });

  test('an abort does not cut a post short', async () => {
    const trace = await run([...requiringAction([A]), [6_500, 'abort']], { latency: 2_000 });

    expect(trace.statuses('send')).toEqual([200]);
    expect(roughly(trace.exited)).toBe(8_000);
  });

  test.each([
    { during: 'the backoff', at: 2_200 },
    { during: 'a stream request', at: 3_000 },
    { during: 'a get request', at: 5_000 },
    { during: 'a list request', at: 7_000 },
  ])('an abort during $during ends iteration at once', async ({ at }) => {
    const steps: Step[] = [
      [0, 'fail', 'stream', 503],
      [at, 'abort'],
    ];

    const trace = await run(steps, { latency: 2_000 });

    expect(trace.exited).toBe(at);
  });

  test('abort() ends iteration', async () => {
    const abortAfter5s = async (runner: SessionToolRunner) => {
      setTimeout(() => runner.abort(), 5_000);
      await untilDone(runner);
    };

    const trace = await run([], { consumer: abortAfter5s });

    expect(trace.exited).toBe(5_000);
  });

  test('a runner whose signal is already aborted makes no request', async () => {
    const trace = await run([...requiringAction([A]), [0, 'abort']]);

    expect(trace.requests).toEqual([]);
    expect(trace.exited).toBe(0);
  });

  test('the signal of the runner is aborted when iteration ends', async () => {
    const aborted: boolean[] = [];
    const consumer = async (runner: SessionToolRunner) => {
      for await (const _ of runner) aborted.push(runner.signal.aborted);
      aborted.push(runner.signal.aborted);
    };

    await run([...requiringAction([A_FOR_10S]), [1_000, 'terminate']], { consumer });

    expect(aborted).toEqual([false, true]);
  });

  test('the runner stops listening to its signal when iteration ends', async () => {
    const { signal } = new AbortController();

    await run([[0, 'terminate']], {
      runner: (client, sessionId, options) =>
        new SessionToolRunner(sessionId, { ...options, client, signal }),
    });

    expect(getEventListeners(signal, 'abort')).toEqual([]);
  });

  test('an aborted runner stops while the consumer finishes its work', async () => {
    const busy = async (runner: SessionToolRunner) => {
      for await (const _ of runner) await sleep(500_000);
    };
    const steps: Step[] = [
      ...requiringAction([A, call('b', { ms: 3_000 }), call('c')]),
      [1_000, 'abort'],
      [1_000, 'fail', 'send', 503, 100],
    ];

    const trace = await run(steps, { consumer: busy });

    expect(trace.started).toEqual(['a', 'b']);
    expect(trace.timesRoughly('send').at(-1)).toBe(18_000);
  });

  eachNamed<[Action, (runner: SessionToolRunner) => Promise<void>]>({
    'a termination': [['terminate'], untilDone],
    'an abort': [['abort'], untilDone],
    'a break': [['emitCalls', UNOWNED_B], breakOnTheFirstCall],
  })('after %s, tools are closed once, in order, after the running call', async (_, stop, consumer) => {
    const order: string[] = [];
    const slow = async () => {
      await sleep(3_000);
      order.push('ran');
      return 'ok';
    };
    const asyncClose = async () => {
      await sleep(1_000);
      order.push('async close');
    };
    const tools = [tool('bash', slow, asyncClose), tool('unused', slow, () => void order.push('close'))];

    await run([...requiringAction([CHILD_A]), ...timed(1_000, [stop])], { tools, consumer });

    expect(order).toEqual(['ran', 'async close', 'close']);
  });

  test('a tool is closed after another one with its name failed to close', async () => {
    const close = vi.fn();
    const tools = [tool('bash', returning(''), throwing(new Error())), tool('bash', returning(''), close)];

    await run(requiringAction([A]), { tools });

    expect(close).toHaveBeenCalledOnce();
  });

  eachNamed<[Step[]]>({
    attached: [[]],
    stopping: [[[500, 'terminate']]],
  })('a failure of the runner itself while %s is thrown after cleanup', async (_, stop) => {
    const order: string[] = [];
    const after1s = async () => {
      await sleep(1_000);
      order.push('crashing');
      return 'ok';
    };
    const tools = [
      tool('bash', after1s, () => void order.push('closed')),
      tool('lookup', async (_, context) => {
        await sleep(3_000);
        order.push(`ran, aborted: ${context!.signal!.aborted}`);
        return 'ok';
      }),
    ];
    const steps: Step[] = [
      ...requiringAction([call('c', { name: 'lookup', thread: CHILD }), call('d', { thread: CHILD })]),
      [0, 'emitCalls', A],
      [0, 'fail', 'send', 503],
      ...stop,
    ];

    const running = run(steps, { tools, maxConcurrentCalls: 2, clientOptions: WITH_BROKEN_LOGGER });

    await expect(running).rejects.toThrow('could not log: tool result send failed');
    expect(order).toEqual(['crashing', 'ran, aborted: true', 'closed']);
  });

  test.each([
    { when: 'after a break', options: { consumer: breakOnTheFirstCall } },
    { when: 'while the consumer is busy', options: { consumerMs: 20_000 } },
  ])('a failure of the runner itself $when is thrown', async ({ options }) => {
    const steps: Step[] = [
      ...requiringAction([call('a', { thread: CHILD, ms: 3_000 })]),
      [0, 'fail', 'send', 503],
      [1_000, 'emitCalls', UNOWNED_B],
    ];

    const running = run(steps, { clientOptions: WITH_BROKEN_LOGGER, ...options });

    await expect(running).rejects.toThrow('could not log: tool result send failed');
  });
});

describe('logs', () => {
  async function failuresLogged(steps: Step[], options: RunOptions<SessionToolRunner> = {}) {
    const logged: unknown[][] = [];
    const record = (...line: unknown[]) => void logged.push(line);
    const logger = { ...console, warn: record, error: record };
    await run(steps, { ...options, clientOptions: { logger, logLevel: 'warn' } });
    return logged;
  }

  test.each([500, 1_500, 2_500, 5_000, 1_000_000])(
    'nothing is logged as failed for an idle stop or an abort at %s ms',
    async (until) => {
      expect(await failuresLogged(ENDED_TURN, { latency: 1_000, until })).toEqual([]);
    },
  );

  test('a post that is given up after an abort is logged', async () => {
    const logged = await failuresLogged([...FAILING_POST_OF_A, [5_000, 'abort']]);

    expect(logged.map(([message]) => message)).toContain('failed to send tool result');
  });

  test.each<[string, Step[], number]>([
    ['in the history', requiringAction([ASK_A]), 1],
    ['on the stream', emitting(ASK_A), 1],
    ['across a reconnect', [...requiringAction([ASK_A]), [5_000, 'closeStream']], 1],
    ['already allowed', [...requiringAction([ASK_A]), [0, 'confirm', 'a', 'allow']], 0],
    ['already interrupted', [...requiringAction([ASK_A]), [0, 'interrupt']], 0],
  ])('an unconfirmed call is logged once: %s', async (_, steps, times) => {
    const info = vi.fn();

    await run(steps, { until: 20_000, clientOptions: { logger: { ...console, info }, logLevel: 'info' } });

    const held = info.mock.calls.filter(
      ([message]) => message === 'tool call awaiting confirmation; holding',
    );
    expect(held).toMatchObject(Array(times).fill([expect.anything(), { tool: 'bash', tool_use_id: 'a' }]));
  });

  test('every failure names the session', async () => {
    const steps: Step[] = [...requiringAction([A]), [0, 'fail', 'get', 503], [0, 'fail', 'send', 403]];
    const tools = [tool('bash', returning('ok'), throwing(new Error()))];

    const logged = await failuresLogged([...steps, [5_000, 'fail', 'stream', 403], [5_000, 'closeStream']], {
      tools,
    });

    expect(logged).toHaveLength(5);
    for (const [, fields] of logged) expect(fields).toMatchObject({ session_id: 'sesn_1' });
  });
});

describe('building and iterating a runner', () => {
  test('toolRunner() builds a runner with the default options', () => {
    const client = new Anthropic({ apiKey: 'api_key' });
    const tools = [tool('bash', returning(''))];

    const runner = client.beta.sessions.events.toolRunner('sesn_1', { tools });

    expect(runner).toBeInstanceOf(SessionToolRunner);
    expect(runner).toMatchObject({ client, sessionId: 'sesn_1', tools, maxIdleMs: 60_000 });
  });

  test('a second iteration throws', async () => {
    const twice = async (runner: SessionToolRunner) => {
      await untilDone(runner);
      await untilDone(runner);
    };

    const running = run([[0, 'terminate']], { consumer: twice });

    await expect(running).rejects.toThrow('Cannot iterate over a consumed SessionToolRunner');
  });

  test.each([
    { name: 'authorization', value: 'Bearer api_key' },
    { name: 'x-trace-id', value: 'abc' },
    { name: 'x-stainless-helper', value: 'session-tool-runner' },
    { name: 'anthropic-beta', value: 'managed-agents-2026-04-01' },
  ])('every request has the header $name', async ({ name, value }) => {
    const requestOptions = { headers: { 'x-trace-id': 'abc' } };

    const trace = await run(requiringAction([A]), { until: 10_000, requestOptions });

    expect(trace.headers(name)).toEqual([value, value, value, value]);
  });

  test('the signal of the request options is ignored', async () => {
    const requestOptions = { signal: AbortSignal.abort() };

    const trace = await run(requiringAction([A]), { until: 10_000, requestOptions });

    expect(trace.calls).toMatchObject([{ posted: true }]);
  });
});

// tripwires: `tsc` (./scripts/lint) fails when the spec adds a member. Decide in `SessionView.apply`
// what the new member means for tool calls and the idle countdown, and whether `HISTORY_EVENT_TYPES` in
// `SessionToolRunner.ts` asks for it, then list it here.
type EventType = BetaManagedAgentsStreamSessionEvents['type'] | BetaManagedAgentsSessionEventType;
type StopReason = (
  | BetaManagedAgentsSessionStatusIdleEvent
  | BetaManagedAgentsSessionThreadStatusIdleEvent
)['stop_reason']['type'];

const _stopReasons: Record<StopReason, true> = {
  requires_action: true,
  retries_exhausted: true,
  end_turn: true,
  budget_reached: true,
  refusal: true,
};
/** Whether the history read asks for each tool and status event. */
const IN_HISTORY_READ: Record<
  Extract<
    EventType,
    `${string}tool${string}` | `session.status_${string}` | `session.thread_status_${string}`
  >,
  boolean
> = {
  'agent.tool_use': true,
  'agent.custom_tool_use': true,
  'user.tool_confirmation': true,
  'agent.tool_result': true,
  'user.tool_result': true,
  'user.custom_tool_result': true,
  'agent.mcp_tool_use': false,
  'agent.mcp_tool_result': false,
  'session.status_idle': true,
  'session.status_running': true,
  'session.status_rescheduled': true,
  'session.status_terminated': true,
  'session.thread_status_running': true,
  'session.thread_status_idle': true,
  'session.thread_status_rescheduled': true,
  'session.thread_status_terminated': true,
};
// Decide in `SessionView.concurrencyGroupOf` whether the new tool changes files.
const _agentToolsetTools: Record<BetaManagedAgentsAgentToolConfig['name'], true> = {
  bash: true,
  edit: true,
  read: true,
  write: true,
  glob: true,
  grep: true,
  web_fetch: true,
  web_search: true,
};
void [_stopReasons, _agentToolsetTools];

import {
  CHILD,
  Disabled,
  FakeSession,
  GRADER,
  IMAGE,
  MAX_BODY,
  PRIMARY,
  apply,
  call,
  isFatal,
  onVirtualClock,
  requiringAction,
  roughly,
  run,
  running,
  target,
  timed,
  type Action,
  type Event,
  type FakeSessionOptions,
  type Step,
} from './fake-sessions-api';

const URL = 'http://api.test/v1/sessions/sesn_1';
const A = call('a');
const ASK_A = call('a', { permission: 'ask' });
const CHILD_A = call('a', { thread: CHILD });
const IDLE = ['session.thread_status_idle', 'session.usage', 'session.status_idle'];
const RUNNING = ['session.status_running', 'session.thread_status_running'];
const EMIT_X: Step = [0, 'emitOtherEvent', 'x'];
const EMIT_Y: Step = [0, 'emitOtherEvent', 'y'];

function applyAll(session: FakeSession, steps: Step[]): void {
  for (const [, ...action] of steps) apply(session, action as Action);
}

function sessionAfter(steps: Step[], options?: FakeSessionOptions): FakeSession {
  const session = new FakeSession(options);
  applyAll(session, steps);
  return session;
}

/** Every other request needs an open event stream. */
async function streamedSession(options?: FakeSessionOptions) {
  const session = new FakeSession(options);
  const stream = await session.fetch(`${URL}/events/stream`);
  return { session, stream };
}

function types(events: Event[]): string[] {
  return events.map((event) => event['type']);
}

describe('the log', () => {
  test.each<[string, before: Step[], action: Action, appended: string[]]>([
    ['a turn', [], ['startTurn'], [...RUNNING, 'user.message']],
    ['a subagent', running(PRIMARY), ['startTurn', CHILD], ['session.thread_created', RUNNING[1]!]],
    ['a grader', running(PRIMARY), ['startTurn', GRADER], []],
    ['a call', running(PRIMARY), ['emitCalls', A], ['agent.tool_use']],
    [
      'a custom call',
      running(PRIMARY),
      ['emitCalls', call('a', { custom: true })],
      ['agent.custom_tool_use'],
    ],
    ["a subagent's server call", running(CHILD), ['emitCalls', { ...CHILD_A, byServer: true }], []],
    ['the end of a turn', running(PRIMARY), ['endTurn'], IDLE],
    ['a pending result', requiringAction([A]), ['sendResult', 'a'], []],
    [
      'a processed result',
      [...requiringAction([A]), [0, 'sendResult', 'a']],
      ['processInput'],
      ['user.tool_result', ...RUNNING],
    ],
    ['a call without a result', requiringAction([A]), ['continueWithoutResults'], RUNNING],
    ['an interrupt', requiringAction([A]), ['interrupt'], ['agent.tool_result', 'user.interrupt', ...IDLE]],
    [
      "a subagent's interrupt",
      requiringAction([CHILD_A]),
      ['interrupt', CHILD],
      ['session.thread_status_idle'],
    ],
    [
      "a subagent's termination",
      requiringAction([CHILD_A]),
      ['terminateThread'],
      ['session.thread_status_terminated'],
    ],
    ["a subagent's termination with no event", requiringAction([CHILD_A]), ['terminateThread', false], []],
    [
      'a terminated subagent that resumes',
      [...running(CHILD), [0, 'terminateThread']],
      ['resumeTerminatedThread'],
      ['session.thread_status_running'],
    ],
    ['an archive', requiringAction([A]), ['archive'], []],
    [
      'a termination',
      requiringAction([A]),
      ['terminate'],
      ['session.thread_status_terminated', 'session.status_terminated'],
    ],
  ])('gets the events of %s', (_, before, action, appended) => {
    const session = sessionAfter(before);
    const { length } = session.log;

    apply(session, action);

    expect(types(session.log.slice(length))).toEqual(appended);
  });

  test.each<[stopReason: Event, steps: Step[]]>([
    [{ type: 'requires_action', event_ids: ['b', 'a'] }, requiringAction([A, call('b', { custom: true })])],
    [{ type: 'requires_action', event_ids: ['a'] }, requiringAction([A, call('b', { permission: 'deny' })])],
    [{ type: 'requires_action', event_ids: ['a'] }, requiringAction([A, call('b', { byServer: true })])],
    [{ type: 'retries_exhausted' }, [...requiringAction([A]), [0, 'exhaustRetries']]],
    [{ type: 'refusal' }, [...running(PRIMARY), [0, 'endTurn', PRIMARY, 'refusal']]],
    [{ type: 'end_turn' }, [...requiringAction([CHILD_A]), [0, 'endTurn'], [0, 'emitEarlyEndTurn']]],
  ])('ends with a session idle whose stop reason is %j', (stopReason, steps) => {
    expect(sessionAfter(steps).log.pop()!['stop_reason']).toEqual(stopReason);
  });

  test('lists the resolved call of an interrupted subagent before the turn ends', () => {
    const session = sessionAfter(requiringAction([CHILD_A]));

    session.interrupt();

    const [stale, , final] = session.log.slice(-3);
    expect(stale!['stop_reason']).toEqual({ type: 'requires_action', event_ids: ['a'] });
    expect(final!['stop_reason']).toEqual({ type: 'end_turn' });
  });

  test.each([
    { custom: false, customPermissions: false, shown: 'allow' },
    { custom: true, customPermissions: false, shown: undefined },
    { custom: true, customPermissions: true, shown: 'allow' },
  ])('shows the permission of a custom call only with `customPermissions`: %j', (example) => {
    const { custom, customPermissions, shown } = example;
    const session = sessionAfter(running(PRIMARY), { customPermissions });

    session.emitCalls({ ...A, custom });

    expect(session.log.pop()!['evaluated_permission']).toBe(shown);
  });

  test.each([
    { asyncTools: 'enabled', byServer: false, results: [{ tool_use_id: 'a', session_thread_id: CHILD }] },
    { asyncTools: 'enabled', byServer: true, results: [] },
    { asyncTools: undefined, byServer: false, results: [] },
  ])("shows the result that closes a subagent's call only with async tools: %j", (example) => {
    const { asyncTools, byServer, results } = example;
    const session = sessionAfter([...running(CHILD), [0, 'emitCalls', { ...CHILD_A, byServer }]], {
      asyncTools,
    });

    session.interrupt(CHILD);

    expect(session.log.filter((event) => event['type'] === 'agent.tool_result')).toMatchObject(results);
  });

  test("does not show the result of a subagent's allowed call that the server ran", () => {
    const session = sessionAfter(
      [
        ...requiringAction([{ ...CHILD_A, byServer: true, permission: 'ask' }]),
        ...timed(0, [
          ['confirm', 'a', 'allow'],
          ['processInput', CHILD],
          ['writeServerResult', CHILD],
        ]),
      ],
      { asyncTools: 'enabled' },
    );

    expect(types(session.log)).not.toContain('agent.tool_result');
  });

  test.each<[string, before: Step[], action: Action]>([
    ['a subagent with no turn', [], ['startTurn', CHILD]],
    ['a call with no turn', [], ['emitCalls', A]],
    ['requiring action for no call', running(PRIMARY), ['requireAction']],
    ['processing no input', requiringAction([A]), ['processInput']],
    ['ending a turn with an unresolved call', requiringAction([A]), ['endTurn']],
    ['confirming an allowed call', requiringAction([A]), ['confirm', 'a', 'allow']],
    ['the result of an unconfirmed call', requiringAction([ASK_A]), ['sendResult', 'a']],
    ['an action of the primary thread while it is graded', running(GRADER), ['endTurn']],
    ['resuming a running subagent', running(CHILD), ['resumeTerminatedThread']],
    ['archiving a running session', running(PRIMARY), ['archive']],
    ['a turn after an archive', [[0, 'archive']], ['startTurn']],
  ])('%s is disabled', (_, before, action) => {
    const session = sessionAfter(before);

    expect(() => apply(session, action)).toThrow(Disabled);
  });

  test.each<[string, before: Step[], action: Action]>([
    ['a call while another is open', [...running(PRIMARY), [0, 'emitCalls', A]], ['emitCalls', call('b')]],
    ['resuming with only calls of clients', requiringAction([A]), ['resume']],
    [
      'closing a call',
      [...running(PRIMARY), [0, 'emitCalls', A]],
      ['closeCall', 'a', 'user.custom_tool_result'],
    ],
    [
      'processing the result of a call after an unconfirmed call',
      [...requiringAction([ASK_A, call('b')]), [0, 'sendResult', 'b']],
      ['processInput'],
    ],
  ])('%s needs async tools', (_, before, action) => {
    expect(() => apply(sessionAfter(before), action)).toThrow(Disabled);
    expect(() => apply(sessionAfter(before, { asyncTools: 'enabled' }), action)).not.toThrow();
  });

  test.each<[string, before: Step[], action: Action]>([
    [
      'requiring action while the server runs a call',
      [...running(PRIMARY), [0, 'emitCalls', A, call('b', { byServer: true })]],
      ['requireAction'],
    ],
    ['leaving a call without a result', requiringAction([A]), ['continueWithoutResults']],
  ])('%s is disabled with async tools', (_, before, action) => {
    expect(() => apply(sessionAfter(before), action)).not.toThrow();
    expect(() => apply(sessionAfter(before, { asyncTools: 'enabled' }), action)).toThrow(Disabled);
  });

  test.each<Action>([['requireAction'], ['writeServerResult']])(
    '%s is disabled in a self-hosted session that waits on an allowed call',
    (...action) => {
      const steps: Step[] = [...running(PRIMARY), [0, 'emitCalls', call('x', { byServer: true }), A]];

      expect(() => apply(sessionAfter(steps), action)).not.toThrow();
      expect(() => apply(sessionAfter(steps, { selfHosted: true }), action)).toThrow(Disabled);
    },
  );
});

describe('requests', () => {
  test.each<[status: string, steps: Step[]]>([
    ['idle', []],
    ['idle', requiringAction([A])],
    ['running', [...running(CHILD), [0, 'exhaustRetries']]],
    ['rescheduling', [...running(PRIMARY), [0, 'reschedule']]],
    ['terminated', [[0, 'archive', false]]],
    ['of_the_future', [[0, 'setRetrievedStatus', 'of_the_future']]],
  ])('the session is retrieved with the status of its threads: %s', async (status, steps) => {
    const { session } = await streamedSession();
    applyAll(session, steps);

    const response = await session.fetch(URL);

    expect(await response.json()).toMatchObject({ status });
  });

  test.each([
    { page: 0, listsPending: true, listed: RUNNING, nextPage: '2' },
    { page: 2, listsPending: true, listed: ['user.message', 'user.message'], nextPage: null },
    { page: 2, listsPending: false, listed: ['user.message'], nextPage: null },
  ])('the history is paged and can end with the pending input: %j', async (example) => {
    const { session } = await streamedSession({ listsPending: example.listsPending });
    applyAll(session, timed(0, [['startTurn'], ['sendMessage']]));

    const response = await session.fetch(`${URL}/events?page=${example.page}&limit=2`);

    const page = (await response.json()) as Event;
    expect(types(page['data'])).toEqual(example.listed);
    expect(page['next_page']).toBe(example.nextPage);
  });

  test.each<[string, steps: Step[], fields: Event, status: number, kept: boolean]>([
    ['a call that is waited on', requiringAction([A]), {}, 200, true],
    ['a resolved call', [...requiringAction([A]), [0, 'interrupt']], {}, 200, false],
    ['an unconfirmed call', requiringAction([ASK_A]), {}, 400, false],
    ['an unknown ID', requiringAction([A]), { tool_use_id: 'b' }, 400, false],
    ['a call of the other type', requiringAction([call('a', { custom: true })]), {}, 400, false],
    ['a terminated thread', [...requiringAction([CHILD_A]), [0, 'terminateThread']], {}, 400, false],
    ['empty text', requiringAction([A]), { content: [{ type: 'text', text: '' }] }, 400, false],
    ['an image in an error', requiringAction([A]), { content: [IMAGE], is_error: true }, 400, false],
    [
      'too much text',
      requiringAction([A]),
      { content: [{ type: 'text', text: 'x'.repeat(MAX_BODY) }] },
      413,
      false,
    ],
    ['an archived session', [...requiringAction([A]), [0, 'archive', false]], {}, 400, false],
    ['a deleted session', [...requiringAction([A]), [0, 'delete', false]], {}, 404, false],
    ['a fault', [...requiringAction([A]), [0, 'fail', 'send', 503]], {}, 503, false],
    ['a committed fault', [...requiringAction([A]), [0, 'fail', 'send', 503, 1, true]], {}, 503, true],
    ['a fault of another kind', [...requiringAction([A]), [0, 'fail', 'list', 503]], {}, 200, true],
  ])('a result with %s gets its status', async (_, steps, fields, status, kept) => {
    const { session } = await streamedSession();
    applyAll(session, steps);
    const events = [{ type: 'user.tool_result', tool_use_id: 'a', ...fields }];

    const response = await session.fetch(`${URL}/events`, {
      method: 'POST',
      body: JSON.stringify({ events }),
    });

    expect(response.status).toBe(status);
    expect(types(session.pending)).toEqual(kept ? ['user.tool_result'] : []);
  });

  test.each<[string, steps: Step[], received: string[]]>([
    ['in order', [EMIT_X, EMIT_Y], ['x', 'y']],
    ['lost', [[0, 'lose'], EMIT_X, EMIT_Y], ['y']],
    ['duplicated', [EMIT_X, EMIT_Y, [0, 'duplicate']], ['x', 'y', 'y']],
    ['lost and so not duplicated', [[0, 'lose'], EMIT_X, [0, 'duplicate']], []],
    ['reordered', [[0, 'reorder'], EMIT_X, EMIT_Y], ['y', 'x']],
    [
      'reordered after the idle that lists their call',
      timed(0, [['startTurn'], ['reorder'], ['emitCalls', A], ['requireAction']]),
      [...RUNNING, 'user.message', ...IDLE, 'agent.tool_use'],
    ],
    [
      'not reordered after the result of their call',
      timed(0, [
        ['startTurn'],
        ['reorder'],
        ['emitCalls', call('a', { permission: 'deny' })],
        ['writeServerResult'],
      ]),
      [...RUNNING, 'user.message', 'agent.tool_use', 'agent.tool_result'],
    ],
    ['followed by an error frame', [EMIT_X, [0, 'closeStream', 'error']], ['x', 'error']],
    ['of an archive', [[0, 'archive']], ['session.status_terminated']],
    ['of an unpublished archive', [[0, 'archive', false]], []],
    ['of a deletion', [[0, 'delete']], ['session.deleted']],
  ])('the stream delivers events %s', async (_, steps, received) => {
    const { session, stream } = await streamedSession();
    applyAll(session, [...steps, [0, 'closeStream']]);

    const text = await stream.text();

    expect([...text.matchAll(/^event: (.*)$/gm)].map(([, name]) => name)).toEqual(received);
  });

  test.each<[chunks: number, before: Step[]]>([
    [2, []],
    [1, [[0, 'deliverInOneChunk']]],
  ])('two queued events are delivered in %d chunks', async (chunks, before) => {
    const { session, stream } = await streamedSession();
    applyAll(session, [...before, EMIT_X, EMIT_Y]);
    const reader = stream.body!.getReader();

    const { value } = await reader.read();

    expect(new TextDecoder().decode(value).match(/^event: /gm)).toHaveLength(2 / chunks);
    await reader.cancel();
  });

  test.each([400, 404])('%s is fatal', (status) => {
    expect(isFatal(status)).toBe(true);
  });

  test.each([408, 409, 429, 500, 200, 'reset'] as const)('%s is not fatal', (status) => {
    expect(isFatal(status)).toBe(false);
  });

  test.each([
    [{ tool_use_id: 'a' }, 'a'],
    [{ custom_tool_use_id: 'a' }, 'a'],
    [{ type: 'user.message' }, ''],
  ])('the target of %j is "%s"', (event, id) => {
    expect(target(event)).toBe(id);
  });
});

describe('schedules', () => {
  test('steps are applied in order of time until the runner is aborted', async () => {
    const steps: Step[] = [
      [2_000, 'endTurn'],
      [1_000, 'startTurn'],
      [9_000, 'startTurn'],
    ];

    const trace = await run(steps, { until: 5_000 });

    expect(trace.steps).toEqual([
      [1_000, 'startTurn'],
      [2_000, 'endTurn'],
      [5_000, 'abort'],
    ]);
    expect([trace.aborted, trace.ended]).toEqual([5_000, undefined]);
  });

  test('steps after a wait are applied once its condition holds', async () => {
    const wait: Action = ['waitUntil', (trace) => trace.posts.length > 0];

    const trace = await run([
      ...requiringAction([call('a', { ms: 3_000 })]),
      ...timed(1_000, [wait, ['terminate']]),
    ]);

    expect(trace.statuses('send')).toEqual([200]);
  });

  test('the first candidate that the API can take is applied', async () => {
    const candidates = (): Action[] => [['endTurn'], ['startTurn'], ['sendMessage']];

    const trace = await run([[1_000, candidates]], { until: 5_000, skipDisabled: true });

    expect(trace.steps).toEqual([
      [1_000, 'startTurn'],
      [5_000, 'abort'],
    ]);
  });

  test('a disabled step fails the run unless it may be skipped', async () => {
    await expect(run([[0, 'endTurn']])).rejects.toThrow(Disabled);
  });

  test.each([
    [1_004, 1_000],
    [1_504, 1_500],
    [undefined, undefined],
  ])('%s is roughly %s', (ms, rounded) => {
    expect(roughly(ms)).toBe(rounded);
  });

  test('a run fails if the runner leaves an event stream open', async () => {
    const leaveOpen = run([], {
      runner: (client, sessionId) => client.beta.sessions.events.stream(sessionId),
      consumer: (stream) => stream,
    });

    await expect(leaveOpen).rejects.toThrow('left an event stream open');
  });
});

describe('the virtual clock', () => {
  test('fails a run that leaves a timer', async () => {
    await expect(onVirtualClock(async () => setTimeout(() => {}, 1_000))).rejects.toThrow('left a timer');
  });

  test('fails a run that waits for nothing', async () => {
    await expect(onVirtualClock(() => new Promise(() => {}))).rejects.toThrow('no timer will cause');
  });
});

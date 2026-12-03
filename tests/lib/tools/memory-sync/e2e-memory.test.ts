import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import Anthropic, { type Middleware } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import { EnvironmentWorker } from '@anthropic-ai/sdk/lib/environments';
import { SessionMemoryError, type AgentToolContext } from '@anthropic-ai/sdk/tools/agent-toolset/node';
import { secretOf, type Action, type Fault } from '../../environments/fake-work-api';
import {
  DISPATCHED,
  ENDED_TURN,
  IDS,
  capturing,
  failing,
  requeuedAndClaimed,
  requiringAction,
  run,
  type RunOptions,
  type Step,
} from '../../environments/schedules';
import { CHILD, call, roughly, tool } from '../fake-sessions-api';
import { created, deleted, updated } from './fake-anthropic';

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-memory-')));
const notes = path.join(tmp, 'notes');
beforeEach(() => {
  fs.mkdirSync(tmp, { recursive: true });
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

const A = call('a');
const SLOW = call('slow', { ms: 60_000, abortable: true });
const TURN: Step = [0, 'startTurn'];
const ATTACHED: Step = [0, 'attachMemory', { 'note.md': 'v1' }, notes];
const NO_TOKEN: Step = [0, 'setSecret', null];
const NEW_FILE = written(5_000, 'new.md', 'new');
const LAST_EDIT = written(5_000, 'note.md', 'last');
const NOTE_REMOVED = removed(5_000, 'note.md');
const UPLOAD_HANGS: Step = [5_000, 'fail', 'a', 'memory_write', 'hang'];
const HANDLING = { handleItem: { ...IDS, workSecret: secretOf('token_0') } };

function written(at: number, name: string, text: string): Step {
  return [at, 'writeFile', path.join(notes, name), text];
}

function removed(at: number, name: string): Step {
  return [at, 'removeFile', path.join(notes, name)];
}

function turnWithCall(id: string, at: number): Step[] {
  return [...requiringAction([call(id)], at), [at + 1_000, 'processInput'], [at + 1_000, 'endTurn']];
}

test.each([
  { access: 'read_write', readOnly: false },
  { access: 'read_only', readOnly: true },
])('the file tools are given a $access memory folder', async ({ access, readOnly }) => {
  const contexts: AgentToolContext[] = [];

  await run([[0, 'attachMemory', {}, notes, access]], { until: 5_000, tools: capturing(contexts) });

  expect(contexts).toMatchObject([{ allowedRoots: [notes], readOnlyRoots: readOnly ? [notes] : [] }]);
});

test('the file tools are given no other folders when sync is disabled', async () => {
  const contexts: AgentToolContext[] = [];

  await run([ATTACHED], { until: 5_000, tools: capturing(contexts), memorySyncIntervalMs: null });

  expect(contexts[0]).not.toHaveProperty('allowedRoots');
});

test('a memory store without a mount path is downloaded to the workdir', async () => {
  const contexts: AgentToolContext[] = [];

  await run([[0, 'attachMemory', {}, null]], { until: 5_000, tools: capturing(contexts), workdir: tmp });

  expect(contexts).toMatchObject([{ allowedRoots: [path.join(tmp, 'memory', 'memstore_notes')] }]);
});

test('the session is read once for skills and memory', async () => {
  const trace = await run([ATTACHED, [0, 'attachSkills', 'one']], { until: 5_000 });

  const helpers = trace.of('get').map(({ headers }) => headers.get('x-stainless-helper'));
  expect(helpers.filter((helper) => helper === 'environments-worker')).toHaveLength(1);
});

test.each([
  { memorySyncIntervalMs: 10_000, uploads: [20_000, 40_000, 60_000, 100_000] },
  { memorySyncIntervalMs: 30_000, uploads: [40_000, 100_000] },
  { memorySyncIntervalMs: 300_000, uploads: [100_000] },
])(
  'memory is synced after a call once $memorySyncIntervalMs ms have passed',
  async ({ memorySyncIntervalMs, uploads }) => {
    const edits = [1, 2, 3].flatMap((n): Step[] => [
      written(20_000 * n, 'note.md', 'edit'.repeat(n)),
      [20_000 * n, 'emitCalls', call(`call_${n}`)],
      [20_000 * n + 1_000, 'processInput'],
    ]);

    const trace = await run([ATTACHED, TURN, ...edits, written(70_000, 'note.md', 'last')], {
      memorySyncIntervalMs,
      until: 100_000,
    });

    expect(trace.timesRoughly('memory_write')).toEqual(uploads);
    expect(trace.api.memory.files).toEqual({ 'note.md': 'last' });
  },
);

test.each<[string, Step[]]>([
  ['ends its turn', [TURN, [8_000, 'endTurn']]],
  ['waits for a confirmation', requiringAction([call('a', { permission: 'ask' })], 8_000)],
  ['waits for another client', requiringAction([call('a', { name: 'unowned', custom: true })], 8_000)],
  ['ended its turn while the stream was closed', [TURN, [7_750, 'closeStream'], [7_800, 'endTurn']]],
])('writes are uploaded and deletions are not sent when the session %s', async (_, idle) => {
  const trace = await run([ATTACHED, NOTE_REMOVED, NEW_FILE, ...idle], { until: 20_000 });

  expect(trace.timesRoughly('memory_write')).toEqual([8_000]);
  expect(trace.api.memory.received).toEqual([created('new.md', 'new')]);
});

test.each<[string, Step[]]>([
  ['goes idle', []],
  ['is read again', [[9_000, 'closeStream']]],
])('writes are not uploaded when the session %s while a call runs', async (_, steps) => {
  const running = requiringAction([call('a', { ms: 9_000 })], 8_000);

  const trace = await run([ATTACHED, NEW_FILE, ...running, ...steps], { until: 20_000 });

  expect(trace.timesRoughly('memory_write')).toEqual([17_000]);
});

test('writes are not uploaded when the stream reconnects during a turn', async () => {
  const trace = await run([ATTACHED, TURN, NEW_FILE, [6_000, 'closeStream']], { until: 20_000 });

  expect(trace.timesRoughly('memory_write')).toEqual([20_000]);
});

test('uploads at idle are cut off after 30 seconds, and at most one waits', async () => {
  const turns = [8_000, 9_000, 10_000].flatMap((at): Step[] => [
    [at - 500, 'startTurn'],
    [at, 'endTurn'],
  ]);
  const steps = [ATTACHED, NEW_FILE, ...failing('memory_write', 'hang', { times: 9 }), ...turns];

  const trace = await run(steps, { until: 100_000, maxIdleMs: 0 });

  expect(trace.timesRoughly('memory_write')).toEqual([8_000, 38_000, 100_000]);
});

test('an upload at idle delays no call, runs beside no sync, and is waited for', async () => {
  const steps: Step[] = [NEW_FILE, UPLOAD_HANGS, TURN, [8_000, 'endTurn']];

  const trace = await run([ATTACHED, ...steps, ...requiringAction([A], 20_000)], { until: 25_000 });

  expect(trace.timesRoughly('send')).toEqual([20_000]);
  expect(trace.timesRoughly('memory_write')).toEqual([8_000, 38_000]);
});

test('a sync whose listing is an HTML page leaves the files alone', async () => {
  const steps = [...failing('memory_read', 'html', { at: 5_000 }), ...turnWithCall('a', 20_000)];

  const trace = await run([ATTACHED, ...steps, [30_000, 'terminate']]);

  expect(trace.statuses('memory_read')).toEqual([200, 'html', 200]);
  expect(trace.logged).toContain('memory sync failed');
});

test('a sync whose download is an HTML page leaves the file alone', async () => {
  const contents: string[] = [];
  const steps: Step[] = [
    [5_000, 'attachMemory', { 'note.md': 'v2' }, notes],
    ...failing('memory_read', 'html', { at: 5_000, after: 1 }),
    ...turnWithCall('a', 20_000),
    [25_000, () => (contents.push(fs.readFileSync(path.join(notes, 'note.md'), 'utf-8')), [['terminate']])],
  ];

  await run([ATTACHED, ...steps]);

  expect(contents).toEqual(['v1']);
});

test('a change of the system time does not end the wait before a deletion', async () => {
  const steps: Step[] = [
    NOTE_REMOVED,
    ...turnWithCall('first', 20_000),
    [30_000, 'changeSystemTime', 3_600_000],
    ...turnWithCall('second', 40_000),
  ];

  const trace = await run([ATTACHED, ...steps], { until: 45_000 });

  expect(trace.api.memory.received).toEqual([]);
});

test.each<[string, Step[], RunOptions, unknown]>([
  ['uploads the last edit once', [LAST_EDIT], {}, updated('note.md', 'last', 'v1')],
  ['sends the last deletion', [removed(45_000, 'note.md')], {}, deleted('note.md', 'v1')],
  [
    'is not interrupted once it has begun',
    [removed(45_000, 'note.md'), ...failing('memory_read', 503, { at: 45_000 })],
    { until: 50_500 },
    deleted('note.md', 'v1'),
  ],
  [
    'can skip deletions',
    [NOTE_REMOVED, NEW_FILE],
    { memorySyncDeletions: 'disabled' },
    created('new.md', 'new'),
  ],
])('the final sync %s', async (_, steps, options, received) => {
  const trace = await run([ATTACHED, ...ENDED_TURN, ...steps], { maxIdleMs: 50_000, ...options });

  expect(trace.api.memory.received).toEqual([received]);
  expect(trace.logged).not.toContain('cut off');
});

test.each<[string, Step[]]>([
  ['the worker is cancelled', [[20_000, 'cancel', 'a']]],
  ['the item is stopping', [[20_000, 'stopFromOutside']]],
  ['the lease is lost', requeuedAndClaimed(20_000)],
  ['the runner is refused', [...failing('get', 403, { at: 20_000 }), [20_000, 'closeStream']]],
  ['the session ends during a call', [...requiringAction([SLOW]), [8_000, 'terminate']]],
  ['the last call was interrupted', [...requiringAction([SLOW]), [8_000, 'interrupt']]],
  [
    'a call ran after the interrupted one',
    [...requiringAction([SLOW]), [8_000, 'interrupt'], ...turnWithCall('a', 9_000), [11_000, 'terminate']],
  ],
  [
    'the last call of another thread was interrupted',
    [
      ...requiringAction([{ ...SLOW, thread: CHILD }]),
      [8_000, 'interrupt', CHILD],
      [9_000, 'emitCalls', A],
      [10_000, 'terminate'],
    ],
  ],
])('writes are uploaded and deletions are not sent when %s', async (_, ending) => {
  const trace = await run([ATTACHED, NOTE_REMOVED, NEW_FILE, ...ending], { until: 100_000 });

  expect(trace.api.memory.received).toEqual([created('new.md', 'new')]);
  expect(fs.existsSync(notes)).toBe(false);
});

test.each<[string, Step[], unknown]>([
  ['a deletion', [removed(9_000, 'note.md')], deleted('note.md', 'v1')],
  [
    'a file that is put back',
    [NOTE_REMOVED, written(9_000, 'note.md', 'v2')],
    updated('note.md', 'v2', 'v1'),
  ],
])('%s after a call was interrupted is sent', async (_, changes, received) => {
  const steps: Step[] = [...requiringAction([{ ...SLOW, thread: CHILD }]), [8_000, 'interrupt', CHILD]];

  const trace = await run([ATTACHED, ...steps, ...changes, [11_000, 'terminate']], { until: 20_000 });

  expect(trace.api.memory.received).toEqual([received]);
});

test('a file that an interrupted call removed is downloaded again', async () => {
  const steps: Step[] = [...requiringAction([SLOW]), [8_000, 'interrupt'], ...turnWithCall('a', 20_000)];
  const later = [removed(30_000, 'note.md'), ...turnWithCall('b', 40_000)];

  const trace = await run([ATTACHED, NOTE_REMOVED, ...steps, ...later, [42_000, 'terminate']]);

  expect(trace.api.memory.received).toEqual([deleted('note.md', 'v1')]);
});

test('a file that a call interrupted during a sync removed is downloaded again', async () => {
  const slowReads: Middleware = async (request, next) => {
    if (request.url.includes('memor') && request.method === 'GET') await sleep(2_000);
    return next(request);
  };
  const steps: Step[] = [
    ...requiringAction([A, SLOW], 20_000),
    removed(20_500, 'note.md'),
    [21_000, 'interrupt'],
    [30_000, 'terminate'],
  ];

  const trace = await run([ATTACHED, ...steps], { clientOptions: { middleware: [slowReads] } });

  expect(trace.api.memory.received).toEqual([]);
  expect(trace.timesRoughly('memory_read')).toEqual([2_000, 22_000, 32_000, 34_000]);
});

test('a deletion is sent after an upload at idle of a file that was put back', async () => {
  const steps: Step[] = [
    NOTE_REMOVED,
    ...requiringAction([SLOW]),
    [8_000, 'interrupt'],
    written(9_000, 'note.md', 'v2'),
    ...turnWithCall('a', 9_000),
    removed(11_000, 'note.md'),
    [12_000, 'terminate'],
  ];

  const trace = await run([ATTACHED, ...steps], { until: 20_000 });

  expect(trace.api.memory.received).toEqual([updated('note.md', 'v2', 'v1'), deleted('note.md', 'v2')]);
});

test.each<Step>([
  [8_000, 'terminate'],
  [8_000, 'cancel', 'a'],
])('at %s, %s waits for a call that ignores its signal, and its write is saved', async (...ending) => {
  const steps = [...requiringAction([call('a', { ms: 70_000 })]), written(69_000, 'new.md', 'new')];

  const trace = await run([ATTACHED, ...steps, ending], { until: 100_000 });

  expect(trace.api.memory.received).toEqual([created('new.md', 'new')]);
});

test('a deletion that is due is not sent after a call that finishes once the lease is lost', async () => {
  const steps = [
    ATTACHED,
    NOTE_REMOVED,
    ...turnWithCall('first', 20_000),
    ...requiringAction([call('slow', { ms: 38_000 })], 25_000),
    ...requeuedAndClaimed(31_000),
  ];

  const trace = await run(steps, { until: 90_000 });

  expect(trace.timesRoughly('send')).toEqual([20_000]);
  expect(trace.api.memory.received).toEqual([]);
});

test('a removed folder is not rebuilt after a call that finishes once the lease is lost', async () => {
  const steps: Step[] = [
    ...requiringAction([call('slow', { ms: 33_000 })]),
    ...requeuedAndClaimed(5_000),
    removed(31_000, '.'),
  ];

  const trace = await run([ATTACHED, ...steps], { until: 50_000 });

  expect(trace.timesRoughly('send')).toEqual([]);
  expect(trace.logged).not.toContain('re-downloading');
});

describe.each<[string, Step[], number]>([
  ['the worker is cancelled', [[50_000, 'cancel', 'a']], 50_000],
  ['the lease is lost', requeuedAndClaimed(50_000), 60_000],
  ['the session ends', [[50_000, 'terminate']], 50_000],
])('when %s', (_, ending, endedAt) => {
  test.each<[string, string, number, Step[], number?]>([
    ['list', 'memory_read', 0, []],
    ['rebuild', 'memory_read', 0, [removed(44_000, '.')]],
    ['delete', 'memory_write', 0, []],
    ['create', 'memory_write', 0, [written(44_000, 'a.md', '')], 75_000],
    ['update', 'memory_write', 0, [written(44_000, 'note.md', '')], 75_000],
    ['download', 'memory_read', 1, [[44_000, 'attachMemory', { 'new.md': 'new' }, notes]]],
  ])('a sync whose %s request gets no response is interrupted', async (_, kind, after, edits, cutOffAt) => {
    const steps: Step[] = [
      DISPATCHED,
      ATTACHED,
      removed(1_000, 'note.md'),
      ...turnWithCall('first', 10_000),
      ...edits,
      ...failing(kind, 'hang', { at: 44_000, after }),
      ...requiringAction([call('last')], 45_000),
      ...ending,
    ];

    const trace = await run(steps, { ...HANDLING, memorySyncIntervalMs: 5_000 });

    expect(trace.statuses(kind)).toContain('hang');
    expect(roughly(trace.exited['a'])).toBe(cutOffAt ?? endedAt);
    expect(trace.logged).not.toContain('memory sync failed');
  });
});

test('an interrupted sync does not go on with the other files', async () => {
  const steps: Step[] = [ATTACHED, NEW_FILE, LAST_EDIT, UPLOAD_HANGS, TURN, [20_000, 'emitCalls', A]];

  const trace = await run(steps, { until: 25_000 });

  expect(trace.logs.filter((log) => log.includes('failed to upload'))).toHaveLength(1);
  expect(trace.api.memory.files).toEqual({ 'new.md': 'new', 'note.md': 'last' });
});

test.each<Action>([['cancel', 'a'], ['terminate']])(
  'an edit of a file that a sync uploaded before %s interrupted it is saved',
  async (...ending) => {
    const steps: Step[] = [
      written(5_000, 'a.md', 'first'),
      written(5_000, 'b.md', 'b'),
      written(5_000, 'c.md', 'c'),
      ...failing('memory_write', 'hang', { after: 1 }),
      TURN,
      [20_000, 'emitCalls', A],
      written(22_000, 'a.md', 'second'),
      [25_000, ...ending],
    ];

    const trace = await run([ATTACHED, ...steps], { until: 30_000 });

    expect(trace.api.memory.files).toMatchObject({ 'a.md': 'second' });
  },
);

test('the final sync waits until an interrupted sync has returned', async () => {
  const slowToFail: Middleware = (request, next) =>
    next(request).catch(async (e) => {
      if (request.url.includes('memor')) await sleep(1_000);
      throw e;
    });
  const steps: Step[] = [NEW_FILE, UPLOAD_HANGS, TURN, [20_000, 'emitCalls', A], [25_000, 'terminate']];

  const trace = await run([ATTACHED, ...steps], { clientOptions: { middleware: [slowToFail] } });

  expect(trace.timesRoughly('memory_write')).toEqual([20_000, 51_000]);
});

describe.each<Action>([['cancel', 'a'], ['terminate']])('after %s', (...ending) => {
  const savedLate: Middleware = async (request, next) => {
    if (!request.url.includes('memor') || request.method === 'GET') return next(request);
    const saved = sleep(300).then(() => next({ ...request, signal: new AbortController().signal }));
    await sleep(300, request.signal!);
    request.signal!.throwIfAborted();
    return saved;
  };

  test.each<[string, Step]>([
    ['a sync', [20_000, 'emitCalls', A]],
    ['an upload at idle', [20_000, 'endTurn']],
  ])('the write in flight of %s finishes, and a later edit is saved', async (_, saving) => {
    const edits = [written(5_000, 'note.md', 'first'), written(20_100, 'note.md', 'second')];

    const trace = await run([ATTACHED, TURN, saving, ...edits, [20_150, ...ending]], {
      clientOptions: { middleware: [savedLate] },
      until: 30_000,
    });

    expect(trace.api.memory.files).toEqual({ 'note.md': 'second' });
  });
});

test.each<[Fault, number, string[]]>([
  [403, 50_250, []],
  ['hang', 80_250, ['final memory sync cut off after 30000ms']],
])('the last edit is uploaded after a final sync that got %s', async (fault, uploadedAt, cutOff) => {
  const steps = [LAST_EDIT, ...failing('memory_read', fault, { at: 5_000 })];

  const trace = await run([ATTACHED, ...ENDED_TURN, ...steps], { maxIdleMs: 50_000 });

  expect(trace.timesRoughly('memory_write')).toEqual([uploadedAt]);
  expect(trace.logs.filter((log) => log.includes('cut off')).map((log) => log.split(';')[0])).toEqual(cutOff);
});

test('the flush is cut off and logs what it did not upload', async () => {
  const trace = await run([ATTACHED, NEW_FILE, LAST_EDIT, UPLOAD_HANGS], { until: 20_000 });

  expect(trace.timesRoughly('stop')).toEqual([50_000]);
  expect(trace.api.memory.received).toHaveLength(1);
  expect(trace.logged).toContain('1 of 2 changed files had not finished uploading');
  expect(trace.logged).toContain('memory flush cut off after 30000ms');
  expect(fs.existsSync(notes)).toBe(false);
});

test('the lease is kept until the memory is saved', async () => {
  const trace = await run([ATTACHED, ...ENDED_TURN, LAST_EDIT, UPLOAD_HANGS, UPLOAD_HANGS], {
    maxIdleMs: 50_000,
  });

  expect(trace.timesRoughly('heartbeat')).toEqual([0, 30_000, 60_000, 90_000]);
  expect(trace.timesRoughly('stop')).toEqual([110_250]);
});

test('memory is saved after the tools are closed', async () => {
  const close = async () => fs.writeFileSync(path.join(notes, 'note.md'), 'from a process that still ran');
  const tools = [tool('bash', async () => '', close)];

  const trace = await run([ATTACHED, ...ENDED_TURN], { maxIdleMs: 50_000, tools });

  expect(trace.api.memory.files).toEqual({ 'note.md': 'from a process that still ran' });
});

test.each<[string, Step]>([
  ['the worker is cancelled', [20_000, 'cancel', 'a']],
  ['the item is stopping', [20_000, 'stopFromOutside']],
])('the download is interrupted without an error and its folder is removed when %s', async (_, ending) => {
  const trace = await run([DISPATCHED, ATTACHED, ...failing('memory_read', 'hang'), ending], HANDLING);

  expect(trace.exited['a']).toBeLessThan(31_000);
  expect(trace.errors).toEqual({});
  expect(fs.existsSync(notes)).toBe(false);
});

test('the item fails when it has memory and no token', async () => {
  const trace = await run([ATTACHED, ...requiringAction([A]), DISPATCHED], { handleItem: IDS });

  expect(trace.errors['a']).toBeInstanceOf(SessionMemoryError);
  expect(String(trace.errors['a'])).toContain('carried no sessions token');
  expect(trace.kinds).toEqual(['heartbeat', 'get', 'stop']);
});

test('the item fails before skills are downloaded when its memory cannot be', async () => {
  const steps: Step[] = [DISPATCHED, [0, 'attachSkills', 'one'], [0, 'fail', 'a', 'memory_read', 403]];

  const trace = await run([ATTACHED, ...steps], HANDLING);

  expect(trace.errors['a']).toBeInstanceOf(SessionMemoryError);
  expect(trace.kinds).toEqual(['heartbeat', 'get', 'memory_read', 'stop']);
  expect(fs.existsSync(notes)).toBe(false);
});

test('the item fails and does not change the folder when one is already there', async () => {
  fs.mkdirSync(notes);
  fs.writeFileSync(path.join(notes, 'left-behind.md'), 'from a dead run');

  const trace = await run([ATTACHED, ...requiringAction([A])], { until: 20_000 });

  expect(trace.logged).toContain('already exists');
  expect([trace.started, trace.api.memory.received]).toEqual([[], []]);
  expect(fs.readdirSync(notes)).toEqual(['left-behind.md']);
});

test.each<[string, Step[], RunOptions]>([
  ['sync is disabled', [ATTACHED], { memorySyncIntervalMs: null }],
  ['sync is disabled and it has no token', [ATTACHED, NO_TOKEN], { memorySyncIntervalMs: null }],
  ['it has no memory and no token', [NO_TOKEN], {}],
])('the item is served without memory when %s', async (_, steps, options) => {
  const trace = await run([...steps, ...requiringAction([A])], { until: 20_000, ...options });

  expect(trace.started).toEqual([['a', 'a']]);
  expect(trace.of('memory_read', 'memory_write')).toEqual([]);
  expect(trace.logs).toEqual([]);
});

test.each([4_999, 0, -1, NaN])('a sync interval of %s ms is rejected', (memorySyncIntervalMs) => {
  const client = new Anthropic({ apiKey: 'key' });

  expect(() => new EnvironmentWorker({ client, memorySyncIntervalMs })).toThrow('memorySyncIntervalMs');
});

test.each([5_000, null])('a sync interval of %s ms is accepted', (memorySyncIntervalMs) => {
  const client = new Anthropic({ apiKey: 'key' });

  expect(new EnvironmentWorker({ client, memorySyncIntervalMs })).toMatchObject({ memorySyncIntervalMs });
});

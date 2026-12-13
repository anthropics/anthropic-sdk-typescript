import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import Anthropic, { type Middleware } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import { EnvironmentWorker } from '@anthropic-ai/sdk/lib/environments';
import { FileStore } from '@anthropic-ai/sdk/internal/file-store';
import {
  MARKER_PATH,
  SessionMemoryError,
  betaAgentToolset20260401,
  betaWriteTool,
  type AgentToolContext,
} from '@anthropic-ai/sdk/tools/agent-toolset/node';
import { secretOf, type Action, type Fault, type Trace } from '../../environments/fake-work-api';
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
} from '../../environments/schedules';
import { CHILD, call, roughly, tool } from '../fake-sessions-api';
import { denyLookup, makeDiskLenient } from './clock';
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
const NOT_SAVED = 'not saved to memory, so the change was not made';
const NOT_CONFIRMED = 'the memory store did not confirm the change, so read the file again before you retry';
const NO_ANSWER = `${NOT_CONFIRMED}: no answer within 30 seconds`;
const LOSES_RESPONSE: Step = [0, 'fail', 'a', 'memory_write', 'reset', 1, true];
const SAVED_WITHOUT_RESPONSE = failing('memory_write', 'reset', { applied: true });
const REMOVED_REMOTELY: Step = [1_000, (api) => (api.memory.delete('note.md'), [])];
const ACCEPTING_8_BYTES: Step = [0, (api) => ((api.memory.maxContentBytes = 8), [])];
const TOOLSET = { tools: betaAgentToolset20260401 };
const NOT_YET = 'not uploaded yet, and the upload will be tried again';
const CHANGED_BY_ANOTHER_SESSION =
  'another session changed this memory, so the next sync replaces this file with that version. ' +
  'Then read the file and make your change again';
/** The shell of the real tool would keep the virtual clock from moving. The result is the note, or `no note`. */
const WITH_BASH = {
  tools: (ctx: AgentToolContext) => [
    betaWriteTool(ctx),
    tool('bash', async ({ command }: { command: string }, context) => {
      execSync(command, { cwd: notes, shell: 'bash' });
      return (await ctx._saveMemoryFiles?.(context?.signal)) ?? 'no note';
    }),
  ],
};
const HANDLING = { handleItem: { ...IDS, workSecret: secretOf('token_0') } };

function written(at: number, name: string, text: string): Step {
  return [at, 'writeFile', path.join(notes, name), text];
}

function removed(at: number, name: string): Step {
  return [at, 'removeFile', path.join(notes, name)];
}

/** Another path of `folder`, through a link. */
function linkTo(folder: string): string {
  fs.symlinkSync('.', path.join(path.dirname(folder), 'link'));
  return path.join(path.dirname(folder), 'link', path.basename(folder));
}

function turnWithCall(id: string, at: number): Step[] {
  return [...requiringAction([call(id)], at), [at + 1_000, 'processInput'], [at + 1_000, 'endTurn']];
}

function writing(file: string, content: string, id = 'a') {
  return call(id, { name: 'write', extra: { input: { file_path: path.resolve(notes, file), content } } });
}

function editing(file: string, old_string: string, new_string: string) {
  const input = { file_path: path.join(notes, file), old_string, new_string };
  return call('a', { name: 'edit', extra: { input } });
}

function reading(file: string) {
  return call('read', { name: 'read', extra: { input: { file_path: path.join(notes, file) } } });
}

function running(command: string, id = 'a') {
  return call(id, { extra: { input: { command } } });
}

function noteAbout(...lines: string[]): string {
  return (
    '[These memory files are not saved, so each one is the only copy of its current content, including anything ' +
    'you merged into it from files you deleted. That content is lost if the session ends first. Each line says why. ' +
    'Fix what you can, for example by splitting a file that is too large. ' +
    'A file is listed again only if it or its reason changes.\n' +
    lines.join('\n') +
    ']'
  );
}

function changedRemotely(at: number, name: string): Step {
  return [at, (api) => (api.memory.write(name, 'theirs'), [])];
}

function textsSent(trace: Trace): string[][] {
  return trace
    .of('send')
    .map(({ sent }) => sent.events[0].content.map((block: { text: string }) => block.text));
}

function errorsSent(trace: Trace): boolean[] {
  return trace.of('send').map(({ sent }) => sent.events[0].is_error);
}

function kindsBetween(trace: Trace, from: number, to: number): string[] {
  return trace
    .of('memory_read', 'memory_write', 'send')
    .filter(({ at }) => from < at && at < to)
    .map(({ kind }) => kind);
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

test.each(['note.md', 'new.md'])(
  'a write of %s is saved before its result, with no listing',
  async (name) => {
    const trace = await run([ATTACHED, ...requiringAction([writing(name, 'v2')], 2_000)], {
      until: 5_000,
      ...TOOLSET,
    });

    expect(kindsBetween(trace, 1_000, 5_000)).toEqual(['memory_write', 'send']);
    expect(trace.api.memory.files[name]).toBe('v2');
    expect(textsSent(trace)).toEqual([[`wrote 2 bytes to ${path.join(notes, name)}`]]);
  },
);

test.each(['note.md', 'new.md'])(
  'a change that bash made to %s is saved before the result, with no listing',
  async (name) => {
    const calls = requiringAction([running(`printf v2 >${name}`)], 2_000);

    const trace = await run([ATTACHED, ...calls], { until: 5_000, ...WITH_BASH });

    expect(kindsBetween(trace, 1_000, 5_000)).toEqual(['memory_write', 'send']);
    expect(trace.api.memory.files[name]).toBe('v2');
    expect(textsSent(trace)).toEqual([['no note']]);
  },
);

test('bash results name a refused file once for each content', async () => {
  const commands = ['printf 123456789 >note.md', 'true', 'printf 0 >>note.md', 'printf 12345678 >note.md'];
  const calls = requiringAction(
    commands.map((command, n) => running(command, String(n))),
    2_000,
  );

  const trace = await run([ATTACHED, ACCEPTING_8_BYTES, ...calls], { until: 5_000, ...WITH_BASH });

  const note = noteAbout(`${notes}/note.md: refused`);
  expect(textsSent(trace)).toEqual([[note], ['no note'], [note], ['no note']]);
  expect(trace.of('memory_write')).toHaveLength(3);
});

test('a bash result names a file again when a sync finds the reason', async () => {
  const steps: Step[] = [
    ...failing('memory_write', 503, { times: 2 }),
    ...requiringAction([running('printf 123456789 >note.md')], 20_000),
    [22_000, 'processInput'],
    [22_000, 'emitCalls', running('true', 'b')],
    [22_000, 'requireAction'],
  ];

  const trace = await run([ATTACHED, ACCEPTING_8_BYTES, ...steps], {
    until: 25_000,
    ...WITH_BASH,
    ...NO_CLIENT_RETRIES,
  });

  expect(textsSent(trace)).toEqual(
    [NOT_YET, 'refused'].map((why) => [noteAbout(`${notes}/note.md: ${why}`)]),
  );
});

test.each<[command: string, line: string, steps: Step[]]>([
  [String.raw`printf '\xff' >new.md`, 'new.md: the file is not valid utf-8', [ATTACHED]],
  [String.raw`echo >'a\b'`, String.raw`a\b: a path with a backslash cannot sync`, [ATTACHED]],
  [
    'echo >new.md',
    'new.md: the memory store is read-only',
    [[0, 'attachMemory', { 'note.md': 'v1' }, notes, 'read_only']],
  ],
  [
    `rm ${MARKER_PATH}; echo >new.md`,
    `new.md: the folder cannot sync without its original ${MARKER_PATH} file`,
    [ATTACHED],
  ],
  ['echo >new.md', 'new.md: injected', [ATTACHED, ...failing('memory_write', 403, { times: 2 })]],
  ['echo >new.md', 'new.md: status 413', [ATTACHED, ...failing('memory_write', 'html_413', { times: 2 })]],
  ['echo >new.md', `new.md: ${NOT_YET}`, [ATTACHED, ...failing('memory_write', 429, { times: 2 })]],
  ['echo >new.md', `new.md: ${NOT_YET}`, [ATTACHED, ...failing('memory_write', 503, { times: 2 })]],
])('after `%s` the result says "%s"', async (command, line, steps) => {
  const calls = requiringAction([running(command)], 2_000);

  const trace = await run([...steps, ...calls], { until: 5_000, ...WITH_BASH, ...NO_CLIENT_RETRIES });

  expect(textsSent(trace)).toEqual([[noteAbout(`${notes}/${line}`)]]);
});

test.each(['note.md', 'new.md'])(
  'the upload after a bash call does not overwrite the %s of another session',
  async (name) => {
    const calls = requiringAction([running(`echo mine >${name}`)], 2_000);

    const trace = await run([ATTACHED, changedRemotely(1_000, name), ...calls], {
      until: 5_000,
      ...WITH_BASH,
    });

    expect(trace.api.memory.files[name]).toBe('theirs');
    expect(textsSent(trace)).toEqual([[noteAbout(`${notes}/${name}: ${CHANGED_BY_ANOTHER_SESSION}`)]]);
  },
);

test('a bash result says that the folder cannot be read', async () => {
  const calls = requiringAction([running('cd ..; rm -r notes; touch notes')], 2_000);

  const trace = await run([ATTACHED, ...calls], { until: 5_000, ...WITH_BASH });

  expect(textsSent(trace)).toEqual([
    [noteAbout(`${notes}: the folder or a file in it cannot be read, so it cannot sync`)],
  ]);
});

test('the upload after a bash call waits for a sync', async () => {
  const calls = requiringAction([running('true'), running('echo >note.md', 'b')], 20_000);
  const syncHangs = failing('memory_read', 'hang', { at: 19_000 });

  const trace = await run([ATTACHED, ...syncHangs, ...calls], { until: 30_000, ...WITH_BASH });

  expect(trace.timesRoughly('send')).toEqual([20_000, 25_000]);
  expect(trace.timesRoughly('memory_write')).toEqual([30_000]);
});

test.each(['note.md', 'new.md'])(
  'a bash result does not name %s if it was saved without a response',
  async (name) => {
    const calls = requiringAction([running(`echo >${name}`)], 2_000);

    const trace = await run([ATTACHED, LOSES_RESPONSE, ...calls], {
      until: 5_000,
      ...WITH_BASH,
      ...NO_CLIENT_RETRIES,
    });

    expect(textsSent(trace)).toEqual([['no note']]);
  },
);

test('a bash result names ten files at a time, by their mount path', async () => {
  fs.symlinkSync(tmp, path.join(tmp, 'link'));
  const mount = path.join(tmp, 'link', 'notes');
  const calls = requiringAction(
    [running('for n in {10..21}; do printf 123456789 >$n; done'), running('true', 'b')],
    2_000,
  );

  const trace = await run([[0, 'attachMemory', {}, mount], ACCEPTING_8_BYTES, ...calls], {
    until: 5_000,
    ...WITH_BASH,
  });

  const named = Array.from({ length: 12 }, (_, n) => `${mount}/${10 + n}: refused`);
  expect(textsSent(trace)).toEqual([
    [noteAbout(...named.slice(0, 10), 'and 2 more files, which the next bash results list')],
    [noteAbout(...named.slice(10))],
  ]);
});

test('a bash result waits five seconds for an upload, once', async () => {
  const calls = requiringAction([running('touch {10..21}'), running('true', 'b')], 2_000);

  const trace = await run([ATTACHED, ...failing('memory_write', 'hang', { times: 99 }), ...calls], {
    until: 10_000,
    ...WITH_BASH,
  });

  expect(trace.timesRoughly('send')).toEqual([7_000, 7_000]);
  const named = Array.from({ length: 12 }, (_, n) => `${notes}/${10 + n}: ${NOT_YET}`);
  expect(textsSent(trace)).toEqual([
    [noteAbout(...named.slice(0, 10), 'and 2 more files, which the next bash results list')],
    [noteAbout(...named.slice(10))],
  ]);
});

test.each(['true', 'printf 123456789 >note.md'])(
  'a bash call that has nothing to upload after `%s` does not wait for a sync',
  async (first) => {
    const calls = requiringAction([running(first), running('true', 'b')], 20_000);
    const syncHangs = failing('memory_read', 'hang', { at: 19_000 });

    const trace = await run([ATTACHED, ACCEPTING_8_BYTES, ...syncHangs, ...calls], {
      until: 25_000,
      ...WITH_BASH,
    });

    expect(trace.timesRoughly('send')).toEqual([20_000, 20_000]);
  },
);

test('a change that bash makes again after a conflict is saved', async () => {
  const steps: Step[] = [
    changedRemotely(1_000, 'note.md'),
    ...requiringAction([running('printf mine >note.md')], 2_000),
    [4_000, 'processInput'],
    [4_000, 'emitCalls', running('printf mine >note.md', 'b')],
    [4_000, 'requireAction'],
  ];

  const trace = await run([ATTACHED, ...steps], { until: 25_000, ...WITH_BASH });

  expect(textsSent(trace)[1]).toEqual(['no note']);
  expect(trace.api.memory.files).toEqual({ 'note.md': 'mine' });
});

test('a file with a byte-order mark is saved as it is', async () => {
  const calls = requiringAction([running(String.raw`printf '\xef\xbb\xbfv2' >note.md`)], 2_000);

  const trace = await run([ATTACHED, ...calls], { until: 5_000, ...WITH_BASH });

  expect(textsSent(trace)).toEqual([['no note']]);
  expect(trace.api.memory.files).toEqual({ 'note.md': '\ufeffv2' });
});

test.each([
  ['755', '700'],
  ['644', '600'],
])('a write over a file of mode %s gives it mode %s', async (before, after) => {
  const note = path.join(notes, 'note.md');
  const modes: string[] = [];
  const steps: Step[] = [
    [1_000, () => (fs.chmodSync(note, before), [])],
    ...requiringAction([writing('note.md', 'v2')], 2_000),
    [3_000, () => (modes.push((fs.statSync(note).mode & 0o777).toString(8)), [])],
  ];

  await run([ATTACHED, ...steps], { until: 5_000, ...TOOLSET });

  expect(modes).toEqual([after]);
});

test.each<[string, Step[], number[]]>([
  ['the download waits for', failing('memory_read', 'hang'), [0]],
  [
    'a sync that rebuilds the folder retries',
    [removed(5_000, '.'), ...failing('memory_read', 'hang', { at: 5_000 }), ...turnWithCall('a', 20_000)],
    [0, 20_000, 50_500],
  ],
])('%s a listing that takes over 30 seconds', async (_, steps, listings) => {
  const trace = await run([ATTACHED, ...steps], { until: 60_000 });

  const reads = trace.of('memory_read').filter(({ at }) => at < 60_000);
  expect(reads.map(({ at }) => roughly(at))).toEqual(listings);
});

test('a write outside the memory folders sends no memory request', async () => {
  const other = path.join(tmp, 'other.md');

  const trace = await run([ATTACHED, ...requiringAction([writing(other, 'v1')])], {
    until: 5_000,
    workdir: tmp,
    ...TOOLSET,
  });

  expect(fs.readFileSync(other, 'utf-8')).toBe('v1');
  expect(trace.of('memory_write')).toEqual([]);
});

test.each([
  [writing('new.md', '123456789'), 'new.md', /no such file or directory$/],
  [writing('note.md', '123456789'), 'note.md', /^v1$/],
  [editing('note.md', 'v1', '123456789'), 'note.md', /^v1$/],
])('a call that the store refuses fails and changes nothing (%#)', async (refused, name, read) => {
  const calls = requiringAction([refused, reading(name)]);

  const trace = await run([ATTACHED, ACCEPTING_8_BYTES, ...calls], { until: 5_000, ...TOOLSET });

  expect(trace.logged).toContain('a write to a memory file failed');
  expect(errorsSent(trace)[0]).toBe(true);
  expect(textsSent(trace)).toEqual([
    [`${refused.name}: ${path.join(notes, name)}: ${NOT_SAVED}: refused`],
    [expect.stringMatching(read)],
  ]);
  expect(trace.api.memory.received).toHaveLength(1);
});

test.each<[string, RunOptions]>([
  ['the tools get a copy of the context', { tools: (ctx) => betaAgentToolset20260401({ ...ctx }) }],
  ['the worker uses its default tools', { tools: undefined }],
])('a refused write fails when %s', async (_, options) => {
  const calls = requiringAction([writing('note.md', '123456789')]);

  const trace = await run([ATTACHED, ACCEPTING_8_BYTES, ...calls], { until: 5_000, ...options });

  expect(errorsSent(trace)).toEqual([true]);
});

test('a refused write fails when the path to the memory folder has a symlink', async () => {
  fs.mkdirSync(path.join(tmp, 'real'));
  fs.symlinkSync('real', path.join(tmp, 'link'));
  const linked = path.join(tmp, 'link', 'notes');
  const calls = requiringAction([writing(path.join(linked, 'new.md'), '123456789')]);

  const trace = await run([[0, 'attachMemory', {}, linked], ACCEPTING_8_BYTES, ...calls], {
    until: 5_000,
    ...TOOLSET,
  });

  expect(errorsSent(trace)).toEqual([true]);
});

test.each<[Fault, string]>([
  [403, `${NOT_SAVED}: injected`],
  [503, `${NOT_CONFIRMED}: injected`],
  ['html', `${NOT_CONFIRMED}: the response is not JSON`],
  ['hang', NO_ANSWER],
])('a write fails when its upload gets %s', async (fault, error) => {
  const calls = requiringAction([writing('note.md', 'v2'), reading('note.md')], 2_000);

  const trace = await run([ATTACHED, ...failing('memory_write', fault), ...calls], {
    until: 40_000,
    ...TOOLSET,
    ...NO_CLIENT_RETRIES,
  });

  expect(textsSent(trace)).toEqual([[`write: ${path.join(notes, 'note.md')}: ${error}`], ['v1']]);
  expect(trace.api.memory.files).toEqual({ 'note.md': 'v1' });
});

test.each([
  { name: 'note.md', errors: [true] },
  { name: 'note.md', errors: [true, false] },
  { name: 'new.md', errors: [true] },
  { name: 'new.md', errors: [true, false] },
])('a write of $name that was saved without a response stays saved ($errors)', async ({ name, errors }) => {
  const calls = errors.map((_, n) => writing(name, 'v2', `call_${n}`));
  const steps = [...SAVED_WITHOUT_RESPONSE, ...requiringAction(calls, 2_000)];

  const trace = await run([ATTACHED, ...steps, [5_000, 'terminate']], {
    until: 10_000,
    ...TOOLSET,
    ...NO_CLIENT_RETRIES,
  });

  expect(errorsSent(trace)).toEqual(errors);
  expect(textsSent(trace)[0]![0]).toContain(NOT_CONFIRMED);
  expect(trace.api.memory.files).toEqual({ 'note.md': 'v1', [name]: 'v2' });
});

test.each(['note.md', 'new.md'])(
  'a later change of %s is uploaded over a write that was saved without a response',
  async (name) => {
    const calls = requiringAction([writing(name, 'v2')], 2_000);
    const steps = [...SAVED_WITHOUT_RESPONSE, ...calls, written(4_000, name, 'later')];

    const trace = await run([ATTACHED, ...steps, [5_000, 'terminate']], {
      until: 10_000,
      ...TOOLSET,
      ...NO_CLIENT_RETRIES,
    });

    expect(errorsSent(trace)).toEqual([true]);
    expect(trace.api.memory.files).toEqual({ 'note.md': 'v1', [name]: 'later' });
  },
);

test.each<[string, Step[]]>([
  ['the retry is refused', [LOSES_RESPONSE, ACCEPTING_8_BYTES]],
  ['the retry gets a 503', [LOSES_RESPONSE, [0, 'fail', 'a', 'memory_write', 503]]],
  ['the retry gets no response', [LOSES_RESPONSE, LOSES_RESPONSE]],
  ['only the retry is saved', [[0, 'fail', 'a', 'memory_write', 'reset'], LOSES_RESPONSE]],
])('a later change is uploaded after two failed writes when %s', async (_, faults) => {
  const calls = requiringAction([writing('note.md', 'v2'), writing('note.md', '123456789', 'b')], 2_000);
  const later: Step[] = [written(4_000, 'note.md', 'later'), [5_000, 'terminate']];

  const trace = await run([ATTACHED, ...faults, ...calls, ...later], {
    until: 10_000,
    ...TOOLSET,
    ...NO_CLIENT_RETRIES,
  });

  expect(errorsSent(trace)).toEqual([true, true]);
  expect(trace.api.memory.files).toEqual({ 'note.md': 'later' });
});

test.each([
  { failed: 'listing', after: 2 },
  { failed: 'listing of the sync', after: 3 },
  { failed: 'download', after: 4 },
])('a later change is uploaded after a retry gets a conflict and the $failed fails', async ({ after }) => {
  const calls = requiringAction([writing('note.md', 'v2'), writing('note.md', 'v3', 'b')], 2_000);
  const later: Step[] = [written(4_000, 'note.md', 'later'), [5_000, 'terminate']];
  const steps = [LOSES_RESPONSE, ...failing('memory_read', 503, { after }), ...calls, ...later];

  const trace = await run([ATTACHED, ...steps], { until: 10_000, ...TOOLSET, ...NO_CLIENT_RETRIES });

  expect(trace.statuses('memory_write').slice(0, 2)).toEqual(['reset', 409]);
  expect(trace.statuses('memory_read')[after]).toBe(503);
  expect(trace.of('memory_read')[after]!.at).toBeLessThan(4_000);
  expect(trace.api.memory.files).toEqual({ 'note.md': 'later' });
});

test.each(['note.md', 'new.md'])(
  'a write of other content to %s gets the write that was saved without a response first',
  async (name) => {
    const calls = [writing(name, 'v2'), writing(name, 'v3', 'b'), reading(name), writing(name, 'v3', 'c')];
    const steps = [...SAVED_WITHOUT_RESPONSE, ...requiringAction(calls, 2_000)];

    const trace = await run([ATTACHED, ...steps], { until: 5_000, ...TOOLSET, ...NO_CLIENT_RETRIES });

    expect(errorsSent(trace)).toEqual([true, true, false, false]);
    expect(textsSent(trace)[2]).toEqual(['v2']);
    expect(trace.api.memory.files[name]).toEqual('v3');
  },
);

test.each(['note.md', 'new.md'])(
  'a write of %s succeeds after its upload at idle was saved without a response',
  async (name) => {
    const idle: Step[] = [TURN, written(1_000, name, 'first'), [2_000, 'endTurn']];
    const steps = [...SAVED_WITHOUT_RESPONSE, ...idle, ...requiringAction([writing(name, 'second')], 4_000)];

    const trace = await run([ATTACHED, ...steps], { until: 6_000, ...TOOLSET, ...NO_CLIENT_RETRIES });

    expect(errorsSent(trace)).toEqual([false]);
    expect(trace.api.memory.files[name]).toEqual('second');
  },
);

test.each<[string, string, Step[]]>([
  ['an update', 'note.md', SAVED_WITHOUT_RESPONSE],
  ['a create', 'new.md', SAVED_WITHOUT_RESPONSE],
  [
    'a create after a 404',
    'note.md',
    [REMOVED_REMOTELY, ...failing('memory_write', 'reset', { after: 1, applied: true })],
  ],
])('a write succeeds when the client retries %s that was saved', async (_, name, steps) => {
  const calls = requiringAction([writing(name, 'v2')], 2_000);

  const trace = await run([ATTACHED, ...steps, ...calls], { until: 60_000, ...TOOLSET });

  expect(trace.statuses('memory_write').slice(-2)).toEqual(['reset', 409]);
  expect(kindsBetween(trace, 1_000, 5_000).slice(-3)).toEqual(['memory_write', 'memory_read', 'send']);
  expect(errorsSent(trace)).toEqual([false]);
  expect(trace.api.memory.files[name]).toBe('v2');
});

describe('when a request of a sync gets no response', () => {
  const steps = [
    ATTACHED,
    ...failing('memory_read', 'hang', { at: 5_000 }),
    ...requiringAction([reading('note.md'), writing('note.md', 'v2'), writing('note.md', 'v3', 'b')], 20_000),
  ];

  test('a write fails, and the next succeeds once the request of the sync timed out', async () => {
    const trace = await run(steps, { until: 90_000, ...TOOLSET });

    expect(errorsSent(trace)).toEqual([false, true, false]);
    expect(textsSent(trace)[1]).toEqual([`write: ${path.join(notes, 'note.md')}: ${NO_ANSWER}`]);
  });

  test('a write that is stopped is not made', async () => {
    const trace = await run([DISPATCHED, ...steps, [25_000, 'terminate']], { ...HANDLING, ...TOOLSET });

    expect(roughly(trace.exited['a'])).toBe(25_000);
    expect(trace.api.memory.files).toEqual({ 'note.md': 'v1' });
  });
});

test.each([
  ['note.md', 'mine'],
  ['note.md', 'v1'],
  ['new.md', 'mine'],
])('a write to %s of %j fails and gets the version of another session', async (name, content) => {
  const calls = requiringAction([writing(name, content), reading(name), writing(name, 'merged', 'b')], 2_000);

  const trace = await run([ATTACHED, changedRemotely(1_000, name), ...calls], { until: 5_000, ...TOOLSET });

  expect(errorsSent(trace)).toEqual([true, false, false]);
  expect(textsSent(trace).slice(0, 2)).toEqual([
    [`write: ${path.join(notes, name)}: ${NOT_SAVED}: refused. Read the file again before you retry.`],
    ['theirs'],
  ]);
  expect(trace.api.memory.files[name]).toBe('merged');
});

test('the sync after a conflict ends 30 seconds after the write began', async () => {
  const steps = [
    changedRemotely(30_000, 'note.md'),
    written(30_000, 'other.md', 'other'),
    ...failing('memory_write', 'hang', { after: 1 }),
    ...requiringAction([writing('note.md', 'mine')], 35_000),
  ];

  const trace = await run([ATTACHED, ...steps], { until: 80_000, latency: 2_000, ...TOOLSET });

  const [write] = trace.timesRoughly('memory_write');
  expect(trace.statuses('memory_write').slice(0, 2)).toEqual([409, 'hang']);
  expect(trace.timesRoughly('send')).toEqual([write! + 30_000]);
  expect(textsSent(trace)[0]![0]).toMatch(/Read the file again before you retry\.$/);
});

test.each(['mine', 'v1'])('a write of %j creates a memory that another session deleted', async (content) => {
  const calls = requiringAction([writing('note.md', content)], 2_000);

  const trace = await run([ATTACHED, REMOVED_REMOTELY, ...calls], { until: 5_000, ...TOOLSET });

  expect(errorsSent(trace)).toEqual([false]);
  expect(kindsBetween(trace, 1_000, 5_000)).toEqual(['memory_write', 'memory_write', 'send']);
  expect(trace.api.memory.files).toEqual({ 'note.md': content });
});

test.each<[string, Step[]]>([
  ['', []],
  [' after a retry', SAVED_WITHOUT_RESPONSE],
])('a write that fails on disk%s says that the store saved it', async (_, steps) => {
  const put = vi.spyOn(FileStore.prototype, 'put');
  onTestFinished(() => put.mockRestore());
  const full = Object.assign(new Error('full'), { code: 'ENOSPC' });
  const fullDisk: Step = [1_000, () => (put.mockRejectedValue(full), [])];
  const calls = requiringAction([writing('note.md', 'v2')], 2_000);

  const trace = await run([ATTACHED, fullDisk, ...steps, ...calls, [4_000, 'terminate']], {
    until: 9_000,
    ...TOOLSET,
  });

  expect(textsSent(trace)).toEqual([
    [
      `write: ${path.join(
        notes,
        'note.md',
      )}: the memory store saved this, but the file could not be written.`,
    ],
  ]);
  expect(trace.api.memory.files).toEqual({ 'note.md': 'v2' });
});

test.each(['note.md', 'new.md'])(
  'a later change to %s is uploaded after a write failed on disk',
  async (name) => {
    const put = vi.spyOn(FileStore.prototype, 'put');
    onTestFinished(() => put.mockRestore());
    const full = Object.assign(new Error('full'), { code: 'ENOSPC' });
    const fullDisk: Step = [1_000, () => (put.mockRejectedValueOnce(full), [])];
    const calls = requiringAction([writing(name, 'v2')], 2_000);
    const later: Step[] = [written(4_000, name, 'later'), [5_000, 'terminate']];

    const trace = await run([ATTACHED, fullDisk, ...calls, ...later], { until: 9_000, ...TOOLSET });

    expect(errorsSent(trace)).toEqual([true]);
    expect(trace.api.memory.files).toEqual({ 'note.md': 'v1', [name]: 'later' });
  },
);

test('a write that is stopped during its upload is saved and written', async () => {
  const slowWrites: Middleware = async (request, next) => {
    if (request.url.includes('memor') && request.method === 'POST') await sleep(2_000);
    return next(request);
  };
  const steps: Step[] = [...requiringAction([writing('note.md', 'v2')], 2_000), [3_000, 'terminate']];

  const trace = await run([ATTACHED, ...steps], { clientOptions: { middleware: [slowWrites] }, ...TOOLSET });

  expect(trace.timesRoughly('memory_write')).toEqual([4_000]);
  expect(trace.api.memory.received).toEqual([updated('note.md', 'v2', 'v1')]);
  expect(trace.statuses('memory_read')).toHaveLength(2);
});

test('an edit fails when a sync replaces the file while it waits', async () => {
  const calls = requiringAction([reading('note.md'), editing('note.md', 'v1', 'mine')], 20_000);

  const trace = await run([ATTACHED, changedRemotely(10_000, 'note.md'), ...calls], {
    until: 40_000,
    latency: 1_000,
    ...TOOLSET,
  });

  expect(textsSent(trace)[1]![0]).toMatch(/the file changed in the meantime/);
  expect(trace.api.memory.files).toEqual({ 'note.md': 'theirs' });
});

test('an edit of a file that is not UTF-8 says so', async () => {
  const binary = Buffer.from([0x76, 0x31, 0xff]);
  const notUTF8: Step = [1_000, () => (fs.writeFileSync(path.join(notes, 'note.md'), binary), [])];
  const calls = requiringAction([editing('note.md', 'v1', 'v2')], 2_000);

  const trace = await run([ATTACHED, notUTF8, ...calls], { until: 5_000, ...TOOLSET });

  expect(textsSent(trace)[0]![0]).toMatch(/: not valid UTF-8 text \(cannot edit binary files\)$/);
});

test.each<[string, Record<string, string>]>([
  ['NOTE.md', { 'note.md': 'v2' }],
  ['note.md\u2060', { 'note.md': 'v2' }],
  ['DIR/A.md', { 'dir/a.md': 'v2' }],
  ['DIR/b.md', { 'dir/b.md': 'v2' }],
])('a write to %j uses the name that the folder lists', async (name, changed) => {
  makeDiskLenient(tmp);
  const files = { 'note.md': 'v1', 'dir/a.md': 'v1' };
  const calls = requiringAction([writing(name, 'v2')], 2_000);

  const trace = await run([[0, 'attachMemory', files, notes], ...calls], {
    until: 5_000,
    ...TOOLSET,
  });

  expect(errorsSent(trace)).toEqual([false]);
  expect(trace.api.memory.files).toEqual({ ...files, ...changed });
});

test.skipIf(process.platform === 'darwin').each<Record<string, string>>([{}, { 'note.md\u200c': 'v1' }])(
  'names that differ only in an ignored character stay two memories (%j)',
  async (other) => {
    const calls = requiringAction([writing('note.md\u200c', 'v2')], 2_000);

    const trace = await run([[0, 'attachMemory', { 'note.md': 'v1', ...other }, notes], ...calls], {
      until: 5_000,
      ...TOOLSET,
    });

    expect(trace.api.memory.files).toEqual({ 'note.md': 'v1', 'note.md\u200c': 'v2' });
  },
);

test('a write to another spelling of a file with a hard link uses the name that looks the same', async () => {
  makeDiskLenient(tmp);
  const link: Step = [1_000, () => (fs.linkSync(path.join(notes, 'note.md'), path.join(notes, 'a.md')), [])];

  const trace = await run([ATTACHED, link, ...requiringAction([writing('NOTE.md', 'v2')], 2_000)], {
    until: 5_000,
    ...TOOLSET,
  });

  expect(trace.api.memory.received[0]).toEqual(updated('note.md', 'v2', 'v1'));
});

test('a write to a file that the folder does not list fails', async () => {
  const { lstat } = fs.promises;
  const fake = (file: string, opts?: fs.StatOptions) =>
    lstat(opts?.bigint && file.endsWith('ghost.md') ? tmp : file, opts);
  const spy = vi.spyOn(fs.promises, 'lstat').mockImplementation(fake as typeof lstat);
  onTestFinished(() => spy.mockRestore());

  const trace = await run([ATTACHED, ...requiringAction([writing('ghost.md', 'v2')], 2_000)], {
    until: 5_000,
    ...TOOLSET,
  });

  expect(textsSent(trace)).toEqual([[expect.stringContaining('the folder does not list this file')]]);
  expect(trace.of('memory_write')).toEqual([]);
});

describe.each(['read_write', 'read_only'])('a write to another spelling of a %s folder', (access) => {
  const attached: Step = [0, 'attachMemory', { 'note.md': 'v1' }, notes, access];

  test.each<[string, Step[]]>([
    ['NOTES', []],
    ['notes\u2060', []],
    ['NOTES', [removed(1_000, '.')]],
    ['notes\u200c', [removed(1_000, '.')]],
  ])('fails (%j, %j)', async (folder, steps) => {
    makeDiskLenient(tmp);
    const mount = linkTo(notes);
    const attachedByLink: Step = [0, 'attachMemory', { 'note.md': 'v1' }, mount, access];
    const calls = requiringAction([writing(path.join(tmp, folder, 'note.md'), 'v2')], 2_000);

    const trace = await run([attachedByLink, ...steps, ...calls], {
      until: 5_000,
      workdir: tmp,
      ...TOOLSET,
    });

    expect(errorsSent(trace)).toEqual([true]);
    expect(textsSent(trace)[0]![0]).toContain(mount);
    expect(trace.of('memory_write')).toEqual([]);
  });

  test.skipIf(process.platform === 'darwin').each([
    ['exists', true],
    ['is new', false],
  ])('succeeds where the disk tells the two apart and it %s', async (_, exists) => {
    if (exists) fs.mkdirSync(path.join(tmp, 'NOTES'));
    const calls = requiringAction([writing(path.join(tmp, 'NOTES', 'note.md'), 'v2')], 2_000);

    const trace = await run([attached, ...calls], { until: 5_000, workdir: tmp, ...TOOLSET });

    expect(errorsSent(trace)).toEqual([false]);
    expect(trace.of('memory_write')).toEqual([]);
  });
});

test.each([
  ['write', writing('note.md', 'v2')],
  ['edit', editing('note.md', 'v1', 'v2')],
])('%s: a read-only folder stays read-only after the link to it changes', async (_, input) => {
  const mount = linkTo(notes);
  const attached: Step = [0, 'attachMemory', { 'note.md': 'v1' }, mount, 'read_only'];
  const relink = () => {
    const elsewhere = path.join(tmp, 'elsewhere', 'notes');
    fs.mkdirSync(elsewhere, { recursive: true });
    fs.copyFileSync(path.join(notes, MARKER_PATH), path.join(elsewhere, MARKER_PATH));
    fs.copyFileSync(path.join(notes, 'note.md'), path.join(elsewhere, 'note.md'));
    fs.rmSync(path.dirname(mount));
    fs.symlinkSync('elsewhere', path.dirname(mount));
    return [];
  };

  const trace = await run([attached, [1_000, relink], ...requiringAction([input], 2_000)], {
    until: 5_000,
    workdir: tmp,
    ...TOOLSET,
  });

  expect(textsSent(trace)).toEqual([
    [expect.stringContaining(`${NOT_SAVED}: this memory store is read-only`)],
  ]);
  expect(trace.of('memory_write')).toEqual([]);
  expect(fs.readFileSync(path.join(notes, 'note.md'), 'utf8')).toBe('v1');
});

test.each(['.', 'notes'])(
  'a memory folder that became a link to %j does not stop other writes',
  async (target) => {
    const linked: Step = [
      1_000,
      () => (fs.rmSync(notes, { recursive: true }), fs.symlinkSync(target, notes), []),
    ];
    const calls = requiringAction([writing(path.join(tmp, 'other.md'), 'v1')], 2_000);

    const trace = await run([ATTACHED, linked, ...calls], { until: 5_000, workdir: tmp, ...TOOLSET });

    expect(errorsSent(trace)).toEqual([false]);
  },
);

test('no write succeeds while a memory folder cannot be looked up', async () => {
  denyLookup(notes);
  const mount = linkTo(notes);
  const attached: Step = [0, 'attachMemory', { 'note.md': 'v1' }, mount];
  const calls = requiringAction([writing(path.join(tmp, 'other.md'), 'v1')], 2_000);

  const trace = await run([attached, ...calls], { until: 5_000, workdir: tmp, ...TOOLSET });

  expect(textsSent(trace)).toEqual([[expect.stringContaining(`cannot check ${mount}: permission denied`)]]);
  expect(fs.existsSync(path.join(tmp, 'other.md'))).toBe(false);
});

test.each<[string, Step[]]>([
  ['to the marker', requiringAction([writing(MARKER_PATH, 'v2')])],
  ['to the marker in another letter case', requiringAction([writing(MARKER_PATH.toUpperCase(), 'v2')])],
  ['to another spelling of the marker', requiringAction([writing(`${MARKER_PATH}\u2060`, 'v2')], 2_000)],
  ['to a path with a backslash', requiringAction([writing('a\\b.md', 'v2')])],
  ['to a directory', requiringAction([writing('.', 'v2')])],
  [
    'to a folder that lost its marker',
    [removed(1_000, MARKER_PATH), ...requiringAction([writing('note.md', 'v2')], 2_000)],
  ],
])('a write %s fails and uploads nothing', async (_, steps) => {
  makeDiskLenient(tmp);
  const trace = await run([ATTACHED, ...steps], { until: 5_000, ...TOOLSET });

  expect(textsSent(trace)).toEqual([[expect.stringContaining(NOT_SAVED)]]);
  expect(trace.of('memory_write')).toEqual([]);
});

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

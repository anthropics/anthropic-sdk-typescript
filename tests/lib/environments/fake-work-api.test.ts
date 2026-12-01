import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Disabled, call } from '../tools/fake-sessions-api';
import { parseTime, timestamp, type Fault } from './fake-work-api';
import { failing, requiringAction, run, type RunOptions, type Step } from './schedules';
import {
  ACK,
  CLAIM,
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

const FIRST: ScriptedAction = ['heartbeat', 'NO_HEARTBEAT'];
const TWICE = [POLL, sleeping(5), POLL];
const NEXT_HEARTBEAT = [...CLAIM, sleeping(9), HEARTBEAT];
const THIRD_HEARTBEAT = [...CLAIM, HEARTBEAT, HEARTBEAT];
const GRACEFUL_STOP: ScriptedAction = ['stop', false];
const ACCEPTS_EARLIER = { variant: { acceptsEarlierHeartbeat: true } };
const REJECTS_EARLIER = { variant: { rejectsEarlierTokens: true } };
const STOPS_BEFORE_EXPIRY = { variant: { stopsBeforeTokenExpiry: true } };
const REQUEUES_UNFINISHED = { variant: { requeuesUnfinished: true } };
const POLL_CLAIMS = { variant: { rejectsEarlierTokens: true, pollClaims: true } };
const DISCONNECTED: Step[] = [[500, 'disconnect', 'a', 5_000]];
const STOPPED_AFTER_INPUT: Step[] = [
  [0, 'userInput'],
  [1_000, 'stopFromOutside', true],
];

function performed(script: ScriptedAction[], steps: Step[] = [], options?: RunOptions) {
  return run(steps, { work: scripted(...script), until: 9_999_000, ...options });
}

test.each<[string, ScriptedAction[], boolean[]]>([
  ['not again at once', [POLL, POLL], [true, false]],
  ['again without an ack', TWICE, [true, true]],
  ['not again after an ack', [POLL, ACK, sleeping(5), POLL], [true, false]],
  ['again after only a heartbeat', [POLL, HEARTBEAT, sleeping(5), POLL], [true, true]],
  ['at most three times', [...TWICE, sleeping(5), ...TWICE], [true, true, true, false]],
])('a poll finds the item %s', async (_, script, found) => {
  const trace = await performed(script);

  expect(trace.of('poll').map(({ body }) => !!body)).toEqual(found);
});

test.each<[string, Step[], ScriptedAction[], Fault, RunOptions?]>([
  ['repeated ack', [], [ACK, ACK], 409],
  ['ack of an active item', [], [POLL, HEARTBEAT, ACK], 409],
  ['repeated ack when polls claim', [], [POLL, ACK, ACK], 200, POLL_CLAIMS],
  ['heartbeat without an ack', [], [POLL, HEARTBEAT], 200],
  ['heartbeat after the latest', [], [...CLAIM, HEARTBEAT], 200],
  ['late heartbeat', [], [...CLAIM, sleeping(999), HEARTBEAT], 200],
  ['second claim', [], [...CLAIM, FIRST], 412, ACCEPTS_EARLIER],
  ['heartbeat after an earlier one', SECOND_RESPONSE_LOST, THIRD_HEARTBEAT, 412],
  ['accepted earlier heartbeat', SECOND_RESPONSE_LOST, THIRD_HEARTBEAT, 200, ACCEPTS_EARLIER],
  ['heartbeat of an earlier delivery', REQUEUED, NEXT_HEARTBEAT, 412, ACCEPTS_EARLIER],
  ['earlier token', REQUEUED, [POLL, sleeping(9), HEARTBEAT], 200],
  ['rejected earlier token', REQUEUED, [POLL, sleeping(9), HEARTBEAT], 412, REJECTS_EARLIER],
  ['second claim when polls claim', [], [...CLAIM, FIRST], 200, POLL_CLAIMS],
  ['expired token', [[5_000, 'expireTokens']], NEXT_HEARTBEAT, 401],
  ['disconnected', DISCONNECTED, [POLL, sleeping(1), READ], 'reset'],
  ['connected again', DISCONNECTED, [POLL, sleeping(9), READ], 200],
  ['cleared fault', [...failing('poll', 503), [5_000, 'clearFaults']], [sleeping(9), POLL], 200],
  ['blocked event loop', [[700, 'blockEventLoop', 50_000]], [ACK], 'reset', { latency: 1_000 }],
])('the status of the last request: %s', async (_, steps, script, status, options) => {
  const trace = await performed(script, steps, options);

  expect(trace.requests.at(-1)!.status).toBe(status);
});

test.each<[string, Step[], ScriptedAction[], string, number, RunOptions?]>([
  ['graceful stop', [], [...CLAIM, GRACEFUL_STOP], 'stopping', 0],
  ['graceful stop after force', [], [...CLAIM, STOP, GRACEFUL_STOP], 'stopped', 0],
  ['late stop', REQUEUED, [...CLAIM, sleeping(9), STOP], 'stopped', 1],
  ['stop with rejected token', REQUEUED, [...CLAIM, sleeping(9), STOP], 'queued', 1, REJECTS_EARLIER],
  ['input soon after input', [...STOPPED_AFTER_INPUT, [59_000, 'userInput']], [sleeping(99)], 'stopped', 0],
  ['input long after input', [...STOPPED_AFTER_INPUT, [61_000, 'userInput']], [sleeping(99)], 'queued', 1],
  ['input while active', [[5_000, 'userInput']], [...CLAIM, sleeping(9)], 'active', 0],
  ['lease expired', [[301_000, 'expireLease']], [...CLAIM, sleeping(400)], 'stopped', 0],
  ['never claimed', [[601_000, 'expireLease']], [ACK, sleeping(700)], 'stopped', 0],
  ['unfinished', requiringAction([call('a')]), [...CLAIM, STOP], 'queued', 1, REQUEUES_UNFINISHED],
  ['finished', [], [...CLAIM, STOP], 'stopped', 0, REQUEUES_UNFINISHED],
  ['expiring token', [[5_000, 'expireTokens', 99_000]], NEXT_HEARTBEAT, 'stopping', 0, STOPS_BEFORE_EXPIRY],
  ['fault not applied', failing('ack', 'reset'), [ACK], 'queued', 0],
  ['fault applied', failing('ack', 'reset', { applied: true }), [ACK], 'starting', 0],
])('the state of the item: %s', async (_, steps, script, state, delivery, options) => {
  const trace = await performed(script, steps, options);

  expect(trace.api.item).toMatchObject({ state, delivery });
});

test.each<[number, ScriptedAction[]]>([
  [299_000, CLAIM],
  [599_000, [ACK]],
  [700_000, [POLL]],
])('the lease cannot expire early, at %s', async (at, script) => {
  const expiring = performed([...script, sleeping(800)], [[at, 'expireLease']]);

  await expect(expiring).rejects.toBeInstanceOf(Disabled);
});

test('a blocked event loop delays the steps that follow', async () => {
  const trace = await run([[1_000, 'blockEventLoop', 50_000]], { until: 2_000 });

  expect(trace.cancelledAt['a']).toBe(52_000);
});

test('the clock does not advance while a child process runs', async () => {
  const trace = await performed([['do', () => promisify(execFile)('sleep', ['0.05'])], POLL]);

  expect(trace.timesRoughly('poll')).toEqual([0]);
});

test.each([
  [1_000, '2026-01-01T00:00:01Z'],
  [1_500, '2026-01-01T00:00:01.500000Z'],
])('the time %s is written as %s', (at, stamped) => {
  expect(timestamp(at)).toBe(stamped);
  expect(parseTime(stamped)).toBe(at);
});

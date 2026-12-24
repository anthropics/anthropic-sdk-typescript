import mutableCP from 'node:child_process';
import * as fs from 'node:fs';
import mutableFS from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { Root, TrustedPath } from '../../../src/internal/secure-fs/node';
import {
  args,
  Programs,
  run,
  SecureProcessError,
  Session,
  type Env,
  type Program,
} from '../../../src/internal/secure-process/node';
import { LONG_MS, Runner, type Table } from './run-case';

const table: Table = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));

const anywhere = Programs.notInside([]);

function isRunning(pid: number): boolean {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'latin1');
    return !'ZX'.includes(stat.charAt(stat.lastIndexOf(')') + 2));
  } catch {
    return false;
  }
}

// The tests read /proc and have only been run on Linux.
describe.skipIf(os.platform() !== 'linux')('internal/secure-process/node', () => {
  let base: string;
  let basic: { cwd: TrustedPath; timeoutMs: number; maxBytes: 1000; exits: { 0: 'ok' } };

  const plant = (file: string, body: string): string => {
    fs.mkdirSync(path.join(base, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(base, file), '#!/bin/sh\n' + body + '\n', { mode: 0o755 });
    return path.join(base, file);
  };
  // The tests build their programs, so these paths are no literals.
  const script = (body: string): Promise<Program> => anywhere.at(plant('bin/script', body) as never);
  /** Closed when the test is over, however it ends. */
  const sessionOf = async (
    program: Program,
    env: Env = { kind: 'exactly', vars: {} },
    cwd = base,
  ): Promise<Session> => {
    const session = await Session.start(program, args``, { env, cwd: TrustedPath.trust(cwd) });
    onTestFinished(() => session.close());
    return session;
  };
  const shell = async (env?: Env, cwd?: string): Promise<Session> =>
    sessionOf(await anywhere.at('/bin/sh'), env, cwd);
  const limits = { maxBytes: 100, timeoutMs: LONG_MS };
  /** What ends an exchange of a shell. */
  const end = (marker: string): string => `echo ${marker} $?; echo ${marker} >&2\n`;
  /** What the file in base holds, once it holds that many lines. */
  const written = (file: string, lines = 1): Promise<string[]> =>
    vi.waitFor(
      () => {
        const text = fs.readFileSync(path.join(base, file), 'utf8').split('\n');
        expect(text).toHaveLength(lines + 1);
        return text;
      },
      { timeout: LONG_MS },
    );
  const failure = (call: Promise<unknown>): Promise<SecureProcessError> =>
    call.then(
      () => expect.unreachable('the call succeeded'),
      (e) => e,
    );

  beforeEach(() => {
    base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'secure-process-')));
    basic = { cwd: TrustedPath.trust(base), timeoutMs: LONG_MS, maxBytes: 1000, exits: { 0: 'ok' } };
  });
  afterEach(() => {
    fs.rmSync(base, { recursive: true });
  });

  describe('the shared table', () => {
    let runner: Runner;
    beforeAll(async () => {
      runner = await Runner.open(table.tree);
    });
    afterAll(() => runner.close());

    test.for([
      ...table.args.map((c) => ['args: ' + c.name, () => runner.args(c)] as const),
      ...table.env.map((c) => ['env: ' + c.name, () => runner.env(c)] as const),
      ...table.programs.map((c) => ['programs: ' + c.name, () => runner.programs(c)] as const),
      ...table.clean.map((c) => ['clean: ' + c.name, () => runner.clean(c)] as const),
      ...table.marker.map((c) => ['marker: ' + c.name, () => runner.marker(c)] as const),
    ])('%s', async ([, runCase]) => {
      const { got, want } = await runCase();

      expect(got).toEqual(want);
    });
  });

  test('what pathForSubprocess returns is a working directory or an argument', async () => {
    plant('work/tool', 'true');
    const root = Root.at(TrustedPath.trust(base), { replacedFiles: 'owner-only' });
    const work = await root.pathForSubprocess('work');
    const tool = await root.pathForSubprocess('work/tool');

    const result = await run(await script('pwd; echo "$1"'), args`${tool}`, { ...basic, cwd: work });

    expect(result).toEqual({
      exit: 'ok',
      stdout: path.join(base, 'work') + '\n' + path.join(base, 'work/tool') + '\n',
    });
  });

  test("an expected exit code comes back as the caller's word, and any other throws with a terminal-safe stderr", async () => {
    const program = await script('printf "\\033[31mproblem\\n" >&2; exit "$1"');
    const exits = { 0: 'found', 1: 'nothing' } as const;

    const result = await run(program, args`1`, { ...basic, exits });
    const error = await failure(run(program, args`3`, { ...basic, exits }));

    expect(result).toEqual({ exit: 'nothing', stdout: '' });
    expect(error).toMatchObject({
      code: 'unexpected-exit',
      message: 'script ended with an exit code that is not expected (3)',
      stderr: 'problem\n',
    });
  });

  test('the end by a signal is not an exit code', async () => {
    const error = await failure(run(await script('kill -KILL $$'), args``, basic));

    expect(error).toMatchObject({ code: 'killed', message: expect.stringContaining('(SIGKILL)') });
  });

  test('a child process that run starts reads nothing from stdin', async () => {
    const result = await run(await anywhere.at('/bin/cat'), args``, basic);

    expect(result).toEqual({ exit: 'ok', stdout: '' });
  });

  test('at the time limit the child and its children are gone, and the error has what was read, terminal-safe', async () => {
    const program = await script('/bin/sleep 60 & printf "\\033[31m$!\\n"; wait');

    const error = await failure(run(program, args``, { ...basic, timeoutMs: 5000 }));

    expect(error.code).toBe('timed-out');
    expect(error.output).toMatch(/^\d+\n$/);
    await vi.waitFor(() => expect(isRunning(Number(error.output))).toBe(false), { timeout: LONG_MS });
  });

  test('at the cap the child is stopped, and the result has a head and no stdout', async () => {
    const program = await script('echo $$ > pid; while :; do echo 123456789; done');

    const cut = await run(program, args``, { ...basic, maxBytes: 15 });

    expect(cut).toEqual({ exit: 'truncated', head: '123456789\n12345' });
    expect(isRunning(Number((await written('pid'))[0]))).toBe(false);
  });

  test('after the exit of the child its output is read to the end of the pipes, for at most 2 s and never past the time limit', async ({
    skip,
  }) => {
    skip((await anywhere.find('setsid')) === undefined, 'no setsid on the PATH');
    const program = await script(
      `setsid /bin/sh -c 'echo $$ > "$0"; while kill -0 "$1" 2> /dev/null; do /bin/sleep 0.01; done
      echo late; exec /bin/sleep 30' "$1" $$ & until [ -s "$1" ]; do /bin/sleep 0.01; done; echo bye`,
    );

    const result = await run(program, args`one`, basic);
    const start = Date.now();
    const error = await failure(run(program, args`two`, { ...basic, timeoutMs: 1000 }));
    const took = Date.now() - start;
    // On a slow machine the second background process can be gone already, or its file missing.
    await run(await script('kill -KILL $(cat one two); true'), args``, basic);

    expect(result).toEqual({ exit: 'ok', stdout: 'bye\nlate\n' });
    expect(error.code).toBe('timed-out');
    expect(took).toBeLessThan(2000);
  });

  test('an abort that has fired starts nothing, and a later one stops the child', async () => {
    const program = await script('echo $$ > started; exec /bin/sleep 60');
    const started = path.join(base, 'started');
    const controller = new AbortController();

    const before = await failure(run(program, args``, { ...basic, signal: AbortSignal.abort('why') }));
    const startedBefore = fs.existsSync(started);
    const call = failure(run(program, args``, { ...basic, signal: controller.signal }));
    const pid = Number((await written('started'))[0]);
    controller.abort('why');
    const during = await call;

    expect(before).toMatchObject({ code: 'aborted', cause: 'why' });
    expect(startedBefore).toBe(false);
    expect(during).toMatchObject({ code: 'aborted', cause: 'why' });
    expect(isRunning(pid)).toBe(false);
  });

  test('a missing working directory is told apart from a missing program', async () => {
    const program = await script('true');

    const noDirectory = await failure(
      run(program, args``, { ...basic, cwd: TrustedPath.trust(path.join(base, 'missing')) }),
    );
    fs.rmSync(path.join(base, 'bin/script'));
    const noProgram = await failure(run(program, args``, basic));

    expect([noDirectory.code, noProgram.code]).toEqual(['cannot-start', 'cannot-start']);
    expect(noDirectory.message).toContain('the working directory is missing');
    expect(noProgram.message).not.toContain('the working directory is missing');
  });

  test('a session answers calls one at a time', async () => {
    const session = await shell();
    const say = (word: string) =>
      session.exchange((marker) => `echo ${word}; echo not ${word} >&2; ${end(marker)}`, limits);

    const answers = await Promise.all([say('one'), say('two')]);

    expect(answers).toEqual([
      { stdout: 'one\n', stderr: 'not one\n', rest: ' 0', truncated: false },
      { stdout: 'two\n', stderr: 'not two\n', rest: ' 0', truncated: false },
    ]);
  });

  test('a time limit closes the session and stops what the shell started, also outside its group', async ({
    skip,
  }) => {
    const setsid = await anywhere.find('setsid');
    skip(setsid === undefined, 'no setsid on the PATH');
    const session = await shell({ kind: 'host-without', names: [] });

    const error = await failure(
      session.exchange(
        () => `setsid /bin/sh -c 'setsid /bin/sleep 60 & printf "\\033[31m$!\\n"; wait' & wait\n`,
        { ...limits, timeoutMs: 5000 },
      ),
    );
    const next = await failure(session.exchange(() => '', { maxBytes: 100, timeoutMs: 500 }));

    expect(error.code).toBe('timed-out');
    expect(error.output).toMatch(/^\d+\n$/);
    expect(isRunning(Number(error.output))).toBe(false);
    expect(session.closed).toBe(true);
    expect(next.code).toBe('closed');
  });

  test('a shell that ends in the middle of an exchange is an error with what it said', async () => {
    const session = await shell();

    const error = await failure(
      session.exchange(() => 'printf "a\\033[31mb\\n"; printf "c\\033[31md\\n" >&2; exit 3\n', limits),
    );
    const killed = await failure((await shell()).exchange(() => 'echo out; kill -KILL $$\n', limits));

    expect(error).toMatchObject({ code: 'unexpected-exit', exitCode: 3, output: 'ab\n', stderr: 'cd\n' });
    expect(session.closed).toBe(true);
    expect(killed).toMatchObject({ code: 'killed', exitCode: undefined, output: 'out\n' });
    expect(killed.message).toContain('(SIGKILL)');
  });

  test('an answer that came before the time limit was noticed counts', async () => {
    const session = await shell();

    const call = session.exchange((marker) => `echo out; ${end(marker)}`, { ...limits, timeoutMs: 200 });
    await new Promise((resolve) => setImmediate(resolve));
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 600);

    expect(await call).toMatchObject({ stdout: 'out\n' });
    expect(session.closed).toBe(false);
  });

  test('input for a child that never reads does not outlast the time limit', async () => {
    const session = await sessionOf(await script('exec /bin/sleep 60'));

    const error = await failure(
      session.exchange(() => 'x'.repeat(4 << 20), { maxBytes: 10, timeoutMs: 1000 }),
    );

    expect(error.code).toBe('timed-out');
  });

  test('a session that cannot start says so at the start', async () => {
    const error = await failure(shell(undefined, path.join(base, 'missing')));

    expect(error).toMatchObject({
      code: 'cannot-start',
      message: 'sh could not be started (ENOENT): the working directory is missing',
    });
  });

  test('an empty or relative PATH entry is not searched, although the working directory has the program', async () => {
    const cwd = process.cwd();
    onTestFinished(() => {
      process.chdir(cwd);
      vi.unstubAllEnvs();
    });
    plant('tool', 'true');
    process.chdir(base);
    vi.stubEnv('PATH', ':.:');

    expect(await anywhere.find('tool')).toBeUndefined();
  });

  test.each([5, NaN, true, null, {}, 'a\ud800b'])('args refuses %o in the place of a string', (value) => {
    const refusal = expect.objectContaining({ code: 'invalid-argument' });

    expect(() => args`${value as never}`).toThrow(refusal);
    expect(() => args`--option=${value as never}`).toThrow(refusal);
  });

  test('timeoutMs and maxBytes are checked before anything starts', async () => {
    const program = await script('echo > started');
    const session = await shell();
    const input = vi.fn(() => '');
    const wrong: object[] = [
      ...[0, -1, 0.5, NaN, 2 ** 31, '10', null].map((timeoutMs) => ({ timeoutMs })),
      ...[-1, 2.5, NaN, 2 ** 53, '10', null].map((maxBytes) => ({ maxBytes })),
    ];

    const errors: SecureProcessError[] = [];
    for (const limit of wrong) {
      errors.push(await failure(run(program, args``, { ...basic, ...limit })));
      errors.push(await failure(session.exchange(input, { ...limits, ...limit })));
    }

    expect(errors.map((e) => e.code)).toEqual(errors.map(() => 'invalid-argument'));
    expect(fs.existsSync(path.join(base, 'started'))).toBe(false);
    expect(input).not.toHaveBeenCalled();
  });

  test('on Windows every start is refused', async () => {
    const program = await script('true');
    const platform = process.platform;
    onTestFinished(() => void Object.defineProperty(process, 'platform', { value: platform }));
    Object.defineProperty(process, 'platform', { value: 'win32' });

    const errors = [await failure(run(program, args``, basic)), await failure(sessionOf(program))];

    expect(errors.map((e) => [e.code, e.message])).toEqual([
      ['cannot-start', 'script could not be started: Windows is not supported'],
      ['cannot-start', 'script could not be started: Windows is not supported'],
    ]);
  });

  test('an abort that has fired leaves the session usable, and a later one closes it', async () => {
    const session = await shell();
    const controller = new AbortController();
    const input = vi.fn(() => '');

    const before = await failure(session.exchange(input, { ...limits, signal: AbortSignal.abort('why') }));
    const halfPair = await failure(session.exchange(() => '\ud800', limits));
    const call = failure(
      session.exchange(() => 'echo $$ > pid; /bin/sleep 60\n', { ...limits, signal: controller.signal }),
    );
    const pid = Number((await written('pid'))[0]);
    controller.abort('why');
    const during = await call;

    expect(before).toMatchObject({ code: 'aborted', cause: 'why' });
    expect(input).not.toHaveBeenCalled();
    expect(halfPair.message).toBe('sh not an argument this module accepts: input is not Unicode text');
    expect(during).toMatchObject({ code: 'aborted', cause: 'why' });
    expect(session.closed).toBe(true);
    expect(isRunning(pid)).toBe(false);
  });

  test('a stop sends nothing but SIGKILL, to the group and to each process by its own number', async () => {
    const session = await shell();
    const answer = await session.exchange(
      (marker) => `/bin/sh -c 'echo $PPID $$; ${end(marker).trim()}; exec /bin/sleep 60' &\n`,
      limits,
    );
    const [leader, job] = (answer.truncated ? '' : answer.stdout).split(' ').map(Number);
    const kill = vi.spyOn(process, 'kill');
    onTestFinished(() => kill.mockRestore());

    await session.close();

    expect(kill).toHaveBeenCalledWith(-leader!, 'SIGKILL');
    expect(kill).toHaveBeenCalledWith(job, 'SIGKILL');
    expect(kill).not.toHaveBeenCalledWith(expect.anything(), 'SIGTERM');
  });

  test('a stop finds a process in the session of the child that has left the group and lost its parent', async ({
    skip,
  }) => {
    skip((await anywhere.find('timeout')) === undefined, 'no timeout on the PATH');
    const session = await shell({ kind: 'host-without', names: [] });
    // timeout makes a group of its own, and the shell in brackets is gone at once.
    await session.exchange(
      (marker) => `(timeout 60 /bin/sh -c "echo \\$\\$ > pid; exec /bin/sleep 60" &); ${end(marker)}`,
      limits,
    );
    const pid = Number((await written('pid'))[0]);

    await session.close();

    expect(isRunning(pid)).toBe(false);
  });

  test('a stop finds what starts while it lists the processes', async ({ skip }) => {
    skip((await anywhere.find('timeout')) === undefined, 'no timeout on the PATH');
    const session = await shell({ kind: 'host-without', names: [] });
    const job =
      'timeout 60 /bin/sh -c "echo > late; echo > ready; while :; do (sleep 0.3; echo >> late) & /bin/true; done" & ';
    await session.exchange((marker) => job + end(marker), limits);
    await written('ready');

    await session.close();

    const before = fs.statSync(path.join(base, 'late')).size;
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(fs.statSync(path.join(base, 'late')).size).toBe(before);
  });

  test('a /proc of another pid namespace is not used, so nobody outside the group gets a signal', async ({
    skip,
  }) => {
    skip((await anywhere.find('setsid')) === undefined, 'no setsid on the PATH');
    const session = await shell({ kind: 'host-without', names: [] });
    await session.exchange(
      (marker) => `setsid /bin/sh -c "echo \\$\\$ > pid; exec /bin/sleep 60" & ${end(marker)}`,
      limits,
    );
    const pid = Number((await written('pid'))[0]);
    onTestFinished(() => {
      vi.restoreAllMocks();
      syncBuiltinESMExports();
      process.kill(pid, 'SIGKILL');
    });
    vi.spyOn(mutableFS, 'readlinkSync').mockReturnValue('1');
    syncBuiltinESMExports();

    await session.close();

    expect(isRunning(pid)).toBe(true);
  });

  test('when the host process exits, the children and what they started are stopped, also outside the group', async ({
    skip,
  }) => {
    skip((await anywhere.find('setsid')) === undefined, 'no setsid on the PATH');
    const others = process.listeners('exit');
    const session = await shell({ kind: 'host-without', names: [] });
    await session.exchange(
      (marker) =>
        `echo $$ > pids; setsid /bin/sh -c "echo \\$\\$ >> pids; exec /bin/sleep 60" & ${end(marker)}`,
      limits,
    );
    const pids = (await written('pids', 2)).slice(0, 2).map(Number);

    for (const hook of process.listeners('exit')) if (!others.includes(hook)) hook(0);

    await vi.waitFor(() => expect(pids.map(isRunning)).toEqual([false, false]), { timeout: LONG_MS });
  });

  test('when a signal kills the host process, the child is stopped', async () => {
    onTestFinished(() => {
      vi.restoreAllMocks();
      syncBuiltinESMExports();
    });
    const spawn = vi.spyOn(mutableCP, 'spawn');
    syncBuiltinESMExports();
    const ended = failure(run(await script('echo > started; exec /bin/sleep 60'), args``, basic));
    await written('started');

    // The end of this process would close the pipes that it holds.
    spawn.mock.results.at(-1)!.value.stdin.destroy();

    expect(await ended).toMatchObject({ code: 'killed' });
  });
});

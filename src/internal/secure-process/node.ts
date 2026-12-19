/**
 * The one way to start a process and to signal one. There is no shell, no bare program name, no inherited environment
 * and no call without a time limit and a cap on the output.
 * POSIX only: on Windows every start is refused.
 */
import { child_process as cp, crypto, fs, path as nodePath } from '../node';
import { SecureFSError, SubprocessPath, TrustedPath, insideAny, resolveTrusted } from '../secure-fs/node';

const MESSAGES = {
  'invalid-argument': 'not an argument this module accepts',
  'cannot-start': 'could not be started',
  'timed-out': 'ran longer than its time limit',
  aborted: 'was aborted',
  'unexpected-exit': 'ended with an exit code that is not expected',
  killed: 'was ended by a signal',
  closed: 'is not running any more',
};
type SecureProcessErrorCode = keyof typeof MESSAGES;

/** fact: the exit code, the signal or the errno. */
type ErrorFacts = {
  fact?: string | number | undefined;
  detail?: string | undefined;
  stderr?: string;
  output?: string;
  cause?: unknown;
};

export class SecureProcessError extends Error {
  readonly code: SecureProcessErrorCode;
  /** Of unexpected-exit. */
  readonly exitCode: number | undefined;
  /** Bounded and terminal-safe. It may contain host paths. */
  readonly stderr: string;
  /** What stdout brought before an exchange failed or a run hit its time limit. Bounded and terminal-safe. */
  readonly output: string;
  /** program: the file name only. Empty in args. */
  constructor(code: SecureProcessErrorCode, program: string, facts: ErrorFacts = {}) {
    super(
      (program === '' ? '' : program + ' ') +
        MESSAGES[code] +
        (facts.fact === undefined ? '' : ' (' + facts.fact + ')') +
        (facts.detail ? ': ' + facts.detail : ''),
      facts.cause === undefined ? undefined : { cause: facts.cause },
    );
    this.name = 'SecureProcessError';
    this.code = code;
    this.exitCode = typeof facts.fact === 'number' ? facts.fact : undefined;
    this.stderr = facts.stderr ?? '';
    this.output = facts.output ?? '';
  }
}

/** file: what the kernel gets, every link followed. argv0: what the program is told its name is. */
type ProgramParts = { file: string; argv0: string; name: string };

/** A program file to run. Only Programs makes one. */
class Program {
  #parts: ProgramParts;
  constructor(parts: ProgramParts) {
    this.#parts = parts;
  }
  get parts(): ProgramParts {
    return this.#parts;
  }
}
export type { Program };

/** Name, if it is a literal or a union of literals. never for string. Nothing looks at run time. */
type Literal<Name extends string> =
  Name extends unknown ?
    Record<never, never> extends Record<Name, unknown> ?
      never
    : Name
  : never;

/** Makes every Program, none from a directory that untrusted parties can write. It looks at no "#!" line and no cwd. */
export class Programs {
  #notInside: TrustedPath[];
  private constructor(dirs: TrustedPath[]) {
    this.#notInside = dirs;
  }

  /** dirs: what untrusted parties can write, such as the workdir. */
  static notInside(dirs: TrustedPath[]): Programs {
    return new Programs(dirs);
  }

  /** A fixed absolute path, such as /bin/bash. It must not lead into a notInside directory or through a link in one. */
  async at<const Path extends string>(path: Literal<Path>): Promise<Program> {
    const name = nodePath.basename(path);
    if (!path.startsWith('/')) throw invalid('the program is not an absolute path', name);
    const untrusted = await this.#untrusted(name);
    const places = await placesOf(path).catch((e) => {
      throw cannotStart(name, { errno: errnoOf(e) });
    });
    if (untrusted(places))
      throw invalid('the program is inside a notInside directory, or a link on the way to it is', name);
    return new Program({ file: places[0]!, argv0: path, name });
  }

  /** The first program of that name on the host PATH, or undefined. What at would refuse is passed over. */
  async find<const Name extends string>(name: Literal<Name>): Promise<Program | undefined> {
    const untrusted = await this.#untrusted(name);
    for (const dir of keptEntries('PATH', process.env['PATH'] ?? '')) {
      // Not path.join, which takes out a '..' before the links in front of it are followed.
      const places = await placesOf(dir + '/' + name).catch(() => undefined);
      if (places !== undefined && !untrusted(places) && (await isExecutableFile(places[0]!)))
        return new Program({ file: places[0]!, argv0: name, name });
    }
    return undefined;
  }

  /** Whether one of these places is inside one of the directories. */
  async #untrusted(name: string): Promise<(places: string[]) => boolean> {
    const inside = await insideAny(this.#notInside).catch(() => {
      throw invalid('a notInside directory could not be resolved', name);
    });
    return (places) => places.some(inside);
  }
}

/** An argument list that only the args tag can build. */
class Args {
  #list: readonly string[];
  constructor(list: readonly string[]) {
    this.#list = list;
  }
  get list(): readonly string[] {
    return this.#list;
  }
}
export type { Args };

/**
 * A template tag. The literal text is split on whitespace and trusted. Each value is one argument and meets no shell.
 * A value that starts with '-' is refused unless literal text is attached in front of it: --regexp=${pattern}.
 */
export function args(
  strings: TemplateStringsArray,
  ...values: (string | TrustedPath | SubprocessPath)[]
): Args {
  const list: string[] = [];
  strings.forEach((literal, i) => {
    const words = literal.split(/[ \t\n\v\f\r]+/);
    // The first word touches the value before it, the last word touches the value after it.
    if (i > 0 && (words.shift() !== '' || (words.length === 0 && i < values.length))) {
      throw invalid('value ' + i + ' must be followed by whitespace');
    }
    const prefix = i < values.length ? words.pop()! : '';
    list.push(...words.filter((word) => word !== ''));
    if (i === values.length) return;
    const value = values[i];
    const position = 'value ' + (i + 1);
    const text = value instanceof TrustedPath || value instanceof SubprocessPath ? value.value : value;
    // A value from JSON that nobody looked at can be a number or a list, and the rules below are about strings.
    if (typeof text !== 'string')
      throw invalid(position + ' is not a string, a TrustedPath or a SubprocessPath');
    if (text.includes('\0')) throw invalid(position + ' contains a NUL');
    if (/\p{Cs}/u.test(text)) throw invalid(position + ' is not Unicode text');
    // With nothing but dashes in front, the value would choose the option.
    if (/^-+$/.test(prefix)) throw invalid(position + ' would name the option itself');
    if (prefix === '' && text.startsWith('-')) {
      throw invalid(
        position + " starts with '-'. Attach it to literal text, as in --option=${value} or ./${value}",
      );
    }
    list.push(prefix + text);
  });
  return new Args(list);
}

/**
 * What the child of a Session sees. PATH and the loader's variables lose their empty and relative entries.
 * What a program reads for itself (PYTHONPATH, BASH_ENV) is handed on.
 */
export type Env =
  /** The host's variables without names. An entry is a name, or a prefix that ends in '*'. This is no boundary. */
  | { kind: 'host-without'; names: string[]; add?: Record<string, string> }
  /** These, and a PATH if they have none. Here and in add, an empty name, '=' in a name and a NUL are refused. */
  | { kind: 'exactly'; vars: Record<string, string> };

type RunOptions<Exits extends Record<number, string>> = {
  cwd: TrustedPath | SubprocessPath;
  timeoutMs: number;
  /** The cap on stdout. At the cap the child is stopped, and the result is the head. */
  maxBytes: number;
  /** The expected exit codes, and what each one means: { 0: 'found', 1: 'nothing' }. Any other one throws. */
  exits: Exits;
  signal?: AbortSignal | undefined;
};
/** A cut result has a head and no stdout, so that it cannot be read as a whole one. */
type RunResult<Exits extends Record<number, string>> =
  | { exit: Exits[keyof Exits]; stdout: string }
  | { exit: 'truncated'; head: string };

/** Starts the program with an empty stdin, a short list of variables and a fixed PATH, and waits for its end. */
export async function run<const Exits extends Record<number, string>>(
  program: Program,
  args: Args,
  options: RunOptions<Exits>,
): Promise<RunResult<Exits>> {
  const name = program.parts.name;
  checkTimeout(options.timeoutMs, name);
  checkMaxBytes(options.maxBytes, name);
  if (options.signal?.aborted)
    throw new SecureProcessError('aborted', name, { cause: options.signal.reason });

  const child = new Child(program.parts, args, { env: minimalEnv(), cwd: options.cwd, isSession: false });
  const stdout = new Head(options.maxBytes);
  const stderr = new Head(STDERR_MAX_BYTES);
  let stopped: 'timed-out' | 'aborted' | 'full' | undefined;
  const stop = (why: NonNullable<typeof stopped>): void => {
    stopped ??= why;
    child.stop();
  };
  const unlimit = limits(options, stop);
  child.proc?.stdout?.on('data', (chunk: Buffer) => {
    stdout.add(chunk);
    if (stdout.overflowed) stop('full');
  });
  // Read to the end even when full, so that a noisy child never blocks on a full pipe.
  child.proc?.stderr?.on('data', (chunk: Buffer) => stderr.add(chunk));
  const ending = await child.ended;
  unlimit();

  const facts = { stderr: stderr.text() };
  if ('errno' in ending) throw cannotStart(name, ending);
  if (stopped === 'aborted')
    throw new SecureProcessError('aborted', name, { ...facts, cause: options.signal?.reason });
  if (stopped === 'timed-out')
    throw new SecureProcessError('timed-out', name, { ...facts, output: stdout.text() });
  if (stopped === 'full') return { exit: 'truncated', head: stdout.text() };
  if (ending.code === null)
    throw new SecureProcessError('killed', name, { ...facts, fact: ending.signal ?? 'unknown' });
  if (!Object.hasOwn(options.exits, ending.code))
    throw new SecureProcessError('unexpected-exit', name, { ...facts, fact: ending.code });
  return { exit: options.exits[ending.code as keyof Exits], stdout: stdout.text() };
}

type SessionOptions = { env: Env; cwd: TrustedPath | SubprocessPath };
type ExchangeOptions = { maxBytes: number; timeoutMs: number; signal?: AbortSignal | undefined };
/** rest: what follows the marker on its line of stdout. The cap counts for each stream, and the head is kept. */
type Exchange =
  | { stdout: string; stderr: string; rest: string; truncated: false }
  | { stdoutHead: string; stderrHead: string; rest: string; truncated: true };

/** A program that stays, such as a shell, and answers one exchange after the other. */
export class Session {
  #name: string;
  #child: Child;
  #closed = false;
  #waiting:
    | { stdout: Answer; stderr: Answer; resolve: () => void; reject: (e: SecureProcessError) => void }
    | undefined;
  #turn: Promise<unknown> = Promise.resolve();

  private constructor(program: Program, args: Args, options: SessionOptions) {
    this.#name = program.parts.name;
    const child = new Child(program.parts, args, {
      env: sessionEnv(options.env),
      cwd: options.cwd,
      isSession: true,
    });
    this.#child = child;
    for (const name of ['stdout', 'stderr'] as const)
      child.proc?.[name]?.on('data', (chunk: Buffer) => {
        const waiting = this.#waiting;
        // Output that nobody waits for, such as a background job's, is read and dropped, so that its writer never blocks.
        waiting?.[name].add(chunk);
        if (waiting?.stdout.rest !== undefined && waiting.stderr.rest !== undefined) waiting.resolve();
      });
    void child.ended.then((ending) => {
      const fact = 'errno' in ending ? ending.errno : ending.code ?? ending.signal ?? 'unknown';
      return this.#stop(typeof fact === 'number' ? 'unexpected-exit' : 'killed', { fact });
    });
  }

  /** Rejects if the child cannot be started. */
  static async start(program: Program, args: Args, options: SessionOptions): Promise<Session> {
    const session = new Session(program, args, options);
    if (session.#child.proc?.pid === undefined) {
      const ending = await session.#child.ended;
      if ('errno' in ending) throw cannotStart(session.#name, ending);
    }
    return session;
  }

  /** True from a time limit, an abort, close() or the exit of the child on. */
  get closed(): boolean {
    return this.#closed || this.#child.exited;
  }

  /**
   * Writes what input returns, then reads stdout and stderr, each up to the marker and the end of its line.
   * Calls run one at a time. A time limit, an abort or the end of the child closes the session.
   */
  exchange(input: (marker: string) => string, options: ExchangeOptions): Promise<Exchange> {
    const answer = this.#turn.then(() => this.#exchange(input, options));
    this.#turn = answer.then(() => {}).catch(() => {});
    return answer;
  }

  /** Stops the child and what it started, any number of times. Settles once they are gone, and never rejects. */
  close(): Promise<void> {
    return this.#stop('closed');
  }

  async #exchange(input: (marker: string) => string, options: ExchangeOptions): Promise<Exchange> {
    checkTimeout(options.timeoutMs, this.#name);
    checkMaxBytes(options.maxBytes, this.#name);
    // Nothing has been written yet, so the session is still good for the next call.
    if (options.signal?.aborted)
      throw new SecureProcessError('aborted', this.#name, { cause: options.signal.reason });
    // Fresh for every call, and nothing in it needs quoting in a shell. This rules out a match by accident, not one on
    // purpose: the child can read the marker, and so can whatever an earlier call left running.
    const marker = 'end-' + crypto.randomBytes(16).toString('hex');
    const text = input(marker);
    if (/\p{Cs}/u.test(text)) throw invalid('input is not Unicode text', this.#name);
    if (this.closed) {
      await this.#stop('closed');
      throw new SecureProcessError('closed', this.#name);
    }
    const stdout = new Answer(marker, options.maxBytes);
    const stderr = new Answer(marker, options.maxBytes);
    let unlimit = (): void => {};
    try {
      await new Promise<void>((resolve, reject) => {
        this.#waiting = { stdout, stderr, resolve, reject };
        unlimit = limits(options, (why) => void this.#stop(why, { cause: options.signal?.reason }));
        this.#child.proc!.stdin!.write(text);
      });
    } finally {
      unlimit();
      this.#waiting = undefined;
    }
    const rest = stdout.rest!;
    return stdout.output.overflowed || stderr.output.overflowed ?
        { stdoutHead: stdout.text(), stderrHead: stderr.text(), rest, truncated: true }
      : { stdout: stdout.text(), stderr: stderr.text(), rest, truncated: false };
  }

  /** The exchange in flight hears why once the stop is over. Its output ends here. */
  #stop(why: SecureProcessErrorCode, facts: ErrorFacts = {}): Promise<void> {
    const gone = this.#child.ended.then(() => {});
    if (this.#closed) return gone;
    this.#closed = true;
    this.#child.stop();
    const waiting = this.#waiting;
    this.#waiting = undefined;
    if (waiting) {
      const texts = { output: waiting.stdout.text(), stderr: waiting.stderr.text() };
      const failure = new SecureProcessError(why, this.#name, { ...facts, ...texts });
      void gone.then(() => waiting.reject(failure));
    }
    return gone;
  }
}

type Ending =
  | { code: number | null; signal: NodeJS.Signals | null }
  | { errno: string | undefined; detail?: string };
/** isSession: stdin is a pipe, and a stop also finds what has left the group. Else stdin is empty. */
type ChildOptions = { env: Vars; cwd: TrustedPath | SubprocessPath; isSession: boolean };

// The children have a session of their own, so the end of the host does not reach them by itself. The exit hook stops
// them, and the watchdogs do if a signal kills the host: a signal handler would change what the signal does to it.
const live = new Set<Child>();
const stopAll = (): void => {
  sweep([...live], LINUX ? procTable : () => []);
};

/**
 * A listing misses what starts while it is made. So on Linux another one follows until it adds nothing, because a
 * process that got SIGKILL starts no more.
 */
function sweep(children: Child[], list: () => Proc[]): void {
  const end = performance.now() + REAP_MS;
  let more = true;
  while (more) {
    const table = list();
    more = children.map((child) => child.sweep(table)).includes(true) && LINUX && performance.now() < end;
  }
}

function warnWatchdog(error: unknown): void {
  process.emitWarning(
    `Could not start process watchdog; cleanup on parent-process exit is unavailable: ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
}

/** One spawned process and what it started. */
class Child {
  readonly proc: cp.ChildProcess | undefined;
  /** Settles once the child is gone and its output has been read. Never rejects. */
  readonly ended: Promise<Ending>;
  /** True from the moment the child itself is gone, even if something else still holds its pipes. */
  exited = false;
  #end!: (ending: Ending) => void;
  #stopping: Promise<void> | undefined;
  #isSession: boolean;
  /** Kills the group once this process is gone. */
  #watchdog: cp.ChildProcess | undefined;
  /** What the sweep signaled, by pid. */
  #found = new Map<number, Proc>();

  constructor(program: ProgramParts, args: Args, options: ChildOptions) {
    this.ended = new Promise((resolve) => (this.#end = resolve));
    this.#isSession = options.isSession;
    if (process.platform === 'win32') {
      this.exited = true;
      this.#end({ errno: undefined, detail: 'Windows is not supported' });
      return;
    }
    const cwd = options.cwd.value;
    try {
      this.proc = cp.spawn(program.file, [...args.list], {
        argv0: program.argv0,
        cwd,
        env: options.env,
        // A new session: the child leads a group that can be signaled as one, and has no terminal to prompt on.
        detached: true,
        stdio: [options.isSession ? 'pipe' : 'ignore', 'pipe', 'pipe'],
        shell: false,
      });
    } catch (e) {
      this.#fail(errnoOf(e), cwd);
      return;
    }
    const proc = this.proc;
    proc.once('error', (e) => this.#fail(errnoOf(e), cwd));
    if (proc.pid === undefined) return;
    // A stream error with no listener would end the host process. A broken pipe only means that the child went away.
    for (const pipe of proc.stdio) pipe?.on('error', () => {});
    if (live.size === 0) process.on('exit', stopAll);
    live.add(this);
    proc.once('exit', (code, signal) => {
      this.exited = true;
      // What the child wrote last is still in the pipes, and they end once it is read. Only a process that no sweep
      // finds can keep them open.
      const drain = setTimeout(() => this.#destroyPipes(), DRAIN_MS);
      const read = new Promise((resolve) => proc.once('close', resolve));
      void Promise.all([read, this.#stopTree()]).then(() => {
        clearTimeout(drain);
        this.#finish({ code, signal });
      });
    });
    try {
      // Its stdin ends when this process does, whatever ends it.
      this.#watchdog = cp.spawn('/bin/sh', ['-c', 'read _; kill -KILL -$0', String(proc.pid)], {
        cwd: '/',
        env: {},
        detached: true,
        stdio: ['pipe', 'ignore', 'ignore'],
      });
      this.#watchdog.once('error', warnWatchdog);
    } catch (error) {
      warnWatchdog(error);
    }
  }

  /** Stops the child and what it started, any number of times. */
  stop(): void {
    // The pipes stay open until the end: a writer would die of a broken pipe, and the shell that started it would go on.
    if (this.proc?.pid !== undefined) void this.#stopTree().then(() => this.#destroyPipes());
  }

  /**
   * Sends SIGKILL to the group and to every process in the table that descends from the leader or (Linux) is in its
   * session. For a Session, returns whether one of them is new.
   */
  sweep(table: Proc[]): boolean {
    const leader = this.proc!.pid!;
    // Until the leader is reaped the number is ours. After that it stays reserved while its group or its session has
    // members, so a process that answers to it now is a stranger.
    const ours = !this.exited || !send(leader, 0);
    const found = new Map<number, Proc>();
    for (let before = -1; before !== found.size; ) {
      before = found.size;
      for (const proc of table) {
        if (found.has(proc.ppid) || (ours && (proc.ppid === leader || proc.session === leader)))
          found.set(proc.pid, proc);
      }
    }
    const before = this.#found;
    this.#found = new Map([...before, ...found]);
    // To each by its own number as well, or one that leaves the group right after the listing would get none.
    // One that belongs to another user does not count: it goes on, and so would the listings.
    const sent = (ours ? [-leader, ...found.keys()] : []).filter(
      (pid) => send(pid, 'SIGKILL') || !send(pid, 0),
    );
    return this.#isSession && sent.some((pid) => found.has(pid) && !before.has(pid));
  }

  /** Node's own error names the path and the arguments, so only its errno is kept. */
  #fail(errno: string | undefined, cwd: string): void {
    this.exited = true;
    // ENOENT does not say which of the two is missing. The look does not go through the thread pool: no limit of the
    // caller's covers a wait for that.
    let isDir = false;
    try {
      isDir = fs.statSync(cwd).isDirectory();
    } catch {}
    this.#end(isDir ? { errno } : { errno, detail: 'the working directory is missing' });
  }

  #finish(ending: Ending): void {
    live.delete(this);
    if (live.size === 0) process.off('exit', stopAll);
    this.#watchdog?.kill('SIGKILL');
    this.#end(ending);
  }

  #destroyPipes(): void {
    for (const pipe of this.proc?.stdio ?? []) pipe?.destroy();
  }

  #stopTree(): Promise<void> {
    return (this.#stopping ??= (async () => {
      // Once a parent is gone, nothing leads to a child that left the group, and a ps has nothing to go by.
      const listed = this.#isSession && (LINUX || !this.exited);
      const table = listed && !LINUX ? await psTable() : [];
      sweep([this], listed && LINUX ? procTable : () => table);
      // So that the leader and what was listed are gone when the call returns. A process that is stuck in the kernel
      // does not die on time, and the caller's time limit still has to hold.
      const end = performance.now() + REAP_MS;
      while (this.#left() && performance.now() < end)
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      if (!this.exited) this.#finish({ code: null, signal: null });
    })());
  }

  /** Whether the leader, or something that the sweep signaled, is still running. */
  #left(): boolean {
    // A process that has ended answers to signal 0 until it is reaped, and in a container nobody may ever reap it.
    // So Linux looks at the state.
    const runs = ({ pid, start }: Proc): boolean => {
      const proc = LINUX ? readProc(pid) : undefined;
      return LINUX ? proc?.start === start && !proc.over : send(pid, 0);
    };
    return !this.exited || [...this.#found.values()].some(runs) || (!LINUX && send(-this.proc!.pid!, 0));
  }
}

/** start tells a process from a later one with the same pid. over: it has ended and only waits to be reaped. */
type Proc = { pid: number; ppid: number; session: number; start: string; over: boolean };

function readProc(pid: number | string): Proc | undefined {
  try {
    const stat = fs.readFileSync('/proc/' + pid + '/stat', 'latin1');
    // The name, in brackets, can hold anything. After the last bracket come the state, the parent, the group and the
    // session. The start time is the 20th.
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    return {
      pid: Number(pid),
      ppid: Number(fields[1]),
      session: Number(fields[3]),
      start: fields[19]!,
      over: fields[0] === 'Z' || fields[0] === 'X',
    };
  } catch {
    return undefined; // it is gone
  }
}

/** Linux. Starts no process and does not wait, so the exit hook can use it too. */
function procTable(): Proc[] {
  try {
    // A /proc that was mounted for another pid namespace has other numbers for the same processes, so a signal would
    // go to a stranger.
    if (fs.readlinkSync('/proc/self') !== String(process.pid)) return [];
    return fs.readdirSync('/proc').flatMap((name) => (/^\d+$/.test(name) ? readProc(name) ?? [] : []));
  } catch {
    return [];
  }
}

/** Elsewhere. Some ps read "pid=,ppid=" as one column with a heading, so each has its own -o. */
function psTable(): Promise<Proc[]> {
  return new Promise<Proc[]>((resolve) => {
    const options = {
      cwd: '/',
      env: { LC_ALL: 'C', TZ: 'UTC' },
      timeout: PS_MS,
      killSignal: 'SIGKILL',
    } as const;
    cp.execFile('/bin/ps', ['-A', '-o', 'pid=', '-o', 'ppid=', '-o', 'lstart='], options, (_error, stdout) =>
      resolve(
        [...stdout.matchAll(/^\s*(\d+)\s+(\d+)\s+(.+)$/gm)].map(([, pid, ppid, start]) => ({
          pid: Number(pid),
          ppid: Number(ppid),
          session: -1,
          start: start!,
          over: false,
        })),
      ),
    );
  }).catch(() => []);
}

/** False: it did not get the signal. With 0, which only asks: nobody is there. */
function send(pid: number, signal: NodeJS.Signals | 0): boolean {
  if (!(Math.abs(pid) > 1)) return false; // 0 is this process's own group, 1 is init, -1 is everything this user runs
  try {
    return process.kill(pid, signal);
  } catch (e) {
    return signal === 0 && errnoOf(e) === 'EPERM'; // somebody is there, and belongs to another user
  }
}

type Vars = Record<string, string | undefined>;

// Node adds NODE_V8_COVERAGE from its own environment unless the map has the key. A key with no value is not passed on.
const firstVars = (): Vars => ({ PATH: FALLBACK_PATH, NODE_V8_COVERAGE: undefined });

/** A short allow-list and a fixed PATH. No HOME. */
function minimalEnv(): Vars {
  const vars = firstVars();
  for (const name of ['LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'TMPDIR']) vars[name] = process.env[name];
  return vars;
}

function sessionEnv(env: Env): Vars {
  for (const [name, value] of Object.entries(env.kind === 'exactly' ? env.vars : env.add ?? {})) {
    if (/^$|[=\0]/.test(name) || value.includes('\0'))
      throw invalid("a variable has an empty name, '=' or a NUL in its name, or a NUL in its value");
  }
  const given =
    env.kind === 'exactly' ?
      env.vars
    : {
        ...Object.fromEntries(
          Object.entries(process.env).filter(
            ([name]) =>
              !env.names.some((entry) =>
                entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : name === entry,
              ),
          ),
        ),
        ...env.add,
      };
  const vars = firstVars();
  for (const [name, value] of Object.entries(given)) {
    // A variable of the loader's of which nothing is left is not passed on.
    vars[name] =
      name === 'PATH' || LOADER_PATH.test(name) || LOADER_FILES.test(name) ?
        keptEntries(name, value!).join(':') || (name === 'PATH' ? FALLBACK_PATH : undefined)
      : value;
  }
  return vars;
}

// Where the loader looks for the libraries of a program, and which files it pulls in, before the program runs a line of
// its own. The DYLD_ names are those of macOS.
const LOADER_PATH = /^(LD_LIBRARY|DYLD_([A-Z]+_)?(LIBRARY|FRAMEWORK))_PATH$/;
const LOADER_FILES = /^(LD_PRELOAD|LD_AUDIT|DYLD_INSERT_LIBRARIES)$/;

/**
 * An empty or relative entry means the working directory. glibc takes ';' in its search path too, ' ' in LD_PRELOAD.
 * It looks for a file name with no slash on that path, not in the working directory, so it stays.
 */
const keptEntries = (name: string, value: string): string[] =>
  value
    .split(
      LOADER_PATH.test(name) ? /[:;]/
      : name === 'LD_PRELOAD' ? /[: ]/
      : ':',
    )
    .filter((entry) => entry.startsWith('/') || (/^LD_(PRELOAD|AUDIT)$/.test(name) && /^[^/]+$/.test(entry)));

// String sequences (DCS, SOS, OSC, PM, APC) end at BEL, at ST or with their line, so none swallows the rest.
// Every ESC and C1 character is matched by some branch, so the text that is left cannot form a sequence again.
const UNPRINTABLE = new RegExp(
  [
    '\\x1b[PX\\]^_][^\\x07\\x1b\\x9c\\n]*(?:\\x07|\\x1b\\\\|\\x9c)?',
    '\\x1b\\[[0-?]*[ -/]*[@-~]', // CSI
    '\\x1b[ -/]*[0-~]', // every other escape
    '[\\x00-\\x08\\x0b-\\x1f\\x7f-\\x9f]', // control characters, except tab and newline
  ].join('|'),
  'g',
);

const toText = (bytes: Uint8Array): string =>
  new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).replace(UNPRINTABLE, '');

/** Keeps the first bytes and counts the rest as overflow. */
class Head {
  #chunks: Buffer[] = [];
  #room: number;
  overflowed = false;
  constructor(maxBytes: number) {
    this.#room = maxBytes;
  }
  add(chunk: Buffer): void {
    if (chunk.length > this.#room) this.overflowed = true;
    if (this.#room === 0) return;
    this.#chunks.push(chunk.subarray(0, this.#room));
    this.#room -= Math.min(chunk.length, this.#room);
  }
  text(): string {
    return toText(Buffer.concat(this.#chunks));
  }
}

/** What one stream brings of an exchange. */
class Answer {
  /** What came before the marker. */
  readonly output: Head;
  /** What follows the marker on its line, once the line is over. */
  rest: string | undefined;
  #marker: string;
  /** From the marker on. Until it comes, the last bytes, which may be its start. */
  #held: Buffer = Buffer.alloc(0);
  constructor(marker: string, maxBytes: number) {
    this.output = new Head(maxBytes);
    this.#marker = marker;
  }
  add(chunk: Buffer): void {
    if (this.rest !== undefined) return;
    const bytes = Buffer.concat([this.#held, chunk]);
    const at = bytes.indexOf(this.#marker);
    const before = at < 0 ? Math.max(0, bytes.length - this.#marker.length + 1) : at;
    this.output.add(bytes.subarray(0, before));
    this.#held = bytes.subarray(before);
    if (at < 0) return;
    const line = this.#held.subarray(this.#marker.length, this.#marker.length + REST_MAX_BYTES);
    const end = line.indexOf('\n');
    if (end >= 0 || line.length === REST_MAX_BYTES)
      this.rest = toText(line.subarray(0, end < 0 ? line.length : end));
  }
  /** The output. If the marker never came, all that did. */
  text(): string {
    if (!this.#held.includes(this.#marker)) this.output.add(this.#held);
    return this.output.text();
  }
}

function checkTimeout(timeoutMs: unknown, program: string): void {
  if (typeof timeoutMs !== 'number' || !(timeoutMs >= 1 && timeoutMs <= MAX_TIMEOUT_MS)) {
    throw invalid('timeoutMs must be a number from 1 to ' + MAX_TIMEOUT_MS, program);
  }
}

/** 0 is a cap like any other. */
function checkMaxBytes(maxBytes: unknown, program: string): void {
  if (!(Number.isSafeInteger(maxBytes) && (maxBytes as number) >= 0))
    throw invalid('maxBytes must be a whole number that is not negative', program);
}

function limits(
  options: { timeoutMs: number; signal?: AbortSignal | undefined },
  stop: (why: 'timed-out' | 'aborted') => void,
): () => void {
  // After a busy event loop the timer runs before the pipes are read, and the child may be done.
  let late: NodeJS.Immediate | undefined;
  const timer = setTimeout(() => (late = setImmediate(() => stop('timed-out'))), options.timeoutMs);
  const onAbort = (): void => stop('aborted');
  options.signal?.addEventListener('abort', onAbort, { once: true });
  return () => {
    clearTimeout(timer);
    clearImmediate(late);
    options.signal?.removeEventListener('abort', onAbort);
  };
}

const invalid = (detail: string, program = ''): SecureProcessError =>
  new SecureProcessError('invalid-argument', program, { detail });
const cannotStart = (
  name: string,
  ending: { errno: string | undefined; detail?: string },
): SecureProcessError =>
  new SecureProcessError('cannot-start', name, { fact: ending.errno, detail: ending.detail });
const errnoOf = (e: unknown): string | undefined =>
  e instanceof SecureFSError ? e.errno : (e as NodeJS.ErrnoException)?.code;

async function isExecutableFile(path: string): Promise<boolean> {
  const st = await fs.promises.stat(path).catch(() => undefined);
  if (!st?.isFile()) return false;
  return fs.promises.access(path, fs.constants.X_OK).then(
    () => true,
    () => false,
  );
}

/** Where a path leads, then where each link on the way sits. Fails if nothing is there. */
async function placesOf(path: string): Promise<string[]> {
  await fs.promises.stat(path);
  return resolveTrusted(path);
}

const LINUX = globalThis.process?.platform === 'linux';
const STDERR_MAX_BYTES = 8 * 1024;
const REST_MAX_BYTES = 1024;
const MAX_TIMEOUT_MS = 2 ** 31 - 1; // setTimeout turns anything larger into 1 ms
const DRAIN_MS = 2000; // how long a process outside the group may hold the pipes open after the child has exited
const REAP_MS = 2000; // how long what got SIGKILL has to disappear before the call returns without it
const POLL_MS = 20; // how often that wait looks whether they are gone
const PS_MS = 500; // how long the listing may take where it needs a process of its own
// The PATH of every child process of run, and of a session with nothing left of its own. To glibc and to bash an empty
// PATH means the working directory, and without one bash takes the PATH it was built with.
const FALLBACK_PATH = '/usr/bin:/bin';

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TrustedPath } from '../../../src/internal/secure-fs/node';
import * as secureProcess from '../../../src/internal/secure-process/node';

// Runs the cases of cases.json. The types below are its format. What the child got is read back from a file that it
// writes, because the module takes escape sequences and control characters out of output.

type Value =
  | { value: string }
  | { attached: string; value: string }
  | { path: string }
  | { listAsValue: string[] };
type Part = { literal: string } | Value;
type ArgsCase = {
  name: string;
  /** This port meets every word. */
  requires?: string[];
  parts?: Part[];
  template?: string[];
  values?: Value[];
  argv?: string[];
  refused?: true;
};
type EnvCase = {
  name: string;
  requires?: string[];
  host: Record<string, string>;
  call: { kind: 'run' } | secureProcess.Env;
  sees?: Record<string, string>;
  refused?: true;
};
type ProgramsCase = {
  name: string;
  requires?: string[];
  host: Record<string, string>;
  notInside?: string[];
  find?: string;
  at?: string;
  parts?: Part[];
  prints?: string;
  answer?: 'none' | 'cannot-start';
  refused?: true;
};
type CleanCase = { name: string; hex: string; maxBytes?: number; text?: string; head?: string };
type MarkerCase = {
  name: string;
  stdout: string[];
  stderr: string[];
  pause?: true;
  maxBytes: number;
  answer: object;
};
type TreeEntry =
  | { dir: string }
  | { link: string; to: string }
  | { file: string; script: string; executable: boolean };
export type Table = {
  tree: TreeEntry[];
  args: ArgsCase[];
  env: EnvCase[];
  programs: ProgramsCase[];
  clean: CleanCase[];
  marker: MarkerCase[];
};
type Outcome = { got: unknown; want: unknown };

export const LONG_MS = 20_000; // ends a call that hangs, and measures nothing

const octal = (hex: string): string =>
  [...Buffer.from(hex, 'hex')].map((byte) => '\\' + byte.toString(8).padStart(3, '0')).join('');
const refusal = (e: unknown): 'refused' => {
  if (e instanceof secureProcess.SecureProcessError && e.code === 'invalid-argument') return 'refused';
  throw e;
};
function setHost(vars: NodeJS.ProcessEnv): void {
  for (const name of Object.keys(process.env)) delete process.env[name];
  Object.assign(process.env, vars);
}

function tag(strings: string[], values: Value[]): secureProcess.Args {
  return secureProcess.args(
    strings as unknown as TemplateStringsArray,
    ...values.map((part) =>
      'value' in part ? part.value
      : 'path' in part ? TrustedPath.trust(part.path)
      : (part.listAsValue as unknown as string),
    ),
  );
}
/** Parts stand apart, with one space between them. */
function build(parts: Part[]): secureProcess.Args {
  const strings = [''];
  parts.forEach((part, i) => {
    strings[strings.length - 1] +=
      (i > 0 ? ' ' : '') +
      ('literal' in part ? part.literal
      : 'attached' in part ? part.attached
      : '');
    if (!('literal' in part)) strings.push('');
  });
  return tag(
    strings,
    parts.filter((part): part is Value => !('literal' in part)),
  );
}

export class Runner {
  #base: string;
  #out: string;
  #sh: secureProcess.Program;
  /** Prints what the marker cases say. */
  #shell: secureProcess.Session;

  private constructor(base: string, sh: secureProcess.Program, shell: secureProcess.Session) {
    this.#base = base;
    this.#out = path.join(base, 'out');
    this.#sh = sh;
    this.#shell = shell;
  }

  static async open(tree: TreeEntry[]): Promise<Runner> {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'secure-process-')));
    for (const entry of tree) {
      if ('dir' in entry) fs.mkdirSync(path.join(base, entry.dir), { recursive: true });
      else if ('link' in entry) fs.symlinkSync(entry.to, path.join(base, entry.link));
      else {
        const mode = entry.executable ? 0o755 : 0o644;
        fs.writeFileSync(path.join(base, entry.file), '#!/bin/sh\n' + entry.script + '\n', { mode });
      }
    }
    const sh = await secureProcess.Programs.notInside([]).at('/bin/sh');
    const shell = await secureProcess.Session.start(sh, secureProcess.args``, {
      env: { kind: 'exactly', vars: {} },
      cwd: TrustedPath.trust(base),
    });
    return new Runner(base, sh, shell);
  }

  async close(): Promise<void> {
    await this.#shell.close();
    fs.rmSync(this.#base, { recursive: true });
  }

  #based<T>(value: T): T {
    return JSON.parse(JSON.stringify(value).replaceAll('${BASE}', this.#base));
  }
  #options() {
    return {
      cwd: TrustedPath.trust(this.#base),
      timeoutMs: LONG_MS,
      maxBytes: 1 << 20,
      exits: { 0: 'ok' },
    } as const;
  }
  #written(): string[] {
    return fs.readFileSync(this.#out, 'utf8').split('\0').slice(0, -1);
  }

  async args(unbased: ArgsCase): Promise<Outcome> {
    const c = this.#based(unbased);
    const want = c.refused ? 'refused' : c.argv;
    const dump = { value: 'out=$1; shift; for a; do printf "%s\\0" "$a"; done > "$out"' };
    const out = { path: this.#out };
    fs.rmSync(this.#out, { force: true });
    let built: secureProcess.Args;
    try {
      built =
        c.parts ?
          build([{ literal: '-c' }, dump, { literal: 'sh' }, out, ...c.parts])
        : tag(['-c ', ' sh ', ' ' + c.template![0], ...c.template!.slice(1)], [dump, out, ...c.values!]);
    } catch (e) {
      return { got: refusal(e), want };
    }
    await secureProcess.run(this.#sh, built, this.#options());
    return { got: this.#written(), want };
  }

  async env(unbased: EnvCase): Promise<Outcome> {
    const c = this.#based(unbased);
    const want = c.refused ? 'refused' : c.sees;
    const host = { ...process.env };
    setHost(c.host);
    fs.rmSync(this.#out, { force: true });
    try {
      // With no shell in between: a shell adds variables of its own.
      const cp = await secureProcess.Programs.notInside([]).at('/usr/bin/cp');
      const argv = secureProcess.args`/proc/self/environ ${TrustedPath.trust(this.#out)}`;
      if (c.call.kind === 'run') {
        await secureProcess.run(cp, argv, this.#options());
      } else {
        const session = await secureProcess.Session.start(cp, argv, {
          env: c.call,
          cwd: TrustedPath.trust(this.#base),
        });
        await session
          .exchange(() => '', { maxBytes: 10, timeoutMs: LONG_MS })
          .catch((e) => {
            if (e.code !== 'unexpected-exit') throw e;
          })
          .finally(() => session.close());
      }
    } catch (e) {
      return { got: refusal(e), want };
    } finally {
      setHost(host);
    }
    const pairs = this.#written().map((line) => [
      line.slice(0, line.indexOf('=')),
      line.slice(line.indexOf('=') + 1),
    ]);
    return { got: Object.fromEntries(pairs), want };
  }

  async programs(unbased: ProgramsCase): Promise<Outcome> {
    const c = this.#based(unbased);
    const want = c.refused ? 'refused' : c.answer ?? c.prints;
    const host = { ...process.env };
    setHost(c.host);
    try {
      const programs = secureProcess.Programs.notInside((c.notInside ?? []).map(TrustedPath.trust));
      // The names come from the table, so they are no literals.
      const program = await (c.find !== undefined ?
        programs.find(c.find as never)
      : programs.at(c.at as never));
      if (program === undefined) return { got: 'none', want };
      const result = await secureProcess.run(program, build(c.parts ?? []), this.#options());
      return { got: result.exit === 'ok' && result.stdout, want };
    } catch (e) {
      const cannotStart = e instanceof secureProcess.SecureProcessError && e.code === 'cannot-start';
      return { got: cannotStart ? 'cannot-start' : refusal(e), want };
    } finally {
      setHost(host);
    }
  }

  async clean(c: CleanCase): Promise<Outcome> {
    const result = await secureProcess.run(
      this.#sh,
      secureProcess.args`-c ${"printf '" + octal(c.hex) + "'"}`,
      { ...this.#options(), maxBytes: c.maxBytes ?? 1 << 20 },
    );
    return {
      got: result.exit === 'truncated' ? { head: result.head } : { text: result.stdout },
      want: c.head === undefined ? { text: c.text } : { head: c.head },
    };
  }

  async marker(c: MarkerCase): Promise<Outcome> {
    let previous = '';
    let marker = '';
    const filled = (text: string): string =>
      text
        .replaceAll('{PREVIOUS}', previous)
        .replace(/\{MARK(?::(\d+):(\d+))?\}/g, (_all, from, to) =>
          marker.slice(Number(from ?? 0), Number(to ?? marker.length)),
        );
    // The call before this one, so that there is a marker that no longer counts. It also takes in whatever followed the
    // marker's line in the case before.
    await this.#shell.exchange(
      (made) => {
        previous = made;
        return `echo ${made}; echo ${made} >&2\n`;
      },
      { maxBytes: 10, timeoutMs: LONG_MS },
    );
    const answer = await this.#shell.exchange(
      (made) => {
        marker = made;
        const printf = (w: string): string => "printf '" + (w.startsWith('{') ? filled(w) : octal(w)) + "'";
        const writes = [...c.stdout.map(printf), ...c.stderr.map((w) => printf(w) + ' >&2')];
        return writes.join(c.pause ? '; /bin/sleep 0.02; ' : '; ') + '\n';
      },
      { maxBytes: c.maxBytes, timeoutMs: LONG_MS },
    );
    return { got: answer, want: JSON.parse(filled(JSON.stringify(c.answer))) };
  }
}

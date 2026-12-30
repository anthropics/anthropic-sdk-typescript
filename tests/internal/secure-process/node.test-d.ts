// Claims that only the compiler can check. Never run.
// Every @ts-expect-error line fails the type check if the line below it compiles.
import { SubprocessPath, TrustedPath } from '../../../src/internal/secure-fs/node';
import { Programs, Session, args, run, type Program } from '../../../src/internal/secure-process/node';

export async function neverCalled(
  program: Program,
  programs: Programs,
  dir: TrustedPath,
  inRoot: SubprocessPath,
  untrusted: string,
): Promise<void> {
  const good = { cwd: dir, timeoutMs: 1000, maxBytes: 10, exits: { 0: 'found', 1: 'nothing' } } as const;
  await run(program, args`-n --regexp=${untrusted} -- ${dir}`, good);
  await run(program, args`--in=${inRoot} -- ${inRoot}`, { ...good, cwd: inRoot });

  // ---- a program and a directory are never a string, and neither a program nor a path can be written by hand
  // @ts-expect-error
  await run('rg', args``, good);
  // @ts-expect-error
  await run({ parts: { file: 'rg', argv0: 'rg', name: 'rg' } }, args``, good);
  // @ts-expect-error
  Programs.notInside(['/work']);
  // @ts-expect-error
  await run(program, args``, { ...good, cwd: { value: '/work' } });

  // ---- the path for at and the name for find stand in the source
  await programs.at(untrusted === 'x' ? '/bin/bash' : '/bin/sh');
  // @ts-expect-error
  await programs.at(dir.value);
  // @ts-expect-error
  await programs.at(`/usr/bin/${untrusted}`);
  // @ts-expect-error
  await programs.find(untrusted);
  // @ts-expect-error
  await programs.find(`rg-${untrusted}`);
  // @ts-expect-error
  await programs.find(untrusted as Lowercase<string>);
  // @ts-expect-error
  await programs.find(untrusted === 'x' ? 'rg' : untrusted);

  // ---- the answer of find has to be looked at
  const maybe = await programs.find('rg');
  // @ts-expect-error
  await run(maybe, args``, good);

  // ---- arguments are never a list of strings, and a list is no value
  // @ts-expect-error
  await run(program, ['-n', untrusted], good);
  // @ts-expect-error
  await run(program, { list: ['-n', untrusted] }, good);
  // @ts-expect-error
  args(['--pre=' + untrusted]);
  // @ts-expect-error
  args`${[untrusted, untrusted]}`;

  // ---- what only the caller can decide has to be written down
  const { cwd, timeoutMs, maxBytes, exits } = good;
  // @ts-expect-error
  await run(program, args``, { timeoutMs, maxBytes, exits });
  // @ts-expect-error
  await run(program, args``, { cwd, maxBytes, exits });
  // @ts-expect-error
  await run(program, args``, { cwd, timeoutMs, exits });
  // @ts-expect-error
  await run(program, args``, { cwd, timeoutMs, maxBytes });

  // ---- the exit is one of the caller's own words, and a result has no stdout until the caller has looked at exit
  const result = await run(program, args``, good);
  expectTypeOf(result.exit).toEqualTypeOf<'found' | 'nothing' | 'truncated'>();
  // @ts-expect-error
  result.stdout;
  // The same without "as const" at the call site.
  const inline = await run(program, args``, { cwd, timeoutMs, maxBytes, exits: { 0: 'yes', 3: 'no' } });
  expectTypeOf(inline.exit).toEqualTypeOf<'yes' | 'no' | 'truncated'>();

  // ---- the environment of a session is written down, and is never the host's as it is
  // @ts-expect-error
  await Session.start(program, args``, { cwd });
  // @ts-expect-error
  await Session.start(program, args``, { env: { kind: 'exactly', vars: {} } });
  // @ts-expect-error
  await Session.start(program, args``, { env: process.env, cwd });

  // ---- an exchange has both limits, and an answer has no stdout until the caller has looked at truncated
  const session = await Session.start(program, args``, { env: { kind: 'host-without', names: [] }, cwd });
  // @ts-expect-error
  await session.exchange(() => 'x\n', { timeoutMs: 1 });
  // @ts-expect-error
  await session.exchange(() => 'x\n', { maxBytes: 1 });
  const answer = await session.exchange((marker) => 'echo ' + marker + '\n', { maxBytes: 1, timeoutMs: 1 });
  // @ts-expect-error
  answer.stdout;
}

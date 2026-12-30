import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  insideAny,
  readConfigFile,
  Root,
  SecureFSError,
  setAnchoringForTests,
  SubprocessPath,
  TrustedPath,
  type WalkOptions,
} from '../../../src/internal/secure-fs/node';
import { makeTempDir, modeOf, openDescriptors, runCase, snapshot, type Table } from './run-case';

const table: Table = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));

const REPLACE = { ifExists: 'replace' } as const;
const NEW = { ifExists: 'refuse' } as const;
const M = { maxBytes: 1000 };
const NONE = { maxEntries: null, maxTotalBytes: null };
const TEMP_PREFIX = '.secure-fs-tmp-';

// The tests need fifos, mode bits, /proc and names that are not UTF-8, and have only been run on Linux.
describe.skipIf(os.platform() !== 'linux').each([
  ['anchored', undefined],
  ['portable', false],
] as const)('internal/secure-fs/node, %s lookup', (lookup, anchoring) => {
  const unmet = [
    ...(process.geteuid?.() === 0 ? ['not-root-user'] : []),
    ...(lookup === 'portable' ? ['anchored-lookup', 'anchored-times'] : ['portable-lookup']),
  ];
  let umask: number;

  beforeAll(() => {
    umask = process.umask();
    setAnchoringForTests(anchoring);
  });
  afterAll(() => {
    process.umask(umask);
    setAnchoringForTests(undefined);
  });
  // The modes the module sets must not depend on it, and a case may have set its own.
  beforeEach(() => void process.umask(0));

  // One broken open of a fifo blocks for ever.
  test.for(table.cases.map((c) => [c.name, c] as const))(
    '%s',
    { timeout: 60_000 },
    async ([, c], { skip }) => {
      for (const need of c.requires ?? []) skip(unmet.includes(need), 'needs ' + need);

      await runCase(c, table.fixtures);
    },
  );

  describe('what the table cannot say', () => {
    let base: string;
    let dir: string;
    let root: Root;
    const at = (...parts: string[]) => TrustedPath.trust(path.join(base, ...parts));

    beforeEach(() => {
      base = makeTempDir('secure-fs-');
      dir = path.join(base, 'root');
      fs.mkdirSync(path.join(dir, 'd'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'd/f'), 'inside');
      fs.writeFileSync(path.join(dir, 'a.txt'), 'A');
      root = Root.at(at('root'), { replacedFiles: 'keep-permissions' });
    });
    afterEach(() => {
      fs.rmSync(base, { recursive: true });
    });

    test('a config file that the root user owns is read', async ({ skip }) => {
      const st = fs.statSync('/etc/hostname', { throwIfNoEntry: false });
      skip(
        !st?.isFile() || st.uid !== 0 || (st.mode & 0o022) !== 0,
        'no /etc/hostname that only the root user can write',
      );

      const bytes = await readConfigFile(TrustedPath.trust('/etc/hostname'));

      expect(bytes).toEqual(fs.readFileSync('/etc/hostname'));
    });

    test.for([
      ['another user', 'insecure-permissions'],
      ['the root user', 'ok'],
    ] as const)(
      'a config file that someone else owns, read by %s: %s',
      async ([reader, expected], { skip }) => {
        const owner = process.geteuid!();
        skip(
          owner === 0 && reader !== 'the root user',
          'a file that the root user owns is fine for everyone',
        );
        fs.writeFileSync(path.join(base, 'config'), '', { mode: 0o644 });
        const spy = vi.spyOn(process, 'geteuid').mockReturnValue(reader === 'the root user' ? 0 : owner + 1);
        onTestFinished(() => spy.mockRestore());

        const read = await outcome(readConfigFile(at('config')));

        expect(read).toBe(expected);
      },
    );

    test('a not-found that the callback of readStream throws does not mean that there is no file', async () => {
      const thrown = new SecureFSError('not-found', 'elsewhere');

      await expect(root.readStream('a.txt', () => Promise.reject(thrown))).rejects.toBe(thrown);
    });

    test('the callback of readStream cannot return undefined, which means there is no file', () => {
      // @ts-expect-error undefined is not in the type of what the callback returns
      void (() => root.readStream('a.txt', async () => undefined));
    });

    test('what pathForSubprocess returns is no trusted path', async () => {
      const found = await root.pathForSubprocess('');

      // @ts-expect-error a SubprocessPath is no TrustedPath
      void (() => Root.at(found, { replacedFiles: 'owner-only' }));
      // @ts-expect-error only the module has the key that the constructor takes
      void (() => new SubprocessPath('/etc'));

      expect(found.value).toBe(dir);
    });

    // No compiler looks at a name that was parsed from JSON. The list is '..' as bytes.
    test.each<[string]>(JSON.parse('[[46], [true], [null], [[46, 46]], [{}]]'))(
      '%j as a name or a path is a mistake in the program, and nothing is touched',
      async (name) => {
        const before = state(base);
        const calls: Array<() => Promise<unknown>> = [
          () => root.ensureRoot(name),
          () => root.createRoot(name),
          () => root.writeTree(name, [], NONE),
          () => root.writeTree('no-string', [{ path: name, kind: 'dir' }], NONE),
          async () => at('root').child(name),
          () => root.read(name, M),
          () => root.readStream(name, async () => null),
          () => root.stat(name),
          () => root.walk(name, { ifUnlistable: 'skip', maxEntries: null, maxDepth: null }, () => {}),
          () => root.write(name, 'x', NEW),
          () => root.remove(name),
          () => root.removeTree(name),
          () => root.rename(name, 'no-string'),
          () => root.rename('a.txt', name),
          () => root.pathForSubprocess(name),
          () => Root.locate([at('root')], name, { replacedFiles: 'owner-only' }),
        ];

        const thrown = await Promise.all(calls.map((call) => call().catch((e) => e)));

        for (const e of thrown) expect(e).toBeInstanceOf(TypeError);
        expect(state(base)).toBe(before);
      },
    );

    test('read-only: a path through a link whose target is not valid UTF-8 refuses every change', async () => {
      const odd = Buffer.from([0xc3, 0x28]);
      fs.symlinkSync('./', Buffer.concat([Buffer.from(dir + '/'), odd]));
      fs.symlinkSync(odd, path.join(dir, 'to-odd'));
      const guarded = root.withReadOnly([at('root/to-odd')]);

      const outcomes = [
        await outcome(guarded.write('unrelated', 'X', REPLACE)),
        await outcome(guarded.ensureRoot('unrelated')),
        await outcome(guarded.read('a.txt', M)),
        await outcome(guarded.read('to-odd/a.txt', M)),
        await outcome(insideAny([at('root/to-odd')])),
      ];

      expect(outcomes).toEqual(['read-only', 'read-only', 'ok', 'invalid-path', 'invalid-path']);
      expect(fs.existsSync(path.join(dir, 'unrelated'))).toBe(false);
    });

    // A file system may list names in the order they were made, or the other way round.
    test.each(['in byte order', 'in reverse'])(
      'walk: names made %s are listed in byte order',
      async (made) => {
        const names = ['E\u0301', 'Z', 'e\u0301', 'z', '\u00e9', '\uff5e', '\u{1f600}'];
        fs.mkdirSync(path.join(dir, 'n'));
        for (const name of made === 'in reverse' ? [...names].reverse() : names)
          fs.writeFileSync(path.join(dir, 'n', name), '');
        const seen: string[] = [];

        await root.walk('n', { ifUnlistable: 'refuse', maxEntries: null, maxDepth: null }, (e) => {
          seen.push(e.path);
        });

        expect(seen).toEqual(names.map((name) => 'n/' + name));
      },
    );

    test('removeTree: an entry that someone else removes first is no failure, and the rest goes', async () => {
      fs.writeFileSync(path.join(dir, 'd/g'), '');

      await withCalls(
        (op, [target]) => {
          if (op === 'lstat' && String(target).endsWith('/f'))
            fs.rmSync(path.join(dir, 'd/f'), { force: true });
        },
        () => root.removeTree('d'),
      );

      expect(fs.existsSync(path.join(dir, 'd'))).toBe(false);
    });

    test('the temporary file of a replacing write is owner-only until it has the old mode', async () => {
      fs.chmodSync(path.join(dir, 'd/f'), 0o664);
      const seen: string[] = [];

      await withCalls(
        (op) => {
          const [temp] = fs.readdirSync(path.join(dir, 'd')).filter((name) => name.startsWith(TEMP_PREFIX));
          if (op === 'chmod' || op === 'writeFile')
            seen.push(op + ' ' + modeOf(fs.lstatSync(path.join(dir, 'd', temp!))));
        },
        () => root.write('d/f', 'y', REPLACE),
      );

      expect(seen).toEqual(['chmod 600', 'writeFile 664']);
      expect(modeOf(fs.lstatSync(path.join(dir, 'd/f')))).toBe('664');
    });

    test.each([
      ['sync', 'EINVAL'],
      ['sync', 'ENOTSUP'],
      ['sync', 'EOPNOTSUPP'],
      ['sync', 'ENOSYS'],
      ['chmod', 'ENOTSUP'],
    ])('a disk that has no %s and says %s is written all the same', async (op, errno) => {
      fs.chmodSync(path.join(dir, 'a.txt'), 0o644);

      await withCalls(failing(op, errno), () => root.write('a.txt', 'new', REPLACE));

      expect(fs.readFileSync(path.join(dir, 'a.txt'), 'utf8')).toBe('new');
    });

    test.each([
      ['sync', 'EIO'],
      ['writeFile', 'ENOSPC'],
      ['rename', 'EIO'],
    ])('a replacing write whose %s fails with %s leaves the old file and nothing else', async (op, errno) => {
      const before = state(dir);
      const open = openDescriptors();

      const failed = await outcome(withCalls(failing(op, errno), () => root.write('a.txt', 'new', REPLACE)));

      expect(failed).toBe('io ' + errno);
      expect([state(dir), openDescriptors()]).toEqual([before, open]);
    });

    // It sets the lookup itself, so one run is enough.
    describe.skipIf(lookup !== 'anchored')('the check for /proc', () => {
      const viaProc = (args: unknown[]) => String(args[0]).startsWith('/proc/self/fd');
      /** Which lookup the next call takes, and whether it asks /proc again. */
      const next = async () => {
        let via = false;
        let asked = false;
        await withCalls(
          (op, args) => {
            if (op === 'open' && viaProc(args)) via = true;
            if (op === 'stat' && viaProc(args)) asked = true;
          },
          () => root.read('d/f', M),
        );
        return (via ? 'anchored' : 'portable') + (asked ? ', asked' : '');
      };
      const readWhileItFailsWith = (errno: string) => {
        setAnchoringForTests(undefined);
        onTestFinished(() => setAnchoringForTests(anchoring));
        return outcome(withCalls(failing('stat', errno, viaProc), () => root.read('d/f', M)));
      };

      test('a failure that says nothing about /proc is thrown and not remembered', async () => {
        const open = openDescriptors();

        const failed = await readWhileItFailsWith('EIO');

        expect([failed, openDescriptors()]).toEqual(['io EIO', open]);
        expect([await next(), await next()]).toEqual(['anchored, asked', 'anchored']);
      });

      test("where Node's permission model denies writes through /proc the portable lookup is taken", async () => {
        setAnchoringForTests(undefined);
        process.permission = { has: () => false };
        onTestFinished(() => {
          Reflect.deleteProperty(process, 'permission');
          setAnchoringForTests(anchoring);
        });

        expect(await next()).toBe('portable');
      });

      // No /proc is mounted, or a sandbox denies it: Landlock and AppArmor say EACCES, a seccomp filter EPERM, Deno NotCapable.
      test.each(['ENOENT', 'EACCES', 'EPERM', 'NotCapable'])(
        'without a /proc that it may read (%s) the portable lookup is taken, and /proc is not asked again',
        async (errno) => {
          const read = await readWhileItFailsWith(errno);

          expect([read, await next()]).toEqual(['ok', 'portable']);
        },
      );
    });

    // The portable lookup holds nothing in place, so there a swapped directory wins.
    describe.skipIf(lookup !== 'anchored')(
      'a link that leaves, put there right before any one OS call',
      () => {
        const fill = (dir: string, tag: string) => {
          fs.mkdirSync(path.join(dir, 't/u'), { recursive: true });
          for (const name of ['f', 'g', 'h', 'm', 't/u/x']) fs.writeFileSync(path.join(dir, name), tag);
        };
        const renew = () => {
          fs.rmSync(dir, { recursive: true });
          fill(path.join(dir, 'd'), 'inside');
          // A mode that a replacing write has to set, and that nothing outside has.
          fs.chmodSync(path.join(dir, 'd/g'), 0o640);
          fs.writeFileSync(path.join(dir, 'top'), 'in');
        };
        const listed = async (ifUnlistable: WalkOptions['ifUnlistable']) => {
          const seen: string[] = [];
          await root.walk('d', { ifUnlistable, maxEntries: null, maxDepth: null }, (e) => {
            seen.push(e.path + (e.kind === 'file' && e.size === 'OUTSIDE'.length ? ' OUTSIDE' : ''));
          });
          return String(seen);
        };
        const ops: Record<string, [entry: string, run: () => Promise<unknown>]> = {
          read: ['f', async () => new TextDecoder().decode(await root.read('d/f', M))],
          readStream: [
            'f',
            () =>
              root.readStream('d/f', async ({ chunks }) => {
                let s = '';
                for await (const c of chunks) s += Buffer.from(c);
                return s;
              }),
          ],
          stat: ['f', async () => ((await root.stat('d/f'))?.size === 'OUTSIDE'.length ? 'OUTSIDE' : '')],
          'walk, skip': ['t', () => listed('skip')],
          'walk, refuse': ['t', () => listed('refuse')],
          'write, refuse': ['w', () => root.write('d/w', 'DATA', NEW)],
          'write, replace': ['g', () => root.write('d/g', 'DATA', REPLACE)],
          remove: ['h', () => root.remove('d/h')],
          removeTree: ['t', () => root.removeTree('d/t')],
          'rename, from': ['m', () => root.rename('d/m', 'got')],
          'rename, to': ['n', () => root.rename('top', 'd/n')],
          createRoot: ['c', async () => (await root.ensureRoot('d')).createRoot('c')],
          ensureRoot: ['e', async () => (await (await root.ensureRoot('d')).ensureRoot('e')).ensureRoot('e')],
          writeTree: [
            'i',
            async () =>
              (await root.ensureRoot('d')).writeTree(
                'i',
                [
                  { path: 'a/b', kind: 'file', executable: true, content: 'DATA' },
                  { path: 'c', kind: 'file', executable: false, content: 'DATA' },
                ],
                NONE,
              ),
          ],
          destroy: ['o', async () => (await (await root.ensureRoot('d')).createRoot('o')).destroy()],
          pathForSubprocess: ['f', async () => void (await root.pathForSubprocess('d/f'))],
        };

        test.each(
          (['the parent', 'the entry', 'the temporary name'] as const).flatMap((swapped) =>
            Object.entries(ops)
              .filter(
                ([name]) => swapped !== 'the temporary name' || /^write, replace$|^writeTree$/.test(name),
              )
              .map(([name, [entry, run]]) => [swapped, name, entry, run] as const),
          ),
        )('in place of %s: %s', async (swapped, _name, entry, run) => {
          const outside = path.join(base, 'outside');
          const parent = path.join(dir, 'd');
          fill(outside, 'OUTSIDE');
          fs.writeFileSync(path.join(outside, 'only-outside'), '');
          const before = state(outside);
          renew();
          const open = openDescriptors();
          let calls = 0;
          await withCalls((_op, _args, n) => void (calls = n), run);
          const wins: string[] = [];

          for (let k = 1; k <= calls; k++) {
            renew();
            let at = '';
            const value = await withCalls((op, _args, n) => {
              if (n !== k) return;
              at = op;
              if (swapped === 'the parent') {
                fs.renameSync(parent, parent + '.was');
                return fs.symlinkSync('../outside', parent);
              }
              for (const name of swapped === 'the entry' ?
                [entry]
              : fs.readdirSync(parent).filter((name) => name.startsWith(TEMP_PREFIX))) {
                // A directory for a directory: through a link to a file, a module that follows it would only fail.
                const alike =
                  fs.lstatSync(path.join(parent, name), { throwIfNoEntry: false })?.isDirectory() ? 't' : 'f';
                fs.rmSync(path.join(parent, name), { recursive: true, force: true });
                fs.symlinkSync('../../outside/' + alike, path.join(parent, name));
              }
            }, run).catch((e) => {
              if (!(e instanceof SecureFSError)) throw e;
            });
            const tempLeft = state(dir).includes(TEMP_PREFIX);
            if (state(outside) !== before || tempLeft || /OUTSIDE|only-outside/.test(String(value)))
              wins.push('call ' + k + ' (' + at + ')');
          }

          expect(wins).toEqual([]);
          expect(openDescriptors()).toBe(open);
        });
      },
    );
  });
});

/** Everything at and below a directory, to compare. */
function state(dir: string): string {
  return JSON.stringify(snapshot(Buffer.from(dir)));
}

/** 'ok', or the code of the refusal, with its errno if it has one. */
function outcome(call: Promise<unknown>): Promise<string> {
  return call.then(
    () => 'ok',
    (e) => {
      if (!(e instanceof SecureFSError)) throw e;
      return e.code + (e.errno ? ' ' + e.errno : '');
    },
  );
}

type Before = (op: string, args: unknown[], n: number) => void;

/**
 * before runs right before each file system call of the module but the reads of a listing: they all go through
 * fs.promises or a FileHandle. It can change the disk, or throw what the call is to fail with.
 */
async function withCalls<T>(before: Before, run: () => Promise<T>): Promise<T> {
  const handle = await fs.promises.open('/');
  await handle.close();
  const saved: Array<[target: any, key: string, real: Function]> = [];
  let n = 0;
  for (const [target, keys] of [
    [fs.promises, Object.keys(fs.promises)],
    [Object.getPrototypeOf(handle), ['stat', 'chmod', 'sync', 'read', 'writeFile']],
  ] as const)
    for (const key of keys) {
      const real = target[key];
      if (typeof real !== 'function') continue;
      saved.push([target, key, real]);
      target[key] = function (this: unknown, ...args: unknown[]) {
        try {
          before(key, args, ++n);
        } catch (e) {
          return Promise.reject(e);
        }
        return real.apply(this, args);
      };
    }
  try {
    return await run();
  } finally {
    for (const [target, key, real] of saved) target[key] = real;
  }
}

/** The first call of op fails with errno. */
function failing(op: string, errno: string, when: (args: unknown[]) => boolean = () => true): Before {
  let done = false;
  return (name, args) => {
    if (name !== op || done || !when(args)) return;
    done = true;
    throw Object.assign(new Error(errno + ' made up'), { code: errno, syscall: op });
  };
}

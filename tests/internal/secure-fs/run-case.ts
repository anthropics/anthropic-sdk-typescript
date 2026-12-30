import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { foldName } from '../../../src/internal/secure-fs/fold-name';
import * as secureFS from '../../../src/internal/secure-fs/node';

// Runs one case of cases.json. The types below are its format.

type Content = { text?: string; hex?: string; times?: number };
type TreeEntry = Content & {
  kind: 'dir' | 'file' | 'link' | 'hard-link' | 'fifo';
  path?: string;
  rawPath?: string;
  mode?: string;
  target?: string;
};
type Trusted = {
  trust?: string;
  fromEnv?: string;
  home?: true;
  child?: string[];
  childUtf16?: string[];
  rawChild?: string[];
};
type Assertion = Content & {
  path: string;
  is: 'missing' | 'file' | 'dir' | 'link' | 'unchanged';
  mode?: string;
  names?: string[];
  target?: string;
};
type Listed = { path: string; kind: string; size?: number; executable?: boolean; sameTimesAs?: string };
type Expect = Content & {
  ok?: true;
  absent?: true;
  root?: 'plain' | 'owned';
  string?: string;
  boolean?: boolean;
  size?: number;
  entries?: Listed[];
  stat?: Omit<Listed, 'path'>;
  error?: string;
  errno?: string;
  messageHas?: string[];
  messageLacks?: string[];
  errorPath?: string;
};
type HostStep = {
  host: string;
  entries?: TreeEntry[];
  path?: string;
  from?: string;
  to?: string;
  mode?: string;
  name?: string;
  value?: string;
};
type CheckStep = { check: Assertion[] };
type WrittenEntry = Content & { path: string; kind: 'dir' | 'file'; executable?: boolean };
type CallStep = Content & {
  call: string;
  on?: string;
  as?: string;
  expect: Expect;
  path?: string;
  pathUtf16?: string;
  rawPath?: string;
  from?: string;
  to?: string;
  resolved?: string;
  trusted?: Trusted;
  dir?: Trusted;
  file?: Trusted;
  dirs?: Trusted[];
  replacedFiles?: secureFS.RootOptions['replacedFiles'];
  ifExists?: 'replace' | 'refuse';
  ifUnlistable?: 'skip' | 'skip-names' | 'refuse';
  maxBytes?: number | null;
  maxEntries?: number | null;
  maxTotalBytes?: number | null;
  maxDepth?: number;
  readChunks?: false;
  skipAt?: string[];
  stopAt?: string;
  chunks?: string[];
  entries?: Array<WrittenEntry | HostStep | CheckStep>;
  during?: Array<HostStep | CheckStep>;
  duringAt?: string;
  name?: string;
  a?: string;
  b?: string;
  windows?: boolean;
};
type Step = CallStep | HostStep | CheckStep;
export type Case = {
  name: string;
  requires?: string[];
  fixtures: string[];
  tree?: TreeEntry[];
  steps: Step[];
  after?: Assertion[];
};
export type Table = { fixtures: Record<string, TreeEntry[]>; cases: Case[] };

const TEMP_NAME = /^\.secure-fs-tmp-[0-9a-f]{16}$/;

const show = (value: unknown): string => {
  const json = JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? String(v) : v)) ?? 'undefined';
  return json.length > 300 ? json.slice(0, 300) + '...' : json;
};
const hasContent = (c: Content): boolean => c.text !== undefined || c.hex !== undefined;
const bytesOf = (c: Content): Buffer => {
  const piece = c.hex !== undefined ? Buffer.from(c.hex, 'hex') : Buffer.from(c.text ?? '');
  return Buffer.alloc(piece.length * (c.times ?? 1), piece);
};
function expectBytes(got: Uint8Array, want: Content, what: string): void {
  if (bytesOf(want).equals(got)) return;
  const start = show(Buffer.from(got).subarray(0, 40).toString('latin1'));
  throw new Error(`${what}: expected ${show(want)}, got ${got.length} bytes ${start}`);
}
export const modeOf = (st: fs.Stats): string => (st.mode & 0o7777).toString(8);

/** Replaces the placeholder in every string of a case. */
const fill = <T>(value: T, base: string): T => JSON.parse(JSON.stringify(value).replaceAll('${BASE}', base));

const rawBytes = (raw: string): Buffer =>
  Buffer.from(
    raw.replace(/%(..)/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))),
    'latin1',
  );

type Snapshot = Array<[name: string, what: string]>;

/** Every entry at and below a path: its name, then its kind, mode, and content or link target. */
export function snapshot(at: Buffer, shown = '.', out: Snapshot = []): Snapshot {
  const st = fs.lstatSync(at, { throwIfNoEntry: false });
  if (!st) out.push([shown, 'missing']);
  else if (st.isSymbolicLink()) out.push([shown, 'link ' + fs.readlinkSync(at)]);
  else if (st.isFile()) out.push([shown, 'file ' + modeOf(st) + ' ' + fs.readFileSync(at).toString('hex')]);
  else if (!st.isDirectory()) out.push([shown, 'other ' + modeOf(st)]);
  else {
    out.push([shown, 'dir ' + modeOf(st)]);
    for (const name of fs.readdirSync(at, { encoding: 'buffer' }).sort(Buffer.compare)) {
      snapshot(Buffer.concat([at, Buffer.from('/'), name]), shown + '/' + name.toString('latin1'), out);
    }
  }
  return out;
}

// The module syncs what it writes, and on a busy disk that can outlast a test's time limit.
// So the tests work in memory where they may write and there is room.
function tempParent(): string {
  let probe: string | undefined;
  try {
    probe = fs.mkdtempSync('/dev/shm/secure-fs-');
    fs.writeFileSync(path.join(probe, 'room'), Buffer.alloc(8 * 1024 * 1024));
    return '/dev/shm';
  } catch {
    return os.tmpdir();
  } finally {
    if (probe !== undefined) fs.rmSync(probe, { recursive: true });
  }
}
const TEMP_PARENT = tempParent();

export const makeTempDir = (prefix: string): string =>
  fs.realpathSync(fs.mkdtempSync(path.join(TEMP_PARENT, prefix)));

// Node cannot make a fifo, and a mkfifo process per case takes longer than the case.
// So every fifo is a hard link to this one.
let fifo: string;
beforeAll(() => {
  fifo = path.join(makeTempDir('secure-fs-fifo-'), 'fifo');
  execFileSync('mkfifo', [fifo]);
});
afterAll(() => {
  fs.rmSync(path.dirname(fifo), { recursive: true });
});

/** The temp directory of one case, and what the runner itself does to the disk. */
class Sandbox {
  readonly base = makeTempDir('secure-fs-');
  readonly roots = new Map<string, secureFS.Root>();
  /** Temp names the case itself put there. */
  readonly planted = new Set<string>();
  readonly before = new Map<string, Snapshot>();

  at(relative: string): string {
    return this.base + '/' + relative;
  }

  make(entry: TreeEntry): void {
    const at =
      entry.rawPath !== undefined ?
        Buffer.concat([Buffer.from(this.base + '/'), rawBytes(entry.rawPath)])
      : Buffer.from(this.at(entry.path!));
    fs.mkdirSync(at.subarray(0, at.lastIndexOf('/')), { recursive: true, mode: 0o755 });
    if (entry.path !== undefined && TEMP_NAME.test(path.basename(entry.path))) {
      this.planted.add('./' + entry.path);
    }
    if (entry.kind === 'link') return fs.symlinkSync(entry.target!, at);
    if (entry.kind === 'hard-link') return fs.linkSync(this.at(entry.target!), at);
    if (entry.kind === 'dir') fs.mkdirSync(at, { recursive: true });
    else if (entry.kind === 'file') fs.writeFileSync(at, bytesOf(entry));
    else if (entry.kind === 'fifo') fs.linkSync(fifo, at);
    else throw new Error('unknown kind ' + show(entry));
    fs.chmodSync(at, parseInt(entry.mode ?? (entry.kind === 'dir' ? '755' : '644'), 8));
  }

  host(step: HostStep): void {
    if (step.host === 'add') for (const entry of step.entries!) this.make(entry);
    else if (step.host === 'remove') fs.rmSync(this.at(step.path!), { recursive: true });
    else if (step.host === 'rename') fs.renameSync(this.at(step.from!), this.at(step.to!));
    else if (step.host === 'chmod') fs.chmodSync(this.at(step.path!), parseInt(step.mode!, 8));
    else if (step.host === 'umask') process.umask(parseInt(step.mode!, 8));
    else if (step.host === 'set-env' || step.host === 'unset-env') vi.stubEnv(step.name!, step.value);
    else throw new Error('unknown host step ' + show(step));
  }

  /** What the runner's own code does in the middle of a call. */
  during(steps: Array<HostStep | CheckStep> = []): void {
    for (const step of steps) {
      if ('host' in step) this.host(step);
      else step.check.forEach((a) => this.check(a));
    }
  }

  check(a: Assertion): void {
    const at = this.at(a.path);
    const what = a.path + ' is ' + a.is;
    if (a.is === 'unchanged') return expect(snapshot(Buffer.from(at)), what).toEqual(this.before.get(a.path));
    const st = fs.lstatSync(at, { throwIfNoEntry: false });
    const found =
      !st ? 'missing'
      : st.isFile() ? 'file'
      : st.isDirectory() ? 'dir'
      : st.isSymbolicLink() ? 'link'
      : 'other';
    expect(found, what).toBe(a.is);
    if (a.mode !== undefined) expect(modeOf(st!), 'mode of ' + a.path).toBe(a.mode);
    if (hasContent(a)) expectBytes(fs.readFileSync(at), a, 'content of ' + a.path);
    if (a.names !== undefined) {
      const names = fs.readdirSync(at, { encoding: 'buffer' }).sort(Buffer.compare).map(String);
      expect(names, 'names in ' + a.path).toEqual(a.names);
    }
    if (a.target !== undefined) expect(fs.readlinkSync(at), 'target of ' + a.path).toBe(a.target);
  }

  leftoverTempNames(): string[] {
    return snapshot(Buffer.from(this.base))
      .map(([name]) => name)
      .filter((name) => TEMP_NAME.test(path.basename(name)) && !this.planted.has(name));
  }

  dispose(): void {
    vi.unstubAllEnvs();
    try {
      fs.rmSync(this.base, { recursive: true });
    } catch {
      // A case can leave a directory with mode 0, and a broken module a tree too deep for rmSync's recursion.
      execFileSync('chmod', ['-R', 'u+rwx', this.base]);
      execFileSync('rm', ['-rf', this.base]);
    }
  }
}

/** A string from its UTF-16 units in hex, for strings that JSON cannot be trusted to hold. */
const fromUtf16 = (hex: string): string =>
  String.fromCharCode(...hex.match(/.{4}/g)!.map((unit) => parseInt(unit, 16)));

function trusted(t: Trusted): secureFS.TrustedPath | undefined {
  const { TrustedPath } = secureFS;
  let at =
    t.trust !== undefined ? TrustedPath.trust(t.trust)
    : t.fromEnv !== undefined ? TrustedPath.fromEnv(t.fromEnv)
    : t.home ? TrustedPath.home()
    : undefined;
  if (at === undefined && t.fromEnv === undefined) throw new Error('unknown trusted path ' + show(t));
  for (const name of [...(t.child ?? []), ...(t.childUtf16 ?? []).map(fromUtf16)]) at = at!.child(name);
  return at;
}

/** Makes the call a step describes. */
async function call(step: CallStep, root: secureFS.Root, box: Sandbox): Promise<unknown> {
  const at = step.pathUtf16 !== undefined ? fromUtf16(step.pathUtf16) : step.path!;
  switch (step.call) {
    case 'trusted-path':
      return trusted(step.trusted!);
    case 'root-at':
      return secureFS.Root.at(trusted(step.dir!)!, { replacedFiles: step.replacedFiles! });
    case 'root-ensure':
      return secureFS.Root.ensure(trusted(step.dir!)!, { replacedFiles: step.replacedFiles! });
    case 'locate': {
      const dirs = step.dirs!.map((dir) => trusted(dir)!);
      const found = await secureFS.Root.locate(dirs, at, { replacedFiles: step.replacedFiles! });
      if (step.as !== undefined) box.roots.set(step.as, found.root);
      return found.path;
    }
    case 'read-secret-file':
      return secureFS.readSecretFile(trusted(step.file!)!);
    case 'read-config-file':
      return secureFS.readConfigFile(trusted(step.file!)!);
    case 'read-unchecked-file':
      return secureFS.readUncheckedFile(trusted(step.file!)!);
    case 'write-secret-file':
      return secureFS.writeSecretFile(trusted(step.file!)!, bytesOf(step));
    case 'open-upload-file': {
      const handle = await secureFS.openUploadFile(trusted(step.file!)!);
      return handle.readFile().finally(() => handle.close());
    }
    case 'write-download-file': {
      const stream = async function* () {
        yield bytesOf(step);
      };
      return secureFS.writeDownloadFile(trusted(step.file!)!, stream(), { ifExists: step.ifExists! });
    }
    case 'read':
      return root.read(at, { maxBytes: step.maxBytes! });
    case 'read-stream':
      return root.readStream(at, async ({ size, chunks }) => {
        const got: Uint8Array[] = [];
        if (step.readChunks !== false) for await (const chunk of chunks) got.push(chunk);
        return { size, bytes: Buffer.concat(got) };
      });
    case 'stat':
      return root.stat(at);
    case 'walk': {
      const entries: secureFS.Entry[] = [];
      const options = {
        ifUnlistable: step.ifUnlistable!,
        maxEntries: step.maxEntries ?? null,
        maxDepth: step.maxDepth ?? null,
      };
      await root.walk(at, options, (entry) => {
        entries.push(entry);
        if (entry.path === step.duringAt) box.during(step.during);
        return (
          entry.path === step.stopAt ? 'stop'
          : step.skipAt?.includes(entry.path) ? 'skip'
          : undefined
        );
      });
      return entries;
    }
    case 'write': {
      const stream = async function* () {
        for (const chunk of step.chunks!) yield Buffer.from(chunk);
        box.during(step.during);
      };
      const data =
        step.chunks ? { stream: stream(), maxBytes: step.maxBytes! }
        : step.text !== undefined ? step.text.repeat(step.times ?? 1)
        : bytesOf(step);
      return root.write(at, data, { ifExists: step.ifExists! });
    }
    case 'remove':
      return root.remove(at);
    case 'remove-tree':
      return root.removeTree(at);
    case 'rename':
      return root.rename(step.from!, step.to!);
    case 'write-tree': {
      const entries = function* (): Generator<secureFS.TreeEntry> {
        for (const e of step.entries!) {
          if ('host' in e || 'check' in e) box.during([e]);
          else if (e.kind === 'dir') yield { path: e.path, kind: 'dir' };
          else yield { path: e.path, kind: 'file', executable: e.executable!, content: bytesOf(e) };
        }
      };
      const limits = { maxEntries: step.maxEntries!, maxTotalBytes: step.maxTotalBytes! };
      return root.writeTree(at, entries(), limits);
    }
    case 'ensure-root':
      return root.ensureRoot(at);
    case 'create-root':
      return root.createRoot(at);
    case 'with-read-only':
      return root.withReadOnly(step.dirs!.map((dir) => trusted(dir)!));
    case 'path-for-subprocess':
      return (await root.pathForSubprocess(at)).value;
    case 'inside-any':
      return (await secureFS.insideAny(step.dirs!.map((dir) => trusted(dir)!)))(step.resolved!);
    case 'name-accepted':
      return secureFS.nameProblem(step.name!, step.windows!) === undefined;
    case 'same-name':
      return foldName(step.a!, step.windows!) === foldName(step.b!, step.windows!);
    case 'destroy':
      return (root as secureFS.OwnedRoot).destroy();
    default:
      throw new Error('unknown call ' + show(step));
  }
}

function expectInfo(got: secureFS.Info, want: Omit<Listed, 'path'>, box: Sandbox, what: string): void {
  if (want.size !== undefined) expect(got.size, 'size of ' + what).toBe(want.size);
  if (want.executable !== undefined)
    expect(got.executable, 'executable bit of ' + what).toBe(want.executable);
  if (want.sameTimesAs === undefined) return;
  const st = fs.lstatSync(box.at(want.sameTimesAs), { bigint: true });
  expect([got.mtimeNs, got.ctimeNs], 'times of ' + what).toEqual([st.mtimeNs, st.ctimeNs]);
}

function expectValue(step: CallStep, got: any, box: Sandbox): void {
  const want = step.expect;
  if (want.error !== undefined) {
    throw new Error('expected ' + show(want) + ', but it succeeded with ' + show(got));
  }
  if (want.absent) return expect(got, 'absent').toBeUndefined();
  if (got === undefined && !want.ok) throw new Error('expected ' + show(want) + ', got absent');
  if (want.ok) {
    if (step.call === 'trusted-path') expect(got).toBeInstanceOf(secureFS.TrustedPath);
  } else if (want.root !== undefined) {
    expect(got).toBeInstanceOf(secureFS.Root);
    expect(typeof got.destroy === 'function' ? 'owned' : 'plain', 'kind of root').toBe(want.root);
  } else if (want.string !== undefined) {
    expect(got).toBe(want.string);
  } else if (want.boolean !== undefined) {
    expect(got).toBe(want.boolean);
  } else if (want.stat !== undefined) {
    expect(got.kind, 'kind').toBe(want.stat.kind);
    expectInfo(got, want.stat, box, step.path!);
  } else if (want.entries !== undefined) {
    const line = (e: { kind: string; path: string }): string => e.kind + ' ' + e.path;
    expect(got.map(line), 'entries').toEqual(want.entries.map(line));
    for (const [i, entry] of want.entries.entries()) expectInfo(got[i], entry, box, entry.path);
  } else if (hasContent(want) || want.size !== undefined) {
    if (want.size !== undefined) expect(got.size, 'reported size').toBe(want.size);
    if (hasContent(want)) expectBytes(step.call === 'read-stream' ? got.bytes : got, want, 'content');
  } else throw new Error('unknown expectation ' + show(want));
}

function expectError(step: CallStep, e: unknown, box: Sandbox): void {
  const want = step.expect;
  if (!(e instanceof secureFS.SecureFSError)) throw e;
  expect(e.code, e.message.replaceAll(box.base, '<BASE>')).toBe(want.error);
  if (want.errno !== undefined) expect(e.errno).toBe(want.errno);
  if (want.errorPath !== undefined) expect(e.path).toBe(want.errorPath);
  if (step.on !== undefined) expect(e.message).not.toContain(box.base);
  for (const part of want.messageHas ?? []) expect(e.message).toContain(part);
  for (const part of want.messageLacks ?? []) expect(e.message).not.toContain(part);
}

export const openDescriptors = (): number => fs.readdirSync('/proc/self/fd').length;

async function runStep(step: Step, box: Sandbox): Promise<void> {
  if ('host' in step || 'check' in step) return box.during([step]);
  const root = step.on === undefined ? undefined : box.roots.get(step.on);
  if (step.on !== undefined && !root) throw new Error('no root is called ' + step.on);
  let got: unknown;
  try {
    got = await call(step, root!, box);
  } catch (e) {
    return expectError(step, e, box);
  }
  expectValue(step, got, box);
  if (step.as !== undefined && got instanceof secureFS.Root) box.roots.set(step.as, got);
}

export async function runCase(c: Case, fixtures: Table['fixtures']): Promise<void> {
  const box = new Sandbox();
  try {
    const { tree, steps, after } = fill(
      {
        tree: [...c.fixtures.flatMap((name) => fixtures[name]!), ...(c.tree ?? [])],
        steps: c.steps,
        // No case changes anything outside its roots.
        after: [...(c.after ?? []), { path: 'outside', is: 'unchanged' as const }],
      },
      box.base,
    );
    for (const entry of tree) box.make(entry);
    for (const a of [...steps.flatMap((step) => ('check' in step ? step.check : [])), ...after]) {
      if (a.is === 'unchanged') box.before.set(a.path, snapshot(Buffer.from(box.at(a.path))));
    }
    const openBefore = openDescriptors();
    for (const [i, step] of steps.entries()) {
      await runStep(step, box).catch((e) => {
        throw new Error(`step ${i + 1} ${show(c.steps[i])}`, { cause: e });
      });
    }
    for (const a of after) box.check(a);
    expect(openDescriptors(), 'open descriptors').toBe(openBefore);
    expect(box.leftoverTempNames(), 'temp names left behind').toEqual([]);
  } finally {
    box.dispose();
  }
}

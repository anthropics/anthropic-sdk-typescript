// The one way to the file system. An untrusted path is checked inside the call that uses it.
// - Confinement: no call on a Root reaches anything outside it. Against code that writes in the root in the middle of a
//   call, this holds only on Linux with /proc, and on Deno only from 2.8.3 on.
// - Read-only directories: no call changes what the caller marked. This does not hold against such code, or against
//   whoever can rename the directory.
// - Secrets and modes: what a call creates is owner-only, whatever the umask is, but for a download. A secret or config
//   file that another user could have written is refused. Its parent directories are not checked, and the root user
//   skips the owner check.
// - Bounds: a call ends and stays within its caps, but not against such code. readUncheckedFile, openUploadFile and
//   writeDownloadFile have none. On Bun and Deno, walk reads all the names in a directory at once.
// - Terminal-safe text: what a call returns holds no character that a terminal acts on, but for the path from locate.
// - Windows: it has no owners and none of these modes, so Secrets and modes does not hold.
import type { FileHandle } from 'node:fs/promises';
import { crypto, fs, os, path as nodePath } from '../node';
import { foldName } from './fold-name';

const fsp = fs.promises;

const MESSAGES = {
  'invalid-path': 'not a path this module accepts',
  'escapes-root': 'path leads outside the root',
  'not-found': 'no such file or directory',
  exists: 'already exists',
  'not-a-file': 'not a regular file',
  'not-a-directory': 'not a directory',
  'read-only': 'inside a read-only directory',
  'too-large': 'larger than the limit',
  'limit-exceeded': 'more entries or bytes than the limit',
  'insecure-permissions': 'owner or permissions are too open',
  io: 'file system error',
};
export type SecureFSErrorCode = keyof typeof MESSAGES;

export class SecureFSError extends Error {
  readonly code: SecureFSErrorCode;
  /** The path as the caller wrote it, made printable. */
  readonly path: string;
  /** The name of the OS error, such as EACCES. Only with the code io. */
  readonly errno: string | undefined;
  constructor(code: SecureFSErrorCode, path: string, more: { errno?: string; detail?: string } = {}) {
    path = path.replace(UNPRINTABLE, '\ufffd');
    super(
      MESSAGES[code] +
        (more.errno ? ' (' + more.errno + ')' : '') +
        ': ' +
        JSON.stringify(path) +
        (more.detail ? '. ' + more.detail : ''),
    );
    this.name = 'SecureFSError';
    this.code = code;
    this.path = path;
    this.errno = more.errno;
  }
}

/** A location chosen by someone the program trusts. The only way to name a place that is not inside a Root. */
export class TrustedPath {
  #path: string;
  constructor(_key: typeof construct, path: string) {
    this.#path = nodePath.resolve(path);
  }
  /** States that whoever chose this string may point anywhere the process can reach. */
  static trust(path: string): TrustedPath {
    return new TrustedPath(construct, path);
  }
  /** The value of an environment variable, trimmed. Unset or empty is undefined. */
  static fromEnv(variable: string): TrustedPath | undefined {
    const value = process.env[variable]?.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
    return value ? new TrustedPath(construct, value) : undefined;
  }
  static home(): TrustedPath {
    let home = '';
    try {
      home = os.homedir();
    } catch {
      // It throws without HOME and without an entry in the user database.
    }
    if (!nodePath.isAbsolute(home))
      throw new SecureFSError('invalid-path', '~', { detail: 'the home directory is not known' });
    return new TrustedPath(construct, home);
  }
  /** One more name, from anyone. A link at the name is followed. */
  child(name: string): TrustedPath {
    return new TrustedPath(construct, nodePath.join(this.#path, parseName(name)));
  }
  /** To show to someone, or to hand to a process. */
  get value(): string {
    return this.#path;
  }
}

/** A replaced file keeps its mode, for a tree that people edit too, or becomes 0600. A new file is owner-only. */
export type RootOptions = { replacedFiles: 'keep-permissions' | 'owner-only' };
export type Info = { size: number; mtimeNs: bigint; ctimeNs: bigint; executable: boolean };
export type Stat = Info & { kind: 'file' | 'dir' | 'other' };
export type Entry = Info & { path: string; kind: 'file' | 'dir' | 'link' | 'other' };
export type WalkOptions = {
  /** 'skip-names' passes over a name that cannot be handed back. 'skip' also passes over what the OS does not show. */
  ifUnlistable: 'skip' | 'skip-names' | 'refuse';
  /** How many entries the call may list in all. */
  maxEntries: number | null;
  /** 1 lists the directory itself. null is the whole tree. */
  maxDepth: number | null;
};
export type Verdict = void | 'skip' | 'stop' | Promise<void | 'skip' | 'stop'>;
/** A write that is refused before it starts never touches the stream, so the caller closes it. */
export type Data = string | Uint8Array | { stream: AsyncIterable<Uint8Array>; maxBytes: number | null };
export type TreeEntry =
  | { path: string; kind: 'dir' }
  | { path: string; kind: 'file'; executable: boolean; content: string | Uint8Array };

/** A directory that untrusted paths cannot leave. A path is relative and from anyone, and '' is the root. */
export class Root {
  constructor(_key: typeof construct, state: State) {
    states.set(this, state);
  }

  /** The directory at a trusted path. Links on the way are followed, so no untrusted party may write on the way. */
  static at(dir: TrustedPath, options: RootOptions): Root {
    return new Root(construct, {
      top: dir.value,
      floor: [],
      keepPermissions: options.replacedFiles === 'keep-permissions',
      readOnly: [],
    });
  }

  /** The same, created owner-only with any missing parents. One that is there is taken as it is, owner and mode too. */
  static async ensure(dir: TrustedPath, options: RootOptions): Promise<Root> {
    await fsp.mkdir(dir.value, { recursive: true, mode: DIR_MODE }).catch((e) => {
      // Something that is no directory is there or on the way. Which errno says so differs between runtimes.
      if (['EEXIST', 'ENOENT', 'ELOOP'].includes(errnoOf(e)!))
        throw new SecureFSError('not-a-directory', dir.value);
      throw translate(e, dir.value);
    });
    return Root.at(dir, options);
  }

  /** The first of `dirs` that holds `path`, and the way from there. A relative `path` starts at the first. */
  static async locate(
    dirs: TrustedPath[],
    path: string,
    options: RootOptions,
  ): Promise<{ root: Root; path: string }> {
    const names = splitPath(nodePath.resolve(dirs[0]?.value ?? nodePath.sep, path));
    for (const dir of dirs) {
      for (const top of [dir.value, await fsp.realpath(dir.value).catch(() => dir.value)]) {
        const prefix = splitPath(top);
        if (startsWith(names, prefix)) {
          return { root: Root.at(dir, options), path: names.slice(prefix.length).join('/') };
        }
      }
    }
    throw new SecureFSError('escapes-root', path);
  }

  /** The whole file, or undefined if there is none. */
  async read(path: string, limits: { maxBytes: number | null }): Promise<Uint8Array | undefined> {
    return withFile(stateOf(this), path, (handle) =>
      readCapped(handle, limits.maxBytes ?? Infinity, path),
    ).catch(absent);
  }

  /** The file in chunks, or undefined if there is none. It is closed when use ends. */
  async readStream<T extends {} | null>(
    path: string,
    use: (file: { size: number; chunks: AsyncIterable<Uint8Array> }) => Promise<T>,
  ): Promise<T | undefined> {
    // A not-found that use itself throws does not mean that there is no file.
    let opened = false;
    return withFile(stateOf(this), path, (handle, size) => {
      opened = true;
      return use({ size, chunks: readChunks(handle) });
    }).catch((e) => (opened ? Promise.reject(e) : absent(e)));
  }

  /** What is at the path, or undefined if nothing is. */
  async stat(path: string): Promise<Stat | undefined> {
    return lookup(stateOf(this), parsePath(path), path, { followLeaf: true }, async ({ dir, leaf }) => {
      const st = await fsp.lstat(dir.at(leaf ?? '.'), { bigint: true });
      return { kind: kindOf(st) as Stat['kind'], ...infoOf(st) };
    }).catch(absent);
  }

  /**
   * Calls visit for every entry below path, sorted, parents first. Links are reported and never entered.
   * visit can return 'skip' to stay out of a directory, or 'stop'. A directory more than 128 levels down is refused.
   */
  async walk(path: string, options: WalkOptions, visit: (entry: Entry) => Verdict): Promise<void> {
    let entriesLeft = options.maxEntries ?? Infinity;
    const maxDepth = options.maxDepth ?? Infinity;
    // An entry that was removed since it was listed is not a gap in the listing.
    const gone = options.ifUnlistable === 'skip' ? () => undefined : ignore('ENOENT');
    // False: the caller said stop.
    const descend = async (dir: Dir, names: string[], depth: number): Promise<boolean> => {
      try {
        const listed: Array<{ raw: Buffer; name: string }> = [];
        try {
          for await (const raw of listDir(dir.self())) {
            const name = raw.toString('utf8');
            if (TEMP_NAME.test(name)) continue;
            // Only names that the other methods would take back, and that mean the same file when they do.
            if (!Buffer.from(name, 'utf8').equals(raw) || nameProblem(name, WINDOWS)) {
              if (options.ifUnlistable === 'refuse')
                throw new SecureFSError('invalid-path', path, {
                  detail: 'the directory has a name that cannot be listed',
                });
              continue;
            }
            if (--entriesLeft < 0) throw new SecureFSError('limit-exceeded', path);
            listed.push({ raw, name });
          }
        } catch (e) {
          // The portable lookup only finds out here that a directory cannot be opened.
          if (depth === 1 || e instanceof SecureFSError) throw e;
          gone(e);
          return true;
        }
        // By bytes, which is also by code point. A string comparison here goes by UTF-16 units.
        listed.sort((a, b) => Buffer.compare(a.raw, b.raw));
        for (const { name } of listed) {
          const st = await fsp.lstat(dir.at(name), { bigint: true }).catch(gone);
          if (!st) continue;
          const verdict = await visit({ path: [...names, name].join('/'), kind: kindOf(st), ...infoOf(st) });
          if (verdict === 'stop') return false;
          if (!st.isDirectory() || verdict === 'skip' || depth >= maxDepth) continue;
          if (depth > MAX_LEVELS) throw new SecureFSError('invalid-path', path);
          const child = await dir.open(name).catch(gone);
          if (child && !('link' in child) && !(await descend(child, [...names, name], depth + 1)))
            return false;
        }
        return true;
      } finally {
        await dir.close();
      }
    };
    const names = parsePath(path);
    await lookup(stateOf(this), names, path, { followLeaf: true }, async (found) =>
      descend(await openLeafDir(found, path), names, 1),
    );
  }

  /** Creates the file. If one is there already, 'replace' swaps it atomically and 'refuse' throws. */
  async write(path: string, data: Data, options: { ifExists: 'replace' | 'refuse' }): Promise<void> {
    const state = stateOf(this);
    const replace = options.ifExists === 'replace';
    await lookup(
      state,
      parsePath(path),
      path,
      { followLeaf: replace, makeParents: true, changes: true },
      async ({ dir, leaf }) => {
        if (leaf === undefined) throw new SecureFSError(replace ? 'not-a-file' : 'exists', path);
        const existing = await fsp.lstat(dir.at(leaf)).catch(ignore('ENOENT'));
        if (existing && !replace) throw new SecureFSError('exists', path);
        if (existing && !existing.isFile()) throw new SecureFSError('not-a-file', path);
        const mode = state.keepPermissions && existing ? existing.mode & 0o777 : FILE_MODE;
        await (replace ? writeViaTemp : writeExclusive)(dir, leaf, mode, data, path);
      },
    );
  }

  /** Removes a file or a link. */
  async remove(path: string): Promise<void> {
    await withEntry(stateOf(this), path, async (dir, leaf) => {
      if ((await fsp.lstat(dir.at(leaf))).isDirectory()) throw new SecureFSError('not-a-file', path);
      await fsp.unlink(dir.at(leaf));
    });
  }

  /**
   * Removes what is at the path, with everything in it. Nothing there is no failure. Links are removed, not entered.
   * The root itself is refused, and so is a directory more than 128 levels down.
   */
  async removeTree(path: string): Promise<void> {
    await withEntry(stateOf(this), path, (dir, leaf) => removeEntry(dir, leaf)).catch((e) => {
      if ((e as SecureFSError).code !== 'not-found') throw e;
    });
  }

  /** Moves a file or directory. Refuses if the destination exists. */
  async rename(from: string, to: string): Promise<void> {
    const state = stateOf(this);
    await withEntry(state, from, async (dir, leaf) => {
      await fsp.lstat(dir.at(leaf));
      await lookup(
        state,
        parsePath(to),
        to,
        { followLeaf: false, makeParents: true, changes: true },
        async (target) => {
          if (target.leaf === undefined) throw new SecureFSError('exists', to);
          if (await fsp.lstat(target.dir.at(target.leaf)).catch(ignore('ENOENT')))
            throw new SecureFSError('exists', to);
          await fsp.rename(dir.at(leaf), target.dir.at(target.leaf));
        },
      );
    });
  }

  /**
   * Writes a whole directory in this one, or nothing. One name, from anyone. Refuses if it exists at the start.
   * maxEntries counts what the call creates, not what is handed in.
   */
  async writeTree(
    name: string,
    entries: AsyncIterable<TreeEntry> | Iterable<TreeEntry>,
    limits: { maxEntries: number | null; maxTotalBytes: number | null },
  ): Promise<OwnedRoot> {
    const state = stateOf(this);
    let entriesLeft = limits.maxEntries ?? Infinity;
    const count = (): void => {
      if (--entriesLeft < 0) throw new SecureFSError('limit-exceeded', name);
    };
    const budget = { bytes: limits.maxTotalBytes ?? Infinity };
    // The parent stays open throughout, so that the last step and the removal after a failure reach the same directory.
    const floor = await lookup(
      state,
      [parseName(name)],
      name,
      { followLeaf: false, changes: true },
      async ({ dir, names }) => {
        if (await fsp.lstat(dir.at(name)).catch(ignore('ENOENT'))) throw new SecureFSError('exists', name);
        const temp = tempName();
        await fsp.mkdir(dir.at(temp), { mode: DIR_MODE });
        try {
          const staged = { ...state, floor: [...names.slice(0, -1), temp] };
          for await (const entry of entries) {
            const options = { followLeaf: false, makeParents: true, onMkdir: count };
            await lookup(staged, parsePath(entry.path), entry.path, options, async ({ dir, leaf }) => {
              if (leaf === undefined) throw new SecureFSError('invalid-path', entry.path);
              if (entry.kind === 'dir')
                return fsp.mkdir(dir.at(leaf), { mode: DIR_MODE }).then(count, ignore('EEXIST'));
              count();
              await writeExclusive(
                dir,
                leaf,
                entry.executable ? EXECUTABLE_MODE : FILE_MODE,
                entry.content,
                entry.path,
                budget,
              );
            });
          }
          await fsp.rename(dir.at(temp), dir.at(name));
        } catch (e) {
          await removeEntry(dir, temp).catch(() => {});
          throw e;
        }
        return names;
      },
    );
    return new OwnedRoot(construct, { ...state, floor, keepPermissions: false });
  }

  /** A narrower root at a directory in this one, created if it is missing. One name, from anyone, and never a path. */
  async ensureRoot(name: string): Promise<Root> {
    const state = stateOf(this);
    parseName(name);
    const floor = await lookup(state, [name], name, { followLeaf: true }, async (found) => {
      await (await openLeafDir(found, name)).close();
      return found.names;
    }).catch((e) => {
      if ((e as SecureFSError).code !== 'not-found') throw e;
      // The extra name is never touched: it makes the directory itself one of the parents to create.
      const options = { followLeaf: false, makeParents: true, changes: true };
      return lookup(state, [name, tempName()], name, options, async (found) => found.names.slice(0, -1));
    });
    return new Root(construct, { ...state, floor });
  }

  /** A new directory in this one. Refuses if anything is already there. One name, like ensureRoot. */
  async createRoot(name: string): Promise<OwnedRoot> {
    const state = stateOf(this);
    const options = { followLeaf: false, changes: true };
    const floor = await lookup(state, [parseName(name)], name, options, async ({ dir, names }) => {
      await fsp.mkdir(dir.at(name), { mode: DIR_MODE });
      return names;
    });
    return new OwnedRoot(construct, { ...state, floor, keepPermissions: false });
  }

  /** The same root, refusing every change under these directories, by any path or link. Touches nothing. */
  withReadOnly(dirs: TrustedPath[]): Root {
    const state = stateOf(this);
    return new Root(construct, {
      ...state,
      readOnly: [...state.readOnly, ...dirs.map((dir) => dir.value)],
    });
  }

  /**
   * Where something inside this root is on the host, for a process to be spawned on it.
   * The process looks the path up again, so what was checked here holds for this instant only.
   */
  async pathForSubprocess(path: string): Promise<SubprocessPath> {
    const state = stateOf(this);
    return lookup(state, parsePath(path), path, { followLeaf: true }, async ({ dir, leaf, names }) => {
      await fsp.lstat(dir.at(leaf ?? '.'));
      return new SubprocessPath(construct, nodePath.join(await fsp.realpath(state.top), ...names));
    });
  }
}

/** A root this process created. Only such a root can delete itself. */
export class OwnedRoot extends Root {
  /** Removes the directory and everything in it. */
  async destroy(): Promise<void> {
    const state = stateOf(this);
    const name = state.floor[state.floor.length - 1]!;
    const parent = { ...state, floor: state.floor.slice(0, -1) };
    await lookup(parent, [name], '', { followLeaf: false, changes: true }, async ({ dir }) => {
      if (!(await fsp.lstat(dir.at(name))).isDirectory()) throw new SecureFSError('not-a-directory', '');
      await removeEntry(dir, name);
    }).catch(absent);
  }
}

/** Where something in a Root is on the host, for a process. Its name may come from anyone, so it is no TrustedPath. */
export class SubprocessPath {
  #path: string;
  constructor(_key: typeof construct, path: string) {
    this.#path = path;
  }
  get value(): string {
    return this.#path;
  }
}

/** A secret this program wrote, or undefined if there is none. Refused if anyone else can read or write it. */
export function readSecretFile(path: TrustedPath): Promise<Uint8Array | undefined> {
  return readChecked(path, 0o077, 'chmod 600');
}

/** A file that decides where secrets go, or undefined if there is none. Refused if anyone else can change it. */
export function readConfigFile(path: TrustedPath): Promise<Uint8Array | undefined> {
  return readChecked(path, 0o022, 'chmod go-w');
}

/** No checks and no caps. For a file that someone else puts in place and rotates, such as a projected token. */
export function readUncheckedFile(path: TrustedPath): Promise<Uint8Array | undefined> {
  return fsp.readFile(path.value).catch((e) => absent(translate(e, path.value)));
}

/** Owner-only from the first instant, replaced atomically. Missing parents are owner-only. A link there is replaced. */
export async function writeSecretFile(path: TrustedPath, data: string | Uint8Array): Promise<void> {
  const shown = path.value;
  const parent = await Root.ensure(TrustedPath.trust(nodePath.dirname(shown)), {
    replacedFiles: 'owner-only',
  });
  await lookup(
    stateOf(parent),
    [nodePath.basename(shown)],
    shown,
    { followLeaf: false },
    async ({ dir, leaf }) => {
      await writeViaTemp(dir, leaf!, FILE_MODE, data, shown);
      // So that the rename itself is on disk after a crash. Best effort: not every file system allows it.
      const handle = await fsp.open(dir.self(), flags('dir', true)).catch(() => undefined);
      await handle?.sync().catch(() => {});
      await handle?.close().catch(() => {});
    },
  );
}

/** A file to send, read-only. The errors are Node's own. The caller closes it. */
export function openUploadFile(path: TrustedPath): Promise<FileHandle> {
  return fsp.open(path.value);
}

/** A response to save, written in place. A new file gets what the umask leaves of 0666. The errors are Node's own. */
export function writeDownloadFile(
  path: TrustedPath,
  data: AsyncIterable<Uint8Array>,
  options: { ifExists: 'replace' | 'refuse' },
): Promise<void> {
  return fsp.writeFile(path.value, data, { flag: options.ifExists === 'replace' ? 'w' : 'wx' });
}

/** Where a trusted path leads, then where each link on the way sits. Missing names are kept as written. */
export async function resolveTrusted(path: string): Promise<string[]> {
  try {
    return (await walkTrusted(path)).places;
  } catch (e) {
    throw translate(e, path);
  }
}

/** Whether a resolved host path is inside one of the directories. For the process module, so that both fold alike. */
export async function insideAny(dirs: TrustedPath[]): Promise<(resolved: string) => boolean> {
  const prefixes = await Promise.all(
    dirs.map(async ({ value }) => fold(splitPath((await resolveTrusted(value))[0]!))),
  );
  return (resolved) => prefixes.some((prefix) => startsWith(fold(splitPath(resolved)), prefix));
}

const fold = (names: string[]): string[] => names.map((name) => foldName(name, WINDOWS));

/** Why a name from untrusted input is refused, or undefined. */
export function nameProblem(name: string, windows: boolean): string | undefined {
  return (
    // Half a surrogate pair is written to disk as U+FFFD, so two strings would name one file.
    name.search(UNPRINTABLE) >= 0 ? 'the name has a character that cannot be shown'
      // What a listing leaves out, no input can name. Or an archive could plant what nobody sees.
    : TEMP_NAME.test(name) ? 'the name is reserved for temporary files'
    : windows && WINDOWS_ALIAS.test(name) ? 'Windows takes the name for another file or for a device'
    : undefined
  );
}

function checkName(name: string, shown: string): void {
  const why = nameProblem(name, WINDOWS);
  if (why) throw new SecureFSError('invalid-path', shown, { detail: why });
}

/** A relative path, as a list of names. The empty list is the root itself. */
function parsePath(path: string): string[] {
  if (Buffer.byteLength(path) > MAX_PATH_BYTES)
    throw new SecureFSError('invalid-path', path, { detail: 'the path is too long' });
  const parts = path.split(SEPARATORS);
  if (path !== '' && parts[0] === '')
    throw new SecureFSError('invalid-path', path, { detail: 'the path must be relative' });
  const names: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    // Collapsed before lookup, as path.normalize does: a/../b is b, whatever a is.
    if (part !== '..') names.push(part);
    else if (names.pop() === undefined) throw new SecureFSError('escapes-root', path);
  }
  if (names.length > MAX_LEVELS)
    throw new SecureFSError('invalid-path', path, { detail: 'the path is too long' });
  for (const name of names) checkName(name, path);
  return names;
}

function parseName(name: string): string {
  if (name === '' || name === '.' || name === '..' || SEPARATORS.test(name)) {
    throw new SecureFSError('invalid-path', name, { detail: 'one file name is expected' });
  }
  checkName(name, name);
  return name;
}

const tempName = (): string => '.secure-fs-tmp-' + crypto.randomBytes(8).toString('hex');
const startsWith = (names: string[], prefix: string[]): boolean =>
  prefix.every((name, i) => names[i] === name);
const splitPath = (path: string): string[] =>
  path.split(SEPARATORS).filter((part) => part !== '' && part !== '.');

/** What a root is: a trusted directory, and the real names from there down to the root. Nothing is held open. */
type State = { top: string; floor: string[]; keepPermissions: boolean; readOnly: string[] };
/** leaf: undefined for the root itself. names: the real names from the top, after every link was resolved. */
type Found = { dir: Dir; leaf: string | undefined; names: string[] };
type LookupOptions = { followLeaf: boolean; makeParents?: boolean; changes?: boolean; onMkdir?: () => void };

// Kept outside the class so that no property, getter or method can hand the path to a caller.
const states = new WeakMap<Root, State>();
const stateOf = (root: Root): State => states.get(root)!;
const construct = Symbol('construct');

/** Looks names up one at a time below the root and hands over the open parent of the last one. */
async function lookup<T>(
  state: State,
  names: string[],
  shown: string,
  options: LookupOptions,
  use: (found: Found) => Promise<T>,
): Promise<T> {
  const floor = state.floor.length;
  const guard = options.changes && state.readOnly.length > 0 ? await readOnlyGuard(state, shown) : undefined;
  const parts = [...state.floor, ...names];
  let links = 0;
  let steps = 0;
  const follow = (i: number, target: string): void => {
    if (i < floor || ++links > MAX_LINKS || nodePath.isAbsolute(target))
      throw new SecureFSError('escapes-root', shown);
    const targetParts = splitPath(target);
    for (const part of targetParts) if (part !== '..') checkName(part, shown);
    parts.splice(i, 1, ...targetParts);
  };
  restart: for (;;) {
    let dir: Dir | undefined;
    let i = 0;
    try {
      dir = await openTop(state.top);
      for (; i < parts.length; i++) {
        const part = parts[i]!;
        if (++steps > MAX_STEPS) throw new SecureFSError('escapes-root', shown);
        // Only a link's target has '..'. What comes before it is real, so dropping one name is what the OS does.
        if (part === '..') {
          if (i <= floor) throw new SecureFSError('escapes-root', shown);
          parts.splice(i - 1, 2);
          continue restart;
        }
        // Everything before position i is real by the time this runs, so the comparison is on real names.
        await guard?.(parts.slice(0, i + 1), dir.at(part), false);
        if (i === parts.length - 1 && i >= floor) {
          const link = options.followLeaf ? await readLink(dir.at(part)) : undefined;
          if (link === undefined) break;
          follow(i, link);
          continue restart;
        }
        if (options.makeParents && i >= floor) {
          await fsp.mkdir(dir.at(part), { mode: DIR_MODE }).then(options.onMkdir, ignore('EEXIST'));
        }
        const child = await dir.open(part);
        if ('link' in child) {
          follow(i, child.link);
          continue restart;
        }
        await dir.close();
        dir = child;
      }
      const leaf = parts.length > floor ? parts[parts.length - 1] : undefined;
      await guard?.(parts, dir.at(leaf ?? '.'), true);
      return await use({ dir, leaf, names: parts });
    } catch (e) {
      if (errnoOf(e) === 'ENOTDIR' && (!dir || i < floor))
        throw new SecureFSError('not-a-directory', '', { detail: 'the root is not a directory' });
      throw translate(e, shown);
    } finally {
      await dir?.close();
    }
  }
}

async function openLeafDir({ dir, leaf }: Found, shown: string): Promise<Dir> {
  // For the root itself a second handle, because the caller closes what it is given.
  const child = await dir.open(leaf ?? '.');
  if ('link' in child) throw new SecureFSError('escapes-root', shown);
  return child;
}

async function openTop(path: string): Promise<Dir> {
  // Asked once, and on Linux only. Without a /proc that this process may use, names resolve by path.
  // Any other failure says nothing about /proc, so it is not remembered.
  anchoring ??=
    process.platform === 'linux' &&
    !OLD_DENO &&
    // In Node's permission model, a grant to write in a directory does not cover its path in /proc.
    process.permission?.has('fs.write', '/proc/self/fd') !== false &&
    !!(await fsp.stat('/proc/self/fd').catch(ignore('ENOENT', 'EACCES', 'EPERM', 'NotCapable')));
  if (anchoring) return new AnchoredDir(await fsp.open(path, flags('dir', true)));
  if (!(await fsp.stat(path)).isDirectory()) throw osError('ENOTDIR');
  return new PlainDir(path);
}

// Before 2.8.3, Deno cannot always reach an open directory through /proc. Before 2.7.14, it lists no names in bytes.
const OLD_DENO = /^(1\.|2\.[0-7]\.|2\.8\.[0-2]$)/.test(process.versions['deno'] ?? '');
const NAMES = (OLD_DENO ? {} : { encoding: 'buffer' }) as { encoding: 'buffer' };

let anchoring: boolean | undefined;
/** For this module's tests only: undefined probes again, false forces the portable lookup. */
export function setAnchoringForTests(value: boolean | undefined): void {
  anchoring = value;
}

/** A directory reached during a lookup. Every operation on an entry goes through at(name). */
interface Dir {
  at(name: Name): Name;
  self(): Name;
  /** The child directory, or the link's target if the entry is a link. */
  open(name: Name): Promise<Dir | { link: string }>;
  close(): Promise<void>;
}

/** A Buffer is a name that is not valid UTF-8. Only deleting meets one. */
type Name = string | Buffer;
const join = (dir: Name, name: Name): Name =>
  typeof dir === 'string' && typeof name === 'string' ?
    dir + nodePath.sep + name
  : Buffer.concat([Buffer.from(dir), Buffer.from(nodePath.sep), Buffer.from(name)]);

/** Linux: names resolve against an open descriptor, so a swapped parent cannot redirect them. */
class AnchoredDir implements Dir {
  #handle: FileHandle;
  constructor(handle: FileHandle) {
    this.#handle = handle;
  }
  self(): string {
    return '/proc/self/fd/' + this.#handle.fd;
  }
  at(name: Name): Name {
    return join(this.self(), name);
  }
  async open(name: Name): Promise<Dir | { link: string }> {
    try {
      return new AnchoredDir(await fsp.open(this.at(name), flags('dir')));
    } catch (e) {
      if (errnoOf(e) !== 'ELOOP' && errnoOf(e) !== 'ENOTDIR') throw e;
      const link = await readLink(this.at(name));
      if (link === undefined) throw e;
      return { link };
    }
  }
  close(): Promise<void> {
    return this.#handle.close();
  }
}

/** Everywhere else: names resolve against a path whose components were each looked at. */
class PlainDir implements Dir {
  #path: Name;
  constructor(path: Name) {
    this.#path = path;
  }
  self(): Name {
    return this.#path;
  }
  at(name: Name): Name {
    return join(this.#path, name);
  }
  async open(name: Name): Promise<Dir | { link: string }> {
    const st = await fsp.lstat(this.at(name));
    const link = st.isSymbolicLink() ? await readLink(this.at(name)) : undefined;
    if (link !== undefined) return { link };
    if (!st.isDirectory()) throw osError('ENOTDIR');
    return new PlainDir(this.at(name));
  }
  async close(): Promise<void> {}
}

/** The names in a directory, in bytes. */
async function* listDir(path: Name): AsyncGenerator<Buffer> {
  if ('bun' in process.versions || 'deno' in process.versions) {
    // Bun before 1.4 gives plain Uint8Arrays.
    for (const name of await fsp.readdir(path, NAMES)) yield Buffer.from(name);
    return;
  }
  // The types do not know 'buffer' here. With it each name is a Buffer, and Buffer.from copies it.
  const dir = await fsp.opendir(path, { encoding: 'buffer' as BufferEncoding });
  for await (const { name } of dir) yield Buffer.from(name);
}

/** undefined: no link is there. */
async function readLink(path: Name): Promise<string | undefined> {
  const raw = await fsp
    .readlink(path, { encoding: 'buffer' })
    .then((bytes) => Buffer.from(bytes), ignore('EINVAL', 'ENOENT', 'ENOTDIR')); // Deno gives a plain Uint8Array
  // In a string, bytes that are not UTF-8 are U+FFFD, which names another entry.
  if (raw && !Buffer.from(raw.toString()).equals(raw)) throw osError('EILSEQ');
  return raw?.toString();
}

/** How to open. Chosen by platform: some runtimes give a constant that a platform lacks a value all the same. */
function flags(what: 'dir' | 'file' | 'create', followLinks = false): number | string {
  if (WINDOWS) return what === 'create' ? 'wx' : 'r';
  const c = fs.constants;
  // Node does not export it, and sets it by itself. Other runtimes do not, and a child process must not
  // inherit a directory.
  const O_CLOEXEC =
    process.platform === 'linux' ? 0o2000000
    : process.platform === 'darwin' ? 0o100000000
    : 0;
  const how =
    what === 'dir' ? c.O_RDONLY | c.O_DIRECTORY
    : what === 'file' ? c.O_RDONLY | c.O_NONBLOCK
    : c.O_WRONLY | c.O_CREAT | c.O_EXCL;
  return how | O_CLOEXEC | (followLinks ? 0 : c.O_NOFOLLOW);
}

/**
 * places: what resolveTrusted returns.
 * ups: each '..' on the way, as an entry of the directory it steps out of. Moving that directory moves the path.
 */
async function walkTrusted(path: string): Promise<{ places: string[]; ups: string[] }> {
  const links: string[] = [];
  const ups: string[] = [];
  let at = nodePath.parse(path).root;
  const rest = splitPath(path.slice(at.length));
  let steps = 0;
  for (let name = rest.shift(); name !== undefined; name = rest.shift()) {
    if (++steps > MAX_STEPS) throw osError('ELOOP');
    // join steps up for '..'. A link's target can contain it, and so can a path that is handed over as written.
    const next = nodePath.join(at, name);
    if (name === '..') ups.push(at + nodePath.sep + name);
    const target = name === '..' ? undefined : await readLink(next);
    if (target === undefined) {
      at = await longPath(next);
      continue;
    }
    if (links.push(next) > MAX_TRUSTED_LINKS) throw osError('ELOOP');
    if (nodePath.isAbsolute(target)) at = nodePath.parse(target).root;
    rest.unshift(...splitPath(nodePath.isAbsolute(target) ? target.slice(at.length) : target));
  }
  return { places: [await longPath(at), ...links], ups };
}

/** On Windows an entry can have a short name too. This gives the long one. A missing entry is kept as written. */
const longPath = async (path: string): Promise<string> =>
  (WINDOWS && (await fsp.realpath(path).catch(ignore('ENOENT', 'ENOTDIR')))) || path;

/**
 * Refuses an entry, with its names counted from the top, that is inside a read-only directory. whole: or that contains
 * one. Both sides are resolved first. Every link and every '..' that a read-only path goes through is read-only too.
 */
async function readOnlyGuard(
  state: State,
  shown: string,
): Promise<(names: string[], entry: Name, whole: boolean) => Promise<void>> {
  // Some disks give an entry a second name, such as the short names of a Windows disk on Linux. So an entry counts under
  // the names of the first path that led to it. Windows itself has no such names left: parsePath refuses them.
  const known = new Map<string, string[]>();
  const enter = async (parent: string[], name: string, entry: Name): Promise<string[]> => {
    const names = [...parent, ...fold([name])];
    // Not there, or a runtime's permissions hide the parents of what it may read.
    const st = WINDOWS ? undefined : await fsp.lstat(entry, { bigint: true }).catch(() => undefined);
    if (st === undefined) return names;
    const id = st.dev + ':' + st.ino;
    if (!known.has(id)) known.set(id, names);
    return known.get(id)!;
  };
  const namesAt = new Map<string, string[]>();
  const namesOf = async (path: string): Promise<string[]> => {
    const up = nodePath.dirname(path);
    const names =
      namesAt.get(path) ??
      (up === path ? fold(splitPath(path)) : await enter(await namesOf(up), nodePath.basename(path), path));
    namesAt.set(path, names);
    return names;
  };
  const dirs: string[][] = [];
  let top: string[];
  try {
    top = await namesOf((await walkTrusted(state.top)).places[0]!);
    for (const path of state.readOnly) {
      const { places, ups } = await walkTrusted(path);
      for (const place of places) dirs.push(await namesOf(place));
      for (const up of ups) dirs.push([...(await namesOf(nodePath.dirname(up))), '..']);
    }
  } catch {
    throw new SecureFSError('read-only', shown, { detail: 'a read-only directory could not be resolved' });
  }
  // What the names lead to so far, by their number. The lookup asks about each entry on the way in turn.
  const real = [top];
  return async (names, entry, whole) => {
    const last = names.length;
    if (last > 0) real[last] = await enter(real[last - 1]!, names[last - 1]!, entry);
    const target = real[last]!;
    if (dirs.some((dir) => startsWith(target, dir) || (whole && startsWith(dir, target))))
      throw new SecureFSError('read-only', shown);
  };
}

function withFile<T>(
  state: State,
  path: string,
  use: (handle: FileHandle, size: number) => Promise<T>,
): Promise<T> {
  return lookup(state, parsePath(path), path, { followLeaf: true }, async ({ dir, leaf }) => {
    if (leaf === undefined) throw new SecureFSError('not-a-file', path);
    const handle = await fsp.open(dir.at(leaf), flags('file'));
    try {
      const st = await handle.stat();
      if (!st.isFile()) throw new SecureFSError('not-a-file', path);
      return await use(handle, st.size);
    } finally {
      await handle.close();
    }
  });
}

/** Reads to the end, not to the size stat reported: the file can grow in between. */
async function readCapped(handle: FileHandle, maxBytes: number, shown: string): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of readChunks(handle)) {
    total += chunk.length;
    if (total > maxBytes) throw new SecureFSError('too-large', shown);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, total);
}

/** Not createReadStream: before 1.4, Bun then leaves the file open. */
async function* readChunks(handle: FileHandle): AsyncGenerator<Buffer> {
  const size = 64 * 1024;
  for (;;) {
    const { bytesRead, buffer } = await handle.read(Buffer.alloc(size), 0, size, null);
    if (bytesRead === 0) return;
    yield buffer.subarray(0, bytesRead);
  }
}

async function readChecked(
  path: TrustedPath,
  forbidden: number,
  fix: string,
): Promise<Uint8Array | undefined> {
  const shown = path.value;
  let handle: FileHandle | undefined;
  try {
    handle = await fsp.open(shown, flags('file', true));
    const st = await handle.stat();
    if (!st.isFile()) throw new SecureFSError('not-a-file', shown);
    // Windows has neither uids nor these mode bits.
    const uid = process.geteuid?.();
    if (uid !== undefined) {
      // A container that runs as the root user and reads a bind-mounted home is common.
      const ownerOk = uid === 0 || st.uid === uid || st.uid === 0;
      if (!ownerOk || (st.mode & forbidden) !== 0) {
        const found = 'It belongs to uid ' + st.uid + ' with mode ' + octal(st.mode);
        const wanted =
          'It must belong to uid ' + uid + ' or to the root user, with none of the bits ' + octal(forbidden);
        throw new SecureFSError('insecure-permissions', shown, {
          detail: found + '. ' + wanted + '. Fix: ' + (ownerOk ? fix : 'chown ' + uid),
        });
      }
    }
    return await readCapped(handle, MAX_CHECKED_BYTES, shown);
  } catch (e) {
    return absent(translate(e, shown));
  } finally {
    await handle?.close();
  }
}

const octal = (mode: number): string => '0' + (mode & 0o777).toString(8).padStart(3, '0');

const kindOf = (st: fs.BigIntStats): Entry['kind'] =>
  st.isFile() ? 'file'
  : st.isDirectory() ? 'dir'
  : st.isSymbolicLink() ? 'link'
  : 'other';
const infoOf = (st: fs.BigIntStats): Info => ({
  size: Number(st.size),
  mtimeNs: st.mtimeNs,
  ctimeNs: st.ctimeNs,
  executable: (st.mode & 0o100n) !== 0n,
});

async function writeViaTemp(dir: Dir, leaf: string, mode: number, data: Data, shown: string): Promise<void> {
  const temp = tempName();
  await writeExclusive(dir, temp, mode, data, shown);
  await fsp.rename(dir.at(temp), dir.at(leaf)).catch(async (e) => {
    await fsp.unlink(dir.at(temp)).catch(() => {});
    throw e;
  });
}

/** common: what is left of a limit on all the files of a tree together. */
async function writeExclusive(
  dir: Dir,
  name: string,
  mode: number,
  data: Data,
  shown: string,
  common?: { bytes: number },
): Promise<void> {
  const whole = typeof data === 'string' || data instanceof Uint8Array;
  const budget = common ?? { bytes: whole ? Infinity : data.maxBytes ?? Infinity };
  const handle = await fsp.open(dir.at(name), flags('create'), FILE_MODE);
  try {
    // On the handle, and before any data is in the file. Without it the file stays owner-only.
    if (mode !== FILE_MODE) await handle.chmod(mode).catch(ignore(...NOT_ON_THIS_DISK));
    for await (const chunk of whole ? [data] : data.stream) {
      budget.bytes -= typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.byteLength;
      if (budget.bytes < 0) throw new SecureFSError(common ? 'limit-exceeded' : 'too-large', shown);
      await handle.writeFile(chunk);
    }
    // Not for an entry of a tree that is being staged: nothing syncs the rename that puts the tree in place.
    if (!common) await handle.sync().catch(ignore(...NOT_ON_THIS_DISK));
    // Inside the try: some network disks say only now that the data did not fit.
    await handle.close();
  } catch (e) {
    await handle.close().catch(() => {});
    await fsp.unlink(dir.at(name)).catch(() => {});
    throw e;
  }
}

/** For a call that removes or moves what is at the path. The root itself is refused. */
function withEntry<T>(state: State, path: string, use: (dir: Dir, leaf: string) => Promise<T>): Promise<T> {
  return lookup(state, parsePath(path), path, { followLeaf: false, changes: true }, async ({ dir, leaf }) => {
    if (leaf === undefined) throw new SecureFSError('invalid-path', path);
    return use(dir, leaf);
  });
}

async function removeEntry(dir: Dir, name: Name, depth = 1): Promise<void> {
  if (!(await fsp.lstat(dir.at(name))).isDirectory()) return fsp.unlink(dir.at(name));
  // Each level holds a directory open.
  if (depth > MAX_LEVELS + 1) throw osError('ENAMETOOLONG');
  const child = await dir.open(name);
  if ('link' in child) return fsp.unlink(dir.at(name));
  try {
    // Or removeTree would take an entry that someone else removed first for a missing tree, and leave the rest.
    for (const entry of await fsp.readdir(child.self(), NAMES))
      await removeEntry(child, entry, depth + 1).catch(ignore('ENOENT'));
  } finally {
    await child.close();
  }
  await fsp.rmdir(dir.at(name));
}

/** Node's file system errors have host paths in their text, so they are translated. */
function translate(e: unknown, shown: string): unknown {
  if (typeof (e as NodeJS.ErrnoException)?.syscall !== 'string') return e;
  const errno = errnoOf(e) ?? 'UNKNOWN';
  if (errno === 'EILSEQ')
    return new SecureFSError('invalid-path', shown, {
      detail: 'a link on the way has a target that is not valid UTF-8',
    });
  const code = ERRNO_CODES[errno];
  return code ? new SecureFSError(code, shown) : new SecureFSError('io', shown, { errno });
}

const ERRNO_CODES: Record<string, SecureFSErrorCode> = {
  ENOENT: 'not-found',
  EEXIST: 'exists',
  EISDIR: 'not-a-file',
  ENOTDIR: 'not-a-directory',
  ENAMETOOLONG: 'invalid-path',
};

/**
 * A file that is not there, also because its parent is a file, is an ordinary answer. Every other refusal throws.
 * So does a root that is itself no directory, which is the path ''. Or a caller would take the root for gone.
 */
const absent = (e: unknown): undefined => {
  const code = (e as SecureFSError)?.code;
  if (code !== 'not-found' && (code !== 'not-a-directory' || (e as SecureFSError).path === '')) throw e;
  return undefined;
};

/** What the module finds out itself, in the shape of Node's errors, for translate. */
const osError = (code: string): Error => Object.assign(new Error(), { code, syscall: 'none' });
/** A permission that Deno denies has no code, only a name. */
const errnoOf = (e: unknown): string | undefined => (e as NodeJS.ErrnoException)?.code ?? (e as Error)?.name;
const ignore =
  (...errnos: string[]) =>
  (e: unknown): undefined => {
    if (!errnos.includes(errnoOf(e)!)) throw e;
  };
/** From a step that some disks cannot do at all, such as network and FUSE mounts. */
const NOT_ON_THIS_DISK = ['EINVAL', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS'];

const FILE_MODE = 0o600;
const EXECUTABLE_MODE = 0o700; // writeTree entries only
const DIR_MODE = 0o700;
const MAX_LINKS = 8; // links followed in one lookup
const MAX_STEPS = 8192; // names looked at in one lookup. A link, and each '..' in its target, starts again from the top
const MAX_PATH_BYTES = 4096; // the OS limit for a path. The anchored lookup never hands the OS the whole path
const MAX_LEVELS = 128; // names in a path. walk and removeTree go one level deeper, for writeTree's temporary directory
const MAX_TRUSTED_LINKS = 40; // the kernel's limit, for a path the OS would resolve itself
const MAX_CHECKED_BYTES = 1024 * 1024; // readSecretFile and readConfigFile
const TEMP_NAME = /^\.secure-fs-tmp-[0-9a-f]{16}$/;
const WINDOWS = os.platform() === 'win32';
const SEPARATORS = WINDOWS ? /[\\/]/ : /\//;
// A trailing dot or space, a colon, a short name, a device with or without an extension.
const WINDOWS_ALIAS = /[. ]$|:|~[0-9]|^(con|prn|aux|nul|(com|lpt)[1-9¹²³]|con(in|out)\$) *(\.|$)/i;
// C0, DEL, C1, the line separators, the characters that reorder text, and half a surrogate pair.
const UNPRINTABLE = /[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]|\p{Cs}/gu;

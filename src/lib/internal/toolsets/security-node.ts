/**
 * Upload-path allowlist and the Node file policy. Node-only: it resolves symlinks through the real
 * filesystem.
 *
 * Kept apart from the runtime-agnostic modules so that the public `helpers/beta/toolsets` entry stays importable in
 * browser and edge bundles: a static `fs`/`path` import at the top of a module reachable from it would pull the Node
 * built-ins into every bundle. Reached through `helpers/beta/toolsets/node`. The built-ins come through
 * `internal/node`, which browser builds stub, so importing this module there is harmless and using it throws.
 */
import { path } from '../../../internal/node';
import { foldName } from '../../../internal/secure-fs/fold-name';
import { Root, SecureFSError, TrustedPath } from '../../../internal/secure-fs/node';

import { NO_UPLOAD_ROOTS, ToolsetConfigError, UploadRefusedError } from './errors';
import type { BetaFilePolicy, BetaURLContext } from './hooks';

/** The refusal for a path that is not, or cannot be shown to be, under a configured upload root. */
class UploadOutsideRootsError extends UploadRefusedError {
  constructor() {
    super('file_upload path is outside the configured upload roots');
  }
}

/**
 * Default-deny upload allowlist: resolves to the real path when it is one of `roots` or below one by whole path
 * components, and rejects with `UploadRefusedError` otherwise. The refusal never lists the roots. Empty `roots`
 * refuses everything. A path that does not exist is refused. A symlink below a root must be relative and stay inside
 * that root. A `..` component is refused outright. Upload the returned path, not the argument.
 */
export async function betaCheckUploadPath(candidate: string, roots: Iterable<string>): Promise<string> {
  if (candidate === '' || candidate.includes('\0')) {
    throw new UploadRefusedError('file_upload path is empty or contains a NUL byte');
  }

  if (typeof roots === 'string') {
    // `Iterable<string>` is satisfied by a bare string, whose iteration yields characters: the
    // "/" element resolves to a parent of every absolute path and would approve everything.
    throw new ToolsetConfigError('roots must be a list of paths, not a single path');
  }

  // An empty entry is not "the current directory is a root": `path.resolve('')` is the cwd, so a blank
  // root (an empty env var split on ",") would open the whole working tree.
  const rootList = [...roots].filter((r) => r.trim() !== '');
  if (rootList.length === 0) throw new UploadRefusedError(NO_UPLOAD_ROOTS);

  if (hasParentComponent(candidate)) {
    throw new UploadRefusedError("file_upload path must not contain a '..' component");
  }

  try {
    const { root, path: rel } = await locate(rootList, candidate);
    return (await root.pathForSubprocess(rel)).value;
  } catch (e) {
    if (!(e instanceof SecureFSError)) throw e;
    const refusal =
      e.code === 'not-found' ?
        new UploadRefusedError('file_upload path does not exist')
      : new UploadOutsideRootsError();
    throw Object.assign(refusal, { cause: e });
  }
}

function hasParentComponent(candidate: string): boolean {
  return candidate.split(/[\\/]/).includes('..');
}

/** Judges the text of `candidate` alone, so that nobody can make the SDK look up a path of their choosing. */
function locate(dirs: string[], candidate: string): Promise<{ root: Root; path: string }> {
  return Root.locate(
    dirs.map((dir) => TrustedPath.trust(dir)),
    path.resolve(candidate),
    { replacedFiles: 'keep-permissions' },
  );
}

function conflicts(downloadDir: string, uploadRoots: readonly string[]): boolean {
  // The download-then-upload loop: a page-triggered download written to an upload root is readable back through
  // file_upload. Compared on the anchored paths as written: the constructor cannot wait for symlinks to be resolved.
  // Letter case and the Unicode form of a name are ignored on every platform, since a macOS disk ignores both by default.
  return uploadRoots.some((root) => isWithinFolded(root, downloadDir) || isWithinFolded(downloadDir, root));
}

function isWithinFolded(root: string, p: string): boolean {
  const names = (dir: string) =>
    path
      .resolve(dir)
      .split(path.sep)
      .map((name) => foldName(name, process.platform === 'win32'))
      .filter((name) => name !== '' && name !== '.');
  const [outer, inner] = [names(root), names(p)];
  // A name that folds to `..` could lead anywhere.
  return [...outer, ...inner].includes('..') || outer.every((name, i) => name === inner[i]);
}

export interface BetaNodeFilePolicyOptions {
  /** `file_upload` may read paths under these directories. Empty (the default) refuses every path. */
  uploadRoots?: readonly string[] | undefined;
  /**
   * Where the driver writes downloads. Exposed paths must resolve under it. Its overlap with the upload roots is
   * compared on the paths as written, ignoring letter case, so a `downloadDir` that is, or sits under, a
   * symlink into an upload root is not caught, nor is an upload root that links into `downloadDir`.
   */
  downloadDir?: string | undefined;
  /** Default false: download paths never reach the model. Has no effect without `downloadDir`. */
  exposeDownloadPaths?: boolean | undefined;
  /** Document ids (files staged with the Files API) `file_upload` may name. Empty (the default) refuses every id. */
  uploadDocumentIds?: readonly string[] | undefined;
}

/**
 * The file policy the SDK ships: `file_upload` may read paths under `uploadRoots` (symlinks resolved,
 * whole components compared, a `..` component refused outright) and may name the document ids listed in
 * `uploadDocumentIds` (none by default), and a `download_completed` path reaches the model only with
 * `exposeDownloadPaths: true` and only when it lies inside `downloadDir`.
 *
 * Keep the roots to one dedicated directory holding only the task's files, and put `downloadDir`
 * outside every upload root and outside anything another tool can reach. The driver decides where
 * downloads are written, and this object only decides what the model may see.
 */
export class BetaNodeFilePolicy implements BetaFilePolicy {
  readonly uploadRoots: readonly string[];
  readonly downloadDir: string | undefined;
  readonly exposeDownloadPaths: boolean;
  readonly uploadDocumentIds: ReadonlySet<string>;

  constructor(options: BetaNodeFilePolicyOptions = {}) {
    const roots = options.uploadRoots ?? [];
    if (roots.some((root) => root.trim() === '')) {
      // Anchoring an empty entry would silently make it the working directory.
      throw new ToolsetConfigError('uploadRoots entries must be non-empty strings');
    }

    if (options.downloadDir !== undefined && !options.downloadDir.trim()) {
      throw new ToolsetConfigError('downloadDir must be a non-empty string');
    }

    // Anchored once, here: re-resolving a relative root against the working directory at check time
    // would move the containment boundary.
    this.uploadRoots = roots.map((root) => path.resolve(root));
    this.downloadDir = options.downloadDir === undefined ? undefined : path.resolve(options.downloadDir);
    this.exposeDownloadPaths = options.exposeDownloadPaths === true;

    this.uploadDocumentIds = new Set(options.uploadDocumentIds ?? []);

    if (this.downloadDir !== undefined && conflicts(this.downloadDir, this.uploadRoots)) {
      throw new ToolsetConfigError(
        'downloadDir must be outside every upload root, otherwise a page-triggered download landing in an upload root can be read back through file_upload',
      );
    }
  }

  async resolveUploadPaths(_ctx: BetaURLContext, paths: string[]): Promise<string[]> {
    const resolved: string[] = [];
    for (const p of paths) resolved.push(await betaCheckUploadPath(p, this.uploadRoots));
    return resolved;
  }

  resolveUploadDocuments(_ctx: BetaURLContext, documentIds: string[]): string[] {
    for (const id of documentIds) {
      // The refusal contains neither the id nor a count, so a steering page cannot learn which ids exist.
      if (!this.uploadDocumentIds.has(id))
        throw new UploadRefusedError('document not in the upload allowlist');
    }
    return [...documentIds];
  }

  async isPathVisible(candidate: string): Promise<boolean> {
    if (!this.exposeDownloadPaths || this.downloadDir === undefined) return false;
    if (!path.isAbsolute(candidate) || hasParentComponent(candidate)) return false;
    try {
      const { root, path: rel } = await locate([this.downloadDir], candidate);
      // Fails for a symlink that leads out of the directory. The file itself may be missing here.
      await root.stat(rel);
      return true;
    } catch (e) {
      if (!(e instanceof SecureFSError)) throw e;
      return false;
    }
  }
}

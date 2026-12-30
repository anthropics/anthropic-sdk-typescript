/**
 * Session-level memory-store download and sync.
 *
 * A session may have several memory stores attached. This module resolves
 * where each store's folder goes on disk, creates it, and reconciles each
 * folder with its remote store — the merge rules live on
 * {@link SessionMemoryStores}.
 *
 * Node-only; like `skills.ts`, it is reachable through the shimmed `node.ts`
 * entry point.
 */

import { crypto, path } from '../../internal/node';
import type { Anthropic } from '../../client';
import { AnthropicError, APIError, ConflictError } from '../../core/error';
import { castToError } from '../../internal/errors';
import type { RequestOptions } from '../../internal/request-options';
import { loggerFor, type Logger } from '../../internal/utils/log';
import { linkAbort, settledOrAborted, withDeadline } from '../../internal/utils/abort';
import { is4xx, isStatus } from '../../internal/utils/backoff';
import { foldName } from '../../internal/secure-fs/fold-name';
import {
  SecureFSError,
  TrustedPath,
  Root,
  resolveTrusted,
  type Entry,
  type OwnedRoot,
  type SubprocessPath,
} from '../../internal/secure-fs/node';
import { checkJSON } from '../../lib/internal/check-json';
import { ToolError } from '../../lib/tools/ToolError';
import type { BetaManagedAgentsSession } from '../../resources/beta/sessions/sessions';
import type { BetaManagedAgentsMemoryStoreResource } from '../../resources/beta/sessions/resources';
import type {
  BetaManagedAgentsMemory,
  BetaManagedAgentsMemoryView,
} from '../../resources/beta/memory-stores/memories';
import { DEFAULT_MEMORY_SYNC_INTERVAL_MS, checkMemorySyncInterval } from './sync-interval';

export { DEFAULT_MEMORY_SYNC_INTERVAL_MS, MIN_MEMORY_SYNC_INTERVAL_MS } from './sync-interval';

/**
 * Whether a locally deleted file may delete its memory on the server:
 * `"enabled"` sends the delete, `"log_only"` runs the checks but only logs,
 * `"disabled"` never deletes.
 */
export type MemoryDeleteMode = 'enabled' | 'log_only' | 'disabled';

/**
 * Time bound the worker puts on each teardown pass — the final
 * {@link SessionMemoryStores.finish}, then {@link SessionMemoryStores.flushWrites} —
 * so a slow server cannot stall teardown. It also bounds each upload.
 */
export const MEMORY_FLUSH_TIMEOUT_MS = 30_000;

/**
 * Marker file stamped into every store folder; a sync trusts the folder only
 * when it matches. Never itself syncs.
 */
export const MARKER_PATH = '.anthropic-memory-store';

const MARKER_VERSION = 1;

function isMarker(rel: string): boolean {
  return fold(rel) === MARKER_PATH;
}

function markerSha(memoryStoreId: string): string {
  return sha256(`version ${MARKER_VERSION}\n${memoryStoreId}`);
}

/** How long a file must stay missing locally before its server delete goes out. */
export const DELETE_CORROBORATION_MS = 30_000;

/**
 * Page sizes for memory listings — the API's maximum per view: `basic` pages
 * carry up to 100 items, `full` pages are capped by the server.
 */
const LIST_PAGE_SIZE = 100;
const FULL_LIST_PAGE_SIZE = 20;

/**
 * How many single-memory content fetches may be in flight at once during one
 * store's pull pass. A sync rarely pulls more than a handful of memories, so
 * a higher cap buys nothing in the common case.
 */
const FETCH_CONCURRENCY = 16;

/**
 * How many uploads one store's flush keeps in flight. At ~0.3s per upload,
 * 32 clears the server's 2000-memories-per-store cap inside
 * {@link MEMORY_FLUSH_TIMEOUT_MS}.
 */
export const UPLOAD_CONCURRENCY = 32;

/**
 * Per-sync remote-delete cap bounds. The floor lets a small store's
 * deletes clear in one pass; the ceiling caps damage on large ones.
 */
const DELETE_CAP_FLOOR = 8;
const DELETE_CAP_CEILING = 50;

/** A write to a memory file waits for a running sync, so no request of a sync may hang for minutes. */
const REQUEST_TIMEOUT_MS = 30_000;

/** How long the result of a `bash` call waits for the upload of the files that the command changed. */
const UPLOAD_AFTER_COMMAND_TIMEOUT_MS = 5_000;

const MAX_FILES_IN_NOTE = 10;

const NOT_SAVED = 'not saved to memory, so the change was not made';
const NOT_CONFIRMED = 'the memory store did not confirm the change, so read the file again before you retry';
const CHANGED_BY_ANOTHER_SESSION =
  'another session changed this memory, so the next sync replaces this file with that version. ' +
  'Then read the file and make your change again';

/**
 * One directory scan: the marker check and the file listing come from the
 * same read, so a folder wiped mid-sync cannot pass the check and then look
 * empty.
 */
type MarkerScan = {
  files: Record<string, string>;
  markerOk: boolean;
  distrustReason: string | null;
};

/**
 * A session's memory stores could not be mounted.
 *
 * Thrown by {@link SessionMemoryStores.download} when a store cannot be
 * materialised on disk, and by the environment worker when a work item for a
 * session that has memory stores and has not terminated carried no sessions
 * token to reach them with.
 */
export class SessionMemoryError extends AnthropicError {
  constructor(message: string, cause?: unknown) {
    super(message);
    // in some environments the 'cause' property is already declared
    // @ts-ignore
    if (cause !== undefined) this.cause = cause;
  }

  /** @internal */
  static override readonly _errorName: string = 'SessionMemoryError';
}

/** One attached store: its folder on disk plus the sync baseline. */
type AttachedStore = {
  memoryStoreId: string;
  /** The configured path of the folder. */
  root: string;
  /** The same folder, for removing it. */
  created: OwnedRoot;
  files: Root;
  /** The folder, resolved before a command could replace it with a link. */
  folder: string;
  readOnly: boolean;
  /** `{rel → sha}` of each file, and the `version` of the file that has it. */
  hashes: Map<string, { version: string; sha: string }>;
  /** `{rel → content sha}` as of the last download or successful sync. */
  baseline: Map<string, string>;
  /** `{rel → memory id}` as of the last listing or upload. */
  ids: Map<string, string>;
  /** `{rel → sha}` the server refused; retried only after the file changes. */
  refusedShas: Map<string, string>;
  /** `{rel → sha and why}` the store did not take this content, in words for the agent. */
  uploadErrors: Map<string, { sha: string | undefined; why: string }>;
  /** `{rel → performance.now()}` when first seen missing locally. */
  pendingDeletes: Map<string, number>;
  /** `{rel → performance.now()}` when missing after a call was stopped. Pulled again, never deleted. */
  toRestore: Map<string, number>;
  /**
   * `{rel → shas}` of content sent whose outcome is unknown — recorded before
   * the request, dropped after a successful response, else settled by the
   * next listing.
   */
  sentShas: Map<string, Set<string>>;
  /** `{rel → sha on disk}` from before a `writeFile` that is in `sentShas`. */
  shasBeforeWrite: Map<string, string | null>;
};

type SyncedMemory = Pick<BetaManagedAgentsMemory, 'id' | 'content_sha256'>;

/** `why` is `undefined` if an upload can still save the file. */
type UnsavedFile = { file: string; sha?: string; why: string | undefined };

/** One sync's remote-delete gate and counters. */
class DeletePass {
  attempted = 0;
  capped = 0;
  suppressed = 0;

  constructor(
    readonly mode: MemoryDeleteMode,
    readonly cap: number,
    /** Skip the delete wait — set on the session's last sync. */
    readonly waiveWindow: boolean,
  ) {}

  takeSlot(): boolean {
    if (this.attempted >= this.cap) {
      this.capped++;
      return false;
    }
    this.attempted++;
    return true;
  }
}

export interface SessionMemoryStoresOptions {
  /** Base directory for the `{workdir}/memory/<name>` fallback store location. */
  workdir: string;
  /**
   * How often (milliseconds) {@link SessionMemoryStores.syncIfDue} actually
   * syncs. Defaults to {@link DEFAULT_MEMORY_SYNC_INTERVAL_MS} (15s); values
   * below {@link MIN_MEMORY_SYNC_INTERVAL_MS} (5s) are rejected.
   */
  syncIntervalMs?: number;
  /** See {@link MemoryDeleteMode}. Defaults to `"enabled"`. */
  syncDeletions?: MemoryDeleteMode;
}

/**
 * The memory stores attached to one session, materialised on disk.
 *
 * {@link SessionMemoryStores.download} creates each
 * attached store's directory (its `mount_path`, or a workdir fallback — see
 * {@link SessionMemoryStores.download}), pulls its memories, and records each
 * one's `content_sha256` as the sync baseline. Each sync
 * ({@link SessionMemoryStores.syncIfDue} on the worker's cadence,
 * {@link SessionMemoryStores.finish} once at the end) reconciles disk against
 * server, per store and per path:
 *
 * - a memory changed only remotely is written to disk;
 * - a file changed only locally is uploaded — an update with a
 *   `content_sha256` precondition, or a create for a new file;
 * - a file changed on both sides logs a warning and takes the server version;
 * - a file the server refuses (too large, invalid content) is skipped —
 *   warned once and retried only after the file changes; other files keep
 *   syncing;
 * - an upload whose response never arrives may still have been saved, so the
 *   sha of the bytes sent is remembered until the next sync has listed the
 *   server: a memory holding exactly that sha is this sync's own upload, not
 *   a remote edit, and a newer local edit goes out over it;
 * - a file deleted locally is deleted on the server after a delay and a
 *   re-check — never on the first sync that notices, and only up to a
 *   per-sync cap. `syncDeletions` gates it;
 * - a memory deleted on the server is deleted on disk — unless the local
 *   file holds un-pushed edits: a writable store re-creates the memory
 *   from the file, a read-only one keeps the file unsynced;
 * - a store attached read-only pulls but never pushes.
 *
 * A download pulls the whole store, so it lists with content included. The
 * recurring syncs instead run two phases: a content-free listing (paths and
 * shas) drives the merge decisions, then only the memories actually being
 * written to disk are fetched, a bounded number at a time. A sync that finds
 * nothing changed moves no content at all.
 *
 * A file whose write to disk failed is never in the baseline, so its absence
 * reads as a failed download — it is pulled again, never deleted. A write
 * never re-creates a store folder that vanished mid-sync: it fails, and the
 * next sync's scan finds whatever is at the path by then — nothing
 * (re-downloaded) or someone else's files (left alone) — under the rules
 * below.
 *
 * A store folder that loses its {@link MARKER_PATH} marker, is emptied,
 * or vanishes is re-downloaded rather than treated as a mass local
 * delete; a folder whose marker names another store is left as found —
 * nothing pushed, nothing deleted.
 *
 * Two things about the store's directory make
 * {@link SessionMemoryStores.download} refuse the session outright, with
 * {@link SessionMemoryError}: a `mount_path` that is not a clean absolute
 * path, and a directory already sitting at that path.
 *
 * {@link SessionMemoryStores.download} throws on the first store it cannot
 * materialise. The syncs never throw: mid-session, one bad store or one bad
 * file is logged and the rest continue. Instances are not safe for concurrent
 * use, so the worker has its uploads for tool calls take turns with the syncs.
 * The worker builds one on its token-scoped sub-client (the memory
 * endpoints reject the environment key): `syncIfDue` after each tool call,
 * `finish` once at a clean end, a bounded {@link SessionMemoryStores.flushWrites}
 * when the session goes idle and in every teardown, `dispose` last.
 */
export class SessionMemoryStores {
  readonly #client: Anthropic;
  readonly #workdir: string;
  readonly #syncIntervalMs: number;
  readonly #syncDeletions: MemoryDeleteMode;
  readonly #log: Logger;
  #lastSyncAt: number;
  #finished = false;
  readonly #stores: AttachedStore[] = [];
  /** The files that were not saved after the last command, and whether a note has listed them. */
  #unsaved = new Map<string, boolean>();

  constructor(client: Anthropic, opts: SessionMemoryStoresOptions) {
    this.#client = client;
    this.#workdir = opts.workdir;
    this.#syncIntervalMs = opts.syncIntervalMs ?? DEFAULT_MEMORY_SYNC_INTERVAL_MS;
    checkMemorySyncInterval(this.#syncIntervalMs, 'syncIntervalMs');
    this.#syncDeletions = opts.syncDeletions ?? 'enabled';
    this.#log = loggerFor(client);
    this.#lastSyncAt = performance.now();
  }

  /**
   * Every attached store's root directory.
   *
   * The worker lists the ones outside the workdir as the file tools' allowed
   * roots, so that they stay reachable.
   */
  get roots(): string[] {
    return this.#stores.map((s) => s.root);
  }

  /**
   * Root directories of stores attached read-only.
   *
   * The file tools consult this to refuse writes into read-only stores.
   */
  get readOnlyRoots(): string[] {
    return this.#stores.filter((s) => s.readOnly).map((s) => s.root);
  }

  /**
   * Where one store's files land on disk.
   *
   * The store's files land at its `mount_path` — the very location the agent's
   * system prompt tells it to read. A `mount_path` we cannot use verbatim is
   * refused rather than quietly relocated: the agent would read an empty
   * folder at the path it was told about, and write notes somewhere the next
   * session looks for nothing.
   */
  #storeRoot(resource: BetaManagedAgentsMemoryStoreResource): string {
    if (resource.mount_path) {
      if (!resource.mount_path.startsWith('/') || resource.mount_path.split('/').includes('..')) {
        throw new SessionMemoryError(
          `memory store mount_path is not a clean absolute path: ${JSON.stringify(resource.mount_path)} ` +
            `(memory_store_id=${resource.memory_store_id})`,
        );
      }
      return resource.mount_path;
    }
    // No mount_path at all: nothing points the agent anywhere, so the workdir
    // is as good a home as any.
    return path.join(this.#workdir, 'memory', resource.name || resource.memory_store_id);
  }

  /** The directory that holds the folder `root`, created if it is missing. */
  async #parentOf(root: string): Promise<Root> {
    const dir = path.dirname(root);
    const names = path.relative(this.#workdir, dir).split(path.sep);
    // A command can replace a directory in the workdir with a link that leads out of it.
    const inWorkdir = names[0] !== '..';
    let parent = await Root.ensure(TrustedPath.trust(inWorkdir ? this.#workdir : dir), {
      replacedFiles: 'keep-permissions',
    });
    if (inWorkdir) for (const name of names.filter(Boolean)) parent = await parent.ensureRoot(name);
    return parent;
  }

  /**
   * Download every attached store's memories to disk.
   *
   * `session` arrives already fetched — one snapshot shared with the skills
   * download, so the two cannot disagree about the resources.
   */
  download(session: BetaManagedAgentsSession): Promise<void>;
  /** @internal */
  download(session: BetaManagedAgentsSession, signal: AbortSignal): Promise<void>;
  async download(session: BetaManagedAgentsSession, signal?: AbortSignal): Promise<void> {
    for (const resource of session.resources) {
      if (resource.type !== 'memory_store') continue;
      const root = path.resolve(this.#storeRoot(resource));
      let created: OwnedRoot | undefined;
      try {
        let files: Root;
        try {
          const parent = await this.#parentOf(root);
          created = await parent.createRoot(path.basename(root));
          files = await parent.ensureRoot(path.basename(root));
        } catch (e) {
          // What is already there is a dead run's leftovers; the first sync
          // would upload them into the customer's store.
          if (e instanceof SecureFSError && e.code === 'exists') {
            throw new SessionMemoryError(
              `something already exists at the memory store's path: ${root} ` +
                `(memory_store_id=${resource.memory_store_id}); ` +
                'it must not exist when the session starts',
            );
          }
          // An unmountable root fails the item, not just one file.
          throw new SessionMemoryError(
            `cannot create the memory store's folder: ${root} ` +
              `(memory_store_id=${resource.memory_store_id}): ${e}; ` +
              'the worker host must make this mount path writable',
            e,
          );
        }
        const store: AttachedStore = {
          memoryStoreId: resource.memory_store_id,
          root,
          created,
          files,
          folder: (await resolveTrusted(root))[0]!,
          readOnly: resource.access === 'read_only',
          hashes: new Map(),
          baseline: new Map(),
          ids: new Map(),
          refusedShas: new Map(),
          uploadErrors: new Map(),
          pendingDeletes: new Map(),
          toRestore: new Map(),
          sentShas: new Map(),
          shasBeforeWrite: new Map(),
        };
        await this.#stampAndPull(store, { signal });
        this.#log.info('downloaded memories', {
          count: store.baseline.size,
          memory_store_id: store.memoryStoreId,
          dest: store.root,
        });
        this.#stores.push(store);
      } catch (e) {
        // A half-downloaded folder self-destructs.
        await created?.destroy().catch(() => {});
        // Every store must land: a session missing a folder its system prompt
        // names runs with amnesia and syncs nothing back.
        if (e instanceof SessionMemoryError) throw e;
        throw new SessionMemoryError(
          `failed to download memory store memory_store_id=${resource.memory_store_id}: ${e}`,
          e,
        );
      }
    }
    this.#lastSyncAt = performance.now();
  }

  /**
   * The session's last sync — skips the delete wait, so calling it twice
   * would undo the protection; it throws instead.
   */
  finish(): Promise<void>;
  /** @internal */
  finish(signal: AbortSignal): Promise<void>;
  async finish(signal?: AbortSignal): Promise<void> {
    if (this.#finished) {
      throw new AnthropicError("finish() was already called: it is the session's last sync and runs once");
    }
    this.#finished = true;
    await this.syncAll(true, signal);
  }

  /** @internal — reconcile every store once; the tests' deterministic driver */
  async syncAll(final: boolean, signal?: AbortSignal): Promise<void> {
    await Promise.all(this.#stores.map((store) => this.#syncStore(store, final, signal)));
    this.#lastSyncAt = performance.now();
  }

  /** @internal — the files that are missing now get pulled again instead of deleted; never throws */
  async restoreMissing(): Promise<void> {
    for (const store of this.#stores) {
      const local = await hashFiles(store).catch(() => undefined);
      for (const rel of [...store.baseline.keys(), ...store.sentShas.keys()]) {
        if (!local?.[rel]) store.toRestore.set(rel, performance.now());
      }
    }
  }

  async #scanMarker(store: AttachedStore): Promise<MarkerScan> {
    const startedAt = performance.now();
    const local = await hashFiles(store);
    for (const [rel, missingAt] of store.toRestore) {
      // A scan that started earlier can have seen the file before the call moved it away.
      if (missingAt < startedAt && rel in local) store.toRestore.delete(rel);
    }
    const marker = local[MARKER_PATH];
    for (const rel of Object.keys(local).filter(isMarker)) delete local[rel];
    if (marker === markerSha(store.memoryStoreId)) {
      return { files: local, markerOk: true, distrustReason: null };
    }
    return {
      files: local,
      markerOk: false,
      distrustReason:
        marker !== undefined ? 'the marker file does not match this store' : 'the marker file is gone',
    };
  }

  async #syncStore(
    store: AttachedStore,
    final: boolean,
    signal: AbortSignal | undefined,
    // The signal of the final sync is its deadline.
    deadline = final ? signal : undefined,
  ): Promise<void> {
    try {
      const scan = await this.#scanMarker(store);
      const local = scan.files;
      if (!scan.markerOk) {
        if (Object.keys(local).length > 0) {
          this.#log.warn(`${scan.distrustReason}; leaving the memory store folder as found and not syncing`, {
            root: store.root,
            memory_store_id: store.memoryStoreId,
          });
          return;
        }
        await this.#recover(store, 'the folder or its marker is gone', signal);
        return;
      }
      const remote = await this.#listAndSettle(store, signal);
      // A lone file vanishing is an ordinary deletion; two or more at
      // once with nothing left is a wiped folder — counted after settling,
      // so an upload that landed unheard counts.
      if (Object.keys(local).length === 0 && store.baseline.size > 1) {
        await this.#recover(store, 'every memory file is gone at once', signal);
        return;
      }

      const deletes = new DeletePass(
        this.#syncDeletions,
        Math.max(DELETE_CAP_FLOOR, Math.min(DELETE_CAP_CEILING, Math.floor(store.baseline.size / 4))),
        final,
      );
      const pulls: Array<[rel: string, item: BetaManagedAgentsMemory]> = [];
      // This sync uploads again what the store did not refuse.
      for (const [rel, { sha }] of store.uploadErrors) {
        if (store.refusedShas.get(rel) !== sha) store.uploadErrors.delete(rel);
      }
      const paths = [...new Set([...remote.keys(), ...Object.keys(local), ...store.baseline.keys()])].sort();
      for (const rel of paths) {
        signal?.throwIfAborted();
        const sha = await this.#syncPath(
          store,
          rel,
          remote.get(rel),
          local[rel],
          pulls,
          deletes,
          signal,
          deadline,
        );
        // Recorded at once, so that an upload of an interrupted sync does not read as a remote edit.
        if (sha !== undefined) store.baseline.set(rel, sha);
        else store.baseline.delete(rel);
      }
      // The content pass: everything above moved only shas.
      await this.#pullAll(store, pulls, signal);
      if (deletes.suppressed > 0) {
        this.#log.debug('remote deletes are disabled; locally deleted memories stay on the server', {
          count: deletes.suppressed,
          memory_store_id: store.memoryStoreId,
        });
      }
      if (deletes.capped > 0) {
        this.#log.warn(
          `delete cap reached: ${deletes.mode === 'log_only' ? 'would send' : 'sent'} ` +
            `${deletes.attempted} deletes, held ${deletes.capped} for later syncs`,
          { memory_store_id: store.memoryStoreId },
        );
      }
    } catch (e) {
      if (signal?.aborted) return;
      this.#log.warn('memory sync failed', { memory_store_id: store.memoryStoreId, error: String(e) });
    }
  }

  /** Sync when `syncIntervalMs` has elapsed since the last one. Never throws. */
  syncIfDue(): Promise<void>;
  /** @internal */
  syncIfDue(signal: AbortSignal): Promise<void>;
  async syncIfDue(signal?: AbortSignal): Promise<void> {
    if (performance.now() - this.#lastSyncAt < this.#syncIntervalMs) return;
    await this.syncAll(false, signal);
  }

  /**
   * Saves `content` to the store whose folder holds the canonical path `file`, and then writes the file.
   * Returns `false` and does nothing if `file` is in no store's folder.
   * @internal
   */
  async writeFile(
    file: string,
    content: string,
    opts: {
      /** The text that the file must still have. */
      replacing?: string;
      signal: AbortSignal | null | undefined;
      /** Runs `work` while no sync runs, and rejects if `signal` aborts first. */
      inTurn: (work: () => Promise<void>, signal: AbortSignal) => Promise<void>;
    },
  ): Promise<boolean> {
    const store = this.#stores.find(({ folder }) => isInside(folder, file));
    if (!store) {
      const similar = this.#stores.find(({ folder }) => isInside(fold(folder), fold(file)));
      if (!similar) return false;
      throw new ToolError(`${NOT_SAVED}: the path of this memory folder is ${similar.root}.`);
    }
    // The tools check `readOnlyRoots`, but a command can change a link in the path of one.
    if (store.readOnly) throw new ToolError(`${NOT_SAVED}: this memory store is read-only.`);

    const rel = path.relative(store.folder, file).split(path.sep).join('/');
    const save = async (stop: AbortSignal, deadline: AbortSignal) => {
      try {
        await this.#save(store, rel, content, opts.replacing, stop, deadline);
      } catch (e) {
        if (e instanceof ConflictError) await this.#syncStore(store, false, stop, deadline);
        throw e;
      }
    };
    await withDeadline(MEMORY_FLUSH_TIMEOUT_MS, async (deadline) => {
      const stop = new AbortController();
      const unlink = [linkAbort(opts.signal, stop), linkAbort(deadline, stop)];
      try {
        await opts.inTurn(() => save(stop.signal, deadline), stop.signal);
      } catch (e) {
        if (e instanceof ToolError) throw e;
        this.#log.warn('a write to a memory file failed', {
          path: rel,
          memory_store_id: store.memoryStoreId,
          error: String(e),
        });
        throw new ToolError(
          e instanceof SecureFSError ? `${NOT_SAVED}: ${e.message}`
          : e instanceof ConflictError ? `${NOT_SAVED}: ${reasonOf(e)}. Read the file again before you retry.`
          : is4xx(e) ? `${NOT_SAVED}: ${reasonOf(e)}`
          : deadline.aborted ? `${NOT_CONFIRMED}: no answer within ${MEMORY_FLUSH_TIMEOUT_MS / 1000} seconds`
          : `${NOT_CONFIRMED}: ${reasonOf(e)}`,
        );
      } finally {
        for (const cleanup of unlink) cleanup();
      }
    });
    return true;
  }

  async #save(
    store: AttachedStore,
    rel: string,
    content: string,
    replacing: string | undefined,
    signal: AbortSignal,
    deadline: AbortSignal,
  ): Promise<void> {
    if (!store.baseline.has(rel)) rel = await pathOnDisk(store.files, rel);
    if (isMarker(rel)) {
      throw new ToolError(`${NOT_SAVED}: this file marks the folder as a memory store.`);
    }
    if ((await hashFile(store.files, MARKER_PATH)) !== markerSha(store.memoryStoreId)) {
      throw new ToolError(`${NOT_SAVED}: the folder cannot sync without its original ${MARKER_PATH} file.`);
    }
    const shaOnDisk = await hashFile(store.files, rel);
    // Nothing can be written below a file.
    await store.files.pathForSubprocess(rel).catch((e) => {
      if (e.code !== 'not-found') throw e;
    });
    if (replacing !== undefined && shaOnDisk !== sha256(replacing)) {
      throw new ToolError(`${NOT_SAVED}: the file changed in the meantime. Read it again before you retry.`);
    }
    if (store.sentShas.has(rel)) await this.#listAndSettle(store, signal);

    const existing = lastSynced(store, rel);
    store.shasBeforeWrite.set(rel, shaOnDisk);
    let sha: string;
    try {
      sha = await this.#send(store, rel, content, existing, deadline).catch((e) => {
        if (existing && isStatus(e, 404)) return this.#send(store, rel, content, undefined, deadline);
        throw e;
      });
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      // The client's retry of an upload that was saved gets a 409 too.
      sha = sha256(content);
      if ((await this.#listAndSettle(store, signal)).get(rel)?.content_sha256 !== sha) throw e;
    }

    // If the file cannot be written, the next sync pulls this version, or uploads a later change over it.
    store.sentShas.set(rel, new Set([sha]));
    if (!(await this.#write(store, rel, content))) {
      throw new ToolError('the memory store saved this, but the file could not be written.');
    }
    store.baseline.set(rel, sha);
    store.sentShas.delete(rel);
  }

  /**
   * Uploads the changed files, waiting at most `UPLOAD_AFTER_COMMAND_TIMEOUT_MS`, and returns a note
   * for the agent that lists the files that are still not saved, once for each content and reason.
   * Never throws.
   * @internal
   */
  async saveChangedFiles(opts: {
    signal: AbortSignal | null | undefined;
    /** Runs `work` while no sync runs, and rejects if `signal` aborts first. */
    inTurn: (work: () => Promise<void>, signal: AbortSignal) => Promise<void>;
  }): Promise<string | undefined> {
    let unsaved = await this.#findUnsaved();
    // A file that was tried before and has not changed is left to the syncs.
    if (unsaved.some((file) => !this.#unsaved.has(JSON.stringify(file)))) {
      await withDeadline(UPLOAD_AFTER_COMMAND_TIMEOUT_MS, async (deadline) => {
        const stop = new AbortController();
        const unlink = [linkAbort(opts.signal, stop), linkAbort(deadline, stop)];
        const flush = async () => {
          await Promise.all(
            this.#stores.map((store) =>
              this.#flushStore(store, stop.signal, deadline, { alwaysList: false }),
            ),
          );
          // Before the turn ends, because a running sync can make a saved file look unsaved.
          unsaved = await this.#findUnsaved();
        };
        await opts.inTurn(flush, stop.signal).catch(() => {});
        for (const cleanup of unlink) cleanup();
      });
    }

    const fresh = unsaved
      .filter((file) => !this.#unsaved.get(JSON.stringify(file)))
      .sort((a, b) => (a.file < b.file ? -1 : 1));
    const later = fresh.splice(MAX_FILES_IN_NOTE);
    // The result of a call that was stopped can be dropped, so the next one lists the files again.
    if (!opts.signal?.aborted) {
      this.#unsaved = new Map(unsaved.map((file) => [JSON.stringify(file), true]));
      for (const file of later) this.#unsaved.set(JSON.stringify(file), false);
    }
    if (fresh.length === 0) return undefined;

    const lines = fresh.map(
      ({ file, why }) => `${file}: ${why ?? 'not uploaded yet, and the upload will be tried again'}`,
    );
    if (later.length > 0) lines.push(`and ${later.length} more files, which the next bash results list`);
    return (
      '[These memory files are not saved, so each one is the only copy of its current content, including anything ' +
      'you merged into it from files you deleted. That content is lost if the session ends first. Each line says why. ' +
      'Fix what you can, for example by splitting a file that is too large. ' +
      'A file is listed again only if it or its reason changes.\n' +
      lines.join('\n') +
      ']'
    );
  }

  async #findUnsaved(): Promise<UnsavedFile[]> {
    const unsaved: UnsavedFile[] = [];
    for (const store of this.#stores) {
      const { root } = store;
      const files = await hashFiles(store).catch(() => undefined);
      if (!files) {
        unsaved.push({ file: root, why: 'the folder or a file in it cannot be read, so it cannot sync' });
        continue;
      }

      for (const [rel, sha] of Object.entries(files)) {
        if (sha === store.baseline.get(rel) || isMarker(rel)) continue;
        const error = store.uploadErrors.get(rel);
        const why =
          store.readOnly ? 'the memory store is read-only'
          : files[MARKER_PATH] !== markerSha(store.memoryStoreId) ?
            `the folder cannot sync without its original ${MARKER_PATH} file`
          : error?.sha === sha ? error.why
          : undefined;
        unsaved.push({ file: path.join(root, rel), sha, why });
      }
    }
    return unsaved;
  }

  /**
   * Upload new and changed files; send no deletes and pull nothing.
   *
   * The push-only pass for a session that goes idle, or ends on an error or
   * cancel — best-effort, bounded by the caller: once `signal` aborts, the
   * requests in flight are aborted, no further upload starts, and each store
   * cut off part-way logs how many changed files it had not finished
   * uploading. Each store uploads up to
   * {@link UPLOAD_CONCURRENCY} files at a time. Skips read-only stores,
   * refused files, files the server already holds, and folders that fail
   * the marker check. Never throws.
   */
  flushWrites(signal?: AbortSignal): Promise<void>;
  /** @internal — the uploads in flight go on until `deadline` aborts */
  flushWrites(signal: AbortSignal, deadline: AbortSignal): Promise<void>;
  async flushWrites(signal?: AbortSignal, deadline = signal): Promise<void> {
    await Promise.all(this.#stores.map((store) => this.#flushStore(store, signal, deadline)));
  }

  async #flushStore(
    store: AttachedStore,
    signal: AbortSignal | undefined,
    deadline: AbortSignal | undefined,
    { alwaysList } = { alwaysList: true },
  ): Promise<void> {
    const dirty = new Map<string, string>();
    const unsent = new Set<string>();
    const push = async (): Promise<void> => {
      if (store.readOnly) return;
      const scan = await this.#scanMarker(store);
      if (!scan.markerOk) {
        this.#log.warn(`${scan.distrustReason}; not uploading anything from the memory store folder`, {
          root: store.root,
          memory_store_id: store.memoryStoreId,
        });
        return;
      }
      for (const [rel, sha] of Object.entries(scan.files)) {
        // A path with an unsettled send counts even at its baseline sha: the
        // send may have landed, leaving the server ahead of the file.
        const changed = sha !== store.baseline.get(rel) || store.sentShas.has(rel);
        if (changed && store.refusedShas.get(rel) !== sha) {
          dirty.set(rel, sha);
          unsent.add(rel);
        }
      }
      if (dirty.size === 0 || signal?.aborted) return;
      // Only a listing can tell whether an upload that failed was saved, or lost to another session.
      const hasFailedUpload = () => [...dirty.keys()].some((rel) => store.sentShas.has(rel));
      const mustList = alwaysList || hasFailedUpload();
      const remote = mustList ? await this.#listAndSettle(store, signal) : undefined;
      const uploads: Array<[rel: string, localSha: string | undefined, existing: SyncedMemory | undefined]> =
        [];
      for (const rel of [...dirty.keys()].sort()) {
        const localSha = dirty.get(rel);
        const baseSha = store.baseline.get(rel);
        const existing = remote ? remote.get(rel) : lastSynced(store, rel);
        if (localSha === baseSha) {
          // Listed only for its unsettled send: the file has not changed since the last sync.
          unsent.delete(rel);
          continue;
        }
        if (existing !== undefined && existing.content_sha256 === localSha) {
          store.baseline.set(rel, existing.content_sha256);
          unsent.delete(rel);
          continue;
        }
        if (existing !== undefined && existing.content_sha256 !== baseSha) {
          this.#log.warn('memory changed both locally and remotely; the flush leaves the remote version', {
            path: rel,
            memory_store_id: store.memoryStoreId,
          });
          store.uploadErrors.set(rel, { sha: localSha, why: CHANGED_BY_ANOTHER_SESSION });
          // The agent is told to wait for the next sync.
          this.#lastSyncAt = -Infinity;
          unsent.delete(rel);
          continue;
        }
        uploads.push([rel, localSha, existing]);
      }
      await this.#uploadAll(store, uploads, unsent, signal, deadline);
      if (!mustList && hasFailedUpload()) await this.#flushStore(store, signal, deadline);
    };
    try {
      await settledOrAborted(push(), deadline);
      if (signal?.aborted && unsent.size > 0) {
        this.#log.warn(
          `memory flush cut off part-way; ${unsent.size} of ${dirty.size} changed files had not finished uploading`,
          { memory_store_id: store.memoryStoreId },
        );
      }
    } catch (e) {
      this.#log.warn('memory flush failed', { memory_store_id: store.memoryStoreId, error: String(e) });
    }
  }

  /**
   * Remove every store directory that {@link SessionMemoryStores.download}
   * created. A folder that fails the marker check is kept — sync left it as
   * found, so must dispose.
   */
  async dispose(): Promise<void> {
    for (const store of this.#stores) {
      try {
        const scan = await this.#scanMarker(store);
        if (!scan.markerOk && Object.keys(scan.files).length > 0) {
          this.#log.warn(`${scan.distrustReason}; leaving the memory store folder on disk`, {
            root: store.root,
            memory_store_id: store.memoryStoreId,
          });
          continue;
        }
        await store.created.destroy();
      } catch (e) {
        if (!(e instanceof SecureFSError)) throw e;
        this.#log.warn('failed to remove the memory store folder', {
          root: store.root,
          memory_store_id: store.memoryStoreId,
          error: String(e),
        });
        continue;
      }
      this.#log.info('removed memory store dir', {
        dest: store.root,
        memory_store_id: store.memoryStoreId,
      });
    }
  }

  /** Rebuild a destroyed folder from the server; sends no deletes, no uploads. */
  async #recover(store: AttachedStore, reason: string, signal: AbortSignal | undefined): Promise<void> {
    this.#log.warn(`${reason}; re-downloading the memory store folder instead of syncing`, {
      root: store.root,
      memory_store_id: store.memoryStoreId,
    });
    await (await this.#parentOf(store.root)).ensureRoot(path.basename(store.root));
    await this.#stampAndPull(store, { signal, timeout: REQUEST_TIMEOUT_MS });
  }

  /**
   * List the store by path, and add the uploads that it saved without a response to the baseline.
   * The file that a failed `writeFile` left is older than its upload, so the next sync must pull
   * that upload: its record stays until the file changes.
   */
  async #listAndSettle(
    store: AttachedStore,
    signal: AbortSignal | undefined,
  ): Promise<Map<string, BetaManagedAgentsMemory>> {
    const remote = new Map<string, BetaManagedAgentsMemory>();
    const options = { signal, timeout: REQUEST_TIMEOUT_MS };
    for await (const [rel, item] of this.#listMemories(store.memoryStoreId, 'basic', options)) {
      signal?.throwIfAborted();
      remote.set(rel, item);
    }
    store.ids = new Map([...remote].map(([rel, item]) => [rel, item.id]));
    for (const [rel, shas] of store.sentShas) {
      const sha = remote.get(rel)?.content_sha256;
      if (sha !== undefined && shas.has(sha)) {
        const shaBefore = store.shasBeforeWrite.get(rel);
        if (shaBefore !== undefined) {
          const shaNow = await hashFile(store.files, rel).catch(() => null);
          if (shaNow === null || shaNow === shaBefore) {
            store.sentShas.set(rel, new Set([sha]));
            continue;
          }
        }
        store.baseline.set(rel, sha);
      }
      store.sentShas.delete(rel);
    }
    return remote;
  }

  /**
   * Write the marker, then pull every remote memory. Baseline is cleared
   * first so a failed write never leaves an entry whose file is not on disk.
   * Every memory is needed here, so the listing carries the content — pages
   * cost far fewer round-trips than a request per memory.
   */
  async #stampAndPull(store: AttachedStore, options: RequestOptions): Promise<void> {
    store.baseline = new Map();
    store.sentShas.clear();
    store.pendingDeletes.clear();
    store.toRestore.clear();
    const marker = `version ${MARKER_VERSION}\n${store.memoryStoreId}`;
    await store.files.write(MARKER_PATH, marker, { ifExists: 'replace' });
    for await (const [rel, item] of this.#listMemories(store.memoryStoreId, 'full', options)) {
      store.ids.set(rel, item.id);
      if (await this.#write(store, rel, item.content ?? '')) {
        store.baseline.set(rel, item.content_sha256);
      }
    }
  }

  /**
   * Reconcile one path. Returns the sha to record in the baseline, or
   * `undefined` to drop the path from it.
   *
   * `pulls` is an output: when the remote version should be written to disk,
   * this appends `[rel, remote]` to it instead of writing — `rel` is the
   * file to write, `remote` the listed memory whose content `#pullAll` will
   * fetch and write there.
   */
  async #syncPath(
    store: AttachedStore,
    rel: string,
    remote: BetaManagedAgentsMemory | undefined,
    localSha: string | undefined,
    pulls: Array<[rel: string, item: BetaManagedAgentsMemory]>,
    deletes: DeletePass,
    signal: AbortSignal | undefined,
    deadline: AbortSignal | undefined,
  ): Promise<string | undefined> {
    const baseSha = store.baseline.get(rel);
    if (localSha !== undefined) store.pendingDeletes.delete(rel);

    if (!remote) {
      if (localSha === undefined) {
        store.pendingDeletes.delete(rel);
        return undefined;
      }
      if (baseSha !== undefined) {
        if (localSha === baseSha) {
          const fresh = await this.#removeLocal(store, rel, baseSha);
          if (fresh === undefined) return undefined;
          if (fresh === baseSha) return baseSha;
          localSha = fresh;
        }
        // The file holds an un-pushed edit — the only copy; falling
        // through re-creates or keeps it.
        if (store.readOnly) {
          this.#log.warn(
            'memory deleted remotely but edited locally; keeping the file, ' +
              'which a read-only store cannot push',
            { path: rel, memory_store_id: store.memoryStoreId },
          );
        } else if (store.refusedShas.get(rel) !== localSha) {
          this.#log.info('memory deleted remotely but edited locally; re-creating it from the file', {
            path: rel,
            memory_store_id: store.memoryStoreId,
          });
        }
      }
      if (store.readOnly) return undefined;
      if (store.refusedShas.get(rel) === localSha) return undefined;
      return await this.#upload(store, rel, localSha, undefined, deadline);
    }

    const remoteSha = remote.content_sha256;
    const remoteChanged = remoteSha !== baseSha;
    const locallyEdited = localSha !== undefined && localSha !== baseSha && localSha !== remoteSha;
    // Read-only stores never push, so their local edits don't count.
    const localChanged = !store.readOnly && locallyEdited;

    if (localSha === undefined && baseSha !== undefined) {
      // Only successful writes enter the baseline, so this file was verifiably
      // on disk and is now gone: a real local deletion.
      if (remoteChanged) {
        this.#log.warn('memory deleted locally but changed remotely; restoring the remote version', {
          path: rel,
          memory_store_id: store.memoryStoreId,
        });
      }
      if (remoteChanged || store.toRestore.has(rel)) {
        store.pendingDeletes.delete(rel);
        pulls.push([rel, remote]);
      } else if (!store.readOnly) {
        return await this.#corroboratedDelete(store, rel, remote, baseSha, deletes, signal);
      }
      return baseSha;
    }

    if (remoteChanged) {
      // The file already holds the remote bytes — adopt without a fetch.
      if (localSha === remoteSha) return remoteSha;
      // locallyEdited, not localChanged: warn on read-only overwrites too.
      if (locallyEdited) {
        this.#log.warn('memory changed both locally and remotely; keeping the remote version', {
          path: rel,
          memory_store_id: store.memoryStoreId,
        });
      }
      pulls.push([rel, remote]);
      return baseSha;
    }
    if (localChanged) {
      if (store.refusedShas.get(rel) === localSha) return remoteSha;
      return (await this.#upload(store, rel, localSha, remote, deadline)) ?? remoteSha;
    }
    return remoteSha;
  }

  /**
   * Remove the file for a memory the server no longer has, if it still holds
   * `expectSha`. Returns `undefined` when the file is gone from disk,
   * `expectSha` when it must stay in the baseline (I/O error), or the file's
   * fresh sha when it was edited since the scan.
   */
  async #removeLocal(store: AttachedStore, rel: string, expectSha: string): Promise<string | undefined> {
    // Re-read: an edit since the scan makes this file the only copy.
    let freshSha: string | null;
    try {
      freshSha = await hashFile(store.files, rel);
    } catch (e) {
      if (!(e instanceof SecureFSError)) throw e;
      return expectSha;
    }
    if (freshSha === null) return undefined;
    if (freshSha !== expectSha) return freshSha;
    try {
      await store.files.remove(rel);
    } catch (e) {
      if (!(e instanceof SecureFSError)) throw e;
      this.#log.warn('failed to remove memory deleted remotely', {
        path: rel,
        memory_store_id: store.memoryStoreId,
        error: String(e),
      });
      return expectSha;
    }
    return undefined;
  }

  /** Write a memory's content to disk; `false` (and a warning) on failure. */
  async #write(store: AttachedStore, rel: string, content: string): Promise<boolean> {
    try {
      const names = rel.split('/');
      const { value: folder } = await store.files.pathForSubprocess('');
      let found: SubprocessPath | undefined;
      for (const i of names.keys()) {
        const upTo = names.slice(0, i + 1);
        found = await store.files.pathForSubprocess(upTo.join('/')).catch(() => undefined);
        // Through a link or a `..`, this would overwrite another memory's file.
        if (found && found.value !== [folder, ...upTo].join(path.sep)) {
          throw new SecureFSError('invalid-path', rel, { detail: 'it leads to another file' });
        }
      }
      // Nothing found can also be a link to nothing, which 'refuse' does not follow.
      await store.files.write(rel, content, { ifExists: found ? 'replace' : 'refuse' });
    } catch (e) {
      if (!(e instanceof SecureFSError)) throw e;
      this.#log.warn('failed to write memory', {
        path: rel,
        memory_store_id: store.memoryStoreId,
        error: String(e),
      });
      return false;
    }
    return true;
  }

  /**
   * Fetch and write the given memories, {@link FETCH_CONCURRENCY} at a time.
   *
   * The sync's content pass: the listing carried no content, so each memory
   * is fetched individually and written as it arrives. On success the path's
   * baseline advances; on a failed fetch or write the old entry stays and the
   * next sync retries. A 404 means the memory was deleted after the listing —
   * the next sync reconciles it.
   */
  async #pullAll(
    store: AttachedStore,
    pulls: Array<[rel: string, item: BetaManagedAgentsMemory]>,
    signal: AbortSignal | undefined,
  ) {
    if (pulls.length === 0) return;
    const pullOne = async (rel: string, listed: BetaManagedAgentsMemory): Promise<void> => {
      let item: BetaManagedAgentsMemory;
      try {
        item = checkJSON(
          await this.#client.beta.memoryStores.memories.retrieve(
            listed.id,
            { memory_store_id: store.memoryStoreId, view: 'full' },
            { signal, timeout: REQUEST_TIMEOUT_MS },
          ),
        );
      } catch (e) {
        if (isStatus(e, 404)) return;
        this.#log.warn('failed to fetch memory content', {
          path: rel,
          memory_store_id: store.memoryStoreId,
          error: String(e),
        });
        return;
      }
      if (await this.#write(store, rel, item.content ?? '')) {
        store.baseline.set(rel, item.content_sha256);
        store.toRestore.delete(rel);
      }
    };
    // A fixed pool of workers drains the queue; the write stays inside the
    // worker so a slow disk cannot let fetched bodies pile up beyond the bound.
    const queue = pulls[Symbol.iterator]();
    const worker = async (): Promise<void> => {
      for (const [rel, listed] of queue) await pullOne(rel, listed);
    };
    await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, pulls.length) }, worker));
  }

  /**
   * Upload the given files, {@link UPLOAD_CONCURRENCY} at a time, taking each
   * path off `unsent` as its upload returns, until `signal` aborts.
   */
  async #uploadAll(
    store: AttachedStore,
    uploads: Array<[rel: string, localSha: string | undefined, existing: SyncedMemory | undefined]>,
    unsent: Set<string>,
    signal: AbortSignal | undefined,
    deadline: AbortSignal | undefined,
  ): Promise<void> {
    const queue = uploads[Symbol.iterator]();
    const worker = async (): Promise<void> => {
      for (const [rel, localSha, existing] of queue) {
        if (signal?.aborted) return;
        const sha = await this.#upload(store, rel, localSha, existing, deadline);
        if (sha !== undefined) store.baseline.set(rel, sha);
        if (!deadline?.aborted) unsent.delete(rel);
      }
    };
    await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, uploads.length) }, worker));
  }

  /**
   * The store's memories keyed by relative path (the wire path's leading `/`
   * stripped — `#send` re-prefixes it) — `basic` view (shas, no content) at
   * {@link LIST_PAGE_SIZE} per page unless the caller needs `full` pages.
   * `memory_prefix` rollups and the reserved marker path are skipped.
   */
  async *#listMemories(
    memoryStoreId: string,
    view: BetaManagedAgentsMemoryView,
    options: RequestOptions,
  ): AsyncGenerator<[rel: string, item: BetaManagedAgentsMemory]> {
    const limit = view === 'basic' ? LIST_PAGE_SIZE : FULL_LIST_PAGE_SIZE;
    const { memories } = this.#client.beta.memoryStores;
    const firstPage = await memories.list(memoryStoreId, { view, limit }, options);
    for await (const page of firstPage.iterPages()) {
      checkJSON(page['body']);
      for (const item of page.data) {
        if (item.type !== 'memory') continue;
        const rel = item.path.replace(/^\/+/, '');
        if (isMarker(rel)) {
          this.#log.warn('the server listed the reserved marker path; skipping', {
            path: item.path,
            memory_store_id: memoryStoreId,
          });
          continue;
        }
        yield [rel, item];
      }
    }
  }

  /**
   * Push one local file; `undefined` keeps the old baseline so the next pass retries.
   *
   * A refusal the server would repeat (400/413, the utf-8 gate) enters
   * `refusedShas`: warned once, retried only after the file changes.
   */
  async #upload(
    store: AttachedStore,
    rel: string,
    localSha: string | undefined,
    existing: SyncedMemory | undefined,
    deadline: AbortSignal | undefined,
  ): Promise<string | undefined> {
    try {
      const data = await store.files.read(rel, { maxBytes: null });
      if (data === undefined) return undefined;
      store.shasBeforeWrite.delete(rel);
      // Without its byte-order mark, the memory would never match the file.
      const content = new TextDecoder('utf-8', { ignoreBOM: true }).decode(data);
      if (!Buffer.from(content).equals(data)) throw new ToolError('the file is not valid utf-8');
      return await this.#send(store, rel, content, existing, deadline);
    } catch (e) {
      if (existing && isStatus(e, 404)) {
        // Deleted remotely since the listing, so this file is now the only copy.
        return await this.#upload(store, rel, localSha, undefined, deadline);
      }
      const permanent = e instanceof ToolError || isStatus(e, 400) || isStatus(e, 413);
      if (e instanceof ToolError) {
        store.uploadErrors.set(rel, { sha: localSha, why: e.message });
      } else if (e instanceof APIError && is4xx(e) && !isStatus(e, 408) && !isStatus(e, 429)) {
        store.uploadErrors.set(rel, { sha: localSha, why: e.apiMessage || `status ${e.status}` });
      }
      if (existing && isStatus(e, 409)) {
        // The precondition lost a race: the remote moved under us, so the push
        // is dropped. The local file is now stale — the next sync sees
        // remoteChanged and pulls the winner over it. A client retry of an
        // attempt that was saved ends here too, so the sent sha stays for the
        // next listing to tell the two apart.
        this.#log.warn(
          'memory changed both locally and remotely; the upload was refused and the local edit loses',
          {
            path: rel,
            memory_store_id: store.memoryStoreId,
          },
        );
      } else if (permanent && localSha !== undefined) {
        store.refusedShas.set(rel, localSha);
        this.#log.warn(
          'the server rejected this memory file, so it stays un-synced until its content changes',
          { path: rel, memory_store_id: store.memoryStoreId, rejection: String(e) },
        );
      } else {
        this.#log.warn('failed to upload memory', {
          path: rel,
          memory_store_id: store.memoryStoreId,
          error: String(e),
        });
      }
      return undefined;
    }
  }

  /**
   * Only time aborts the request, because the server can still save an aborted
   * one after the next pass has listed the store.
   */
  async #send(
    store: AttachedStore,
    rel: string,
    content: string,
    existing: SyncedMemory | undefined,
    deadline: AbortSignal | undefined,
  ): Promise<string> {
    const sha = sha256(content);
    const unsettled = store.sentShas.get(rel) ?? new Set();
    store.sentShas.set(rel, unsettled.add(sha));
    const { memories } = this.#client.beta.memoryStores;
    const send = (signal: AbortSignal) =>
      existing ?
        memories.update(
          existing.id,
          {
            memory_store_id: store.memoryStoreId,
            content,
            precondition: { type: 'content_sha256', content_sha256: existing.content_sha256 },
          },
          { signal },
        )
      : memories.create(store.memoryStoreId, { path: '/' + rel, content }, { signal });
    let item: BetaManagedAgentsMemory;
    try {
      item = checkJSON(await withDeadline(MEMORY_FLUSH_TIMEOUT_MS, send, deadline));
    } catch (e) {
      if (isStatus(e, 400) || isStatus(e, 413)) unsettled.delete(sha);
      if (unsettled.size === 0) store.sentShas.delete(rel);
      throw e;
    }
    store.refusedShas.delete(rel);
    store.sentShas.delete(rel);
    store.ids.set(rel, item.id);
    return item.content_sha256;
  }

  /** Send the server delete only after the wait, the cap, and a fresh re-check all clear. */
  async #corroboratedDelete(
    store: AttachedStore,
    rel: string,
    remote: BetaManagedAgentsMemory,
    baseSha: string,
    deletes: DeletePass,
    signal: AbortSignal | undefined,
  ): Promise<string | undefined> {
    if (deletes.mode === 'disabled') {
      deletes.suppressed++;
      return baseSha;
    }
    let firstAbsent = store.pendingDeletes.get(rel);
    if (firstAbsent === undefined) {
      firstAbsent = performance.now();
      store.pendingDeletes.set(rel, firstAbsent);
    }
    if (!deletes.waiveWindow && performance.now() - firstAbsent < DELETE_CORROBORATION_MS) {
      return baseSha;
    }
    let markerOk: boolean;
    let stillAbsent: boolean;
    try {
      // Re-check: the folder may have been wiped mid-sync.
      markerOk = (await hashFile(store.files, MARKER_PATH)) === markerSha(store.memoryStoreId);
      stillAbsent = (await hashFile(store.files, rel)) === null;
    } catch (e) {
      if (!(e instanceof SecureFSError)) throw e;
      markerOk = stillAbsent = false;
    }
    if (!markerOk) return baseSha;
    if (!stillAbsent) {
      store.pendingDeletes.delete(rel);
      return baseSha;
    }
    if (!deletes.takeSlot()) return baseSha;
    if (deletes.mode === 'log_only') {
      // Repeats each sync — the log is the dry run.
      this.#log.info('log-only: sync would delete this memory on the server', {
        path: rel,
        memory_store_id: store.memoryStoreId,
      });
      return baseSha;
    }
    const sha = await this.#deleteRemote(store, rel, remote, baseSha, signal);
    if (sha === undefined) {
      store.pendingDeletes.delete(rel);
    }
    return sha;
  }

  async #deleteRemote(
    store: AttachedStore,
    rel: string,
    remote: BetaManagedAgentsMemory,
    baseSha: string,
    signal: AbortSignal | undefined,
  ): Promise<string | undefined> {
    try {
      await this.#client.beta.memoryStores.memories.delete(
        remote.id,
        { memory_store_id: store.memoryStoreId, expected_content_sha256: baseSha },
        { signal, timeout: REQUEST_TIMEOUT_MS },
      );
    } catch (e) {
      if (isStatus(e, 404)) return undefined; // already gone remotely too
      if (isStatus(e, 409) || isStatus(e, 412)) {
        this.#log.warn('memory deleted locally but changed remotely; keeping the remote version', {
          path: rel,
          memory_store_id: store.memoryStoreId,
        });
      } else {
        this.#log.warn('failed to delete memory', {
          path: rel,
          memory_store_id: store.memoryStoreId,
          error: String(e),
        });
      }
      return baseSha;
    }
    this.#log.info('propagated local deletion', { path: rel, memory_store_id: store.memoryStoreId });
    return undefined;
  }
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf-8').digest('hex');
}

/** One spelling for the names that some disk takes for the same file. */
function fold(p: string): string {
  return foldName(p, false);
}

function isInside(dir: string, p: string): boolean {
  return (p + path.sep).startsWith(dir + path.sep);
}

/** `{rel → sha}` of every file, and none when the folder is gone. Links are no files. */
async function hashFiles({ files, hashes }: AttachedStore): Promise<Record<string, string>> {
  // Null prototype so a file named `__proto__` (or `constructor`) is an
  // ordinary own key instead of a silent prototype write / inherited read.
  const shas: Record<string, string> = Object.create(null);
  const visit = async ({ path: rel, kind, size, mtimeNs, ctimeNs }: Entry) => {
    if (kind !== 'file') return;
    const version = [size, mtimeNs, ctimeNs].join();
    const cached = hashes.get(rel);
    const sha = cached?.version === version ? cached.sha : await hashFile(files, rel);
    if (sha === null) return;
    shas[rel] = sha;
    // Disks stamp times with coarse clocks, so a later change could get the same ones.
    if (Number(ctimeNs) / 1e6 < Date.now() - 2_000) hashes.set(rel, { version, sha });
  };
  await files.walk('', { ifUnlistable: 'skip-names', maxEntries: null, maxDepth: null }, visit).catch((e) => {
    if (!(e instanceof SecureFSError) || e.code !== 'not-found') throw e;
  });
  return shas;
}

/** One file's sha256; `null` when absent. */
async function hashFile(files: Root, rel: string): Promise<string | null> {
  const sha = await files.readStream(rel, async ({ chunks }) => {
    const digest = crypto.createHash('sha256');
    for await (const chunk of chunks) digest.update(chunk);
    return digest.digest('hex');
  });
  return sha ?? null;
}

/** `rel` as the folder lists it. A disk can find a file under other spellings too. */
async function pathOnDisk(files: Root, rel: string): Promise<string> {
  let onDisk = '';
  for (const name of rel.split('/')) {
    const wanted = path.posix.join(onDisk, name);
    const spellings: string[] = [];
    if (await files.stat(wanted)) {
      await files.walk(onDisk, { ifUnlistable: 'skip-names', maxEntries: null, maxDepth: 1 }, (entry) => {
        if (fold(entry.path) === fold(wanted)) spellings.push(entry.path);
      });
    }
    onDisk = spellings.includes(wanted) ? wanted : spellings[0] ?? wanted;
  }
  return onDisk;
}

function lastSynced(store: AttachedStore, rel: string): SyncedMemory | undefined {
  const id = store.ids.get(rel);
  const sha = store.baseline.get(rel);
  return id !== undefined && sha !== undefined ? { id, content_sha256: sha } : undefined;
}

function reasonOf(e: unknown): string {
  return (e instanceof APIError && e.apiMessage) || castToError(e).message;
}

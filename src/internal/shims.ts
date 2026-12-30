/**
 * This module provides internal shims and utility functions for environments where certain Node.js or global types may not be available.
 *
 * These are used to ensure we can provide a consistent behaviour between different JavaScript environments and good error
 * messages in cases where an environment isn't fully supported.
 */

import type { Fetch } from './builtin-types';
import type { ReadableStream as ReadableStreamType } from './shim-types';
import { APIConnectionError } from '../core/error';
import { castToError, isDroppedConnection } from './errors';
import { withTimeout } from './utils/timeout';

export function getDefaultFetch(): Fetch {
  if (typeof fetch !== 'undefined') {
    return fetch as any;
  }

  throw new Error(
    '`fetch` is not defined as a global; Either pass `fetch` to the client, `new Anthropic({ fetch })` or polyfill the global, `globalThis.fetch = fetch`',
  );
}

// The runtime's global ReadableStream constructor, not the type imported above as ReadableStreamType.
type ReadableStreamArgs = ConstructorParameters<typeof ReadableStream>;

export function makeReadableStream(...args: ReadableStreamArgs): ReadableStreamType {
  const ReadableStream = (globalThis as any).ReadableStream;
  if (typeof ReadableStream === 'undefined') {
    // Note: All of the platforms / runtimes we officially support already define
    // `ReadableStream` as a global, so this should only ever be hit on unsupported runtimes.
    throw new Error(
      '`ReadableStream` is not defined as a global; You will need to polyfill it, `globalThis.ReadableStream = ReadableStream`',
    );
  }

  return new ReadableStream(...args);
}

export function ReadableStreamFrom<T>(iterable: Iterable<T> | AsyncIterable<T>): ReadableStreamType<T> {
  let iter: AsyncIterator<T> | Iterator<T> =
    Symbol.asyncIterator in iterable ? iterable[Symbol.asyncIterator]() : iterable[Symbol.iterator]();

  return makeReadableStream({
    start() {},
    async pull(controller: any) {
      const { done, value } = await iter.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    async cancel() {
      await iter.return?.();
    },
  });
}

/**
 * Reads through the stream's reader, because cancelling a reader ends a read that is waiting, while an
 * async iterator's `return()` waits for that read. In Node 22 before 22.23.4 (undici 6 before 6.29.1),
 * fetch never settles a read if the request is aborted after the whole body has arrived.
 *
 * Based on https://github.com/MattiasBuelens/web-streams-polyfill/pull/122#issuecomment-1627354490
 */
function readableStreamIterator<T>(stream: any, signal?: AbortSignal): AsyncIterator<T> {
  if (!stream.getReader) return stream[Symbol.asyncIterator]();

  const reader = stream.getReader();
  let cancelled = false;
  const cancel = async () => {
    cancelled = true;
    try {
      await reader.cancel();
    } catch {}
  };
  const stopListening = () => signal?.removeEventListener('abort', cancel);
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  reader.closed?.then(stopListening, stopListening);
  return {
    async next() {
      try {
        const result = await reader.read();
        if (result?.done && cancelled) {
          throw Object.assign(new Error('This operation was aborted'), { name: 'AbortError' });
        }
        if (result?.done) reader.releaseLock(); // release lock when stream becomes closed
        return result;
      } catch (e) {
        reader.releaseLock(); // release lock when stream becomes errored
        throw e;
      }
    },
    async return() {
      const cancelPromise = reader.cancel();
      reader.releaseLock();
      await cancelPromise;
      return { done: true, value: undefined };
    },
  };
}

// The body of a `clone()` closes only once the original's does, so to wait for it could take forever.
function closeWithoutWaiting<T>(iter: AsyncIterator<T>): AsyncIterator<T> {
  return {
    next: () => iter.next(),
    async return() {
      iter.return?.().catch(() => {});
      return { done: true, value: undefined };
    },
  };
}

// Cancels a stream whose reader was garbage collected before it finished. The reader's lock keeps
// anything else from reading or cancelling the stream, so it would hold on to its connection.
const droppedReaders =
  typeof FinalizationRegistry === 'undefined' ? undefined : (
    /* @__PURE__ */ new FinalizationRegistry(async (iter: AsyncIterator<unknown>) => {
      try {
        await iter.return?.();
      } catch {
        // The stream has already failed, e.g. because the request was aborted.
      }
    })
  );

export async function* ReadableStreamToAsyncIterable<T>(
  stream: any,
  signal?: AbortSignal,
): AsyncIterableIterator<T> {
  const iter = readableStreamIterator<T>(stream, signal);
  // Only this generator refers to `reader`, so it's collected once nothing can resume the generator.
  const reader = {};
  droppedReaders?.register(reader, iter, reader);
  try {
    for await (const chunk of { [Symbol.asyncIterator]: () => closeWithoutWaiting(iter) }) yield chunk;
  } finally {
    droppedReaders?.unregister(reader);
  }
}

/**
 * Iterates over a response body. A read that fails because the connection dropped
 * is raised as an `APIConnectionError`; any other failure, an abort included,
 * is raised as it is.
 */
export async function* iterBody<T>(
  body: ReadableStreamType,
  controller?: AbortController,
  idleTimeout?: number | null,
): AsyncIterableIterator<T> {
  // A body that is locked fails with a `TypeError` of its own.
  const locked = body.locked;
  const chunks = ReadableStreamToAsyncIterable<T>(body, controller?.signal);
  try {
    yield* controller && idleTimeout != null ? limitReads(chunks, controller, idleTimeout) : chunks;
  } catch (err) {
    const error = castToError(err);
    if (!locked && isDroppedConnection(error)) throw new APIConnectionError({ cause: error });
    throw err;
  }
}

function limitReads<T>(
  chunks: AsyncIterableIterator<T>,
  controller: AbortController,
  ms: number,
): AsyncIterable<T> {
  const message = `Received no data from the stream for ${ms / 1000}s (streamIdleTimeout)`;
  return {
    [Symbol.asyncIterator]: () => ({
      next: () => withTimeout(chunks.next(), ms, controller, message),
      return: () => chunks.return!(),
    }),
  };
}

/**
 * Cancels a ReadableStream we don't need to consume.
 * See https://undici.nodejs.org/#/?id=garbage-collection
 */
export async function CancelReadableStream(stream: any): Promise<void> {
  if (stream === null || typeof stream !== 'object') return;

  if (stream[Symbol.asyncIterator]) {
    await stream[Symbol.asyncIterator]().return?.();
    return;
  }

  const reader = stream.getReader();
  const cancelPromise = reader.cancel();
  reader.releaseLock();
  await cancelPromise;
}

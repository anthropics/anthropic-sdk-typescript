export function isAbortError(err: unknown) {
  return (
    typeof err === 'object' &&
    err !== null &&
    // Spec-compliant fetch implementations
    (('name' in err && (err as any).name === 'AbortError') ||
      // Expo fetch
      ('message' in err && String((err as any).message).includes('FetchRequestCanceledException')))
  );
}

/**
 * Whether reading a response body failed because the connection dropped. The fetch standard says
 * that this is a `TypeError`, but it is a plain `Error` on Bun before 1.4 and on Cloudflare Workers.
 */
export const isDroppedConnection = (error: Error & { code?: unknown }): boolean =>
  // By name, because an error from another realm is not an instance of this realm's `TypeError`.
  error.name === 'TypeError' ||
  // Bun
  error.code === 'ECONNRESET' ||
  // Cloudflare Workers
  error.message === 'Network connection lost.';

export const castToError = (err: any): Error => {
  if (err instanceof Error) return err;
  if (typeof err === 'object' && err !== null) {
    try {
      const tag = Object.prototype.toString.call(err);
      // cross-realm errors (e.g. undici's abort `DOMException` under jest) fail `instanceof Error`
      if (tag === '[object Error]' || tag === '[object DOMException]') {
        // @ts-ignore - not all envs have native support for cause yet
        const error = new Error(err.message, err.cause ? { cause: err.cause } : {});
        if (err.stack) error.stack = err.stack;
        // @ts-ignore - not all envs have native support for cause yet
        if (err.cause && !error.cause) error.cause = err.cause;
        if (err.name) error.name = err.name;
        return error;
      }
    } catch {}
    try {
      return new Error(JSON.stringify(err));
    } catch {}
  }
  return new Error(err);
};

/**
 * Names why `fetch` failed. The message of the error is left out because it can quote the request, such as its URL or a header.
 */
export const describeFetchFailure = (err: Error): string => {
  let innermost: { name?: unknown; code?: unknown; cause?: unknown } = err;
  const seen = new Set<unknown>();
  while (typeof innermost.cause === 'object' && innermost.cause !== null && !seen.has(innermost.cause)) {
    seen.add(innermost);
    innermost = innermost.cause;
  }
  const { code, name } = innermost;
  return (
    typeof code === 'string' ? code
    : typeof name === 'string' ? name
    : 'Error'
  );
};

/**
 * Errors thrown by the underlying `fetch`, as opposed to by a middleware.
 *
 * Tracked so the client can apply its connection-error retry policy to
 * transport failures while letting errors thrown by middleware propagate to
 * the caller untouched.
 */
const fetchOriginErrors = /* @__PURE__ */ new WeakSet<object>();

/** Whether `err` was thrown by the underlying `fetch` rather than by a middleware. */
export function isFetchOriginError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && fetchOriginErrors.has(err);
}

/** Marks a value thrown by the underlying `fetch`, for {@link isFetchOriginError}. */
export function toFetchOriginError(err: unknown): Error {
  // A WeakSet can't hold primitives, and the client's own `castToError` returns the same object.
  const error = castToError(err);
  fetchOriginErrors.add(error);
  return error;
}

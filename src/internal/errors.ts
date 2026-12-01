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

import type { FinalRequestOptions } from './request-options';

/** Aborts the attempt that a signal belongs to, whichever attempt sends the request. */
export const attemptAborts = /* @__PURE__ */ new WeakMap<AbortSignal, () => void>();

/** The calls that middleware continues. The client does not start them over. */
export const continuedCalls = /* @__PURE__ */ new WeakSet<FinalRequestOptions>();

export const selfTimedResponses = /* @__PURE__ */ new WeakSet<Response>();

export const lastFetches = /* @__PURE__ */ new WeakMap<
  FinalRequestOptions,
  { controller: AbortController; bodyTimeout: number }
>();

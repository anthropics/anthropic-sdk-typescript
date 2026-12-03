/**
 * Chain an external {@link AbortSignal} into a local {@link AbortController}:
 * the controller aborts whenever `external` aborts (synchronously if it is
 * already aborted), or `afterMs` after that.
 *
 * Returns a cleanup function that cancels the link. Callers MUST invoke it
 * on their normal teardown path — `{ once: true }` only removes the listener if
 * abort actually fires, so a long-lived `external` signal (e.g. a daemon-wide
 * signal reused across many short-lived controllers) would otherwise leak one
 * listener per controller.
 */
export function linkAbort(
  external: AbortSignal | null | undefined,
  controller: AbortController,
  afterMs?: number,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onAbort = () => {
    if (afterMs === undefined) controller.abort();
    else timer = setTimeout(() => controller.abort(), afterMs);
  };
  if (external?.aborted) onAbort();
  else external?.addEventListener('abort', onAbort);
  return () => {
    clearTimeout(timer);
    external?.removeEventListener('abort', onAbort);
  };
}

export async function withDeadline<T>(
  ms: number,
  run: (signal: AbortSignal) => PromiseLike<T>,
  external?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const detach = linkAbort(external, controller);
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
    detach();
  }
}

import { APIConnectionTimeoutError } from '../../core/error';

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number | undefined,
  controller: AbortController,
  message: string,
): Promise<T> {
  if (ms === undefined) return promise;

  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new APIConnectionTimeoutError({ message }));
      controller.abort();
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

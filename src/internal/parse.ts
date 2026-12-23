import type { FinalRequestOptions } from './request-options';
import { APIConnectionError } from '../core/error';
import { castToError, isDroppedConnection } from './errors';
import { withTimeout } from './utils/timeout';
import { Stream } from '../core/streaming';
import type { APIErrorOptions } from '../core/error';
import { hasOwn, isObj } from './utils/values';
import { type BaseAnthropic } from '../client';
import { debugLogRequestDetails, loggerFor } from './utils/log';
import { releaseRequestSignal } from './request-signal';
import type { AbstractPage } from '../core/pagination';

export type APIResponseProps = {
  response: Response;
  options: FinalRequestOptions;
  controller: AbortController;
  requestLogID: string;
  retryOfRequestLogID: string | undefined;
  startTime: number;
  /** What is left of the request's `timeout` for reading the body, in milliseconds. */
  bodyTimeout?: number;
  streamIdleTimeout?: number | null;
  errorOptions?: APIErrorOptions;
  /**
   * Sends the request again. Unset when no retries are left, when the response says not to retry,
   * and once a caller has taken the raw response.
   */
  retry?: (() => Promise<APIResponseProps>) | undefined;
};

export async function defaultParseResponse<T>(
  client: BaseAnthropic,
  props: APIResponseProps,
): Promise<WithRequestID<T>> {
  const { response, requestLogID, retryOfRequestLogID, startTime } = props;
  const body = await (async () => {
    if (props.options.stream) {
      loggerFor(client).debug('response', response.status, response.url, response.headers, response.body);

      // Note: there is an invariant here that isn't represented in the type system
      // that if you set `stream: true` the response type must also be `Stream<T>`

      return Stream.fromSSEResponse(
        response,
        props.controller,
        client,
        props.errorOptions,
        props.streamIdleTimeout,
      ) as any;
    }

    // fetch refuses to read the body when the status code is 204.
    if (response.status === 204) {
      return null as T;
    }

    if (props.options.__binaryResponse) {
      return response as unknown as T;
    }

    const contentType = response.headers.get('content-type');
    const mediaType = contentType?.split(';')[0]?.trim().toLowerCase();
    const isJSON = mediaType?.includes('application/json') || mediaType?.endsWith('+json');
    if (isJSON) {
      const contentLength = response.headers.get('content-length');
      if (contentLength === '0') {
        // if there is no content we can't do anything
        return undefined as T;
      }

      const json = await readBody(props, () => response.json());
      return addResponseIDs(json as T, response);
    }

    const text = await readBody(props, () => response.text());
    return text as unknown as T;
  })().finally(() => {
    // The body is settled (or parsing threw), so the caller-signal abort
    // listener has nothing left to cancel. Streams release in their own
    // teardown; a raw Response (`__binaryResponse`) keeps the listener so
    // aborting an in-flight download still works.
    if (!props.options.stream && !props.options.__binaryResponse) {
      releaseRequestSignal(props.controller);
    }
  });
  debugLogRequestDetails(loggerFor(client), `[${requestLogID}] response parsed`, {
    retryOfRequestLogID,
    url: response.url,
    status: response.status,
    body,
    durationMs: Date.now() - startTime,
  });
  hideSensitiveProperties(body, props.options.__sensitiveProperties);
  return body;
}

/**
 * Makes `console.log` and `util.inspect` print `REDACTED` for the property at each path, where an array
 * stands for its items. Only the body and each item of an array in it, such as an item of a page, print that
 * way, so that a large body costs little: an object further down shows its values when printed by itself.
 */
function hideSensitiveProperties(value: unknown, paths: string[][] | undefined, isBody = true): void {
  if (!paths || !isObj(value) || !paths.some((path) => hasOwn(value, path[0]!))) return;

  Object.defineProperty(value, Symbol.for('nodejs.util.inspect.custom'), {
    value(this: object) {
      return paths.reduce(redact, { ...this });
    },
    enumerable: false,
    configurable: true,
  });
  if (!isBody) return;

  for (const key of new Set(paths.map((path) => path[0]!))) {
    if (!Array.isArray(value[key])) continue;

    const inside = paths.filter((path) => path[0] === key).map((path) => path.slice(1));
    for (const item of value[key]) hideSensitiveProperties(item, inside, false);
  }
}

function redact(value: unknown, path: string[]): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return 'REDACTED';
  if (Array.isArray(value)) return value.map((item) => redact(item, path));
  if (!isObj(value) || !hasOwn(value, key)) return value;
  return { ...value, [key]: redact(value[key], rest) };
}

/**
 * Reads the whole body. A connection that drops part-way through the body is raised as an
 * `APIConnectionError`.
 */
async function readBody<T>(
  { response, controller, bodyTimeout }: APIResponseProps,
  read: () => Promise<T>,
): Promise<T> {
  // A body that is already read or locked also fails with a `TypeError`, but never reached the network.
  const unread = !response.bodyUsed && !response.body?.locked;
  try {
    return await withTimeout(read(), bodyTimeout, controller, 'Timed out reading the response body.');
  } catch (err) {
    const error = castToError(err);
    if (unread && isDroppedConnection(error)) throw new APIConnectionError({ cause: error });
    throw err;
  }
}

export type WithRequestID<T> =
  T extends Array<any> | Response | AbstractPage<any> ? T
  : T extends Record<string, any> ? T & { _request_id?: string | null; _workspace_id?: string | null }
  : T;

export function addResponseIDs<T>(value: T, response: Response): WithRequestID<T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value as WithRequestID<T>;
  }

  return Object.defineProperties(value, {
    _request_id: { value: response.headers.get('request-id'), enumerable: false },
    _workspace_id: { value: response.headers.get('anthropic-workspace-id'), enumerable: false },
  }) as WithRequestID<T>;
}

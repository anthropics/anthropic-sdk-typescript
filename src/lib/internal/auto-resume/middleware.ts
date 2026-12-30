import type { BaseAnthropic } from '../../../client';
import type { APIRequest } from '../../../core/api';
import { APIError } from '../../../core/error';
import type { Middleware, MiddlewareContext } from '../../../core/middleware';
import { _iterSSEMessages } from '../../../core/streaming';
import type { APIResponseProps } from '../../../internal/parse';
import { lastFetches, selfTimedResponses } from '../../../internal/request-state';
import { releaseRequestSignal } from '../../../internal/request-signal';
import { hasHelper } from '../../../internal/stainless-helper-header';
import { linkAbort } from '../../../internal/utils/abort';
import { withTimeout } from '../../../internal/utils/timeout';
import { safeJSON } from '../../../internal/utils/values';
import type {
  BetaMessage,
  BetaMessageParam,
  BetaRawMessageStreamEvent,
  MessageCreateParams,
} from '../../../resources/beta/messages/messages';
import type { ErrorResponse } from '../../../resources/shared';
import { emit, resumptionWithFallbackError, withMiddlewareHeaders } from '../middleware-utils';
import { lastBlockType } from '../resumption';
import { joinMessages, joinStreams, type MessageResponse } from './join-responses';
import { type BetaAutoResumeOptions, ResumedTurn } from './ResumedTurn';

/**
 * Finishes turns that stop early, so that one call returns the whole turn.
 *
 * When a response stops at `max_tokens`, the server timeout or `pause_turn`, the middleware resumes the turn: it sends
 * another request that continues where the response stopped. You get all the output as one response.
 *
 * It applies to `create()`, `stream()` and `parse()` on `client.beta.messages`, unless the request sets `thread`. To
 * turn it off for one call, pass `resumption: { type: 'disabled' }`.
 *
 * Other requests, such as `countTokens()` and batches, do not get the `resumption-2026-10-08` beta. If they need it, pass
 * it in `betas`.
 *
 * A thread from `client.beta.messages.thread()` resumes its turns within the same limits. A tool runner stops at a turn
 * that reaches them.
 *
 * `max_tokens` and `timeout` apply to each request, not to the whole turn. `usage` is the total of the turn. If more than
 * one model served the turn, `usage` covers only the last one, and `usage.iterations` covers them all.
 *
 * A turn that cannot be resumed is returned as it is, with any block that was cut off in `incomplete_content`. If a
 * request that resumes the turn fails, the call throws its error.
 *
 * List it first in `middleware` for the others to run on each request. A middleware after it that edits the body has to
 * make the same edit each time, or the API rejects the resume.
 *
 * This middleware cannot be combined with `betaRefusalFallbackMiddleware`. To handle refusals, use the `fallbacks`
 * request param, where it is available. Fallbacks are not tried once a turn resumes. With auto-resume on, a fallback
 * model starts the text again instead of continuing it, so text before a `fallback` block can be repeated after it.
 * To avoid showing it twice, clear the reply's displayed text since the last tool result when that block arrives, and
 * send the history back unchanged. The `text` event does not include the block, so listen for `contentBlock` too.
 *
 * @example
 * ```ts
 * const client = new Anthropic({ middleware: [betaAutoResumeMiddleware({ maxResumes: 3 })] });
 * ```
 */
export function betaAutoResumeMiddleware(options: BetaAutoResumeOptions): Middleware {
  if (options.maxResumes === undefined && options.shouldResume === undefined) {
    throw new TypeError('Expected at least one of `maxResumes` or `shouldResume`');
  }

  const middleware: Middleware = async (request, next, ctx) => {
    const [path] = (ctx.options?.path ?? '').split('?');
    if (
      !ctx.options ||
      path !== '/v1/messages' ||
      ctx.options.__qualifiers?.['beta'] !== 'true' ||
      typeof request.body !== 'string'
    ) {
      return next(request);
    }
    const body = JSON.parse(request.body) as MessageCreateParams;
    const resumesItself = hasHelper(request.headers, 'message-thread');
    if (body.thread && !resumesItself) return next(request);

    if (!('resumption' in body) && !continuesPausedTurn(body.messages)) body.resumption = { type: 'enabled' };
    const sent: APIRequest = {
      ...withMiddlewareHeaders(request, {
        betas: ['resumption-2026-10-08'],
        helper: 'auto-resume-middleware',
      }),
      body: JSON.stringify(body),
    };
    if (body.resumption?.type !== 'enabled') return next(sent);
    if (hasHelper(request.headers, 'fallback-refusal-middleware')) {
      throw resumptionWithFallbackError();
    }

    resumers.set(ctx, sent);
    const first = await next(sent);
    if (resumesItself || !first.ok || resumers.get(ctx) !== sent) return first;

    const turn = new ResumedTurn(options, ctx.options);
    const resume = <T>() => ctx._request!<T>({ ...sent, body: JSON.stringify(turn.nextBody(body)) }, next);

    if (ctx.options.stream) {
      const aborter = new AbortController();
      sent.signal = aborter.signal;
      const firstEvents = readFirstEvents(first, aborter.signal, ctx._streamIdleTimeout);
      const events = joinStreams(turn, { response: first, events: firstEvents }, () =>
        resume()._thenUnwrap((_, props) => ({ response: props.response, events: readResumedEvents(props) })),
      );
      const joined = new Response(toBody(events, request.signal, aborter), first);
      Object.defineProperty(joined, 'url', { value: first.url });
      selfTimedResponses.add(joined);
      return joined;
    }

    const { bodyTimeout, controller = new AbortController() } = lastFetches.get(ctx.options) ?? {};
    const read = ctx.parse<BetaMessage>(first).catch(() => null);
    const message = await withTimeout(read, bodyTimeout, controller, 'Timed out reading the response body.');
    if (!message) return first;

    const { data, response } = await joinMessages<MessageResponse>(
      turn,
      { data: message, response: first },
      () => resume<BetaMessage>().withResponse(),
    );
    if (response === first) return first;

    const headers = new Headers(response.headers);
    headers.delete('content-length');
    return new Response(JSON.stringify(data), { status: response.status, headers });
  };
  limits.set(middleware, options);
  return middleware;
}

const limits = /* @__PURE__ */ new WeakMap<Middleware, BetaAutoResumeOptions>();

export function autoResumeOptions(client: BaseAnthropic): BetaAutoResumeOptions | undefined {
  for (let i = client.middleware.length - 1; i >= 0; i--) {
    const options = limits.get(client.middleware[i]!);
    if (options) return options;
  }
  return undefined;
}

/** The request of the last instance of the middleware that handled each call. */
const resumers = /* @__PURE__ */ new WeakMap<MiddlewareContext, APIRequest>();

export function isAutoResumed(ctx: MiddlewareContext): boolean {
  return resumers.has(ctx);
}

/**
 * Whether `messages` end in a server tool's block, or are empty, as they can be in a thread. With resumption
 * enabled, the API only continues a paused turn from a token.
 */
function continuesPausedTurn(messages: BetaMessageParam[]): boolean {
  return messages.length === 0 || /_tool_(use|result)$/.test(lastBlockType(messages));
}

async function* readEvents(
  props: Pick<APIResponseProps, 'response' | 'controller' | 'streamIdleTimeout'>,
): AsyncGenerator<BetaRawMessageStreamEvent> {
  const { response, controller, streamIdleTimeout } = props;
  for await (const { event, data } of _iterSSEMessages(response, controller, streamIdleTimeout)) {
    if (event === 'error' || event === 'ping') {
      yield { ...(safeJSON(data) ?? { message: data }), type: event };
    } else if (event && data) {
      yield JSON.parse(data);
    }
  }
}

async function* readFirstEvents(
  response: Response,
  signal: AbortSignal,
  streamIdleTimeout: number | null = null,
): AsyncGenerator<BetaRawMessageStreamEvent> {
  const controller = new AbortController();
  const detach = linkAbort(signal, controller);
  try {
    yield* readEvents({ response, controller, streamIdleTimeout });
  } finally {
    detach();
  }
}

async function* readResumedEvents(props: APIResponseProps): AsyncGenerator<BetaRawMessageStreamEvent> {
  const { response, controller, errorOptions } = props;
  const events: AsyncIterable<BetaRawMessageStreamEvent | ErrorResponse> = readEvents(props);
  try {
    for await (const event of events) {
      if (event.type === 'error') {
        throw new APIError(undefined, event, undefined, response.headers, event.error?.type, errorOptions);
      }
      yield event;
    }
  } finally {
    releaseRequestSignal(controller);
  }
}

function toBody(
  events: AsyncGenerator<BetaRawMessageStreamEvent>,
  signal: AbortSignal | null | undefined,
  aborter: AbortController,
): ReadableStream<Uint8Array> {
  const detach = linkAbort(signal, aborter);
  let onPull = () => {};
  const pump = async (controller: ReadableStreamDefaultController<Uint8Array>) => {
    for await (const event of events) {
      const pulled = new Promise<void>((resolve) => (onPull = resolve));
      controller.enqueue(emit(event.type, event));
      await pulled;
    }
    controller.close();
  };
  return new ReadableStream({
    start(controller) {
      pump(controller)
        .catch((error) => controller.error(signal?.aborted ? signal.reason : error))
        .finally(detach);
    },
    pull: () => onPull(),
    cancel: () => {
      detach();
      aborter.abort();
      void events.return(undefined);
    },
  });
}

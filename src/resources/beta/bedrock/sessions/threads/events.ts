import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import * as EventsAPI from '../events';
import { BetaManagedAgentsBedrockSessionEventsPageCursor } from '../events';
import * as SessionsAPI from '../sessions';
import * as ThreadsAPI from './threads';
import { APIPromise } from '../../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../../core/pagination';
import { Stream } from '../../../../../core/streaming';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startApiCallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class BedrockEvents extends APIResource {
  /**
   * List Session Thread Events
   */
  list(
    threadID: string,
    params: BedrockEventListParams,
    options?: RequestOptions,
  ): PagePromise<
    BetaManagedAgentsBedrockSessionEventsPageCursor,
    EventsAPI.BetaManagedAgentsBedrockSessionEvent
  > {
    const { session_id, betas, ...query } = params;
    return this._client.getAPIList(
      path`/v1/sessions/${session_id}/threads/${threadID}/events`,
      PageCursor<EventsAPI.BetaManagedAgentsBedrockSessionEvent>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startApiCallSpan(this._client, 'anthropic.sessions.threads.events.list', options, {
          route: '/v1/sessions/{session_id}/threads/{thread_id}/events',
          queryParams: ['limit', 'page'],
          attributes: { 'anthropic.session.id': session_id, 'anthropic.session.thread.id': threadID },
        }),
      },
    );
  }

  /**
   * Stream Session Thread Events
   */
  stream(
    threadID: string,
    params: BedrockEventStreamParams,
    options?: RequestOptions,
  ): APIPromise<Stream<ThreadsAPI.BetaManagedAgentsStreamBedrockSessionThreadEvents>> {
    const { session_id, betas, ...query } = params;
    return this._client.get(path`/v1/sessions/${session_id}/threads/${threadID}/stream`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      stream: true,
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.sessions.threads.events.stream', options, {
        route: '/v1/sessions/{session_id}/threads/{thread_id}/stream',
        queryParams: ['event_deltas'],
        attributes: { 'anthropic.session.id': session_id, 'anthropic.session.thread.id': threadID },
      }),
    }) as APIPromise<Stream<ThreadsAPI.BetaManagedAgentsStreamBedrockSessionThreadEvents>>;
  }
}

export interface BedrockEventListParams extends PageCursorParams {
  /**
   * Path param: Unique identifier of the session the thread belongs to.
   */
  session_id: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockEventStreamParams {
  /**
   * Path param: Unique identifier of the session the thread belongs to.
   */
  session_id: string;

  /**
   * Query param: When set, this connection also receives streaming deltas
   * (`event_start`, `event_delta`) while an event is being produced, before the
   * event itself arrives. Deltas are best-effort; when the final event is produced
   * it carries the complete content. A model request that ends early (an error or
   * interrupt) produces no final event — its terminal `span.model_request_end`
   * closes the preview. Accepts one or more event types to preview and may be
   * repeated: `agent.message` streams `content_delta` fragments; `agent.thinking` is
   * start-only — a signal that the agent has begun extended thinking, concluded by
   * the `agent.thinking` event itself. Only previews of the requested event types
   * are sent.
   */
  event_deltas?: Array<SessionsAPI.BetaManagedAgentsBedrockDeltaType>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace BedrockEvents {
  export {
    type BedrockEventListParams as BedrockEventListParams,
    type BedrockEventStreamParams as BedrockEventStreamParams,
  };
}

export { type BetaManagedAgentsBedrockSessionEventsPageCursor };

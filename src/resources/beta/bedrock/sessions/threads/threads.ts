import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import * as EventsAPI from '../../../sessions/events';
import * as SessionsAPI from '../../../sessions/sessions';
import * as SessionsEventsAPI from '../events';
import * as BedrockSessionsAPI from '../sessions';
import * as ThreadsAPI from '../../../sessions/threads/threads';
import * as ThreadsEventsAPI from './events';
import { BedrockEventListParams, BedrockEventStreamParams, BedrockEvents } from './events';
import { APIPromise } from '../../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../../core/pagination';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startApiCallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class BedrockThreads extends APIResource {
  events: ThreadsEventsAPI.BedrockEvents = new ThreadsEventsAPI.BedrockEvents(this._client);

  /**
   * Get Session Thread
   */
  retrieve(
    threadID: string,
    params: BedrockThreadRetrieveParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockSessionThread> {
    const { session_id, betas } = params;
    return this._client.get(path`/v1/sessions/${session_id}/threads/${threadID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.sessions.threads.retrieve', options, {
        route: '/v1/sessions/{session_id}/threads/{thread_id}',
        attributes: { 'anthropic.session.id': session_id, 'anthropic.session.thread.id': threadID },
      }),
    });
  }

  /**
   * List Session Threads
   */
  list(
    sessionID: string,
    params: BedrockThreadListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaManagedAgentsBedrockSessionThreadsPageCursor, BetaManagedAgentsBedrockSessionThread> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/sessions/${sessionID}/threads`,
      PageCursor<BetaManagedAgentsBedrockSessionThread>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startApiCallSpan(this._client, 'anthropic.sessions.threads.list', options, {
          route: '/v1/sessions/{session_id}/threads',
          queryParams: ['limit', 'page'],
          attributes: { 'anthropic.session.id': sessionID },
        }),
      },
    );
  }

  /**
   * Archive Session Thread
   */
  archive(
    threadID: string,
    params: BedrockThreadArchiveParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockSessionThread> {
    const { session_id, betas } = params;
    return this._client.post(path`/v1/sessions/${session_id}/threads/${threadID}/archive`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.sessions.threads.archive', options, {
        route: '/v1/sessions/{session_id}/threads/{thread_id}/archive',
        attributes: { 'anthropic.session.id': session_id, 'anthropic.session.thread.id': threadID },
      }),
    });
  }
}

export type BetaManagedAgentsBedrockSessionThreadsPageCursor =
  PageCursor<BetaManagedAgentsBedrockSessionThread>;

/**
 * An execution thread within a `session` on Amazon Bedrock. Each session has one
 * primary thread plus zero or more child threads.
 */
export interface BetaManagedAgentsBedrockSessionThread {
  /**
   * Unique identifier for this thread.
   */
  id: string;

  /**
   * Resolved agent definition for this thread. Snapshot of the agent at thread
   * creation time.
   */
  agent: BedrockSessionsAPI.BetaManagedAgentsBedrockSessionThreadAgent;

  /**
   * When the thread was archived. Null if not archived.
   */
  archived_at: string | null;

  /**
   * When the thread was created.
   */
  created_at: string;

  /**
   * Parent thread that spawned this thread. Null for the primary thread.
   */
  parent_thread_id: string | null;

  /**
   * The session this thread belongs to.
   */
  session_id: string;

  /**
   * Timing statistics for this thread. Null until the thread first runs.
   */
  stats: ThreadsAPI.BetaManagedAgentsSessionThreadStats | null;

  /**
   * Current execution status of the thread.
   */
  status: ThreadsAPI.BetaManagedAgentsSessionThreadStatus;

  type: 'session_thread';

  /**
   * When the thread was last updated.
   */
  updated_at: string;

  /**
   * Cumulative token usage for this thread. Null until the thread first runs.
   */
  usage: ThreadsAPI.BetaManagedAgentsSessionThreadUsage | null;
}

/**
 * Server-sent event in a single thread's stream.
 */
export type BetaManagedAgentsStreamBedrockSessionThreadEvents =
  | SessionsEventsAPI.BetaManagedAgentsBedrockUserMessageEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockUserInterruptEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockUserToolConfirmationEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockUserCustomToolResultEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockUserDefineOutcomeEvent
  | SessionsAPI.BetaManagedAgentsUserToolResultEvent
  | BedrockSessionsAPI.BetaManagedAgentsBedrockSystemMessageEvent
  | EventsAPI.BetaManagedAgentsAgentCustomToolUseEvent
  | EventsAPI.BetaManagedAgentsAgentMessageEvent
  | EventsAPI.BetaManagedAgentsAgentThinkingEvent
  | EventsAPI.BetaManagedAgentsAgentMCPToolUseEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockAgentMCPToolResultEvent
  | EventsAPI.BetaManagedAgentsAgentToolUseEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockAgentToolResultEvent
  | EventsAPI.BetaManagedAgentsAgentThreadMessageReceivedEvent
  | EventsAPI.BetaManagedAgentsAgentThreadMessageSentEvent
  | EventsAPI.BetaManagedAgentsAgentThreadContextCompactedEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockSessionErrorEvent
  | EventsAPI.BetaManagedAgentsSessionStatusRescheduledEvent
  | EventsAPI.BetaManagedAgentsSessionStatusRunningEvent
  | EventsAPI.BetaManagedAgentsSessionStatusIdleEvent
  | EventsAPI.BetaManagedAgentsSessionStatusTerminatedEvent
  | EventsAPI.BetaManagedAgentsSessionThreadCreatedEvent
  | EventsAPI.BetaManagedAgentsSessionThreadStatusRunningEvent
  | EventsAPI.BetaManagedAgentsSessionThreadStatusIdleEvent
  | EventsAPI.BetaManagedAgentsSessionThreadStatusTerminatedEvent
  | EventsAPI.BetaManagedAgentsSessionThreadStatusRescheduledEvent
  | BedrockSessionsAPI.BetaManagedAgentsBedrockSessionUpdatedEvent
  | EventsAPI.BetaManagedAgentsSessionDeletedEvent
  | SessionsAPI.BetaManagedAgentsSessionUsageEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockAgentMCPElicitationEvent
  | SessionsEventsAPI.BetaManagedAgentsBedrockUserMCPElicitationResponseEvent
  | EventsAPI.BetaManagedAgentsSpanModelRequestStartEvent
  | EventsAPI.BetaManagedAgentsSpanModelRequestEndEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationStartEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationEndEvent
  | SessionsAPI.BetaManagedAgentsStartEvent
  | SessionsAPI.BetaManagedAgentsDeltaEvent;

export interface BedrockThreadRetrieveParams {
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

export interface BedrockThreadListParams extends PageCursorParams {
  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockThreadArchiveParams {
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

BedrockThreads.BedrockEvents = BedrockEvents;

export declare namespace BedrockThreads {
  export {
    type BetaManagedAgentsBedrockSessionThread as BetaManagedAgentsBedrockSessionThread,
    type BetaManagedAgentsStreamBedrockSessionThreadEvents as BetaManagedAgentsStreamBedrockSessionThreadEvents,
    type BetaManagedAgentsBedrockSessionThreadsPageCursor as BetaManagedAgentsBedrockSessionThreadsPageCursor,
    type BedrockThreadRetrieveParams as BedrockThreadRetrieveParams,
    type BedrockThreadListParams as BedrockThreadListParams,
    type BedrockThreadArchiveParams as BedrockThreadArchiveParams,
  };

  export {
    BedrockEvents as BedrockEvents,
    type BedrockEventListParams as BedrockEventListParams,
    type BedrockEventStreamParams as BedrockEventStreamParams,
  };
}

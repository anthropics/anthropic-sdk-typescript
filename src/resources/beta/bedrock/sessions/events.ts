import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as EventsAPI from '../../sessions/events';
import * as SessionsAPI from '../../sessions/sessions';
import * as AgentsAPI from '../agents/agents';
import * as BedrockSessionsAPI from './sessions';
import { APIPromise } from '../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { Stream } from '../../../../core/streaming';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class BedrockEvents extends APIResource {
  /**
   * Lists the session's events. The result of a built-in tool call can be a
   * `user.tool_result` event or an `agent.tool_result` event, so handle both.
   */
  list(
    sessionID: string,
    params: BedrockEventListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaManagedAgentsBedrockSessionEventsPageCursor, BetaManagedAgentsBedrockSessionEvent> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/sessions/${sessionID}/events`,
      PageCursor<BetaManagedAgentsBedrockSessionEvent>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.sessions.events.list', options, {
          route: '/v1/sessions/{session_id}/events',
          queryParams: [
            'created_at[gt]',
            'created_at[gte]',
            'created_at[lt]',
            'created_at[lte]',
            'limit',
            'order',
            'page',
            'types',
          ],
          attributes: { 'anthropic.session.id': sessionID },
        }),
      },
    );
  }

  /**
   * Sends events to the session. Unless it holds only `user.interrupt` events, the
   * request tries to start the session's sandbox if none is running. In a session
   * that has an `s3_mount` or `s3_object` resource, the request does not wait for
   * the sandbox: if the sandbox does not start, the request still succeeds. In such
   * a session, `session.error` events report a failed mount or copy, or a
   * `working_directory` that cannot be created, and can report other causes.
   * Messages the session accepted are kept if the sandbox does not start, so do not
   * send them again. In a session with no S3 resource and no S3 skills folder, the
   * request can wait for the sandbox and fail if it does not start.
   */
  send(
    sessionID: string,
    params: BedrockEventSendParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsSendBedrockSessionEvents> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/sessions/${sessionID}/events`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.sessions.events.send', options, {
        route: '/v1/sessions/{session_id}/events',
        attributes: { 'anthropic.session.id': sessionID },
      }),
    });
  }

  /**
   * Streams the session's events. The result of a built-in tool call can be a
   * `user.tool_result` event or an `agent.tool_result` event, so handle both.
   */
  stream(
    sessionID: string,
    params: BedrockEventStreamParams | undefined = {},
    options?: RequestOptions,
  ): APIPromise<Stream<BetaManagedAgentsStreamBedrockSessionEvents>> {
    const { betas, ...query } = params ?? {};
    return this._client.get(path`/v1/sessions/${sessionID}/events/stream`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      stream: true,
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.sessions.events.stream', options, {
        route: '/v1/sessions/{session_id}/events/stream',
        queryParams: ['event_deltas'],
        attributes: { 'anthropic.session.id': sessionID },
      }),
    }) as APIPromise<Stream<BetaManagedAgentsStreamBedrockSessionEvents>>;
  }
}

export type BetaManagedAgentsBedrockSessionEventsPageCursor =
  PageCursor<BetaManagedAgentsBedrockSessionEvent>;

/**
 * An MCP server needs a person to act before it can finish a tool call, for
 * example to sign in or give consent at a link. MCP calls this an elicitation. The
 * person is the one who signed in through an identity provider and created the
 * session: the `person_actor` in the session's `created_by`. The service sends
 * this event only on a session that a person created and whose agent names a
 * gateway that takes the person's token. On any other session, for example one
 * whose `created_by` is a `role_actor`, a tool call whose MCP server asks ends
 * with an error result.
 *
 * Show the request to the person, then send a `user.mcp_elicitation_response`
 * event. Until then, or until a `user.interrupt` reaches the thread, the call
 * waits. Such an interrupt ends the tool call with an error result, and the
 * service applies no answer after it. The wait has no default answer and no time
 * limit, but you can answer only while the session accepts events: a terminated or
 * archived session accepts none. If the person needs a new link, send `accept`. A
 * new link comes only if the MCP server asks again.
 *
 * Act on this event when it arrives. Do not wait for `session.status_idle`, which
 * comes only when every thread is idle. The `session.thread_status_idle` event of
 * the waiting thread has `stop_reason.type` `requires_action`, and its
 * `stop_reason.event_ids` holds this event's id.
 */
export interface BetaManagedAgentsBedrockAgentMCPElicitationEvent {
  /**
   * Identifier for this event. A child thread's event has two copies, one in each
   * stream, with the same id. A `user.mcp_elicitation_response` names it in
   * `mcp_elicitation_id`.
   */
  id: string;

  /**
   * Name of the MCP server that asks. It is the same name as on the
   * `agent.mcp_tool_use` event of the waiting call, and it names an entry of
   * `mcp_servers` on the agent whose thread made the call.
   */
  mcp_server_name: string;

  /**
   * The id of the `agent.mcp_tool_use` event of the waiting call. That event has the
   * tool's name. If a child thread made the call, that event may be in the child
   * thread's stream and not in the primary thread's stream. On the primary thread's
   * copy of this event, `session_thread_id` names that thread.
   */
  mcp_tool_use_id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  /**
   * What the MCP server asks the person to do.
   */
  request: BetaManagedAgentsBedrockMCPElicitationURLRequest;

  /**
   * The id of the child thread that made the call. It has a value only on the copy
   * of this event in the primary thread's stream. Null on the child thread's own
   * stream, and when the primary thread made the call. Both copies have the same
   * `id`, so answer once.
   */
  session_thread_id: string | null;

  type: 'agent.mcp_elicitation';
}

/**
 * Event representing the result of an MCP tool execution.
 */
export interface BetaManagedAgentsBedrockAgentMCPToolResultEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The result content returned by the tool.
   */
  content: Array<
    | EventsAPI.BetaManagedAgentsTextBlock
    | EventsAPI.BetaManagedAgentsImageBlock
    | EventsAPI.BetaManagedAgentsDocumentBlock
    | EventsAPI.BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error: boolean;

  /**
   * The id of the `agent.mcp_tool_use` event this result corresponds to.
   */
  mcp_tool_use_id: string;

  /**
   * Timestamp when this event was processed. Null while the result is queued.
   */
  processed_at: string | null;

  type: 'agent.mcp_tool_result';
}

/**
 * The result of a tool call that the service ran or ended itself, such as a memory
 * tool call, or a built-in tool call that was interrupted or denied. A call that
 * goes to the sandbox normally gets a `user.tool_result` event instead, even when
 * the sandbox does not start or stops answering. Clients cannot send either event.
 */
export interface BetaManagedAgentsBedrockAgentToolResultEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The result content returned by the tool.
   */
  content: Array<
    | EventsAPI.BetaManagedAgentsTextBlock
    | EventsAPI.BetaManagedAgentsImageBlock
    | EventsAPI.BetaManagedAgentsDocumentBlock
    | EventsAPI.BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error: boolean;

  /**
   * Timestamp when this event was processed. Null while the result is queued.
   */
  processed_at: string | null;

  /**
   * The id of the `agent.tool_use` event this result corresponds to.
   */
  tool_use_id: string;

  type: 'agent.tool_result';
}

/**
 * Document content, specified directly as base64 data or as text. Amazon Bedrock
 * does not take a document by URL or by file ID. A base64 document must be a PDF,
 * with `media_type` set to `application/pdf`.
 */
export interface BetaManagedAgentsBedrockDocumentBlock {
  /**
   * The source of the document data.
   */
  source: BetaManagedAgentsBedrockDocumentSource;

  type: 'document';

  /**
   * Additional context about the document for the model.
   */
  context?: string | null;

  /**
   * The title of the document.
   */
  title?: string | null;
}

/**
 * Union type for document source variants on Amazon Bedrock.
 */
export type BetaManagedAgentsBedrockDocumentSource =
  | EventsAPI.BetaManagedAgentsBase64DocumentSource
  | EventsAPI.BetaManagedAgentsPlainTextDocumentSource;

/**
 * Union type for event parameters that can be sent to a session on Amazon Bedrock.
 */
export type BetaManagedAgentsBedrockEventParams =
  | BetaManagedAgentsBedrockUserMessageEventParams
  | EventsAPI.BetaManagedAgentsUserInterruptEventParams
  | EventsAPI.BetaManagedAgentsUserToolConfirmationEventParams
  | EventsAPI.BetaManagedAgentsUserCustomToolResultEventParams
  | EventsAPI.BetaManagedAgentsSystemMessageEventParams
  | BetaManagedAgentsBedrockUserMCPElicitationResponseEventParams;

/**
 * Image content, specified directly as base64 data. Amazon Bedrock does not take
 * an image by URL or by file ID.
 */
export interface BetaManagedAgentsBedrockImageBlock {
  /**
   * The source of the image data.
   */
  source: EventsAPI.BetaManagedAgentsBase64ImageSource;

  type: 'image';
}

/**
 * Union type for events that can be sent to a session on Amazon Bedrock, as the
 * server returns them.
 */
export type BetaManagedAgentsBedrockInputEvent =
  | BetaManagedAgentsBedrockUserMessageEvent
  | BetaManagedAgentsBedrockUserInterruptEvent
  | BetaManagedAgentsBedrockUserToolConfirmationEvent
  | BetaManagedAgentsBedrockUserCustomToolResultEvent
  | BedrockSessionsAPI.BetaManagedAgentsBedrockSystemMessageEvent
  | BetaManagedAgentsBedrockUserMCPElicitationResponseEvent;

/**
 * Send this in any of three cases: your application has completed the consent (see
 * the parameters of `user.mcp_elicitation_response`), the person has already given
 * the same consent at a different link, or the person needs a new link. The
 * service then makes the tool call again with the same input, and writes no second
 * `agent.mcp_tool_use` event. If the tool is by then removed or disabled, or the
 * `mcp_servers` entry of that name has changed, the service does not make the
 * call, and the tool call ends with an error result. If the first call already
 * changed something, that change can happen twice. `accept` does not show that the
 * consent succeeded: only the MCP server knows that, and it can ask again with a
 * new `agent.mcp_elicitation`.
 */
export interface BetaManagedAgentsBedrockMCPElicitationAccept {
  type: 'accept';
}

/**
 * The person left without choosing. The tool call ends with an error result.
 */
export interface BetaManagedAgentsBedrockMCPElicitationCancel {
  type: 'cancel';
}

/**
 * The person said no. The tool call ends with an error result.
 */
export interface BetaManagedAgentsBedrockMCPElicitationDecline {
  type: 'decline';
}

/**
 * An answer to an MCP server's request.
 */
export type BetaManagedAgentsBedrockMCPElicitationResponse =
  | BetaManagedAgentsBedrockMCPElicitationAccept
  | BetaManagedAgentsBedrockMCPElicitationDecline
  | BetaManagedAgentsBedrockMCPElicitationCancel;

/**
 * A link that the MCP server asks the person to open. The MCP server writes both
 * the link and the message, and the service checks the form of the link and its
 * host, not the page that it leads to. Every AWS account shares that host, so the
 * host does not show who made the link or where it leads. Treat the link and the
 * message as untrusted content from the MCP server. Show the person the whole link
 * and which MCP server asks (`mcp_server_name` on the `agent.mcp_elicitation`
 * event). Do not fetch or open the link until the person chooses to. Open it in a
 * browser view that neither your application nor a model can read.
 */
export interface BetaManagedAgentsBedrockMCPElicitationURLRequest {
  /**
   * Plain text from the MCP server, at most 10,000 characters. Empty when the MCP
   * server gave none. The service takes the link out of this text: a word that holds
   * the link's host reads `[link removed]`, and the whole text reads
   * `[link removed]` when another word holds a part of the link that can be secret.
   * Show it as plain text. Do not turn any address in it into a clickable link.
   */
  message: string;

  type: 'url';

  /**
   * The link, an `https` address of at most 8,192 bytes on the host
   * `bedrock-agentcore.{region}.amazonaws.com`, where `{region}` is the AWS Region
   * in the gateway's `gateway_arn`, with no port, user name or password. Only the
   * person who created the session can read it. Every other caller gets null: to get
   * the link, your application must read this event while signed in as that person.
   */
  url: string | null;
}

/**
 * An error event indicating a problem occurred during session execution.
 */
export interface BetaManagedAgentsBedrockSessionErrorEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  error:
    | EventsAPI.BetaManagedAgentsUnknownErrorObject
    | EventsAPI.BetaManagedAgentsModelOverloadedErrorObject
    | EventsAPI.BetaManagedAgentsModelRateLimitedErrorObject
    | EventsAPI.BetaManagedAgentsModelRequestFailedErrorObject
    | EventsAPI.BetaManagedAgentsMCPConnectionFailedErrorObject
    | EventsAPI.BetaManagedAgentsMCPAuthenticationFailedErrorObject
    | EventsAPI.BetaManagedAgentsToolUseLimitReachedErrorObject
    | EventsAPI.BetaManagedAgentsCompactionLimitReachedErrorObject
    | BetaManagedAgentsS3AccessDeniedErrorObject
    | BetaManagedAgentsS3NotFoundErrorObject
    | BetaManagedAgentsS3MountErrorObject
    | BetaManagedAgentsS3CopyErrorObject
    | BetaManagedAgentsMountPathConflictErrorObject
    | BetaManagedAgentsWorkingDirectoryErrorObject;

  /**
   * Timestamp when the error occurred.
   */
  processed_at: string;

  type: 'session.error';
}

/**
 * Union type for all event types in a session on Amazon Bedrock.
 */
export type BetaManagedAgentsBedrockSessionEvent =
  | BetaManagedAgentsBedrockUserMessageEvent
  | BetaManagedAgentsBedrockUserInterruptEvent
  | BetaManagedAgentsBedrockUserToolConfirmationEvent
  | BetaManagedAgentsBedrockUserCustomToolResultEvent
  | BetaManagedAgentsBedrockUserDefineOutcomeEvent
  | SessionsAPI.BetaManagedAgentsUserToolResultEvent
  | BedrockSessionsAPI.BetaManagedAgentsBedrockSystemMessageEvent
  | EventsAPI.BetaManagedAgentsAgentCustomToolUseEvent
  | EventsAPI.BetaManagedAgentsAgentMessageEvent
  | EventsAPI.BetaManagedAgentsAgentThinkingEvent
  | EventsAPI.BetaManagedAgentsAgentMCPToolUseEvent
  | BetaManagedAgentsBedrockAgentMCPToolResultEvent
  | EventsAPI.BetaManagedAgentsAgentToolUseEvent
  | BetaManagedAgentsBedrockAgentToolResultEvent
  | EventsAPI.BetaManagedAgentsAgentThreadMessageReceivedEvent
  | EventsAPI.BetaManagedAgentsAgentThreadMessageSentEvent
  | EventsAPI.BetaManagedAgentsAgentThreadContextCompactedEvent
  | BetaManagedAgentsBedrockSessionErrorEvent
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
  | BetaManagedAgentsBedrockAgentMCPElicitationEvent
  | BetaManagedAgentsBedrockUserMCPElicitationResponseEvent
  | EventsAPI.BetaManagedAgentsSpanModelRequestStartEvent
  | EventsAPI.BetaManagedAgentsSpanModelRequestEndEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationStartEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationEndEvent;

/**
 * The `type` of a session event on Amazon Bedrock.
 */
export type BetaManagedAgentsBedrockSessionEventType =
  | 'user.message'
  | 'user.interrupt'
  | 'user.tool_confirmation'
  | 'user.custom_tool_result'
  | 'user.define_outcome'
  | 'user.tool_result'
  | 'system.message'
  | 'agent.custom_tool_use'
  | 'agent.message'
  | 'agent.thinking'
  | 'agent.mcp_tool_use'
  | 'agent.mcp_tool_result'
  | 'agent.tool_use'
  | 'agent.tool_result'
  | 'agent.thread_message_received'
  | 'agent.thread_message_sent'
  | 'agent.thread_context_compacted'
  | 'session.error'
  | 'session.status_rescheduled'
  | 'session.status_running'
  | 'session.status_idle'
  | 'session.status_terminated'
  | 'session.thread_created'
  | 'session.thread_status_running'
  | 'session.thread_status_idle'
  | 'session.thread_status_terminated'
  | 'session.thread_status_rescheduled'
  | 'session.updated'
  | 'session.usage'
  | 'agent.mcp_elicitation'
  | 'user.mcp_elicitation_response'
  | 'span.model_request_start'
  | 'span.model_request_end'
  | 'span.outcome_evaluation_start'
  | 'span.outcome_evaluation_ongoing'
  | 'span.outcome_evaluation_end';

/**
 * Content block in a user message. Can be `text`, `image`, or `document`.
 */
export type BetaManagedAgentsBedrockUserContentBlock =
  | EventsAPI.BetaManagedAgentsTextBlock
  | BetaManagedAgentsBedrockImageBlock
  | BetaManagedAgentsBedrockDocumentBlock;

/**
 * Event sent by the client providing the result of a custom tool execution.
 */
export interface BetaManagedAgentsBedrockUserCustomToolResultEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The id of the `agent.custom_tool_use` event this result corresponds to. A
   * `session.status_idle` event's `stop_reason.event_ids` field can also list the
   * id, but that event can come much later, or never.
   */
  custom_tool_use_id: string;

  /**
   * The caller that sent this event. Null when no sender was recorded.
   */
  sent_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  type: 'user.custom_tool_result';

  /**
   * The result content returned by the tool.
   */
  content?: Array<
    | EventsAPI.BetaManagedAgentsTextBlock
    | EventsAPI.BetaManagedAgentsImageBlock
    | EventsAPI.BetaManagedAgentsDocumentBlock
    | EventsAPI.BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error?: boolean;

  /**
   * Timestamp when this result was processed. Omitted while the event is queued.
   */
  processed_at?: string;

  /**
   * Set by the server to the subagent thread this result was routed to. Omitted when
   * it was routed to the primary thread.
   */
  session_thread_id?: string;
}

/**
 * A stored `user.define_outcome` event. It holds the server-generated `outcome_id`
 * that the `span.outcome_evaluation_*` events reference. Amazon Bedrock does not
 * support outcomes: a request that sends this event fails with a 400 error. When
 * the error has details, `error.details.error_code` is
 * `feature_unsupported_on_platform`.
 */
export interface BetaManagedAgentsBedrockUserDefineOutcomeEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * What the agent should produce. Copied from the input event.
   */
  description: string;

  /**
   * Evaluate-then-revise cycles before giving up. Null when the input event set
   * none.
   */
  max_iterations: number | null;

  /**
   * Server-generated `outc_` ID for this outcome. Referenced by
   * `span.outcome_evaluation_*` events and the session's `outcome_evaluations` list.
   */
  outcome_id: string;

  /**
   * The arrival time while the outcome waits, then the time the server processed the
   * event.
   */
  processed_at: string;

  /**
   * How to grade the outcome.
   */
  rubric: EventsAPI.BetaManagedAgentsFileRubric | EventsAPI.BetaManagedAgentsTextRubric;

  /**
   * The caller that sent this event. Null when no sender was recorded.
   */
  sent_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  type: 'user.define_outcome';
}

/**
 * An interrupt event that pauses agent execution and returns control to the user.
 */
export interface BetaManagedAgentsBedrockUserInterruptEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The caller that sent this event. Null when no sender was recorded.
   */
  sent_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  type: 'user.interrupt';

  /**
   * Timestamp when the interrupt was processed. Omitted while the event is queued.
   */
  processed_at?: string;

  /**
   * If absent, interrupts every non-archived thread in a multiagent session (or the
   * primary alone in a single-agent session). If present, interrupts only the named
   * thread.
   */
  session_thread_id?: string;
}

/**
 * An answer to an `agent.mcp_elicitation`, as the service returns it. The event
 * list holds only the answer that the service applied. The response to your
 * send-events request holds this event for every answer, even for an answer that
 * the service did not apply.
 */
export interface BetaManagedAgentsBedrockUserMCPElicitationResponseEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The id of the `agent.mcp_elicitation` event that this answers.
   */
  mcp_elicitation_id: string;

  /**
   * Timestamp when the service applied the answer. Null until then, so it is always
   * null in the response to your send-events request.
   */
  processed_at: string | null;

  /**
   * The answer. More types can be added: if you read a type that you do not
   * recognize, treat the elicitation as answered.
   */
  response: BetaManagedAgentsBedrockMCPElicitationResponse;

  /**
   * The caller that sent this event. Null when no sender was recorded.
   */
  sent_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  /**
   * The id of the child thread that waited. Null if the primary thread made the
   * call. It can also be null in the response to your send-events request, for an
   * answer that the service did not apply. This event is in the primary thread's
   * stream.
   */
  session_thread_id: string | null;

  type: 'user.mcp_elicitation_response';
}

/**
 * Parameters for answering an `agent.mcp_elicitation` event. Your application must
 * send it while signed in as the person who created the session. Signing in at the
 * link does not complete a consent: after it, the browser returns to your
 * application, and your application reports that return on a route that AWS
 * defines, with the credentials of whoever is signed in to your application in
 * that browser.
 *
 * Send `accept` after that step, or in the other cases that `accept` lists. Amazon
 * Bedrock can also send `accept` after that step, as the person. A second answer
 * has no effect, so your application can always send its own. Send `decline` if
 * the person says no, and `cancel` if the person leaves without choosing. An
 * answer, an interrupt, an archive or a delete does not disable the link or take
 * back a consent.
 *
 * The service applies only the first answer. A 200 response does not show that the
 * service applied your answer. On a session that accepts events, a repeated answer
 * gets a 200 response, and so does an answer after the call has ended. To find the
 * applied answer, look in the session's event list, not a child thread's, for an
 * event with this `mcp_elicitation_id`. If there is none, the elicitation still
 * waits only if its id is in `stop_reason.event_ids` of the latest status event of
 * a thread that is not `terminated`.
 *
 * A send-events request that holds this event can also hold other
 * `user.mcp_elicitation_response` events and `user.interrupt` events, and fails
 * with a 400 error if it holds any other type. Events apply in the order sent, so
 * an `accept` followed by a `user.interrupt` that reaches the thread makes no tool
 * call. If the service does not support MCP elicitation, a request that holds this
 * event fails with a 400 error.
 */
export interface BetaManagedAgentsBedrockUserMCPElicitationResponseEventParams {
  /**
   * The id of the `agent.mcp_elicitation` event to answer. 1-128 characters,
   * starting with `sevt_`. An id that matches no such event in the session fails
   * with a 400 error. When the error has details, `error.details.error_code` is
   * `mcp_elicitation_not_found`.
   */
  mcp_elicitation_id: string;

  /**
   * The answer, as an object with `type` set to `accept`, `decline` or `cancel`, for
   * example `{"type": "accept"}`.
   */
  response: BetaManagedAgentsBedrockMCPElicitationResponse;

  type: 'user.mcp_elicitation_response';
}

/**
 * A user message event in the session conversation.
 */
export interface BetaManagedAgentsBedrockUserMessageEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Array of content blocks comprising the user message.
   */
  content: Array<
    | EventsAPI.BetaManagedAgentsTextBlock
    | EventsAPI.BetaManagedAgentsImageBlock
    | EventsAPI.BetaManagedAgentsDocumentBlock
    | EventsAPI.BetaManagedAgentsRedactedBlock
  >;

  /**
   * The caller that sent this event. Null when no sender was recorded.
   */
  sent_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  type: 'user.message';

  /**
   * Timestamp when the agent finished processing this message. Omitted while the
   * event is queued.
   */
  processed_at?: string;
}

/**
 * Parameters for sending a user message to the session.
 */
export interface BetaManagedAgentsBedrockUserMessageEventParams {
  /**
   * Array of content blocks for the user message.
   */
  content: Array<BetaManagedAgentsBedrockUserContentBlock>;

  type: 'user.message';
}

/**
 * A tool confirmation event that approves or denies a pending tool execution.
 */
export interface BetaManagedAgentsBedrockUserToolConfirmationEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The confirmation result: 'allow' or 'deny'.
   */
  result: 'allow' | 'deny';

  /**
   * The caller that sent this event. Null when no sender was recorded.
   */
  sent_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  /**
   * The id of the `agent.tool_use`, `agent.mcp_tool_use` or `agent.custom_tool_use`
   * event this confirmation answers. That event has `evaluated_permission` `ask`. A
   * `session.status_idle` event's `stop_reason.event_ids` field can also list the
   * id, but that event can come much later, or never.
   */
  tool_use_id: string;

  type: 'user.tool_confirmation';

  /**
   * Message providing context for a 'deny' decision.
   */
  deny_message?: string;

  /**
   * Timestamp when the confirmation was processed. Omitted while the event is
   * queued.
   */
  processed_at?: string;

  /**
   * Set by the server to the subagent thread this confirmation was routed to.
   * Omitted when it was routed to the primary thread.
   */
  session_thread_id?: string;
}

/**
 * The `mount_path` of an `s3_mount` or `s3_object` is at, above, or under a mount
 * the sandbox already holds. An `s3_object` under storage kept for this session
 * alone, such as AgentCore session storage, is not a conflict. A retry cannot
 * clear the conflict: create a new session with another path, or change the
 * sandbox.
 */
export interface BetaManagedAgentsMountPathConflictErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * The `mount_path` of the entry that failed. Null when it could not be identified.
   */
  path: string | null;

  /**
   * What the client should do next. Always `exhausted`. Create a new session with
   * another path, or change the sandbox. This error can end a running turn with the
   * stop reason `retries_exhausted`. If the session is already idle, it keeps its
   * stop reason, and no `session.status_idle` event follows.
   */
  retry_status:
    | EventsAPI.BetaManagedAgentsRetryStatusRetrying
    | EventsAPI.BetaManagedAgentsRetryStatusExhausted
    | EventsAPI.BetaManagedAgentsRetryStatusTerminal;

  type: 'mount_path_conflict_error';
}

/**
 * S3 refused the sandbox's execution role, or the bucket does not belong to the
 * account that created the session. No tool runs in the sandbox until it starts
 * successfully.
 */
export interface BetaManagedAgentsS3AccessDeniedErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * The `mount_path` of the entry that failed. Null when it could not be identified.
   */
  path: string | null;

  /**
   * What the client should do next. Always `exhausted`. Fix the cause before trying
   * again. This error can end a running turn with the stop reason
   * `retries_exhausted`. To retry, send a new message, which tries the mounts and
   * copies again. Messages the session already accepted are kept, so do not send
   * them again. If the session is already idle, it keeps its stop reason, and no
   * `session.status_idle` event follows.
   */
  retry_status:
    | EventsAPI.BetaManagedAgentsRetryStatusRetrying
    | EventsAPI.BetaManagedAgentsRetryStatusExhausted
    | EventsAPI.BetaManagedAgentsRetryStatusTerminal;

  type: 's3_access_denied_error';
}

/**
 * A copy failed, and no more specific error type describes the cause. An object
 * over the `s3_object` size limits is one such cause. No tool runs in the sandbox
 * until it starts successfully.
 */
export interface BetaManagedAgentsS3CopyErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * The `mount_path` of the entry that failed. Null when it could not be identified.
   */
  path: string | null;

  /**
   * What the client should do next. Always `exhausted`. Fix the cause before trying
   * again. This error can end a running turn with the stop reason
   * `retries_exhausted`. To retry, send a new message, which tries the mounts and
   * copies again. Messages the session already accepted are kept, so do not send
   * them again. If the session is already idle, it keeps its stop reason, and no
   * `session.status_idle` event follows.
   */
  retry_status:
    | EventsAPI.BetaManagedAgentsRetryStatusRetrying
    | EventsAPI.BetaManagedAgentsRetryStatusExhausted
    | EventsAPI.BetaManagedAgentsRetryStatusTerminal;

  type: 's3_copy_error';
}

/**
 * A mount failed, and no more specific error type describes the cause. It can also
 * be sent, with a null `path`, when the sandbox is not ready in time. No tool runs
 * in the sandbox until it starts successfully.
 */
export interface BetaManagedAgentsS3MountErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * The `mount_path` of the entry that failed. Null when it could not be identified.
   */
  path: string | null;

  /**
   * What the client should do next. Always `exhausted`. Fix the cause, if there is
   * one, before trying again. This error can end a running turn with the stop reason
   * `retries_exhausted`. To retry, send a new message, which tries the mounts and
   * copies again. Messages the session already accepted are kept, so do not send
   * them again. If the session is already idle, it keeps its stop reason, and no
   * `session.status_idle` event follows. If the sandbox stopped while a tool call
   * was running and the retry fails too, create a new session.
   */
  retry_status:
    | EventsAPI.BetaManagedAgentsRetryStatusRetrying
    | EventsAPI.BetaManagedAgentsRetryStatusExhausted
    | EventsAPI.BetaManagedAgentsRetryStatusTerminal;

  type: 's3_mount_error';
}

/**
 * The bucket of a mount, or the object of a copy, does not exist. No tool runs in
 * the sandbox until it starts successfully.
 */
export interface BetaManagedAgentsS3NotFoundErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * The `mount_path` of the entry that failed. Null when it could not be identified.
   */
  path: string | null;

  /**
   * What the client should do next. Always `exhausted`. Fix the cause before trying
   * again. This error can end a running turn with the stop reason
   * `retries_exhausted`. To retry, send a new message, which tries the mounts and
   * copies again. Messages the session already accepted are kept, so do not send
   * them again. If the session is already idle, it keeps its stop reason, and no
   * `session.status_idle` event follows.
   */
  retry_status:
    | EventsAPI.BetaManagedAgentsRetryStatusRetrying
    | EventsAPI.BetaManagedAgentsRetryStatusExhausted
    | EventsAPI.BetaManagedAgentsRetryStatusTerminal;

  type: 's3_not_found_error';
}

/**
 * Events that were successfully sent to the session.
 */
export interface BetaManagedAgentsSendBedrockSessionEvents {
  /**
   * Sent events
   */
  data: Array<BetaManagedAgentsBedrockInputEvent>;
}

/**
 * Server-sent event in the session stream.
 */
export type BetaManagedAgentsStreamBedrockSessionEvents =
  | BetaManagedAgentsBedrockUserMessageEvent
  | BetaManagedAgentsBedrockUserInterruptEvent
  | BetaManagedAgentsBedrockUserToolConfirmationEvent
  | BetaManagedAgentsBedrockUserCustomToolResultEvent
  | BetaManagedAgentsBedrockUserDefineOutcomeEvent
  | SessionsAPI.BetaManagedAgentsUserToolResultEvent
  | BedrockSessionsAPI.BetaManagedAgentsBedrockSystemMessageEvent
  | EventsAPI.BetaManagedAgentsAgentCustomToolUseEvent
  | EventsAPI.BetaManagedAgentsAgentMessageEvent
  | EventsAPI.BetaManagedAgentsAgentThinkingEvent
  | EventsAPI.BetaManagedAgentsAgentMCPToolUseEvent
  | BetaManagedAgentsBedrockAgentMCPToolResultEvent
  | EventsAPI.BetaManagedAgentsAgentToolUseEvent
  | BetaManagedAgentsBedrockAgentToolResultEvent
  | EventsAPI.BetaManagedAgentsAgentThreadMessageReceivedEvent
  | EventsAPI.BetaManagedAgentsAgentThreadMessageSentEvent
  | EventsAPI.BetaManagedAgentsAgentThreadContextCompactedEvent
  | BetaManagedAgentsBedrockSessionErrorEvent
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
  | BetaManagedAgentsBedrockAgentMCPElicitationEvent
  | BetaManagedAgentsBedrockUserMCPElicitationResponseEvent
  | EventsAPI.BetaManagedAgentsSpanModelRequestStartEvent
  | EventsAPI.BetaManagedAgentsSpanModelRequestEndEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationStartEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent
  | EventsAPI.BetaManagedAgentsSpanOutcomeEvaluationEndEvent
  | SessionsAPI.BetaManagedAgentsStartEvent
  | SessionsAPI.BetaManagedAgentsDeltaEvent;

/**
 * `working_directory` does not exist, and the user the session's tools run as may
 * not create it. A retry cannot clear it: create a new session with another path,
 * or change the sandbox.
 */
export interface BetaManagedAgentsWorkingDirectoryErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * The session's `working_directory`. Null when it could not be identified.
   */
  path: string | null;

  /**
   * What the client should do next. Always `exhausted`. Create a new session with
   * another path, or change the sandbox. This error can end a running turn with the
   * stop reason `retries_exhausted`. If the session is already idle, it keeps its
   * stop reason, and no `session.status_idle` event follows.
   */
  retry_status:
    | EventsAPI.BetaManagedAgentsRetryStatusRetrying
    | EventsAPI.BetaManagedAgentsRetryStatusExhausted
    | EventsAPI.BetaManagedAgentsRetryStatusTerminal;

  type: 'working_directory_error';
}

export interface BedrockEventListParams extends PageCursorParams {
  /**
   * Query param: Return events created after this time (exclusive). Compared against
   * the event's `processed_at` value.
   */
  'created_at[gt]'?: string;

  /**
   * Query param: Return events created at or after this time (inclusive). Compared
   * against the event's `processed_at` value.
   */
  'created_at[gte]'?: string;

  /**
   * Query param: Return events created before this time (exclusive). Compared
   * against the event's `processed_at` value.
   */
  'created_at[lt]'?: string;

  /**
   * Query param: Return events created at or before this time (inclusive). Compared
   * against the event's `processed_at` value.
   */
  'created_at[lte]'?: string;

  /**
   * Query param: Sort direction for results, ordered by the event's `processed_at`.
   * Defaults to `asc` (chronological).
   */
  order?: 'asc' | 'desc';

  /**
   * Query param: Filter by event type. Values match the `type` field on returned
   * events (for example, `user.message` or `agent.tool_use`). Omit to return all
   * event types. If the service does not support MCP elicitation, a request that
   * names `agent.mcp_elicitation` or `user.mcp_elicitation_response` fails with a
   * 400 error. Send the request again without those types.
   */
  types?: Array<BetaManagedAgentsBedrockSessionEventType>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockEventSendParams {
  /**
   * Body param: Events to send to the `session`, applied in order. Maximum 1000
   * events.
   */
  events: Array<BetaManagedAgentsBedrockEventParams>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockEventStreamParams {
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
  event_deltas?: Array<BedrockSessionsAPI.BetaManagedAgentsBedrockDeltaType>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace BedrockEvents {
  export {
    type BetaManagedAgentsBedrockAgentMCPElicitationEvent as BetaManagedAgentsBedrockAgentMCPElicitationEvent,
    type BetaManagedAgentsBedrockAgentMCPToolResultEvent as BetaManagedAgentsBedrockAgentMCPToolResultEvent,
    type BetaManagedAgentsBedrockAgentToolResultEvent as BetaManagedAgentsBedrockAgentToolResultEvent,
    type BetaManagedAgentsBedrockDocumentBlock as BetaManagedAgentsBedrockDocumentBlock,
    type BetaManagedAgentsBedrockDocumentSource as BetaManagedAgentsBedrockDocumentSource,
    type BetaManagedAgentsBedrockEventParams as BetaManagedAgentsBedrockEventParams,
    type BetaManagedAgentsBedrockImageBlock as BetaManagedAgentsBedrockImageBlock,
    type BetaManagedAgentsBedrockInputEvent as BetaManagedAgentsBedrockInputEvent,
    type BetaManagedAgentsBedrockMCPElicitationAccept as BetaManagedAgentsBedrockMCPElicitationAccept,
    type BetaManagedAgentsBedrockMCPElicitationCancel as BetaManagedAgentsBedrockMCPElicitationCancel,
    type BetaManagedAgentsBedrockMCPElicitationDecline as BetaManagedAgentsBedrockMCPElicitationDecline,
    type BetaManagedAgentsBedrockMCPElicitationResponse as BetaManagedAgentsBedrockMCPElicitationResponse,
    type BetaManagedAgentsBedrockMCPElicitationURLRequest as BetaManagedAgentsBedrockMCPElicitationURLRequest,
    type BetaManagedAgentsBedrockSessionErrorEvent as BetaManagedAgentsBedrockSessionErrorEvent,
    type BetaManagedAgentsBedrockSessionEvent as BetaManagedAgentsBedrockSessionEvent,
    type BetaManagedAgentsBedrockSessionEventType as BetaManagedAgentsBedrockSessionEventType,
    type BetaManagedAgentsBedrockUserContentBlock as BetaManagedAgentsBedrockUserContentBlock,
    type BetaManagedAgentsBedrockUserCustomToolResultEvent as BetaManagedAgentsBedrockUserCustomToolResultEvent,
    type BetaManagedAgentsBedrockUserDefineOutcomeEvent as BetaManagedAgentsBedrockUserDefineOutcomeEvent,
    type BetaManagedAgentsBedrockUserInterruptEvent as BetaManagedAgentsBedrockUserInterruptEvent,
    type BetaManagedAgentsBedrockUserMCPElicitationResponseEvent as BetaManagedAgentsBedrockUserMCPElicitationResponseEvent,
    type BetaManagedAgentsBedrockUserMCPElicitationResponseEventParams as BetaManagedAgentsBedrockUserMCPElicitationResponseEventParams,
    type BetaManagedAgentsBedrockUserMessageEvent as BetaManagedAgentsBedrockUserMessageEvent,
    type BetaManagedAgentsBedrockUserMessageEventParams as BetaManagedAgentsBedrockUserMessageEventParams,
    type BetaManagedAgentsBedrockUserToolConfirmationEvent as BetaManagedAgentsBedrockUserToolConfirmationEvent,
    type BetaManagedAgentsMountPathConflictErrorObject as BetaManagedAgentsMountPathConflictErrorObject,
    type BetaManagedAgentsS3AccessDeniedErrorObject as BetaManagedAgentsS3AccessDeniedErrorObject,
    type BetaManagedAgentsS3CopyErrorObject as BetaManagedAgentsS3CopyErrorObject,
    type BetaManagedAgentsS3MountErrorObject as BetaManagedAgentsS3MountErrorObject,
    type BetaManagedAgentsS3NotFoundErrorObject as BetaManagedAgentsS3NotFoundErrorObject,
    type BetaManagedAgentsSendBedrockSessionEvents as BetaManagedAgentsSendBedrockSessionEvents,
    type BetaManagedAgentsStreamBedrockSessionEvents as BetaManagedAgentsStreamBedrockSessionEvents,
    type BetaManagedAgentsWorkingDirectoryErrorObject as BetaManagedAgentsWorkingDirectoryErrorObject,
    type BetaManagedAgentsBedrockSessionEventsPageCursor as BetaManagedAgentsBedrockSessionEventsPageCursor,
    type BedrockEventListParams as BedrockEventListParams,
    type BedrockEventSendParams as BedrockEventSendParams,
    type BedrockEventStreamParams as BedrockEventStreamParams,
  };
}

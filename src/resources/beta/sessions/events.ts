import type { Anthropic } from '../../../client';
import { APIResource } from '../../../core/resource';
import * as BetaAPI from '../beta';
import * as SessionsAPI from './sessions';
import { APIPromise } from '../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../core/pagination';
import { Stream } from '../../../core/streaming';
import { buildHeaders } from '../../../internal/headers';
import { RequestOptions } from '../../../internal/request-options';
import { startAPICallSpan } from '../../../internal/tracing';
import { path } from '../../../internal/utils/path';
import {
  SessionToolRunner,
  type SessionToolRunnerOptions as RunnerSessionToolRunnerOptions,
} from '../../../lib/tools/SessionToolRunner';

export class Events extends APIResource {
  /**
   * List Events
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaManagedAgentsSessionEvent of client.beta.sessions.events.list(
   *   'sesn_011CZkZAtmR3yMPDzynEDxu7',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    sessionID: string,
    params: EventListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaManagedAgentsSessionEventsPageCursor, BetaManagedAgentsSessionEvent> {
    const { betas, workspace_id, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/sessions/${sessionID}/events`,
      PageCursor<BetaManagedAgentsSessionEvent>,
      {
        query,
        ...options,
        headers: buildHeaders([
          {
            'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString(),
            ...(workspace_id != null ? { 'anthropic-workspace-id': workspace_id } : undefined),
          },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __sensitiveProperties: [
          ['data', 'agent', 'mcp_servers', 'url'],
          ['data', 'agent', 'multiagent', 'agents', 'mcp_servers', 'url'],
          ['data', 'agent', 'multiagent', 'subagents', 'predefined_agents', 'mcp_servers', 'url'],
          ['data', 'agent', 'multiagent', 'workflows', 'predefined_agents', 'mcp_servers', 'url'],
        ],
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
   * Send Events
   *
   * @example
   * ```ts
   * const betaManagedAgentsSendSessionEvents =
   *   await client.beta.sessions.events.send(
   *     'sesn_011CZkZAtmR3yMPDzynEDxu7',
   *     {
   *       events: [
   *         {
   *           content: [
   *             {
   *               text: 'Where is my order #1234?',
   *               type: 'text',
   *             },
   *           ],
   *           type: 'user.message',
   *         },
   *       ],
   *     },
   *   );
   * ```
   */
  send(
    sessionID: string,
    params: EventSendParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsSendSessionEvents> {
    const { betas, workspace_id, ...body } = params;
    return this._client.post(path`/v1/sessions/${sessionID}/events`, {
      body,
      ...options,
      headers: buildHeaders([
        {
          'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString(),
          ...(workspace_id != null ? { 'anthropic-workspace-id': workspace_id } : undefined),
        },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.sessions.events.send', options, {
        route: '/v1/sessions/{session_id}/events',
        attributes: { 'anthropic.session.id': sessionID },
      }),
    });
  }

  /**
   * Stream Events
   *
   * @example
   * ```ts
   * const stream = await client.beta.sessions.events.stream(
   *   'sesn_011CZkZAtmR3yMPDzynEDxu7',
   * );
   * for await (const betaManagedAgentsStreamSessionEvents of stream) {
   *   // ...
   * }
   * ```
   */
  stream(
    sessionID: string,
    params: EventStreamParams | undefined = {},
    options?: RequestOptions,
  ): APIPromise<Stream<BetaManagedAgentsStreamSessionEvents>> {
    const { betas, workspace_id, ...query } = params ?? {};
    return this._client.get(path`/v1/sessions/${sessionID}/events/stream`, {
      query,
      ...options,
      headers: buildHeaders([
        {
          'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString(),
          ...(workspace_id != null ? { 'anthropic-workspace-id': workspace_id } : undefined),
        },
        options?.headers,
      ]),
      stream: true,
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.sessions.events.stream', options, {
        route: '/v1/sessions/{session_id}/events/stream',
        queryParams: ['event_deltas'],
        attributes: { 'anthropic.session.id': sessionID },
      }),
    }) as APIPromise<Stream<BetaManagedAgentsStreamSessionEvents>>;
  }

  /**
   * Attach to a session and dispatch each `agent.tool_use` and
   * `agent.custom_tool_use` call it is waiting on to a local tool registry, sending
   * the matching result back (`user.tool_result` / `user.custom_tool_result`). The
   * sessions-side counterpart to `client.beta.messages.toolRunner`: yields one
   * entry per tool call so callers can observe each dispatch (and
   * `break` to abort cleanly).
   *
   * @example
   * ```ts
   * import { betaAgentToolset20260401 } from '@anthropic-ai/sdk/tools/agent-toolset/node';
   *
   * for await (const call of client.beta.sessions.events.toolRunner(work.data.id, {
   *   tools: [...betaAgentToolset20260401({ workdir }), myTool],
   * })) {
   *   console.log(`${call.name} -> ${call.isError ? 'error' : 'ok'}`);
   * }
   * ```
   */
  toolRunner(sessionID: string, opts: Omit<RunnerSessionToolRunnerOptions, 'client'>): SessionToolRunner {
    return new SessionToolRunner(sessionID, { ...opts, client: this._client as Anthropic });
  }
}

export type BetaManagedAgentsSessionEventsPageCursor = PageCursor<BetaManagedAgentsSessionEvent>;

/**
 * The server's per-invocation judgement under the auto permission policy. Its type
 * always equals the event's top-level evaluated_permission. Open union: clients
 * must tolerate unknown variants.
 */
export type BetaManagedAgentsAgentAutoEvaluatedPermission =
  | BetaManagedAgentsAgentAutoEvaluatedPermissionAllow
  | BetaManagedAgentsAgentAutoEvaluatedPermissionAsk
  | BetaManagedAgentsAgentAutoEvaluatedPermissionDeny;

/**
 * The server judged the invocation safe to execute without client approval.
 */
export interface BetaManagedAgentsAgentAutoEvaluatedPermissionAllow {
  type: 'allow';
}

/**
 * The server reached no judgement; the invocation is held for client approval.
 */
export interface BetaManagedAgentsAgentAutoEvaluatedPermissionAsk {
  /**
   * The judgement's grounds in registry-bound terms, for client branching and audit
   * rather than end-user display. Open registry; currently "indeterminate" (no
   * judgement was reached). Clients must tolerate values outside this set.
   */
  reason_code: string;

  type: 'ask';
}

/**
 * The server judged the invocation high-risk, or reached no judgement and did not
 * hold it for client approval (for example, because the organization is out of
 * credits or has reached a spend limit): it is not executed, and an error tool
 * result is appended in its place.
 */
export interface BetaManagedAgentsAgentAutoEvaluatedPermissionDeny {
  /**
   * The judgement's grounds in registry-bound terms. Open registry; currently
   * "high_risk" (judged high-risk; the call does not run) and "indeterminate" (no
   * judgement was reached; the call does not run). Clients must tolerate values
   * outside this set.
   */
  reason_code: string;

  type: 'deny';
}

/**
 * Event emitted when the agent calls a custom tool. When `evaluated_permission` is
 * present, act on it as soon as this event arrives, without waiting for
 * `session.status_idle`: on `allow`, run the tool and send
 * `user.custom_tool_result`; on `ask`, send `user.tool_confirmation`; on `deny`,
 * do not run the tool. The session stays `running` while it has other work to do,
 * so an idle event for this call can come much later, or never. When
 * `evaluated_permission` is absent, no decision is shown and the server may have
 * refused the call: run it only once a `session.status_idle` lists its id in
 * `stop_reason.event_ids`, even if that takes a long time or never happens. In
 * either case, the server can close a call before the client answers it, for
 * example at an interrupt: a result for this event's id that the client did not
 * send then appears on the thread that made the call. The call is then over: do
 * not start the tool, stop it if it is running, and send nothing more for this id.
 */
export interface BetaManagedAgentsAgentCustomToolUseEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Input parameters for the tool call.
   */
  input: { [key: string]: unknown };

  /**
   * Name of the custom tool being called.
   */
  name: string;

  /**
   * Timestamp when this tool use was processed.
   */
  processed_at: string;

  type: 'agent.custom_tool_use';

  /**
   * The server's permission decision for this call. allow: the call waits for the
   * client to run the tool and send `user.custom_tool_result`. ask: the call waits
   * for a `user.tool_confirmation` naming this event's id; if the client allows the
   * call, it then runs the tool and sends `user.custom_tool_result` for the same id,
   * and no new `agent.custom_tool_use` event comes for it. deny: the call is not for
   * the client to run; the server closes it with an error result itself, and any
   * result the client sends for this id has no effect. Can be absent, for example on
   * events recorded before custom tools carried a permission policy. An absent value
   * is not a decision, and the server may have refused the call: run such a call
   * only once a `session.status_idle` lists its id in `stop_reason.event_ids`. If
   * `evaluated_permission` is present, do not wait for an idle event.
   */
  evaluated_permission?: BetaManagedAgentsAgentEvaluatedPermission;

  /**
   * Which resolved permission_policy produced evaluated_permission: always_allow,
   * always_ask, or auto (with the server's per-invocation judgement). Absent when
   * evaluated_permission is absent, and when the server refused the call before any
   * policy applied (for example, the tool was removed from the session); such a
   * refusal has evaluated_permission deny.
   */
  evaluation?: BetaManagedAgentsAgentToolEvaluation;

  /**
   * When set, this event was cross-posted from a subagent's thread to surface its
   * custom tool use on the primary thread's stream. Empty on the thread's own
   * events. Informational only: the server routes the matching
   * `user.custom_tool_result` by `custom_tool_use_id`, so clients do not send it
   * back.
   */
  session_thread_id?: string | null;
}

export type BetaManagedAgentsAgentEvaluatedPermission = 'allow' | 'ask' | 'deny';

/**
 * Event emitted when the agent asks to read one file of a skill from an MCP
 * server.
 */
export interface BetaManagedAgentsAgentMCPSkillReadEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The result of the permission check for this read. If the result is `ask`, the
   * agent will wait for a `user.mcp_skill_confirmation` event.
   */
  evaluated_permission: BetaManagedAgentsAgentEvaluatedPermission;

  /**
   * The permission policy or earlier confirmation that produced
   * `evaluated_permission`. Null when the read was denied before any policy applied.
   */
  evaluation: BetaManagedAgentsAgentToolEvaluation | null;

  /**
   * Name of the MCP server providing the skill.
   */
  mcp_server_name: string;

  /**
   * Path of the file to read, relative to the directory that contains `SKILL.md`.
   * The file can be `SKILL.md` itself or a supporting file.
   */
  path: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  /**
   * The subagent's thread, when this event was cross-posted to the primary thread's
   * stream to ask for confirmation. Null on a thread's own events.
   */
  session_thread_id: string | null;

  /**
   * Skill description provided by the MCP server. This field is null if the server
   * hasn't listed the skill.
   */
  skill_description: string | null;

  /**
   * Skill name provided by the MCP server. Multiple skills can have the same name.
   * This field is null if the server hasn't listed the skill.
   */
  skill_name: string | null;

  /**
   * URI of the skill's `SKILL.md`, which identifies the skill on its server.
   */
  skill_uri: string;

  /**
   * Opaque value that changes when any file in the skill changes. The agent will
   * only receive content from this version. This field is null if the version isn't
   * known yet, such as when the MCP server hasn't listed the skill.
   */
  skill_version: string | null;

  type: 'agent.mcp_skill_read';
}

/**
 * Event representing the result of reading one file of a skill from an MCP server.
 */
export interface BetaManagedAgentsAgentMCPSkillReadResultEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * What the model received from the read, or why the read failed or was denied.
   */
  content: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsSearchResultBlock
  >;

  /**
   * True if the read failed or was denied.
   */
  is_error: boolean;

  /**
   * The id of the `agent.mcp_skill_read` event this result corresponds to.
   */
  mcp_skill_read_id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'agent.mcp_skill_read_result';
}

/**
 * Event representing the result of an MCP tool execution.
 */
export interface BetaManagedAgentsAgentMCPToolResultEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The id of the `agent.mcp_tool_use` event this result corresponds to.
   */
  mcp_tool_use_id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'agent.mcp_tool_result';

  /**
   * The result content returned by the tool.
   */
  content?: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error?: boolean | null;
}

/**
 * Event emitted when the agent invokes a tool provided by an MCP server.
 */
export interface BetaManagedAgentsAgentMCPToolUseEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Input parameters for the tool call.
   */
  input: { [key: string]: unknown };

  /**
   * Name of the MCP server providing the tool.
   */
  mcp_server_name: string;

  /**
   * Name of the MCP tool being used.
   */
  name: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'agent.mcp_tool_use';

  /**
   * The evaluated permission policy for this tool invocation.
   */
  evaluated_permission?: BetaManagedAgentsAgentEvaluatedPermission;

  /**
   * Which resolved permission_policy produced evaluated_permission: always_allow,
   * always_ask, or auto (with the server's per-invocation judgement). Absent only
   * when the server refused the call before any policy applied (for example, the
   * named tool is not enabled in the session); such a refusal has
   * evaluated_permission deny. An event recorded before this field existed reads as
   * the arm its evaluated_permission implies (always_allow for allow, always_ask for
   * ask).
   */
  evaluation?: BetaManagedAgentsAgentToolEvaluation;

  /**
   * When set, this event was cross-posted from a subagent's thread to surface its
   * permission request on the primary thread's stream. Empty on the thread's own
   * events. Informational only: the server routes the matching
   * `user.tool_confirmation` by `tool_use_id`, so clients do not send it back.
   */
  session_thread_id?: string | null;
}

/**
 * An agent response event in the session conversation.
 */
export interface BetaManagedAgentsAgentMessageEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Array of text blocks comprising the agent response.
   */
  content: Array<BetaManagedAgentsTextBlock | BetaManagedAgentsRedactedBlock>;

  /**
   * Timestamp when this response was generated.
   */
  processed_at: string;

  type: 'agent.message';
}

/**
 * Indicates the agent is making forward progress via extended thinking. A progress
 * signal, not a content carrier.
 */
export interface BetaManagedAgentsAgentThinkingEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when this thinking was produced.
   */
  processed_at: string;

  type: 'agent.thinking';
}

/**
 * Indicates that context compaction (summarization) occurred during the session.
 */
export interface BetaManagedAgentsAgentThreadContextCompactedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when compaction was processed.
   */
  processed_at: string;

  type: 'agent.thread_context_compacted';
}

/**
 * Delivery event written to the target thread's input stream when an
 * agent-to-agent message arrives.
 */
export interface BetaManagedAgentsAgentThreadMessageReceivedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Message content blocks.
   */
  content: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsRedactedBlock
  >;

  /**
   * Public `sthr_` ID of the thread that sent the message.
   */
  from_session_thread_id: string;

  /**
   * Timestamp when the message was received.
   */
  processed_at: string;

  type: 'agent.thread_message_received';

  /**
   * Name of the callable agent this message came from. Absent when received from the
   * primary agent.
   */
  from_agent_name?: string | null;
}

/**
 * Observability event emitted to the sender's output stream when an agent-to-agent
 * message is sent.
 */
export interface BetaManagedAgentsAgentThreadMessageSentEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Message content blocks.
   */
  content: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsRedactedBlock
  >;

  /**
   * Timestamp when the message was sent.
   */
  processed_at: string;

  /**
   * Public `sthr_` ID of the thread the message was sent to.
   */
  to_session_thread_id: string;

  type: 'agent.thread_message_sent';

  /**
   * Name of the callable agent this message was sent to. Absent when sent to the
   * primary agent.
   */
  to_agent_name?: string | null;
}

/**
 * Names the resolved permission_policy that produced evaluated_permission, and
 * under auto carries the judgement. Open union: clients must tolerate unknown
 * variants.
 */
export type BetaManagedAgentsAgentToolEvaluation =
  | BetaManagedAgentsAgentToolEvaluationAlwaysAllow
  | BetaManagedAgentsAgentToolEvaluationAlwaysAsk
  | BetaManagedAgentsAgentToolEvaluationAuto
  | BetaManagedAgentsAgentToolEvaluationPreviouslyConfirmed
  | BetaManagedAgentsAgentToolEvaluationAskOnce;

/**
 * The resolved permission_policy was always_allow; accompanies
 * evaluated_permission "allow".
 */
export interface BetaManagedAgentsAgentToolEvaluationAlwaysAllow {
  type: 'always_allow';
}

/**
 * The resolved permission_policy was always_ask; accompanies evaluated_permission
 * "ask".
 */
export interface BetaManagedAgentsAgentToolEvaluationAlwaysAsk {
  type: 'always_ask';
}

/**
 * This version of the MCP skill has no current approval in this session. The
 * skill's permission_policy is ask_once, so evaluated_permission is "ask".
 */
export interface BetaManagedAgentsAgentToolEvaluationAskOnce {
  type: 'ask_once';
}

/**
 * The resolved permission_policy was auto: the server judged this invocation
 * individually.
 */
export interface BetaManagedAgentsAgentToolEvaluationAuto {
  /**
   * The server's judgement for this invocation.
   */
  evaluated_permission: BetaManagedAgentsAgentAutoEvaluatedPermission;

  type: 'auto';
}

/**
 * The client already approved this version of the MCP skill in this session. The
 * agent can read the skill, and evaluated_permission is "allow".
 */
export interface BetaManagedAgentsAgentToolEvaluationPreviouslyConfirmed {
  /**
   * The id of the `user.mcp_skill_confirmation` event that gave the approval.
   */
  confirmation_id: string;

  type: 'previously_confirmed';
}

/**
 * Event representing the result of an agent tool execution.
 */
export interface BetaManagedAgentsAgentToolResultEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  /**
   * The id of the `agent.tool_use` event this result corresponds to.
   */
  tool_use_id: string;

  type: 'agent.tool_result';

  /**
   * The result content returned by the tool.
   */
  content?: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error?: boolean | null;
}

/**
 * Event emitted when the agent invokes a built-in agent tool.
 */
export interface BetaManagedAgentsAgentToolUseEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Input parameters for the tool call.
   */
  input: { [key: string]: unknown };

  /**
   * Name of the agent tool being used.
   */
  name: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'agent.tool_use';

  /**
   * The evaluated permission policy for this tool invocation.
   */
  evaluated_permission?: BetaManagedAgentsAgentEvaluatedPermission;

  /**
   * Which resolved permission_policy produced evaluated_permission: always_allow,
   * always_ask, or auto (with the server's per-invocation judgement). Absent only
   * when the server refused the call before any policy applied (for example, the
   * named tool is not enabled in the session); such a refusal has
   * evaluated_permission deny. An event recorded before this field existed reads as
   * the arm its evaluated_permission implies (always_allow for allow, always_ask for
   * ask).
   */
  evaluation?: BetaManagedAgentsAgentToolEvaluation;

  /**
   * When set, this event was cross-posted from a subagent's thread to surface its
   * permission request on the primary thread's stream. Empty on the thread's own
   * events. Informational only: the server routes the matching
   * `user.tool_confirmation` or `user.tool_result` by `tool_use_id`, so clients do
   * not send it back.
   */
  session_thread_id?: string | null;
}

/**
 * Base64-encoded document data.
 */
export interface BetaManagedAgentsBase64DocumentSource {
  /**
   * Base64-encoded document data.
   */
  data: string;

  /**
   * MIME type of the document (e.g., "application/pdf").
   */
  media_type: string;

  type: 'base64';
}

/**
 * Base64-encoded image data.
 */
export interface BetaManagedAgentsBase64ImageSource {
  /**
   * Base64-encoded image data.
   */
  data: string;

  /**
   * MIME type of the image (e.g., "image/png", "image/jpeg", "image/gif",
   * "image/webp").
   */
  media_type: string;

  type: 'base64';
}

/**
 * The caller's organization or workspace cannot make model requests — out of
 * credits or spend limit reached. Retrying with the same credentials will not
 * succeed; the caller must resolve the billing state.
 */
export interface BetaManagedAgentsBillingErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'billing_error';
}

/**
 * The turn stopped because the context was compacted the maximum number of times
 * in a row without the model producing a message or a tool call, not because a
 * request failed. The thread goes idle with `stop_reason: retries_exhausted` (a
 * child thread then terminates); the next `user.message` starts a new turn. If the
 * session has `async_tools` enabled, the thread can stay `running` first. It can
 * also go idle with `requires_action`, without terminating, if a tool call still
 * waits on the client.
 */
export interface BetaManagedAgentsCompactionLimitReachedErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'compaction_limit_reached_error';
}

/**
 * An `environment_variable` credential's `auth.networking.allowed_hosts` includes
 * a host the environment's network policy does not permit.
 */
export interface BetaManagedAgentsCredentialHostUnreachableErrorObject {
  /**
   * ID of the affected credential.
   */
  credential_id: string;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'credential_host_unreachable_error';

  /**
   * ID of the vault containing the affected credential.
   */
  vault_id: string;
}

/**
 * Document content, either specified directly as base64 data, as text, or as a
 * reference via a URL.
 */
export interface BetaManagedAgentsDocumentBlock {
  /**
   * The source of the document data.
   */
  source:
    | BetaManagedAgentsBase64DocumentSource
    | BetaManagedAgentsPlainTextDocumentSource
    | BetaManagedAgentsURLDocumentSource
    | BetaManagedAgentsFileDocumentSource;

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
 * Union type for event parameters that can be sent to a session.
 */
export type BetaManagedAgentsEventParams =
  | BetaManagedAgentsUserMessageEventParams
  | BetaManagedAgentsUserInterruptEventParams
  | BetaManagedAgentsUserToolConfirmationEventParams
  | BetaManagedAgentsUserCustomToolResultEventParams
  | BetaManagedAgentsUserDefineOutcomeEventParams
  | BetaManagedAgentsUserToolResultEventParams
  | BetaManagedAgentsSystemMessageEventParams
  | BetaManagedAgentsUserMCPSkillConfirmationEventParams;

/**
 * Document referenced by file ID.
 */
export interface BetaManagedAgentsFileDocumentSource {
  /**
   * ID of a previously uploaded file.
   */
  file_id: string;

  type: 'file';
}

/**
 * Image referenced by file ID.
 */
export interface BetaManagedAgentsFileImageSource {
  /**
   * ID of a previously uploaded file.
   */
  file_id: string;

  type: 'file';
}

/**
 * The agent went on without an image or document, because its File no longer
 * exists or the session cannot access it.
 */
export interface BetaManagedAgentsFileNotFoundErrorObject {
  /**
   * The block's zero-based position in that event's `content`. Null when the
   * position is not known.
   */
  content_index: number | null;

  /**
   * The `id` of the event whose `content` holds the block. Null when the event is
   * not known.
   */
  event_id: string | null;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the content block.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'file_not_found_error';
}

/**
 * Rubric referenced by a file uploaded via the Files API.
 */
export interface BetaManagedAgentsFileRubric {
  /**
   * ID of the rubric file.
   */
  file_id: string;

  type: 'file';
}

/**
 * Rubric referenced by a file uploaded via the Files API.
 */
export interface BetaManagedAgentsFileRubricParams {
  /**
   * ID of the rubric file.
   */
  file_id: string;

  type: 'file';
}

/**
 * Image content specified directly as base64 data or as a reference via a URL.
 */
export interface BetaManagedAgentsImageBlock {
  /**
   * The source of the image data.
   */
  source:
    | BetaManagedAgentsBase64ImageSource
    | BetaManagedAgentsURLImageSource
    | BetaManagedAgentsFileImageSource;

  type: 'image';
}

/**
 * The agent went on without an image, because its width or height is over the
 * limit. The limit is lower on a model request with many images.
 */
export interface BetaManagedAgentsImageDimensionsTooLargeErrorObject {
  /**
   * The block's zero-based position in that event's `content`. Null when the
   * position is not known.
   */
  content_index: number | null;

  /**
   * The `id` of the event whose `content` holds the block. Null when the event is
   * not known.
   */
  event_id: string | null;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the content block.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'image_dimensions_too_large_error';
}

/**
 * No run was created, because the session was at its limit of open workflow runs,
 * which are runs that have not ended. Only `workflow_run.error` carries this type.
 */
export interface BetaManagedAgentsMaxWorkflowRunsWorkflowRunErrorObject {
  /**
   * Short explanation written by the server. It never contains content from the run
   * or its agents.
   */
  message: string;

  type: 'max_workflow_runs_error';
}

/**
 * Authentication to an MCP server failed.
 */
export interface BetaManagedAgentsMCPAuthenticationFailedErrorObject {
  /**
   * Name of the MCP server that failed authentication.
   */
  mcp_server_name: string;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'mcp_authentication_failed_error';
}

/**
 * Failed to connect to an MCP server.
 */
export interface BetaManagedAgentsMCPConnectionFailedErrorObject {
  /**
   * Name of the MCP server that failed to connect.
   */
  mcp_server_name: string;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'mcp_connection_failed_error';
}

/**
 * The client's decision to allow or deny the agent's request to read an MCP skill.
 */
export type BetaManagedAgentsMCPSkillDecision =
  | BetaManagedAgentsMCPSkillDecisionAllow
  | BetaManagedAgentsMCPSkillDecisionDeny;

/**
 * The client allowed the agent to read the MCP skill.
 */
export interface BetaManagedAgentsMCPSkillDecisionAllow {
  type: 'allow';
}

/**
 * Allows the read.
 */
export interface BetaManagedAgentsMCPSkillDecisionAllowParams {
  type: 'allow';
}

/**
 * The client denied the agent's request to read the MCP skill.
 */
export interface BetaManagedAgentsMCPSkillDecisionDeny {
  /**
   * Why the read was denied. Null if no message was sent.
   */
  message: string | null;

  type: 'deny';
}

/**
 * Denies the read. The agent receives an error result instead.
 */
export interface BetaManagedAgentsMCPSkillDecisionDenyParams {
  type: 'deny';

  /**
   * Optional text that tells the agent why the read was denied. Maximum 10,000
   * characters.
   */
  message?: string | null;
}

/**
 * Allows or denies the agent's request to read an MCP skill when that request
 * needs confirmation.
 */
export type BetaManagedAgentsMCPSkillDecisionParams =
  | BetaManagedAgentsMCPSkillDecisionAllowParams
  | BetaManagedAgentsMCPSkillDecisionDenyParams;

/**
 * The agent is missing some or all of an MCP server's skills. The server's tools
 * aren't affected.
 */
export interface BetaManagedAgentsMCPSkillsSkippedErrorObject {
  /**
   * Name of the MCP server whose skills were skipped.
   */
  mcp_server_name: string;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'mcp_skills_skipped_error';
}

/**
 * The agent went on without an image or document, because its URL could not be
 * downloaded.
 */
export interface BetaManagedAgentsMediaDownloadFailedErrorObject {
  /**
   * The block's zero-based position in that event's `content`. Null when the
   * position is not known.
   */
  content_index: number | null;

  /**
   * The `id` of the event whose `content` holds the block. Null when the event is
   * not known.
   */
  event_id: string | null;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the content block.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'media_download_failed_error';
}

/**
 * The agent went on without an image or document, because its content could not be
 * read.
 */
export interface BetaManagedAgentsMediaProcessingFailedErrorObject {
  /**
   * The block's zero-based position in that event's `content`. Null when the
   * position is not known.
   */
  content_index: number | null;

  /**
   * The `id` of the event whose `content` holds the block. Null when the event is
   * not known.
   */
  event_id: string | null;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the content block.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'media_processing_failed_error';
}

/**
 * The agent went on without an image or document, because a model request was
 * rejected for a cause that has no type of its own. The image or document may be
 * fine.
 */
export interface BetaManagedAgentsMediaRejectedErrorObject {
  /**
   * The block's zero-based position in that event's `content`. Null when the
   * position is not known.
   */
  content_index: number | null;

  /**
   * The `id` of the event whose `content` holds the block. Null when the event is
   * not known.
   */
  event_id: string | null;

  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the content block.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'media_rejected_error';
}

/**
 * The model is currently overloaded. Emitted after automatic retries are
 * exhausted.
 */
export interface BetaManagedAgentsModelOverloadedErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'model_overloaded_error';
}

/**
 * The model request was rate-limited.
 */
export interface BetaManagedAgentsModelRateLimitedErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'model_rate_limited_error';
}

/**
 * A model request failed for a reason other than overload or rate-limiting.
 */
export interface BetaManagedAgentsModelRequestFailedErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'model_request_failed_error';
}

/**
 * Plain text document content.
 */
export interface BetaManagedAgentsPlainTextDocumentSource {
  /**
   * The plain text content.
   */
  data: string;

  /**
   * MIME type of the text content. Must be "text/plain".
   */
  media_type: 'text/plain';

  type: 'text';
}

/**
 * The plan, a program that the agent wrote, failed, or the server refused it.
 */
export interface BetaManagedAgentsProgramWorkflowRunErrorObject {
  /**
   * Short explanation written by the server. It never contains content from the run
   * or its agents.
   */
  message: string;

  type: 'program_error';
}

/**
 * Placeholder for content withheld by Anthropic model policy.
 */
export interface BetaManagedAgentsRedactedBlock {
  type: 'redacted';
}

/**
 * The repository host rejected the credentials, or required credentials and
 * received none.
 */
export interface BetaManagedAgentsRepositoryAuthenticationErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * URL of the repository that could not be cloned. Null when it could not be
   * identified.
   */
  repository_url: string | null;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the repository.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'repository_authentication_error';
}

/**
 * The requested branch or commit does not exist in the repository.
 */
export interface BetaManagedAgentsRepositoryCheckoutErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * URL of the repository that could not be cloned. Null when it could not be
   * identified.
   */
  repository_url: string | null;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the repository.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'repository_checkout_error';
}

/**
 * The repository could not be cloned.
 */
export interface BetaManagedAgentsRepositoryCloneErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * URL of the repository that could not be cloned. Null when it could not be
   * identified.
   */
  repository_url: string | null;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the repository.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'repository_clone_error';
}

/**
 * The repository host refused access to the repository.
 */
export interface BetaManagedAgentsRepositoryForbiddenErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * URL of the repository that could not be cloned. Null when it could not be
   * identified.
   */
  repository_url: string | null;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the repository.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'repository_forbidden_error';
}

/**
 * The repository host reported the repository as not found.
 */
export interface BetaManagedAgentsRepositoryNotFoundErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * URL of the repository that could not be cloned. Null when it could not be
   * identified.
   */
  repository_url: string | null;

  /**
   * What the client should do next. Always `retrying`: the session keeps running
   * without the repository.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'repository_not_found_error';
}

/**
 * This turn is dead and the session returns to idle. Client may send a new prompt.
 * User messages that the agent has not yet read stay queued for a later turn. If
 * the session has `async_tools` enabled, it can stay `running` with no time limit.
 * The client can send a new prompt before it goes idle, which can end open tool
 * calls. It can also go idle with `requires_action` if a tool call still waits on
 * the client.
 */
export interface BetaManagedAgentsRetryStatusExhausted {
  type: 'exhausted';
}

/**
 * The server is retrying automatically. Client should wait; the same error type
 * may fire again as retrying, then once as exhausted when the retry budget runs
 * out.
 */
export interface BetaManagedAgentsRetryStatusRetrying {
  type: 'retrying';
}

/**
 * The session encountered a terminal error and will transition to `terminated`
 * state.
 */
export interface BetaManagedAgentsRetryStatusTerminal {
  type: 'terminal';
}

/**
 * A block containing a web search result.
 */
export interface BetaManagedAgentsSearchResultBlock {
  /**
   * Citation settings for this search result.
   */
  citations: BetaManagedAgentsSearchResultCitations;

  /**
   * Array of text content blocks from the search result.
   */
  content: Array<BetaManagedAgentsSearchResultContent>;

  /**
   * The URL source of the search result.
   */
  source: string;

  /**
   * The title of the search result.
   */
  title: string;

  type: 'search_result';
}

/**
 * Citation settings for a search result.
 */
export interface BetaManagedAgentsSearchResultCitations {
  /**
   * Whether citations are enabled for this search result.
   */
  enabled: boolean;
}

/**
 * Text content within a search result.
 */
export interface BetaManagedAgentsSearchResultContent {
  /**
   * The text content.
   */
  text: string;

  type: 'text';
}

/**
 * Events that were successfully sent to the session.
 */
export interface BetaManagedAgentsSendSessionEvents {
  /**
   * Sent events
   */
  data?: Array<
    | BetaManagedAgentsUserMessageEvent
    | BetaManagedAgentsUserInterruptEvent
    | BetaManagedAgentsUserToolConfirmationEvent
    | BetaManagedAgentsUserCustomToolResultEvent
    | BetaManagedAgentsUserDefineOutcomeEvent
    | SessionsAPI.BetaManagedAgentsUserToolResultEvent
    | SessionsAPI.BetaManagedAgentsSystemMessageEvent
    | BetaManagedAgentsUserMCPSkillConfirmationEvent
  >;
}

/**
 * The agent stopped because the session's tracked list cost reached its budget, or
 * because its usage includes a model with no list price (which the budget cannot
 * measure). Raise the budget to continue — or, if raising is rejected because a
 * model has no list price, remove the budget.
 */
export interface BetaManagedAgentsSessionBudgetReached {
  type: 'budget_reached';
}

/**
 * Emitted when a session has been deleted. Terminates any active event stream — no
 * further events will be emitted for this session.
 */
export interface BetaManagedAgentsSessionDeletedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when the session was deleted.
   */
  processed_at: string;

  type: 'session.deleted';
}

/**
 * The agent completed its turn naturally and is ready for the next user message.
 */
export interface BetaManagedAgentsSessionEndTurn {
  type: 'end_turn';
}

/**
 * An error event indicating a problem occurred during session execution.
 */
export interface BetaManagedAgentsSessionErrorEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  error:
    | BetaManagedAgentsUnknownErrorObject
    | BetaManagedAgentsModelOverloadedErrorObject
    | BetaManagedAgentsModelRateLimitedErrorObject
    | BetaManagedAgentsModelRequestFailedErrorObject
    | BetaManagedAgentsMCPConnectionFailedErrorObject
    | BetaManagedAgentsMCPAuthenticationFailedErrorObject
    | BetaManagedAgentsBillingErrorObject
    | BetaManagedAgentsCredentialHostUnreachableErrorObject
    | BetaManagedAgentsToolUseLimitReachedErrorObject
    | BetaManagedAgentsCompactionLimitReachedErrorObject
    | BetaManagedAgentsRepositoryAuthenticationErrorObject
    | BetaManagedAgentsRepositoryForbiddenErrorObject
    | BetaManagedAgentsRepositoryNotFoundErrorObject
    | BetaManagedAgentsRepositoryCheckoutErrorObject
    | BetaManagedAgentsRepositoryCloneErrorObject
    | BetaManagedAgentsMediaDownloadFailedErrorObject
    | BetaManagedAgentsMediaProcessingFailedErrorObject
    | BetaManagedAgentsImageDimensionsTooLargeErrorObject
    | BetaManagedAgentsFileNotFoundErrorObject
    | BetaManagedAgentsMediaRejectedErrorObject
    | BetaManagedAgentsMCPSkillsSkippedErrorObject;

  /**
   * Timestamp when the error occurred.
   */
  processed_at: string;

  type: 'session.error';
}

/**
 * Union type for all event types in a session.
 */
export type BetaManagedAgentsSessionEvent =
  | BetaManagedAgentsUserMessageEvent
  | BetaManagedAgentsUserInterruptEvent
  | BetaManagedAgentsUserToolConfirmationEvent
  | BetaManagedAgentsUserCustomToolResultEvent
  | BetaManagedAgentsAgentCustomToolUseEvent
  | BetaManagedAgentsAgentMessageEvent
  | BetaManagedAgentsAgentThinkingEvent
  | BetaManagedAgentsAgentMCPToolUseEvent
  | BetaManagedAgentsAgentMCPToolResultEvent
  | BetaManagedAgentsAgentToolUseEvent
  | BetaManagedAgentsAgentToolResultEvent
  | BetaManagedAgentsAgentThreadMessageReceivedEvent
  | BetaManagedAgentsAgentThreadMessageSentEvent
  | BetaManagedAgentsAgentThreadContextCompactedEvent
  | BetaManagedAgentsSessionErrorEvent
  | BetaManagedAgentsSessionStatusRescheduledEvent
  | BetaManagedAgentsSessionStatusRunningEvent
  | BetaManagedAgentsSessionStatusIdleEvent
  | BetaManagedAgentsSessionStatusTerminatedEvent
  | BetaManagedAgentsSessionThreadCreatedEvent
  | BetaManagedAgentsSpanOutcomeEvaluationStartEvent
  | BetaManagedAgentsSpanOutcomeEvaluationEndEvent
  | BetaManagedAgentsSpanModelRequestStartEvent
  | BetaManagedAgentsSpanModelRequestEndEvent
  | BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent
  | BetaManagedAgentsUserDefineOutcomeEvent
  | BetaManagedAgentsSessionDeletedEvent
  | BetaManagedAgentsSessionThreadStatusRunningEvent
  | BetaManagedAgentsSessionThreadStatusIdleEvent
  | BetaManagedAgentsSessionThreadStatusTerminatedEvent
  | SessionsAPI.BetaManagedAgentsUserToolResultEvent
  | BetaManagedAgentsSessionThreadStatusRescheduledEvent
  | SessionsAPI.BetaManagedAgentsSessionUpdatedEvent
  | SessionsAPI.BetaManagedAgentsSystemMessageEvent
  | SessionsAPI.BetaManagedAgentsSessionUsageEvent
  | BetaManagedAgentsAgentMCPSkillReadEvent
  | BetaManagedAgentsAgentMCPSkillReadResultEvent
  | BetaManagedAgentsUserMCPSkillConfirmationEvent
  | BetaManagedAgentsWorkflowRunCreatedEvent
  | BetaManagedAgentsWorkflowRunStatusEndedEvent
  | BetaManagedAgentsWorkflowRunPhaseStartedEvent
  | BetaManagedAgentsWorkflowRunPhaseEndedEvent
  | BetaManagedAgentsWorkflowRunStatusRunningEvent
  | BetaManagedAgentsWorkflowRunStatusIdleEvent
  | BetaManagedAgentsWorkflowRunErrorEvent;

/**
 * The `type` of a session event.
 */
export type BetaManagedAgentsSessionEventType =
  | 'user.message'
  | 'user.interrupt'
  | 'user.tool_confirmation'
  | 'user.custom_tool_result'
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
  | 'span.outcome_evaluation_start'
  | 'span.outcome_evaluation_end'
  | 'span.model_request_start'
  | 'span.model_request_end'
  | 'span.outcome_evaluation_ongoing'
  | 'user.define_outcome'
  | 'session.thread_status_running'
  | 'session.thread_status_idle'
  | 'session.thread_status_terminated'
  | 'user.tool_result'
  | 'session.thread_status_rescheduled'
  | 'session.updated'
  | 'system.message'
  | 'session.usage'
  | 'workflow_run.created'
  | 'workflow_run.status_running'
  | 'workflow_run.status_idle'
  | 'workflow_run.status_ended'
  | 'workflow_run.error'
  | 'workflow_run.phase_started'
  | 'workflow_run.phase_ended'
  | 'agent.mcp_skill_read'
  | 'agent.mcp_skill_read_result'
  | 'user.mcp_skill_confirmation';

/**
 * The turn ended because the model's response was refused, for example by a safety
 * classifier.
 */
export interface BetaManagedAgentsSessionRefusal {
  type: 'refusal';
}

/**
 * Structured information about a refusal.
 */
export interface BetaManagedAgentsSessionRefusalStopDetails {
  /**
   * The policy category that triggered the refusal, or `null` when there is no named
   * category. New values can be added over time.
   */
  category:
    | 'cyber'
    | 'bio'
    | 'frontier_llm'
    | 'reasoning_extraction'
    | 'general_harms'
    | 'cryptanalysis'
    | null;

  /**
   * Human-readable explanation of the refusal, or `null` when none is available. The
   * wording can change, so do not parse it.
   */
  explanation: string | null;

  type: 'refusal';
}

/**
 * The agent is idle waiting on one or more blocking user-input events (tool
 * confirmation, custom tool result, etc.). Resolving all of them transitions the
 * session back to running. If the session has `async_tools` enabled, it can also
 * go back to running after some of them are resolved, after an accepted
 * `user.message`, or with no input from the client.
 */
export interface BetaManagedAgentsSessionRequiresAction {
  /**
   * The ids of events the agent is blocked on. Resolving fewer than all re-emits
   * `session.status_idle` with the remainder. If the session has `async_tools`
   * enabled, it can go to `running` first, and the next idle event can list other
   * ids. Several idle events can list the same id, so execute each call only once.
   */
  event_ids: Array<string>;

  type: 'requires_action';
}

/**
 * The turn ended because repeated errors exhausted the retry budget or an error
 * escalated to `retry_status: 'exhausted'`.
 */
export interface BetaManagedAgentsSessionRetriesExhausted {
  type: 'retries_exhausted';
}

/**
 * Indicates the agent has paused and is awaiting user input.
 */
export interface BetaManagedAgentsSessionStatusIdleEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp of status change.
   */
  processed_at: string;

  /**
   * Structured information about why the session stopped. `null` when there is
   * nothing more to report.
   */
  stop_details: BetaManagedAgentsSessionRefusalStopDetails | null;

  stop_reason:
    | BetaManagedAgentsSessionEndTurn
    | BetaManagedAgentsSessionRequiresAction
    | BetaManagedAgentsSessionRetriesExhausted
    | BetaManagedAgentsSessionBudgetReached
    | BetaManagedAgentsSessionRefusal;

  type: 'session.status_idle';
}

/**
 * Indicates the session is recovering from an error state and is rescheduled for
 * execution.
 */
export interface BetaManagedAgentsSessionStatusRescheduledEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp of status change.
   */
  processed_at: string;

  type: 'session.status_rescheduled';
}

/**
 * Indicates the session is actively running and the agent is working.
 */
export interface BetaManagedAgentsSessionStatusRunningEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp of status change.
   */
  processed_at: string;

  type: 'session.status_running';
}

/**
 * Indicates the session has terminated, either due to an error or completion.
 */
export interface BetaManagedAgentsSessionStatusTerminatedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp of status change.
   */
  processed_at: string;

  type: 'session.status_terminated';
}

/**
 * Emitted when a child thread is created. Written to the parent thread's output
 * stream so clients observing the session see child creation.
 */
export interface BetaManagedAgentsSessionThreadCreatedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Name of the callable agent the thread runs.
   */
  agent_name: string;

  /**
   * Timestamp when the thread was created.
   */
  processed_at: string;

  /**
   * Public `sthr_` ID of the newly created thread.
   */
  session_thread_id: string;

  type: 'session.thread_created';

  /**
   * Identifier of the workflow run that created the thread, or `null` for any other
   * thread.
   */
  workflow_run_id: string | null;
}

/**
 * A session thread has yielded and is awaiting input. Emitted on the thread's own
 * stream and cross-posted to the primary stream for child threads.
 */
export interface BetaManagedAgentsSessionThreadStatusIdleEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Name of the agent the thread runs.
   */
  agent_name: string;

  /**
   * Timestamp of the status transition.
   */
  processed_at: string;

  /**
   * Public sthr_ ID of the thread that went idle.
   */
  session_thread_id: string;

  /**
   * Structured information about why the thread stopped. `null` when there is
   * nothing more to report.
   */
  stop_details: BetaManagedAgentsSessionRefusalStopDetails | null;

  stop_reason:
    | BetaManagedAgentsSessionEndTurn
    | BetaManagedAgentsSessionRequiresAction
    | BetaManagedAgentsSessionRetriesExhausted
    | BetaManagedAgentsSessionBudgetReached
    | BetaManagedAgentsSessionRefusal;

  type: 'session.thread_status_idle';
}

/**
 * A session thread hit a transient error and is retrying automatically. Emitted on
 * the thread's own stream and cross-posted to the primary stream for child
 * threads.
 */
export interface BetaManagedAgentsSessionThreadStatusRescheduledEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Name of the agent the thread runs.
   */
  agent_name: string;

  /**
   * Timestamp of the status transition.
   */
  processed_at: string;

  /**
   * Public sthr_ ID of the thread that is retrying.
   */
  session_thread_id: string;

  type: 'session.thread_status_rescheduled';
}

/**
 * A session thread has begun executing. Emitted on the thread's own stream and
 * cross-posted to the primary stream for child threads.
 */
export interface BetaManagedAgentsSessionThreadStatusRunningEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Name of the agent the thread runs.
   */
  agent_name: string;

  /**
   * Timestamp of the status transition.
   */
  processed_at: string;

  /**
   * Public sthr_ ID of the thread that started running.
   */
  session_thread_id: string;

  type: 'session.thread_status_running';
}

/**
 * A session thread has terminated and will accept no further input. Emitted on the
 * thread's own stream and cross-posted to the primary stream for child threads.
 */
export interface BetaManagedAgentsSessionThreadStatusTerminatedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Name of the agent the thread runs.
   */
  agent_name: string;

  /**
   * Timestamp of the status transition.
   */
  processed_at: string;

  /**
   * Public sthr_ ID of the thread that terminated.
   */
  session_thread_id: string;

  type: 'session.thread_status_terminated';
}

/**
 * Point-in-time snapshot of a session's cumulative usage.
 */
export interface BetaManagedAgentsSessionUsageSnapshot {
  /**
   * Cumulative time in seconds during which the session had at least one thread in
   * running status. Overlapping activity from concurrent threads is counted once.
   * This is the duration the session's runtime cost is priced on.
   */
  active_seconds?: number;

  /**
   * Tokens used to create prompt cache entries, broken down by cache TTL.
   */
  cache_creation?: SessionsAPI.BetaManagedAgentsCacheCreationUsage;

  /**
   * Total tokens read from prompt cache.
   */
  cache_read_input_tokens?: number;

  /**
   * Total input tokens consumed across all turns.
   */
  input_tokens?: number;

  /**
   * Cumulative list cost of the session across all turns, priced at public list
   * rates.
   */
  list_cost?: BetaAPI.BetaMonetaryAmount;

  /**
   * Total output tokens generated across all turns.
   */
  output_tokens?: number;

  /**
   * Cumulative server-executed tool usage across all turns.
   */
  server_tool_use?: SessionsAPI.BetaManagedAgentsServerToolUsage;
}

/**
 * Emitted when a model request completes.
 */
export interface BetaManagedAgentsSpanModelRequestEndEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Whether the model request resulted in an error.
   */
  is_error: boolean | null;

  /**
   * The id of the corresponding `span.model_request_start` event.
   */
  model_request_start_id: string;

  /**
   * Token usage for this model request.
   */
  model_usage: BetaManagedAgentsSpanModelUsage;

  /**
   * Timestamp when the model request completed.
   */
  processed_at: string;

  type: 'span.model_request_end';
}

/**
 * Emitted when a model request is initiated by the agent.
 */
export interface BetaManagedAgentsSpanModelRequestStartEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when the model request started.
   */
  processed_at: string;

  type: 'span.model_request_start';
}

/**
 * Token usage for a single model request.
 */
export interface BetaManagedAgentsSpanModelUsage {
  /**
   * Tokens used to create prompt cache in this request.
   */
  cache_creation_input_tokens: number;

  /**
   * Tokens read from prompt cache in this request.
   */
  cache_read_input_tokens: number;

  /**
   * Input tokens consumed by this request.
   */
  input_tokens: number;

  /**
   * Output tokens generated by this request.
   */
  output_tokens: number;

  /**
   * Inference speed tier this request actually ran at. Mirrors `usage.speed` on
   * /v1/messages. Only present when the fast-mode beta is active.
   */
  speed?: 'standard' | 'fast' | null;
}

/**
 * Emitted when an outcome evaluation cycle completes. Carries the verdict and
 * aggregate token usage. A verdict of `needs_revision` means another evaluation
 * cycle follows; `satisfied`, `max_iterations_reached`, `failed`, or `interrupted`
 * are terminal — no further evaluation cycles follow.
 */
export interface BetaManagedAgentsSpanOutcomeEvaluationEndEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Human-readable explanation of the verdict. For `needs_revision`, describes which
   * criteria failed and why.
   */
  explanation: string;

  /**
   * 0-indexed revision cycle, matching the corresponding
   * `span.outcome_evaluation_start`.
   */
  iteration: number;

  /**
   * The id of the corresponding `span.outcome_evaluation_start` event.
   */
  outcome_evaluation_start_id: string;

  /**
   * The `outc_` ID of the outcome being evaluated.
   */
  outcome_id: string;

  /**
   * Timestamp when outcome evaluation ended.
   */
  processed_at: string;

  /**
   * Evaluation verdict. 'satisfied': criteria met, session goes idle.
   * 'needs_revision': criteria not met, another revision cycle follows.
   * 'max_iterations_reached': evaluation budget exhausted with criteria still unmet
   * — one final acknowledgment turn follows before the session goes idle, but no
   * further evaluation runs. 'failed': grader determined the rubric does not apply
   * to the deliverables. 'interrupted': user sent an interrupt while evaluation was
   * in progress.
   */
  result: string;

  type: 'span.outcome_evaluation_end';

  /**
   * Aggregate token usage for this evaluation cycle. Sums across all grader model
   * requests within the cycle.
   */
  usage: BetaManagedAgentsSpanModelUsage;
}

/**
 * Periodic heartbeat emitted while an outcome evaluation cycle is in progress.
 * Distinguishes 'evaluation is actively running' from 'evaluation is stuck'
 * between the corresponding `span.outcome_evaluation_start` and
 * `span.outcome_evaluation_end` events.
 */
export interface BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * 0-indexed revision cycle, matching the corresponding
   * `span.outcome_evaluation_start`.
   */
  iteration: number;

  /**
   * The `outc_` ID of the outcome being evaluated.
   */
  outcome_id: string;

  /**
   * Timestamp when this heartbeat was emitted.
   */
  processed_at: string;

  type: 'span.outcome_evaluation_ongoing';
}

/**
 * Emitted when an outcome evaluation cycle begins.
 */
export interface BetaManagedAgentsSpanOutcomeEvaluationStartEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * 0-indexed revision cycle. 0 is the first evaluation; 1 is the re-evaluation
   * after the first revision; etc.
   */
  iteration: number;

  /**
   * The `outc_` ID of the outcome being evaluated.
   */
  outcome_id: string;

  /**
   * Timestamp when outcome evaluation started.
   */
  processed_at: string;

  type: 'span.outcome_evaluation_start';
}

/**
 * Server-sent event in the session stream.
 */
export type BetaManagedAgentsStreamSessionEvents =
  | BetaManagedAgentsUserMessageEvent
  | BetaManagedAgentsUserInterruptEvent
  | BetaManagedAgentsUserToolConfirmationEvent
  | BetaManagedAgentsUserCustomToolResultEvent
  | BetaManagedAgentsAgentCustomToolUseEvent
  | BetaManagedAgentsAgentMessageEvent
  | BetaManagedAgentsAgentThinkingEvent
  | BetaManagedAgentsAgentMCPToolUseEvent
  | BetaManagedAgentsAgentMCPToolResultEvent
  | BetaManagedAgentsAgentToolUseEvent
  | BetaManagedAgentsAgentToolResultEvent
  | BetaManagedAgentsAgentThreadMessageReceivedEvent
  | BetaManagedAgentsAgentThreadMessageSentEvent
  | BetaManagedAgentsAgentThreadContextCompactedEvent
  | BetaManagedAgentsSessionErrorEvent
  | BetaManagedAgentsSessionStatusRescheduledEvent
  | BetaManagedAgentsSessionStatusRunningEvent
  | BetaManagedAgentsSessionStatusIdleEvent
  | BetaManagedAgentsSessionStatusTerminatedEvent
  | BetaManagedAgentsSessionThreadCreatedEvent
  | BetaManagedAgentsSpanOutcomeEvaluationStartEvent
  | BetaManagedAgentsSpanOutcomeEvaluationEndEvent
  | BetaManagedAgentsSpanModelRequestStartEvent
  | BetaManagedAgentsSpanModelRequestEndEvent
  | BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent
  | BetaManagedAgentsUserDefineOutcomeEvent
  | BetaManagedAgentsSessionDeletedEvent
  | BetaManagedAgentsSessionThreadStatusRunningEvent
  | BetaManagedAgentsSessionThreadStatusIdleEvent
  | BetaManagedAgentsSessionThreadStatusTerminatedEvent
  | SessionsAPI.BetaManagedAgentsUserToolResultEvent
  | BetaManagedAgentsSessionThreadStatusRescheduledEvent
  | SessionsAPI.BetaManagedAgentsSessionUpdatedEvent
  | SessionsAPI.BetaManagedAgentsStartEvent
  | SessionsAPI.BetaManagedAgentsDeltaEvent
  | SessionsAPI.BetaManagedAgentsSystemMessageEvent
  | SessionsAPI.BetaManagedAgentsSessionUsageEvent
  | BetaManagedAgentsAgentMCPSkillReadEvent
  | BetaManagedAgentsAgentMCPSkillReadResultEvent
  | BetaManagedAgentsUserMCPSkillConfirmationEvent
  | BetaManagedAgentsWorkflowRunCreatedEvent
  | BetaManagedAgentsWorkflowRunStatusEndedEvent
  | BetaManagedAgentsWorkflowRunPhaseStartedEvent
  | BetaManagedAgentsWorkflowRunPhaseEndedEvent
  | BetaManagedAgentsWorkflowRunStatusRunningEvent
  | BetaManagedAgentsWorkflowRunStatusIdleEvent
  | BetaManagedAgentsWorkflowRunErrorEvent;

/**
 * Privileged context for the accompanying turn and all subsequent turns, appended
 * to the session's system context as a `role: "system"` turn rather than replacing
 * the top-level system prompt. At most one per request: it must be the final event
 * and immediately follow the `user.message`, `user.tool_result`, or
 * `user.custom_tool_result` it accompanies. Only supported on models that accept
 * mid-conversation system messages.
 */
export interface BetaManagedAgentsSystemMessageEventParams {
  /**
   * System content blocks to append. Text-only.
   */
  content: Array<SessionsAPI.BetaManagedAgentsSystemContentBlock>;

  type: 'system.message';
}

/**
 * Regular text content.
 */
export interface BetaManagedAgentsTextBlock {
  /**
   * The text content.
   */
  text: string;

  type: 'text';
}

/**
 * Rubric content provided inline as text.
 */
export interface BetaManagedAgentsTextRubric {
  /**
   * Rubric content. Plain text or markdown — the grader treats it as freeform text.
   */
  content: string;

  type: 'text';
}

/**
 * Rubric content provided inline as text.
 */
export interface BetaManagedAgentsTextRubricParams {
  /**
   * Rubric content. Plain text or markdown — the grader treats it as freeform text.
   * Maximum 262144 characters.
   */
  content: string;

  type: 'text';
}

/**
 * The run exceeded the limit on the number of threads that a run can create.
 */
export interface BetaManagedAgentsThreadLimitWorkflowRunErrorObject {
  /**
   * Short explanation written by the server. It never contains content from the run
   * or its agents.
   */
  message: string;

  type: 'thread_limit_error';
}

/**
 * The run reached its time limit.
 */
export interface BetaManagedAgentsTimeoutWorkflowRunErrorObject {
  /**
   * Short explanation written by the server. It never contains content from the run
   * or its agents.
   */
  message: string;

  type: 'timeout_error';
}

/**
 * The turn stopped at one of two limits on tool use, not because a request failed.
 * One limit is on tool-use rounds (one model response that calls tools, plus
 * running those tools, is one round). The other is on model responses in a row
 * that each request a single tool call and are cut off by the model's output or
 * context limit before the call is complete. None of those calls runs. `message`
 * states the limit that applied. The thread goes idle with
 * `stop_reason: retries_exhausted` (a child thread then terminates); the next
 * `user.message` starts a new turn. If the session has `async_tools` enabled, the
 * thread can stay `running` first. It can also go idle with `requires_action`,
 * without terminating, if a tool call still waits on the client.
 */
export interface BetaManagedAgentsToolUseLimitReachedErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'tool_use_limit_reached_error';
}

/**
 * An unknown or unexpected error occurred during session execution. A fallback
 * variant; clients that don't recognize a new error code can match on
 * `retry_status` and `message` alone.
 */
export interface BetaManagedAgentsUnknownErrorObject {
  /**
   * Human-readable error description.
   */
  message: string;

  /**
   * What the client should do next.
   */
  retry_status:
    | BetaManagedAgentsRetryStatusRetrying
    | BetaManagedAgentsRetryStatusExhausted
    | BetaManagedAgentsRetryStatusTerminal;

  type: 'unknown_error';
}

/**
 * A failure that has no type of its own.
 */
export interface BetaManagedAgentsUnknownWorkflowRunErrorObject {
  /**
   * Short explanation written by the server. It never contains content from the run
   * or its agents.
   */
  message: string;

  type: 'unknown_error';
}

/**
 * Document referenced by URL.
 */
export interface BetaManagedAgentsURLDocumentSource {
  type: 'url';

  /**
   * URL of the document to fetch.
   */
  url: string;
}

/**
 * Image referenced by URL.
 */
export interface BetaManagedAgentsURLImageSource {
  type: 'url';

  /**
   * URL of the image to fetch.
   */
  url: string;
}

/**
 * Event sent by the client providing the result of a custom tool execution.
 */
export interface BetaManagedAgentsUserCustomToolResultEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The id of the `agent.custom_tool_use` event this result corresponds to. A
   * `session.status_idle`
   * [event's](https://platform.claude.com/docs/en/api/beta/sessions/events/list#beta_managed_agents_session_requires_action.event_ids)
   * `stop_reason.event_ids` field can also list the id, but that event can come much
   * later, or never.
   */
  custom_tool_use_id: string;

  type: 'user.custom_tool_result';

  /**
   * The result content returned by the tool.
   */
  content?: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error?: boolean | null;

  /**
   * Timestamp when this result was processed.
   */
  processed_at?: string | null;

  /**
   * Set by the server to the subagent thread this result was routed to. Omitted when
   * it was routed to the primary thread.
   */
  session_thread_id?: string | null;
}

/**
 * Parameters for providing the result of a custom tool execution.
 */
export interface BetaManagedAgentsUserCustomToolResultEventParams {
  /**
   * The id of the `agent.custom_tool_use` event this result corresponds to. A
   * `session.status_idle`
   * [event's](https://platform.claude.com/docs/en/api/beta/sessions/events/list#beta_managed_agents_session_requires_action.event_ids)
   * `stop_reason.event_ids` field can also list the id, but that event can come much
   * later, or never.
   */
  custom_tool_use_id: string;

  type: 'user.custom_tool_result';

  /**
   * The result content returned by the tool.
   */
  content?: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error?: boolean | null;
}

/**
 * Echo of a `user.define_outcome` input event. Carries the server-generated
 * `outcome_id` that subsequent `span.outcome_evaluation_*` events reference.
 */
export interface BetaManagedAgentsUserDefineOutcomeEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * What the agent should produce. Copied from the input event.
   */
  description: string;

  /**
   * Evaluate-then-revise cycles before giving up. Default 3, max 20.
   */
  max_iterations: number | null;

  /**
   * Server-generated `outc_` ID for this outcome. Referenced by
   * `span.outcome_evaluation_*` events and the session's `outcome_evaluations` list.
   */
  outcome_id: string;

  /**
   * Timestamp when the outcome was accepted.
   */
  processed_at: string;

  /**
   * How to grade the outcome. File rubrics are currently resolved to their text
   * content; clients should handle both variants.
   */
  rubric: BetaManagedAgentsFileRubric | BetaManagedAgentsTextRubric;

  type: 'user.define_outcome';
}

/**
 * Parameters for defining an outcome the agent should work toward. The agent
 * begins work on receipt.
 */
export interface BetaManagedAgentsUserDefineOutcomeEventParams {
  /**
   * What the agent should produce. This is the task specification.
   */
  description: string;

  /**
   * How to grade the outcome. Text or file reference.
   */
  rubric: BetaManagedAgentsFileRubricParams | BetaManagedAgentsTextRubricParams;

  type: 'user.define_outcome';

  /**
   * Eval→revision cycles before giving up. Default 3, max 20.
   */
  max_iterations?: number | null;
}

/**
 * An interrupt event that pauses agent execution and returns control to the user.
 */
export interface BetaManagedAgentsUserInterruptEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  type: 'user.interrupt';

  /**
   * Timestamp when the interrupt was processed.
   */
  processed_at?: string | null;

  /**
   * If absent, interrupts every non-archived thread in a multiagent session (or the
   * primary alone in a single-agent session). If present, interrupts only the named
   * thread.
   */
  session_thread_id?: string | null;
}

/**
 * Parameters for sending an interrupt to pause the agent.
 */
export interface BetaManagedAgentsUserInterruptEventParams {
  type: 'user.interrupt';

  /**
   * If absent, interrupts every non-archived thread in a multiagent session (or the
   * primary alone in a single-agent session). If present, interrupts only the named
   * thread.
   */
  session_thread_id?: string | null;
}

/**
 * An event that approves or denies the agent's pending request to read a skill
 * from an MCP server.
 */
export interface BetaManagedAgentsUserMCPSkillConfirmationEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Whether the read was allowed or denied.
   */
  decision: BetaManagedAgentsMCPSkillDecision;

  /**
   * The id of the `agent.mcp_skill_read` event this confirmation answers. That event
   * has `evaluated_permission` `ask`.
   */
  mcp_skill_read_id: string;

  /**
   * Timestamp when the confirmation was processed. Null while it is queued.
   */
  processed_at: string | null;

  /**
   * The subagent thread this confirmation was routed to. Null when it was routed to
   * the primary thread.
   */
  session_thread_id: string | null;

  type: 'user.mcp_skill_confirmation';
}

/**
 * Parameters for approving or denying a pending request to read a skill. If that
 * request has a `skill_version`, the approval covers every file in that version
 * for this session. The approval expires if the MCP server is removed or its `url`
 * or `skills` field changes. It can also expire once the session has many newer
 * approvals.
 */
export interface BetaManagedAgentsUserMCPSkillConfirmationEventParams {
  /**
   * Whether to allow or deny the read.
   */
  decision: BetaManagedAgentsMCPSkillDecisionParams;

  /**
   * The id of the `agent.mcp_skill_read` event this confirmation answers. That event
   * has `evaluated_permission` `ask`.
   */
  mcp_skill_read_id: string;

  type: 'user.mcp_skill_confirmation';
}

/**
 * A user message event in the session conversation.
 */
export interface BetaManagedAgentsUserMessageEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Array of content blocks comprising the user message.
   */
  content: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsRedactedBlock
  >;

  type: 'user.message';

  /**
   * Timestamp when the agent finished processing this message.
   */
  processed_at?: string | null;
}

/**
 * Parameters for sending a user message to the session.
 */
export interface BetaManagedAgentsUserMessageEventParams {
  /**
   * Array of content blocks for the user message.
   */
  content: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsRedactedBlock
  >;

  type: 'user.message';
}

/**
 * A tool confirmation event that approves or denies a pending tool execution.
 */
export interface BetaManagedAgentsUserToolConfirmationEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * The confirmation result: 'allow' or 'deny'.
   */
  result: 'allow' | 'deny';

  /**
   * The id of the `agent.tool_use`, `agent.mcp_tool_use` or `agent.custom_tool_use`
   * event this confirmation answers. That event has `evaluated_permission` `ask`. A
   * `session.status_idle`
   * [event's](https://platform.claude.com/docs/en/api/beta/sessions/events/list#beta_managed_agents_session_requires_action.event_ids)
   * `stop_reason.event_ids` field can also list the id, but that event can come much
   * later, or never.
   */
  tool_use_id: string;

  type: 'user.tool_confirmation';

  /**
   * Optional message providing context for a 'deny' decision. Only allowed when
   * result is 'deny'.
   */
  deny_message?: string | null;

  /**
   * Timestamp when the confirmation was processed.
   */
  processed_at?: string | null;

  /**
   * Set by the server to the subagent thread this confirmation was routed to.
   * Omitted when it was routed to the primary thread.
   */
  session_thread_id?: string | null;
}

/**
 * Parameters for confirming or denying a tool execution request.
 */
export interface BetaManagedAgentsUserToolConfirmationEventParams {
  /**
   * The confirmation result: 'allow' or 'deny'.
   */
  result: 'allow' | 'deny';

  /**
   * The id of the `agent.tool_use`, `agent.mcp_tool_use` or `agent.custom_tool_use`
   * event this confirmation answers. That event has `evaluated_permission` `ask`.
   * Answer as soon as it arrives. A `session.status_idle`
   * [event's](https://platform.claude.com/docs/en/api/beta/sessions/events/list#beta_managed_agents_session_requires_action.event_ids)
   * `stop_reason.event_ids` field can also list the id, but that event can come much
   * later, or never.
   */
  tool_use_id: string;

  type: 'user.tool_confirmation';

  /**
   * Optional message providing context for a 'deny' decision. Only allowed when
   * result is 'deny'.
   */
  deny_message?: string | null;
}

/**
 * Parameters for providing the result of an agent-toolset tool execution. Only
 * valid on `self_hosted` environments, where sandbox-routed tools are executed by
 * the client rather than the server.
 */
export interface BetaManagedAgentsUserToolResultEventParams {
  /**
   * The id of the `agent.tool_use` event this result corresponds to, which can be
   * found in the last `session.status_idle`
   * [event's](https://platform.claude.com/docs/en/api/beta/sessions/events/list#beta_managed_agents_session_requires_action.event_ids)
   * `stop_reason.event_ids` field. If the session has `async_tools` enabled, the
   * session may never enter the idle state, so watch for `agent.tool_use` events and
   * not session status. Run a call only if its `evaluated_permission` is `allow`, or
   * after a `user.tool_confirmation` allows it.
   */
  tool_use_id: string;

  type: 'user.tool_result';

  /**
   * The result content returned by the tool.
   */
  content?: Array<
    | BetaManagedAgentsTextBlock
    | BetaManagedAgentsImageBlock
    | BetaManagedAgentsDocumentBlock
    | BetaManagedAgentsSearchResultBlock
  >;

  /**
   * Whether the tool execution resulted in an error.
   */
  is_error?: boolean | null;
}

/**
 * A workflow run was created. A workflow run is background work that the session's
 * agent starts. Emitted once per run, before the run's other `workflow_run.*`
 * events.
 */
export interface BetaManagedAgentsWorkflowRunCreatedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Description that the agent gave the run, passed on as written, or `null` if it
   * gave none.
   */
  description: string | null;

  /**
   * Name that the agent gave the run, passed on as written, or a name that the
   * server assigned.
   */
  name: string;

  /**
   * The phases that the run's plan declares, in the plan's order. Can be empty.
   */
  phases: Array<BetaManagedAgentsWorkflowRunPhase>;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'workflow_run.created';

  /**
   * Identifier of the run. The same value is on all of the run's `workflow_run.*`
   * events.
   */
  workflow_run_id: string;
}

/**
 * A workflow run met an error, or an error kept a run from being created. A run
 * that ends with a `result.type` of `error` emits this event before its
 * `workflow_run.status_ended`, with the same `error`.
 */
export interface BetaManagedAgentsWorkflowRunErrorEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Why the run did not finish, or was not created.
   */
  error: BetaManagedAgentsWorkflowRunErrorObject;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'workflow_run.error';

  /**
   * Identifier of the run that met the error, or `null` when the error kept a run
   * from being created.
   */
  workflow_run_id: string | null;
}

/**
 * Why a workflow run did not finish, or was not created. More types may be added.
 * On `workflow_run.status_ended`, for a `type` you do not recognize, rely on the
 * event's `result.type`.
 */
export type BetaManagedAgentsWorkflowRunErrorObject =
  | BetaManagedAgentsTimeoutWorkflowRunErrorObject
  | BetaManagedAgentsProgramWorkflowRunErrorObject
  | BetaManagedAgentsUnknownWorkflowRunErrorObject
  | BetaManagedAgentsThreadLimitWorkflowRunErrorObject
  | BetaManagedAgentsMaxWorkflowRunsWorkflowRunErrorObject;

/**
 * A phase that a workflow run's plan declares.
 */
export interface BetaManagedAgentsWorkflowRunPhase {
  /**
   * Unique identifier for the phase.
   */
  id: string;

  /**
   * Description that the agent gave the phase, passed on as written, or `null` if it
   * gave none.
   */
  description: string | null;

  /**
   * Name that the agent gave the phase, passed on as written.
   */
  name: string;
}

/**
 * A workflow run's plan left a phase, or the run's end closed it. Emitted once for
 * every `workflow_run.phase_started` event, before the run's
 * `workflow_run.status_ended` event. The event does not say whether the plan
 * finished the phase's work, or why it left.
 */
export interface BetaManagedAgentsWorkflowRunPhaseEndedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Identifier of the `workflow_run.phase_started` event that opened the phase.
   */
  phase_started_id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'workflow_run.phase_ended';

  /**
   * Identifier of the run. The same value is on all of the run's `workflow_run.*`
   * events.
   */
  workflow_run_id: string;

  /**
   * Identifier of the phase, as in `phases` on the run's `workflow_run.created`
   * event.
   */
  workflow_run_phase_id: string;
}

/**
 * A workflow run's plan entered a phase.
 */
export interface BetaManagedAgentsWorkflowRunPhaseStartedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'workflow_run.phase_started';

  /**
   * Identifier of the run. The same value is on all of the run's `workflow_run.*`
   * events.
   */
  workflow_run_id: string;

  /**
   * Identifier of the phase, as in `phases` on the run's `workflow_run.created`
   * event.
   */
  workflow_run_phase_id: string;
}

/**
 * How a workflow run ended.
 */
export type BetaManagedAgentsWorkflowRunResult =
  | BetaManagedAgentsWorkflowRunResultCompleted
  | BetaManagedAgentsWorkflowRunResultErrorObject
  | BetaManagedAgentsWorkflowRunResultStopped;

/**
 * The run's plan, a program that the agent wrote, finished. This does not say
 * whether the work succeeded.
 */
export interface BetaManagedAgentsWorkflowRunResultCompleted {
  type: 'completed';
}

/**
 * The run failed or reached its time limit.
 */
export interface BetaManagedAgentsWorkflowRunResultErrorObject {
  /**
   * Why the run did not finish.
   */
  error: BetaManagedAgentsWorkflowRunErrorObject;

  type: 'error';
}

/**
 * The agent stopped the run.
 */
export interface BetaManagedAgentsWorkflowRunResultStopped {
  type: 'stopped';
}

/**
 * A workflow run ended. Emitted once per run, as the last of the run's
 * `workflow_run.*` events.
 */
export interface BetaManagedAgentsWorkflowRunStatusEndedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  /**
   * How the run ended.
   */
  result: BetaManagedAgentsWorkflowRunResult;

  type: 'workflow_run.status_ended';

  /**
   * Identifier of the run. The same value is on all of the run's `workflow_run.*`
   * events.
   */
  workflow_run_id: string;
}

/**
 * A workflow run is idle. Emitted each time the run goes idle, whatever the cause.
 * If the run ends while idle, no `workflow_run.status_running` comes between this
 * event and its `workflow_run.status_ended`.
 */
export interface BetaManagedAgentsWorkflowRunStatusIdleEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'workflow_run.status_idle';

  /**
   * Identifier of the run. The same value is on all of the run's `workflow_run.*`
   * events.
   */
  workflow_run_id: string;
}

/**
 * A workflow run is running. Emitted when the run starts to execute, and each time
 * it resumes after being idle. A run that starts idle emits
 * `workflow_run.status_idle` first.
 */
export interface BetaManagedAgentsWorkflowRunStatusRunningEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when this event was processed.
   */
  processed_at: string;

  type: 'workflow_run.status_running';

  /**
   * Identifier of the run. The same value is on all of the run's `workflow_run.*`
   * events.
   */
  workflow_run_id: string;
}

/**
 * @deprecated BetaManagedAgentsUnknownError has been renamed to BetaManagedAgentsUnknownErrorObject
 */
export type BetaManagedAgentsUnknownError = BetaManagedAgentsUnknownErrorObject;

/**
 * @deprecated BetaManagedAgentsModelOverloadedError has been renamed to BetaManagedAgentsModelOverloadedErrorObject
 */
export type BetaManagedAgentsModelOverloadedError = BetaManagedAgentsModelOverloadedErrorObject;

/**
 * @deprecated BetaManagedAgentsModelRateLimitedError has been renamed to BetaManagedAgentsModelRateLimitedErrorObject
 */
export type BetaManagedAgentsModelRateLimitedError = BetaManagedAgentsModelRateLimitedErrorObject;

/**
 * @deprecated BetaManagedAgentsModelRequestFailedError has been renamed to BetaManagedAgentsModelRequestFailedErrorObject
 */
export type BetaManagedAgentsModelRequestFailedError = BetaManagedAgentsModelRequestFailedErrorObject;

/**
 * @deprecated BetaManagedAgentsMCPConnectionFailedError has been renamed to BetaManagedAgentsMCPConnectionFailedErrorObject
 */
export type BetaManagedAgentsMCPConnectionFailedError = BetaManagedAgentsMCPConnectionFailedErrorObject;

/**
 * @deprecated BetaManagedAgentsMCPAuthenticationFailedError has been renamed to BetaManagedAgentsMCPAuthenticationFailedErrorObject
 */
export type BetaManagedAgentsMCPAuthenticationFailedError =
  BetaManagedAgentsMCPAuthenticationFailedErrorObject;

/**
 * @deprecated BetaManagedAgentsBillingError has been renamed to BetaManagedAgentsBillingErrorObject
 */
export type BetaManagedAgentsBillingError = BetaManagedAgentsBillingErrorObject;

/**
 * @deprecated BetaManagedAgentsToolUseLimitReachedError has been renamed to BetaManagedAgentsToolUseLimitReachedErrorObject
 */
export type BetaManagedAgentsToolUseLimitReachedError = BetaManagedAgentsToolUseLimitReachedErrorObject;

/**
 * @deprecated BetaManagedAgentsCompactionLimitReachedError has been renamed to BetaManagedAgentsCompactionLimitReachedErrorObject
 */
export type BetaManagedAgentsCompactionLimitReachedError = BetaManagedAgentsCompactionLimitReachedErrorObject;

/**
 * @deprecated BetaManagedAgentsCredentialHostUnreachableError has been renamed to BetaManagedAgentsCredentialHostUnreachableErrorObject
 */
export type BetaManagedAgentsCredentialHostUnreachableError =
  BetaManagedAgentsCredentialHostUnreachableErrorObject;

/**
 * @deprecated BetaManagedAgentsRepositoryAuthenticationError has been renamed to BetaManagedAgentsRepositoryAuthenticationErrorObject
 */
export type BetaManagedAgentsRepositoryAuthenticationError =
  BetaManagedAgentsRepositoryAuthenticationErrorObject;

/**
 * @deprecated BetaManagedAgentsRepositoryForbiddenError has been renamed to BetaManagedAgentsRepositoryForbiddenErrorObject
 */
export type BetaManagedAgentsRepositoryForbiddenError = BetaManagedAgentsRepositoryForbiddenErrorObject;

/**
 * @deprecated BetaManagedAgentsRepositoryNotFoundError has been renamed to BetaManagedAgentsRepositoryNotFoundErrorObject
 */
export type BetaManagedAgentsRepositoryNotFoundError = BetaManagedAgentsRepositoryNotFoundErrorObject;

/**
 * @deprecated BetaManagedAgentsRepositoryCheckoutError has been renamed to BetaManagedAgentsRepositoryCheckoutErrorObject
 */
export type BetaManagedAgentsRepositoryCheckoutError = BetaManagedAgentsRepositoryCheckoutErrorObject;

/**
 * @deprecated BetaManagedAgentsRepositoryCloneError has been renamed to BetaManagedAgentsRepositoryCloneErrorObject
 */
export type BetaManagedAgentsRepositoryCloneError = BetaManagedAgentsRepositoryCloneErrorObject;

/**
 * @deprecated BetaManagedAgentsWorkflowRunResultError has been renamed to BetaManagedAgentsWorkflowRunResultErrorObject
 */
export type BetaManagedAgentsWorkflowRunResultError = BetaManagedAgentsWorkflowRunResultErrorObject;

/**
 * @deprecated BetaManagedAgentsWorkflowRunError has been renamed to BetaManagedAgentsWorkflowRunErrorObject
 */
export type BetaManagedAgentsWorkflowRunError = BetaManagedAgentsWorkflowRunErrorObject;

/**
 * @deprecated BetaManagedAgentsTimeoutWorkflowRunError has been renamed to BetaManagedAgentsTimeoutWorkflowRunErrorObject
 */
export type BetaManagedAgentsTimeoutWorkflowRunError = BetaManagedAgentsTimeoutWorkflowRunErrorObject;

/**
 * @deprecated BetaManagedAgentsProgramWorkflowRunError has been renamed to BetaManagedAgentsProgramWorkflowRunErrorObject
 */
export type BetaManagedAgentsProgramWorkflowRunError = BetaManagedAgentsProgramWorkflowRunErrorObject;

/**
 * @deprecated BetaManagedAgentsUnknownWorkflowRunError has been renamed to BetaManagedAgentsUnknownWorkflowRunErrorObject
 */
export type BetaManagedAgentsUnknownWorkflowRunError = BetaManagedAgentsUnknownWorkflowRunErrorObject;

/**
 * @deprecated BetaManagedAgentsThreadLimitWorkflowRunError has been renamed to BetaManagedAgentsThreadLimitWorkflowRunErrorObject
 */
export type BetaManagedAgentsThreadLimitWorkflowRunError = BetaManagedAgentsThreadLimitWorkflowRunErrorObject;

/**
 * @deprecated BetaManagedAgentsMaxWorkflowRunsWorkflowRunError has been renamed to BetaManagedAgentsMaxWorkflowRunsWorkflowRunErrorObject
 */
export type BetaManagedAgentsMaxWorkflowRunsWorkflowRunError =
  BetaManagedAgentsMaxWorkflowRunsWorkflowRunErrorObject;

export interface EventListParams extends PageCursorParams {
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
   * event types.
   */
  types?: Array<BetaManagedAgentsSessionEventType>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;

  /**
   * Header param: Optional header to select the Workspace for this request. The
   * value is a Workspace ID (for example, `wrkspc_011CZkZaBF1tNoB5wlCeusgy`).
   *
   * Only needed for credentials that can act on more than one Workspace. A
   * credential that belongs to a specific Workspace may omit it; if sent, it must
   * match that Workspace.
   */
  workspace_id?: string;
}

export interface EventSendParams {
  /**
   * Body param: Events to send to the `session`.
   */
  events: Array<BetaManagedAgentsEventParams>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;

  /**
   * Header param: Optional header to select the Workspace for this request. The
   * value is a Workspace ID (for example, `wrkspc_011CZkZaBF1tNoB5wlCeusgy`).
   *
   * Only needed for credentials that can act on more than one Workspace. A
   * credential that belongs to a specific Workspace may omit it; if sent, it must
   * match that Workspace.
   */
  workspace_id?: string;
}

export interface EventStreamParams {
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
  event_deltas?: Array<SessionsAPI.BetaManagedAgentsDeltaType>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;

  /**
   * Header param: Optional header to select the Workspace for this request. The
   * value is a Workspace ID (for example, `wrkspc_011CZkZaBF1tNoB5wlCeusgy`).
   *
   * Only needed for credentials that can act on more than one Workspace. A
   * credential that belongs to a specific Workspace may omit it; if sent, it must
   * match that Workspace.
   */
  workspace_id?: string;
}

export { SessionToolRunner, type SessionToolRunnerOptions } from '../../../lib/tools/SessionToolRunner';

Events.SessionToolRunner = SessionToolRunner;

export declare namespace Events {
  export { SessionToolRunner };

  export {
    type BetaManagedAgentsAgentAutoEvaluatedPermission as BetaManagedAgentsAgentAutoEvaluatedPermission,
    type BetaManagedAgentsAgentAutoEvaluatedPermissionAllow as BetaManagedAgentsAgentAutoEvaluatedPermissionAllow,
    type BetaManagedAgentsAgentAutoEvaluatedPermissionAsk as BetaManagedAgentsAgentAutoEvaluatedPermissionAsk,
    type BetaManagedAgentsAgentAutoEvaluatedPermissionDeny as BetaManagedAgentsAgentAutoEvaluatedPermissionDeny,
    type BetaManagedAgentsAgentCustomToolUseEvent as BetaManagedAgentsAgentCustomToolUseEvent,
    type BetaManagedAgentsAgentEvaluatedPermission as BetaManagedAgentsAgentEvaluatedPermission,
    type BetaManagedAgentsAgentMCPSkillReadEvent as BetaManagedAgentsAgentMCPSkillReadEvent,
    type BetaManagedAgentsAgentMCPSkillReadResultEvent as BetaManagedAgentsAgentMCPSkillReadResultEvent,
    type BetaManagedAgentsAgentMCPToolResultEvent as BetaManagedAgentsAgentMCPToolResultEvent,
    type BetaManagedAgentsAgentMCPToolUseEvent as BetaManagedAgentsAgentMCPToolUseEvent,
    type BetaManagedAgentsAgentMessageEvent as BetaManagedAgentsAgentMessageEvent,
    type BetaManagedAgentsAgentThinkingEvent as BetaManagedAgentsAgentThinkingEvent,
    type BetaManagedAgentsAgentThreadContextCompactedEvent as BetaManagedAgentsAgentThreadContextCompactedEvent,
    type BetaManagedAgentsAgentThreadMessageReceivedEvent as BetaManagedAgentsAgentThreadMessageReceivedEvent,
    type BetaManagedAgentsAgentThreadMessageSentEvent as BetaManagedAgentsAgentThreadMessageSentEvent,
    type BetaManagedAgentsAgentToolEvaluation as BetaManagedAgentsAgentToolEvaluation,
    type BetaManagedAgentsAgentToolEvaluationAlwaysAllow as BetaManagedAgentsAgentToolEvaluationAlwaysAllow,
    type BetaManagedAgentsAgentToolEvaluationAlwaysAsk as BetaManagedAgentsAgentToolEvaluationAlwaysAsk,
    type BetaManagedAgentsAgentToolEvaluationAskOnce as BetaManagedAgentsAgentToolEvaluationAskOnce,
    type BetaManagedAgentsAgentToolEvaluationAuto as BetaManagedAgentsAgentToolEvaluationAuto,
    type BetaManagedAgentsAgentToolEvaluationPreviouslyConfirmed as BetaManagedAgentsAgentToolEvaluationPreviouslyConfirmed,
    type BetaManagedAgentsAgentToolResultEvent as BetaManagedAgentsAgentToolResultEvent,
    type BetaManagedAgentsAgentToolUseEvent as BetaManagedAgentsAgentToolUseEvent,
    type BetaManagedAgentsBase64DocumentSource as BetaManagedAgentsBase64DocumentSource,
    type BetaManagedAgentsBase64ImageSource as BetaManagedAgentsBase64ImageSource,
    type BetaManagedAgentsBillingErrorObject as BetaManagedAgentsBillingErrorObject,
    type BetaManagedAgentsCompactionLimitReachedErrorObject as BetaManagedAgentsCompactionLimitReachedErrorObject,
    type BetaManagedAgentsCredentialHostUnreachableErrorObject as BetaManagedAgentsCredentialHostUnreachableErrorObject,
    type BetaManagedAgentsDocumentBlock as BetaManagedAgentsDocumentBlock,
    type BetaManagedAgentsEventParams as BetaManagedAgentsEventParams,
    type BetaManagedAgentsFileDocumentSource as BetaManagedAgentsFileDocumentSource,
    type BetaManagedAgentsFileImageSource as BetaManagedAgentsFileImageSource,
    type BetaManagedAgentsFileNotFoundErrorObject as BetaManagedAgentsFileNotFoundErrorObject,
    type BetaManagedAgentsFileRubric as BetaManagedAgentsFileRubric,
    type BetaManagedAgentsFileRubricParams as BetaManagedAgentsFileRubricParams,
    type BetaManagedAgentsImageBlock as BetaManagedAgentsImageBlock,
    type BetaManagedAgentsImageDimensionsTooLargeErrorObject as BetaManagedAgentsImageDimensionsTooLargeErrorObject,
    type BetaManagedAgentsMaxWorkflowRunsWorkflowRunErrorObject as BetaManagedAgentsMaxWorkflowRunsWorkflowRunErrorObject,
    type BetaManagedAgentsMCPAuthenticationFailedErrorObject as BetaManagedAgentsMCPAuthenticationFailedErrorObject,
    type BetaManagedAgentsMCPConnectionFailedErrorObject as BetaManagedAgentsMCPConnectionFailedErrorObject,
    type BetaManagedAgentsMCPSkillDecision as BetaManagedAgentsMCPSkillDecision,
    type BetaManagedAgentsMCPSkillDecisionAllow as BetaManagedAgentsMCPSkillDecisionAllow,
    type BetaManagedAgentsMCPSkillDecisionAllowParams as BetaManagedAgentsMCPSkillDecisionAllowParams,
    type BetaManagedAgentsMCPSkillDecisionDeny as BetaManagedAgentsMCPSkillDecisionDeny,
    type BetaManagedAgentsMCPSkillDecisionDenyParams as BetaManagedAgentsMCPSkillDecisionDenyParams,
    type BetaManagedAgentsMCPSkillDecisionParams as BetaManagedAgentsMCPSkillDecisionParams,
    type BetaManagedAgentsMCPSkillsSkippedErrorObject as BetaManagedAgentsMCPSkillsSkippedErrorObject,
    type BetaManagedAgentsMediaDownloadFailedErrorObject as BetaManagedAgentsMediaDownloadFailedErrorObject,
    type BetaManagedAgentsMediaProcessingFailedErrorObject as BetaManagedAgentsMediaProcessingFailedErrorObject,
    type BetaManagedAgentsMediaRejectedErrorObject as BetaManagedAgentsMediaRejectedErrorObject,
    type BetaManagedAgentsModelOverloadedErrorObject as BetaManagedAgentsModelOverloadedErrorObject,
    type BetaManagedAgentsModelRateLimitedErrorObject as BetaManagedAgentsModelRateLimitedErrorObject,
    type BetaManagedAgentsModelRequestFailedErrorObject as BetaManagedAgentsModelRequestFailedErrorObject,
    type BetaManagedAgentsPlainTextDocumentSource as BetaManagedAgentsPlainTextDocumentSource,
    type BetaManagedAgentsProgramWorkflowRunErrorObject as BetaManagedAgentsProgramWorkflowRunErrorObject,
    type BetaManagedAgentsRedactedBlock as BetaManagedAgentsRedactedBlock,
    type BetaManagedAgentsRepositoryAuthenticationErrorObject as BetaManagedAgentsRepositoryAuthenticationErrorObject,
    type BetaManagedAgentsRepositoryCheckoutErrorObject as BetaManagedAgentsRepositoryCheckoutErrorObject,
    type BetaManagedAgentsRepositoryCloneErrorObject as BetaManagedAgentsRepositoryCloneErrorObject,
    type BetaManagedAgentsRepositoryForbiddenErrorObject as BetaManagedAgentsRepositoryForbiddenErrorObject,
    type BetaManagedAgentsRepositoryNotFoundErrorObject as BetaManagedAgentsRepositoryNotFoundErrorObject,
    type BetaManagedAgentsRetryStatusExhausted as BetaManagedAgentsRetryStatusExhausted,
    type BetaManagedAgentsRetryStatusRetrying as BetaManagedAgentsRetryStatusRetrying,
    type BetaManagedAgentsRetryStatusTerminal as BetaManagedAgentsRetryStatusTerminal,
    type BetaManagedAgentsSearchResultBlock as BetaManagedAgentsSearchResultBlock,
    type BetaManagedAgentsSearchResultCitations as BetaManagedAgentsSearchResultCitations,
    type BetaManagedAgentsSearchResultContent as BetaManagedAgentsSearchResultContent,
    type BetaManagedAgentsSendSessionEvents as BetaManagedAgentsSendSessionEvents,
    type BetaManagedAgentsSessionBudgetReached as BetaManagedAgentsSessionBudgetReached,
    type BetaManagedAgentsSessionDeletedEvent as BetaManagedAgentsSessionDeletedEvent,
    type BetaManagedAgentsSessionEndTurn as BetaManagedAgentsSessionEndTurn,
    type BetaManagedAgentsSessionErrorEvent as BetaManagedAgentsSessionErrorEvent,
    type BetaManagedAgentsSessionEvent as BetaManagedAgentsSessionEvent,
    type BetaManagedAgentsSessionEventType as BetaManagedAgentsSessionEventType,
    type BetaManagedAgentsSessionRefusal as BetaManagedAgentsSessionRefusal,
    type BetaManagedAgentsSessionRefusalStopDetails as BetaManagedAgentsSessionRefusalStopDetails,
    type BetaManagedAgentsSessionRequiresAction as BetaManagedAgentsSessionRequiresAction,
    type BetaManagedAgentsSessionRetriesExhausted as BetaManagedAgentsSessionRetriesExhausted,
    type BetaManagedAgentsSessionStatusIdleEvent as BetaManagedAgentsSessionStatusIdleEvent,
    type BetaManagedAgentsSessionStatusRescheduledEvent as BetaManagedAgentsSessionStatusRescheduledEvent,
    type BetaManagedAgentsSessionStatusRunningEvent as BetaManagedAgentsSessionStatusRunningEvent,
    type BetaManagedAgentsSessionStatusTerminatedEvent as BetaManagedAgentsSessionStatusTerminatedEvent,
    type BetaManagedAgentsSessionThreadCreatedEvent as BetaManagedAgentsSessionThreadCreatedEvent,
    type BetaManagedAgentsSessionThreadStatusIdleEvent as BetaManagedAgentsSessionThreadStatusIdleEvent,
    type BetaManagedAgentsSessionThreadStatusRescheduledEvent as BetaManagedAgentsSessionThreadStatusRescheduledEvent,
    type BetaManagedAgentsSessionThreadStatusRunningEvent as BetaManagedAgentsSessionThreadStatusRunningEvent,
    type BetaManagedAgentsSessionThreadStatusTerminatedEvent as BetaManagedAgentsSessionThreadStatusTerminatedEvent,
    type BetaManagedAgentsSessionUsageSnapshot as BetaManagedAgentsSessionUsageSnapshot,
    type BetaManagedAgentsSpanModelRequestEndEvent as BetaManagedAgentsSpanModelRequestEndEvent,
    type BetaManagedAgentsSpanModelRequestStartEvent as BetaManagedAgentsSpanModelRequestStartEvent,
    type BetaManagedAgentsSpanModelUsage as BetaManagedAgentsSpanModelUsage,
    type BetaManagedAgentsSpanOutcomeEvaluationEndEvent as BetaManagedAgentsSpanOutcomeEvaluationEndEvent,
    type BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent as BetaManagedAgentsSpanOutcomeEvaluationOngoingEvent,
    type BetaManagedAgentsSpanOutcomeEvaluationStartEvent as BetaManagedAgentsSpanOutcomeEvaluationStartEvent,
    type BetaManagedAgentsStreamSessionEvents as BetaManagedAgentsStreamSessionEvents,
    type BetaManagedAgentsSystemMessageEventParams as BetaManagedAgentsSystemMessageEventParams,
    type BetaManagedAgentsTextBlock as BetaManagedAgentsTextBlock,
    type BetaManagedAgentsTextRubric as BetaManagedAgentsTextRubric,
    type BetaManagedAgentsTextRubricParams as BetaManagedAgentsTextRubricParams,
    type BetaManagedAgentsThreadLimitWorkflowRunErrorObject as BetaManagedAgentsThreadLimitWorkflowRunErrorObject,
    type BetaManagedAgentsTimeoutWorkflowRunErrorObject as BetaManagedAgentsTimeoutWorkflowRunErrorObject,
    type BetaManagedAgentsToolUseLimitReachedErrorObject as BetaManagedAgentsToolUseLimitReachedErrorObject,
    type BetaManagedAgentsUnknownErrorObject as BetaManagedAgentsUnknownErrorObject,
    type BetaManagedAgentsUnknownWorkflowRunErrorObject as BetaManagedAgentsUnknownWorkflowRunErrorObject,
    type BetaManagedAgentsURLDocumentSource as BetaManagedAgentsURLDocumentSource,
    type BetaManagedAgentsURLImageSource as BetaManagedAgentsURLImageSource,
    type BetaManagedAgentsUserCustomToolResultEvent as BetaManagedAgentsUserCustomToolResultEvent,
    type BetaManagedAgentsUserCustomToolResultEventParams as BetaManagedAgentsUserCustomToolResultEventParams,
    type BetaManagedAgentsUserDefineOutcomeEvent as BetaManagedAgentsUserDefineOutcomeEvent,
    type BetaManagedAgentsUserDefineOutcomeEventParams as BetaManagedAgentsUserDefineOutcomeEventParams,
    type BetaManagedAgentsUserInterruptEvent as BetaManagedAgentsUserInterruptEvent,
    type BetaManagedAgentsUserInterruptEventParams as BetaManagedAgentsUserInterruptEventParams,
    type BetaManagedAgentsUserMCPSkillConfirmationEvent as BetaManagedAgentsUserMCPSkillConfirmationEvent,
    type BetaManagedAgentsUserMCPSkillConfirmationEventParams as BetaManagedAgentsUserMCPSkillConfirmationEventParams,
    type BetaManagedAgentsUserMessageEvent as BetaManagedAgentsUserMessageEvent,
    type BetaManagedAgentsUserMessageEventParams as BetaManagedAgentsUserMessageEventParams,
    type BetaManagedAgentsUserToolConfirmationEvent as BetaManagedAgentsUserToolConfirmationEvent,
    type BetaManagedAgentsUserToolConfirmationEventParams as BetaManagedAgentsUserToolConfirmationEventParams,
    type BetaManagedAgentsUserToolResultEventParams as BetaManagedAgentsUserToolResultEventParams,
    type BetaManagedAgentsWorkflowRunCreatedEvent as BetaManagedAgentsWorkflowRunCreatedEvent,
    type BetaManagedAgentsWorkflowRunErrorEvent as BetaManagedAgentsWorkflowRunErrorEvent,
    type BetaManagedAgentsWorkflowRunErrorObject as BetaManagedAgentsWorkflowRunErrorObject,
    type BetaManagedAgentsWorkflowRunPhase as BetaManagedAgentsWorkflowRunPhase,
    type BetaManagedAgentsWorkflowRunPhaseEndedEvent as BetaManagedAgentsWorkflowRunPhaseEndedEvent,
    type BetaManagedAgentsWorkflowRunPhaseStartedEvent as BetaManagedAgentsWorkflowRunPhaseStartedEvent,
    type BetaManagedAgentsWorkflowRunResult as BetaManagedAgentsWorkflowRunResult,
    type BetaManagedAgentsWorkflowRunResultCompleted as BetaManagedAgentsWorkflowRunResultCompleted,
    type BetaManagedAgentsWorkflowRunResultErrorObject as BetaManagedAgentsWorkflowRunResultErrorObject,
    type BetaManagedAgentsWorkflowRunResultStopped as BetaManagedAgentsWorkflowRunResultStopped,
    type BetaManagedAgentsWorkflowRunStatusEndedEvent as BetaManagedAgentsWorkflowRunStatusEndedEvent,
    type BetaManagedAgentsWorkflowRunStatusIdleEvent as BetaManagedAgentsWorkflowRunStatusIdleEvent,
    type BetaManagedAgentsWorkflowRunStatusRunningEvent as BetaManagedAgentsWorkflowRunStatusRunningEvent,
    type BetaManagedAgentsUnknownError as BetaManagedAgentsUnknownError,
    type BetaManagedAgentsModelOverloadedError as BetaManagedAgentsModelOverloadedError,
    type BetaManagedAgentsModelRateLimitedError as BetaManagedAgentsModelRateLimitedError,
    type BetaManagedAgentsModelRequestFailedError as BetaManagedAgentsModelRequestFailedError,
    type BetaManagedAgentsMCPConnectionFailedError as BetaManagedAgentsMCPConnectionFailedError,
    type BetaManagedAgentsMCPAuthenticationFailedError as BetaManagedAgentsMCPAuthenticationFailedError,
    type BetaManagedAgentsBillingError as BetaManagedAgentsBillingError,
    type BetaManagedAgentsToolUseLimitReachedError as BetaManagedAgentsToolUseLimitReachedError,
    type BetaManagedAgentsCompactionLimitReachedError as BetaManagedAgentsCompactionLimitReachedError,
    type BetaManagedAgentsCredentialHostUnreachableError as BetaManagedAgentsCredentialHostUnreachableError,
    type BetaManagedAgentsRepositoryAuthenticationError as BetaManagedAgentsRepositoryAuthenticationError,
    type BetaManagedAgentsRepositoryForbiddenError as BetaManagedAgentsRepositoryForbiddenError,
    type BetaManagedAgentsRepositoryNotFoundError as BetaManagedAgentsRepositoryNotFoundError,
    type BetaManagedAgentsRepositoryCheckoutError as BetaManagedAgentsRepositoryCheckoutError,
    type BetaManagedAgentsRepositoryCloneError as BetaManagedAgentsRepositoryCloneError,
    type BetaManagedAgentsWorkflowRunResultError as BetaManagedAgentsWorkflowRunResultError,
    type BetaManagedAgentsWorkflowRunError as BetaManagedAgentsWorkflowRunError,
    type BetaManagedAgentsTimeoutWorkflowRunError as BetaManagedAgentsTimeoutWorkflowRunError,
    type BetaManagedAgentsProgramWorkflowRunError as BetaManagedAgentsProgramWorkflowRunError,
    type BetaManagedAgentsUnknownWorkflowRunError as BetaManagedAgentsUnknownWorkflowRunError,
    type BetaManagedAgentsThreadLimitWorkflowRunError as BetaManagedAgentsThreadLimitWorkflowRunError,
    type BetaManagedAgentsMaxWorkflowRunsWorkflowRunError as BetaManagedAgentsMaxWorkflowRunsWorkflowRunError,
    type BetaManagedAgentsSessionEventsPageCursor as BetaManagedAgentsSessionEventsPageCursor,
    type EventListParams as EventListParams,
    type EventSendParams as EventSendParams,
    type EventStreamParams as EventStreamParams,
  };
}

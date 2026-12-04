import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as AgentsAPI from '../../agents/agents';
import * as SessionsAPI from '../../sessions/sessions';
import * as BedrockAgentsAPI from '../agents/agents';
import * as EventsAPI from './events';
import {
  BedrockEventListParams,
  BedrockEventSendParams,
  BedrockEventStreamParams,
  BedrockEvents,
  BetaManagedAgentsBedrockAgentMCPElicitationEvent,
  BetaManagedAgentsBedrockAgentMCPToolResultEvent,
  BetaManagedAgentsBedrockAgentToolResultEvent,
  BetaManagedAgentsBedrockDocumentBlock,
  BetaManagedAgentsBedrockDocumentSource,
  BetaManagedAgentsBedrockEventParams,
  BetaManagedAgentsBedrockImageBlock,
  BetaManagedAgentsBedrockInputEvent,
  BetaManagedAgentsBedrockMCPElicitationAccept,
  BetaManagedAgentsBedrockMCPElicitationCancel,
  BetaManagedAgentsBedrockMCPElicitationDecline,
  BetaManagedAgentsBedrockMCPElicitationResponse,
  BetaManagedAgentsBedrockMCPElicitationURLRequest,
  BetaManagedAgentsBedrockSessionErrorEvent,
  BetaManagedAgentsBedrockSessionEvent,
  BetaManagedAgentsBedrockSessionEventType,
  BetaManagedAgentsBedrockSessionEventsPageCursor,
  BetaManagedAgentsBedrockUserContentBlock,
  BetaManagedAgentsBedrockUserCustomToolResultEvent,
  BetaManagedAgentsBedrockUserDefineOutcomeEvent,
  BetaManagedAgentsBedrockUserInterruptEvent,
  BetaManagedAgentsBedrockUserMCPElicitationResponseEvent,
  BetaManagedAgentsBedrockUserMCPElicitationResponseEventParams,
  BetaManagedAgentsBedrockUserMessageEvent,
  BetaManagedAgentsBedrockUserMessageEventParams,
  BetaManagedAgentsBedrockUserToolConfirmationEvent,
  BetaManagedAgentsMountPathConflictErrorObject,
  BetaManagedAgentsS3AccessDeniedErrorObject,
  BetaManagedAgentsS3CopyErrorObject,
  BetaManagedAgentsS3MountErrorObject,
  BetaManagedAgentsS3NotFoundErrorObject,
  BetaManagedAgentsSendBedrockSessionEvents,
  BetaManagedAgentsStreamBedrockSessionEvents,
  BetaManagedAgentsWorkingDirectoryErrorObject,
} from './events';
import * as ThreadsAPI from './threads/threads';
import {
  BedrockThreadArchiveParams,
  BedrockThreadListParams,
  BedrockThreadRetrieveParams,
  BedrockThreads,
  BetaManagedAgentsBedrockSessionThread,
  BetaManagedAgentsBedrockSessionThreadsPageCursor,
  BetaManagedAgentsStreamBedrockSessionThreadEvents,
} from './threads/threads';
import { APIPromise } from '../../../../core/api-promise';
import {
  BidirectionalPageCursor,
  type BidirectionalPageCursorParams,
  PagePromise,
} from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startApiCallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class BedrockSessions extends APIResource {
  events: EventsAPI.BedrockEvents = new EventsAPI.BedrockEvents(this._client);
  threads: ThreadsAPI.BedrockThreads = new ThreadsAPI.BedrockThreads(this._client);

  /**
   * Creates a session. In a session that has an `s3_mount` or `s3_object` resource,
   * `initial_events` start the sandbox, and the request does not wait for it: if the
   * sandbox does not start, the session is still created. In such a session,
   * `session.error` events report a failed mount or copy, or a `working_directory`
   * that cannot be created, and can report other causes. Messages the session
   * accepted in `initial_events` are kept if the sandbox does not start, so do not
   * send them again. In a session with no S3 resource and no S3 skills folder, a
   * request with `initial_events` can wait for the sandbox and fail if it does not
   * start.
   */
  create(
    params: BedrockSessionCreateParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockSession> {
    const { betas, ...body } = params;
    const request = {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
    };
    return this._client.post('/v1/sessions', {
      ...request,
      __span: startApiCallSpan(this._client, 'anthropic.sessions.create', options, {
        route: '/v1/sessions',
        createdIDAttribute: 'anthropic.session.id',
        request,
      }),
    });
  }

  /**
   * Get Session
   */
  retrieve(
    sessionID: string,
    params: BedrockSessionRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockSession> {
    const { betas } = params ?? {};
    return this._client.get(path`/v1/sessions/${sessionID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.sessions.retrieve', options, {
        route: '/v1/sessions/{session_id}',
        attributes: { 'anthropic.session.id': sessionID },
      }),
    });
  }

  /**
   * Update Session
   */
  update(
    sessionID: string,
    params: BedrockSessionUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockSession> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/sessions/${sessionID}`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.sessions.update', options, {
        route: '/v1/sessions/{session_id}',
        attributes: { 'anthropic.session.id': sessionID },
      }),
    });
  }

  /**
   * List Sessions
   */
  list(
    params: BedrockSessionListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<
    BetaManagedAgentsBedrockSessionListItemsBidirectionalPageCursor,
    BetaManagedAgentsBedrockSessionListItem
  > {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      '/v1/sessions',
      BidirectionalPageCursor<BetaManagedAgentsBedrockSessionListItem>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startApiCallSpan(this._client, 'anthropic.sessions.list', options, {
          route: '/v1/sessions',
          queryParams: [
            'agent_id',
            'agent_version',
            'created_at[gt]',
            'created_at[gte]',
            'created_at[lt]',
            'created_at[lte]',
            'created_by_me',
            'include_archived',
            'limit',
            'memory_store_id',
            'order',
            'page',
            'statuses',
          ],
        }),
      },
    );
  }

  /**
   * Delete Session
   */
  delete(
    sessionID: string,
    params: BedrockSessionDeleteParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<SessionsAPI.BetaManagedAgentsDeletedSession> {
    const { betas } = params ?? {};
    return this._client.delete(path`/v1/sessions/${sessionID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.sessions.delete', options, {
        route: '/v1/sessions/{session_id}',
        attributes: { 'anthropic.session.id': sessionID },
      }),
    });
  }

  /**
   * Archive Session
   */
  archive(
    sessionID: string,
    params: BedrockSessionArchiveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockSession> {
    const { betas } = params ?? {};
    return this._client.post(path`/v1/sessions/${sessionID}/archive`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.sessions.archive', options, {
        route: '/v1/sessions/{session_id}/archive',
        attributes: { 'anthropic.session.id': sessionID },
      }),
    });
  }
}

export type BetaManagedAgentsBedrockSessionListItemsBidirectionalPageCursor =
  BidirectionalPageCursor<BetaManagedAgentsBedrockSessionListItem>;

/**
 * Reference to an `agent` plus optional configuration overrides. Each provided
 * field replaces the agent's value for this session; the agent resource is
 * unchanged.
 */
export interface BetaManagedAgentsBedrockAgentWithOverridesParams {
  /**
   * The `agent` ID.
   */
  id: string;

  type: 'agent_with_overrides';

  /**
   * Replacement MCP server list. Full replacement: the provided array becomes the
   * MCP servers. Send an empty array or null to clear; omit to preserve the agent's
   * servers. Maximum 20.
   */
  mcp_servers?: Array<BedrockAgentsAPI.BetaManagedAgentsAWSAgentCoreGatewayMCPServerParams> | null;

  /**
   * Replacement model. Amazon Bedrock takes an inference profile ID, such as
   * `us.anthropic.claude-sonnet-5-5`. The prefix of the ID, such as `us.`, `eu.` or
   * `global.`, decides where the model runs. Amazon Bedrock refuses these with a 400
   * error: a Claude model name (`claude-sonnet-5-5`), an ID with no geography prefix
   * (`anthropic.claude-sonnet-5-5`) and an inference profile ARN. Send the inference
   * profile ID as a string, or as `id` in an object. Omit to use the agent's model.
   */
  model?: string | BedrockAgentsAPI.BetaManagedAgentsBedrockModelConfigParams;

  /**
   * Replacement list of skills folders. Full replacement: the provided array becomes
   * the skills. Send an empty array or null to clear; omit to preserve the agent's
   * skills. Maximum 20.
   */
  skills?: Array<BedrockAgentsAPI.BetaManagedAgentsSandboxSkillParams> | null;

  /**
   * Replacement system prompt. Up to 100,000 characters. Set to null to clear the
   * agent's system prompt; omit to preserve it.
   */
  system?: string | null;

  /**
   * Replacement tool list. Full replacement: the provided array becomes the tool
   * configuration. Send an empty array or null to clear; omit to preserve the
   * agent's tools. Maximum 128. `web_fetch` and `web_search` are not supported on
   * Amazon Bedrock: a `configs` entry that names either fails with a 400 error.
   */
  tools?: Array<BedrockAgentsAPI.BetaManagedAgentsBedrockAgentToolParams> | null;

  /**
   * The specific `agent` version to use. Omit, or send null, to use the latest
   * version.
   */
  version?: number | null;
}

export type BetaManagedAgentsBedrockDeltaType = 'agent.message' | 'agent.thinking';

/**
 * A memory store attached to an agent session on Amazon Bedrock. `name` and
 * `description` are copied from the memory store when the session is created.
 */
export interface BetaManagedAgentsBedrockMemoryStoreResource {
  /**
   * Unique identifier of the resource.
   */
  id: string;

  /**
   * Access mode for the store. `read_write` if the request didn't set it.
   */
  access: 'read_write' | 'read_only';

  /**
   * When the resource was created.
   */
  created_at: string;

  /**
   * Description of the memory store when the session was created. Empty string when
   * the store has none.
   */
  description: string;

  /**
   * Per-attachment guidance for the agent on how to use this store. Null if unset.
   */
  instructions: string | null;

  /**
   * ID of the attached memory store (`memstore_...`).
   */
  memory_store_id: string;

  /**
   * Display name of the memory store when the session was created.
   */
  name: string;

  type: 'memory_store';

  /**
   * When the resource was last updated.
   */
  updated_at: string;
}

/**
 * A Managed Agents `session` on Amazon Bedrock.
 */
export interface BetaManagedAgentsBedrockSession {
  /**
   * Unique identifier of the session.
   */
  id: string;

  /**
   * The session's copy of its agent.
   */
  agent: BetaManagedAgentsBedrockSessionAgent;

  /**
   * When the session was archived. Null if not archived.
   */
  archived_at: string | null;

  /**
   * The session's enforced spend ceiling, or null when no budget is set. The field
   * can also be absent: read that as no budget.
   */
  budget: SessionsAPI.BetaManagedAgentsBudgetLimit | null;

  /**
   * When the session was created.
   */
  created_at: string;

  /**
   * The caller that created the session. Null when no creator was recorded.
   */
  created_by: BedrockAgentsAPI.BetaManagedAgentsCallerIdentity | null;

  /**
   * ARN of the sandbox where the session's built-in tools run.
   */
  environment_id: string;

  /**
   * Arbitrary key-value metadata.
   */
  metadata: { [key: string]: string };

  /**
   * Per-outcome evaluation state. Amazon Bedrock does not support outcomes, so the
   * list is empty unless the session already holds one.
   */
  outcome_evaluations: Array<SessionsAPI.BetaManagedAgentsOutcomeEvaluationResource>;

  /**
   * ARN of the session itself, not of an IAM role. It never changes. Null for a
   * session that was created without one.
   */
  resource_arn: string | null;

  /**
   * Resources of the session's sandbox. They cannot be changed after the session is
   * created.
   */
  resources: Array<BetaManagedAgentsBedrockSessionResource>;

  /**
   * Timing statistics for the session.
   */
  stats: SessionsAPI.BetaManagedAgentsSessionStats;

  /**
   * Current status of the session.
   *
   * - `rescheduling` - Transient error occurred, retrying automatically.
   * - `running` - Agent is actively executing.
   * - `idle` - Agent is waiting for input, including user messages or tool
   *   confirmations. Sessions start in idle.
   * - `terminated` - Session has ended, either due to an error or completion.
   */
  status: 'rescheduling' | 'running' | 'idle' | 'terminated';

  /**
   * Human-readable session title. Null until set.
   */
  title: string | null;

  type: 'session';

  /**
   * When the session was last updated.
   */
  updated_at: string;

  /**
   * Cumulative token usage for the session.
   */
  usage: SessionsAPI.BetaManagedAgentsSessionUsage;

  /**
   * Absolute path in the sandbox where the session's built-in tools start.
   */
  working_directory: string;

  /**
   * The IAM role that the session runs as, as an object:
   * `{"type": "aws_role", "role_arn": "<role ARN>"}`. The role is set when the
   * session is created and does not change. It is not the execution role of the
   * sandbox that `environment_id` names. This field is null only for a session that
   * was stored with no role, which no request can create.
   */
  execution_identity?: AgentsAPI.BetaManagedAgentsAWSRoleExecutionIdentity | null;
}

/**
 * Resolved `agent` definition for a `session` on Amazon Bedrock. Snapshot of the
 * `agent` at `session` creation time.
 */
export interface BetaManagedAgentsBedrockSessionAgent {
  /**
   * Unique identifier of the agent.
   */
  id: string;

  /**
   * Description of what the agent does. Null if unset.
   */
  description: string | null;

  /**
   * MCP servers the agent connects to.
   */
  mcp_servers: Array<BedrockAgentsAPI.BetaManagedAgentsAWSAgentCoreGatewayMCPServer>;

  /**
   * Model the agent uses.
   */
  model: AgentsAPI.BetaManagedAgentsModelConfig;

  /**
   * Resolved multiagent orchestration configuration. Null when the agent is
   * single-threaded.
   */
  multiagent: BetaManagedAgentsBedrockSessionMultiagentCoordinator | null;

  /**
   * Human-readable name of the agent.
   */
  name: string;

  /**
   * Folders of skills available to the agent, with `{session_id}` filled in.
   */
  skills: Array<BedrockAgentsAPI.BetaManagedAgentsSandboxSkill>;

  /**
   * System prompt. Null if unset.
   */
  system: string | null;

  /**
   * Tool configurations available to the agent.
   */
  tools: Array<BedrockAgentsAPI.BetaManagedAgentsBedrockAgentTool>;

  type: 'agent';

  /**
   * Version of the agent the session was created from.
   */
  version: number;
}

/**
 * Mid-session agent configuration update. Only `tools` and `mcp_servers` are
 * updatable. Full replacement: the provided array becomes the new value. To
 * preserve existing entries, GET the session, modify the array, and POST it back.
 */
export interface BetaManagedAgentsBedrockSessionAgentUpdate {
  /**
   * Replacement MCP server list. Full replacement: the provided array becomes the
   * new value. Send an empty array or null to clear; omit to preserve.
   */
  mcp_servers?: Array<BedrockAgentsAPI.BetaManagedAgentsAWSAgentCoreGatewayMCPServerParams> | null;

  /**
   * Replacement tool list. Full replacement: the provided array becomes the new
   * value. Send an empty array or null to clear; omit to preserve. `web_fetch` and
   * `web_search` are not supported on Amazon Bedrock: a `configs` entry that names
   * either fails with a 400 error.
   */
  tools?: Array<BedrockAgentsAPI.BetaManagedAgentsBedrockAgentToolParams> | null;
}

/**
 * A Managed Agents `session` on Amazon Bedrock, as the list of sessions returns
 * it. This type has only these fields. Of a session's resources, a list shows only
 * the memory stores, each as its type tag and two IDs. To read the other fields,
 * such as `metadata`, `stats`, the full `agent` and every resource in full,
 * retrieve the session by its `id`.
 */
export interface BetaManagedAgentsBedrockSessionListItem {
  /**
   * Unique identifier of the session.
   */
  id: string;

  /**
   * The ID and the version of the agent that the session was created from. Retrieve
   * the session to read its copy of the agent.
   */
  agent: BetaManagedAgentsBedrockSessionListItemAgent;

  /**
   * When the session was archived. Null if not archived.
   */
  archived_at: string | null;

  /**
   * When the session was created.
   */
  created_at: string;

  /**
   * True when the caller that made this list request created the session. Otherwise
   * false.
   */
  created_by_me: boolean;

  /**
   * ARN of the session itself, not of an IAM role. It never changes. Null for a
   * session that was created without one.
   */
  resource_arn: string | null;

  /**
   * The session's memory store resources, each as its type tag and two IDs. A list
   * shows no other kind of resource: a session whose resources are all of other
   * kinds has an empty list here. Retrieve the session to read every resource in
   * full.
   */
  resources: Array<BetaManagedAgentsBedrockSessionListItemMemoryStoreResource>;

  /**
   * Current status of the session.
   *
   * - `rescheduling` - Transient error occurred, retrying automatically.
   * - `running` - Agent is actively executing.
   * - `idle` - Agent is waiting for input, including user messages or tool
   *   confirmations. Sessions start in idle.
   * - `terminated` - Session has ended, either due to an error or completion.
   */
  status: 'rescheduling' | 'running' | 'idle' | 'terminated';

  /**
   * Human-readable session title. Null until set.
   */
  title: string | null;

  type: 'session';

  /**
   * When the session was last updated.
   */
  updated_at: string;

  /**
   * Cumulative token usage for the session. A list returns only `input_tokens` and
   * `output_tokens`.
   */
  usage: BetaManagedAgentsBedrockSessionListItemUsage | null;
}

/**
 * The agent of a `session` in the list of sessions on Amazon Bedrock: its ID and
 * version only.
 */
export interface BetaManagedAgentsBedrockSessionListItemAgent {
  /**
   * Unique identifier of the agent.
   */
  id: string;

  /**
   * Version of the agent the session was created from.
   */
  version: number;
}

/**
 * A memory store attached to a `session`, as the list of sessions on Amazon
 * Bedrock returns it: the type tag and the two IDs only. Retrieve the session to
 * read the resource's other fields.
 */
export interface BetaManagedAgentsBedrockSessionListItemMemoryStoreResource {
  /**
   * Unique identifier of the resource.
   */
  id: string;

  /**
   * ID of the attached memory store (`memstore_...`).
   */
  memory_store_id: string;

  type: 'memory_store';
}

/**
 * Cumulative token usage for a `session` in the list of sessions on Amazon
 * Bedrock: the input and output token counts only. Retrieve the session to read
 * the other counts.
 */
export interface BetaManagedAgentsBedrockSessionListItemUsage {
  /**
   * Total input tokens consumed across all turns.
   */
  input_tokens?: number;

  /**
   * Total output tokens generated across all turns.
   */
  output_tokens?: number;
}

/**
 * Resolved coordinator topology with full agent definitions for each roster
 * member.
 */
export interface BetaManagedAgentsBedrockSessionMultiagentCoordinator {
  /**
   * Full `agent` definitions the coordinator may spawn as session threads.
   */
  agents: Array<BetaManagedAgentsBedrockSessionThreadAgent>;

  type: 'coordinator';
}

/**
 * A resource of a session's sandbox on Amazon Bedrock, as returned in API
 * responses.
 */
export type BetaManagedAgentsBedrockSessionResource =
  | BetaManagedAgentsBedrockMemoryStoreResource
  | BetaManagedAgentsS3MountResource
  | BetaManagedAgentsS3ObjectResource
  | BetaManagedAgentsSandboxPathResource;

/**
 * A resource for a session's sandbox on Amazon Bedrock. With any type but
 * `memory_store`, the session's agent must have the `read` tool enabled, or the
 * create-session request fails with a 400 error.
 */
export type BetaManagedAgentsBedrockSessionResourceParams =
  | SessionsAPI.BetaManagedAgentsMemoryStoreResourceParam
  | BetaManagedAgentsS3MountResourceParams
  | BetaManagedAgentsS3ObjectResourceParams
  | BetaManagedAgentsSandboxPathResourceParams;

/**
 * Resolved `agent` definition for a single `session_thread` on Amazon Bedrock.
 * Snapshot of the agent at thread creation time. The multiagent roster is not
 * repeated here; read it from the session's `agent`.
 */
export interface BetaManagedAgentsBedrockSessionThreadAgent {
  /**
   * Unique identifier of the agent.
   */
  id: string;

  /**
   * Description of what the agent does. Null if unset.
   */
  description: string | null;

  /**
   * MCP servers the agent connects to.
   */
  mcp_servers: Array<BedrockAgentsAPI.BetaManagedAgentsAWSAgentCoreGatewayMCPServer>;

  /**
   * Model the agent uses.
   */
  model: AgentsAPI.BetaManagedAgentsModelConfig;

  /**
   * Human-readable name of the agent.
   */
  name: string;

  /**
   * Folders of skills available to the agent, with `{session_id}` filled in.
   */
  skills: Array<BedrockAgentsAPI.BetaManagedAgentsSandboxSkill>;

  /**
   * System prompt. Null if unset.
   */
  system: string | null;

  /**
   * Tool configurations available to the agent.
   */
  tools: Array<BedrockAgentsAPI.BetaManagedAgentsBedrockAgentTool>;

  type: 'agent';

  /**
   * Version of the agent the snapshot was taken from.
   */
  version: number;
}

/**
 * Emitted when a session update changed at least one field. The new configuration
 * applies from the next turn.
 */
export interface BetaManagedAgentsBedrockSessionUpdatedEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * Timestamp when the update was applied.
   */
  processed_at: string;

  /**
   * The caller that made the update. Null when none was recorded.
   */
  sent_by: BedrockAgentsAPI.BetaManagedAgentsCallerIdentity | null;

  type: 'session.updated';

  /**
   * The session's effective agent configuration after the update. Present only when
   * the update changed `agent` (tools or mcp_servers); when present it is the full
   * materialised snapshot, not a diff.
   */
  agent?: BetaManagedAgentsBedrockSessionAgent;

  /**
   * The session's budget after the update: the new budget when set or replaced, or
   * null when the update removed it. Present only when the update changed the
   * budget.
   */
  budget?: SessionsAPI.BetaManagedAgentsBudgetLimit | null;

  /**
   * The session's full metadata after the update, when this field has entries. If
   * the field is absent or `{}`, the metadata did not change or was cleared. To get
   * the metadata, read the session.
   */
  metadata?: { [key: string]: string };

  /**
   * The session's new title. Present only when the update changed it.
   */
  title?: string;
}

/**
 * A mid-conversation system message event. Carries system-role content that is
 * appended to the session as a `role: "system"` turn.
 */
export interface BetaManagedAgentsBedrockSystemMessageEvent {
  /**
   * Unique identifier for this event.
   */
  id: string;

  /**
   * System content blocks. Text-only.
   */
  content: Array<SessionsAPI.BetaManagedAgentsSystemContentBlock>;

  /**
   * The caller that sent this event. Null when no sender was recorded.
   */
  sent_by: BedrockAgentsAPI.BetaManagedAgentsCallerIdentity | null;

  type: 'system.message';

  /**
   * Timestamp when this system message was processed. Omitted while the event is
   * queued.
   */
  processed_at?: string;
}

/**
 * An S3 folder mounted into the session's sandbox.
 */
export interface BetaManagedAgentsS3MountResource {
  /**
   * Unique identifier of the resource.
   */
  id: string;

  /**
   * When the resource was created.
   */
  created_at: string;

  /**
   * What the folder holds. Null if unset.
   */
  description: string | null;

  /**
   * How the agent should use the folder. Null if unset.
   */
  instructions: string | null;

  /**
   * Whether the agent writes finished work here.
   */
  is_output: boolean;

  /**
   * The mode the folder is mounted in each time the sandbox starts, as set when the
   * session was created. It does not report the folder's current mode.
   */
  mount_as: 'read_write' | 'read_only';

  /**
   * Where the folder is mounted in the sandbox.
   */
  mount_path: string;

  /**
   * AWS Region of the bucket.
   */
  region: string;

  /**
   * The S3 folder, with `{session_id}` filled in and exactly one trailing `/`.
   */
  s3_uri: string;

  type: 's3_mount';

  /**
   * When the resource was last updated.
   */
  updated_at: string;
}

/**
 * An S3 folder to mount into the session's sandbox. It is mounted each time the
 * sandbox starts. S3 folders and files must be turned on for your account (ask
 * your AWS contact), or the create-session request fails with a 400 error. The
 * session's `environment_id` must name an AgentCore Runtime on platform version
 * V2, or an endpoint of one, and that runtime's image must be able to mount S3
 * folders (the Claude Managed Agents for Amazon Bedrock guide shows how to build
 * one). Otherwise the create-session request fails with a 400 error, or every
 * start of the sandbox fails with `s3_mount_error`. The session's agent must have
 * the `read` tool enabled.
 */
export interface BetaManagedAgentsS3MountResourceParams {
  /**
   * The mode the folder is mounted in each time the sandbox starts. Required, so no
   * folder starts writable unless you ask for it. In a `read_write` folder a tool
   * can create, replace and delete files, but cannot append to or rename them. A
   * save that appends, renames or changes a file in place fails and can leave the
   * file empty, so a tool should build the file elsewhere and copy it in.
   *
   * This is only the starting mode. Code in the sandbox may be able to mount the
   * folder again in the other mode, and can call S3 directly as the execution role
   * of the sandbox that `environment_id` names. That role is not the one in
   * `execution_identity`. To keep a folder read-only, give the sandbox's execution
   * role no write access to it.
   *
   * In either mode, the sandbox's execution role must be able to list and read the
   * folder. A folder that it can write but not read can mount while it is empty, and
   * then fail at every start with `s3_access_denied_error` once it holds a file.
   */
  mount_as: 'read_write' | 'read_only';

  /**
   * Where the folder is mounted in the sandbox: a path under `/mnt/` of letters,
   * digits, `.`, `_`, `-` and `/`, with no empty, "." or ".." segment and no
   * trailing `/`. Up to 1024 characters, and up to 255 characters in each segment. A
   * segment is the text between two `/`, or the text after the last `/`. Not
   * `/mnt/workspace` or anything under it.
   */
  mount_path: string;

  /**
   * AWS Region of the bucket, such as `us-east-1`.
   */
  region: string;

  /**
   * The S3 folder, as `s3://bucket/folder/` with one or more folder names. Up to
   * 1024 characters, with any `{session_id}` filled in. The bucket must be a general
   * purpose bucket. Use the bucket's name, not an access point alias. A folder name
   * can be the template variable `{session_id}`. Send those characters as written:
   * the service replaces them with the session's ID when the session is created.
   */
  s3_uri: string;

  type: 's3_mount';

  /**
   * What the folder holds. Given to the model as context. Up to 1024 characters.
   */
  description?: string | null;

  /**
   * How the agent should use the folder. Given to the model as context. Up to 4096
   * characters.
   */
  instructions?: string | null;

  /**
   * Whether the agent writes finished work here. If true, the model is told to put
   * finished work there. Defaults to false, which null also selects. Needs
   * `mount_as` to be `read_write`.
   */
  is_output?: boolean | null;
}

/**
 * One S3 object copied into the session's sandbox.
 */
export interface BetaManagedAgentsS3ObjectResource {
  /**
   * Unique identifier of the resource.
   */
  id: string;

  /**
   * When the resource was created.
   */
  created_at: string;

  /**
   * What the file holds. Null if unset.
   */
  description: string | null;

  /**
   * How the agent should use the file. Null if unset.
   */
  instructions: string | null;

  /**
   * Full path of the copied file in the sandbox.
   */
  mount_path: string;

  /**
   * AWS Region of the bucket.
   */
  region: string;

  /**
   * The S3 object, with `{session_id}` filled in.
   */
  s3_uri: string;

  type: 's3_object';

  /**
   * When the resource was last updated.
   */
  updated_at: string;
}

/**
 * One S3 object to copy into the session's sandbox. It is copied when the sandbox
 * first starts, and again at a later start only if the copy is gone. To keep a
 * changed file, have the agent save it in an `s3_mount` folder mounted
 * `read_write`. An object can be up to 100 MB, and the objects of one session up
 * to 250 MB in all, where 1 MB is 1,000,000 bytes. S3 folders and files must be
 * turned on for your account (ask your AWS contact), or the create-session request
 * fails with a 400 error. The session's `environment_id` must name an AgentCore
 * Runtime on platform version V2, or an endpoint of one, and that runtime's image
 * must be able to mount S3 folders (the Claude Managed Agents for Amazon Bedrock
 * guide shows how to build one). Otherwise the create-session request fails with a
 * 400 error, or every start of the sandbox fails with `s3_copy_error`. The
 * session's agent must have the `read` tool enabled. The runtime's execution role
 * must be able to read the object. That role is not the one in
 * `execution_identity`.
 */
export interface BetaManagedAgentsS3ObjectResourceParams {
  /**
   * Full path of the copied file, its name included: a path under `/mnt/` of
   * letters, digits, `.`, `_`, `-` and `/`, with no empty, "." or ".." segment and
   * no trailing `/`. Up to 1024 characters, and up to 255 characters in each
   * segment. A segment is the text between two `/`, or the text after the last `/`.
   * Not `/mnt/workspace` itself; a path under it is accepted. The copy fails with
   * `s3_copy_error` if the session's tools cannot write there, so use a path they
   * can write to, such as one under `/mnt/workspace`. It fails with
   * `mount_path_conflict_error` if the path is on storage shared between sessions.
   */
  mount_path: string;

  /**
   * AWS Region of the bucket, such as `us-east-1`.
   */
  region: string;

  /**
   * The S3 object, as `s3://bucket/name` or `s3://bucket/folder/name`, with no
   * trailing `/`. Up to 1024 bytes in total, with any `{session_id}` filled in, and
   * up to 255 bytes in each name after the bucket. The bucket must be a general
   * purpose bucket. Use the bucket's name, not an access point alias.
   *
   * Each folder name must begin with an ASCII letter or digit and hold only ASCII
   * letters, digits, `.`, `_` and `-`.
   *
   * The object's own name can hold spaces and letters of any script, as in
   * `Q3 report.xlsx`. It cannot hold a control character, a double quote, a
   * backtick, a backslash, braces, square or angle brackets, or any of `#`, `$`,
   * `%`, `*`, `?`, `^`, `|` and `~`. It cannot begin with `-`, begin or end with a
   * space, or be `.` or `..`. Some invisible or unassigned characters also fail with
   * a 400 error. Write the name as S3 stores it: a space stays a space, not `%20`.
   *
   * If the service does not support spaces or other such characters in the object's
   * name, the request fails with a 400 error, and a retry does not help. Copy the
   * object to a name that begins with an ASCII letter or digit and holds only ASCII
   * letters, digits, `.`, `_` and `-`, and send that name.
   *
   * Any name after the bucket can be exactly the template variable `{session_id}`,
   * with no other text in that name. Send those characters as written: the service
   * replaces them with the session's ID when the session is created.
   */
  s3_uri: string;

  type: 's3_object';

  /**
   * What the file holds. Given to the model as context. Up to 1024 characters.
   */
  description?: string | null;

  /**
   * How the agent should use the file. Given to the model as context. Up to 4096
   * characters.
   */
  instructions?: string | null;
}

/**
 * A folder or file that the session's sandbox already holds.
 */
export interface BetaManagedAgentsSandboxPathResource {
  /**
   * Unique identifier of the resource.
   */
  id: string;

  /**
   * When the resource was created.
   */
  created_at: string;

  /**
   * What the path holds. Null if unset.
   */
  description: string | null;

  /**
   * How the agent should use the path. Null if unset.
   */
  instructions: string | null;

  /**
   * Whether the agent writes finished work here.
   */
  is_output: boolean;

  /**
   * Absolute path of the folder or file.
   */
  path: string;

  type: 'sandbox_path';

  /**
   * When the resource was last updated.
   */
  updated_at: string;
}

/**
 * A folder or file that the session's sandbox already holds. Nothing is mounted,
 * and the path is not checked to exist. The session's agent must have the `read`
 * tool enabled.
 */
export interface BetaManagedAgentsSandboxPathResourceParams {
  /**
   * Absolute path of the folder or file. Up to 1024 printable ASCII characters, with
   * no ".." segment and no template variable.
   */
  path: string;

  type: 'sandbox_path';

  /**
   * What the path holds. Given to the model as context. Up to 1024 characters.
   */
  description?: string | null;

  /**
   * How the agent should use the path. Given to the model as context. Up to 4096
   * characters.
   */
  instructions?: string | null;

  /**
   * Whether the agent writes finished work here. If true, the model is told to put
   * finished work there. Defaults to false, which null also selects.
   */
  is_output?: boolean | null;
}

export interface BedrockSessionCreateParams {
  /**
   * Body param: Agent identifier. Accepts the `agent` ID string, which pins the
   * latest version for the session, or an `agent` object with both id and version
   * specified.
   */
  agent: string | SessionsAPI.BetaManagedAgentsAgentParams | BetaManagedAgentsBedrockAgentWithOverridesParams;

  /**
   * Body param: ARN of the sandbox where the session's built-in tools run. Up to
   * 2048 printable ASCII characters, with no space and no `#`.
   */
  environment_id: string;

  /**
   * Body param: Enforced spend ceiling for the session. Omit to create an uncapped
   * session. Every model the session can run (the agent's model and the model of
   * each agent in its `multiagent` roster) must have a list price, or the request
   * fails with a 400 error. If the service does not support this field, the request
   * fails with a 400 error that says `budget` is an unknown field, and the session
   * is not created. A retry does not help. A session created without this field has
   * no spend ceiling, so send the request again without it only if you accept that.
   */
  budget?: SessionsAPI.BetaManagedAgentsBudgetLimit;

  /**
   * Body param: The IAM role that the session runs as, in your account, as an
   * object: `{"type": "aws_role", "role_arn": "<role ARN>"}`. It is not the
   * execution role of the sandbox that `environment_id` names. `role_arn` is the
   * older name for this field. New code uses this field. A request with both fails
   * with a 400 error. If the agent has a list of allowed roles, which no response
   * shows, the role must be in that list, also when the session takes the agent's
   * role, or the request fails with a 400 error. If that happens, use a new agent,
   * which has no list.
   *
   * If you sign in as an IAM role, name the role here. If you leave out this field
   * and `role_arn`, Amazon Bedrock can add a role, the session can take the agent's
   * `execution_identity`, or the request can fail with a 400 error. To be sure of
   * the role, name it.
   *
   * If you signed in through an identity provider (`person_actor`), you cannot name
   * a role: a request that holds this field or `role_arn` fails. Amazon Bedrock can
   * also refuse every agent operation, such as create agent and list agents. Leave
   * out this field and `role_arn`, and send in `agent` only the ID of an agent that
   * has an `execution_identity`. Only a caller that signs in as an IAM role can
   * create that agent and give you its ID. The session runs as the agent's role. A
   * create-session request on an agent with no role fails with a 400 error.
   */
  execution_identity?: AgentsAPI.BetaManagedAgentsAWSRoleExecutionIdentityParams;

  /**
   * Body param: Initial events to send to the `session` at creation, processed in
   * order. Supports only `user.message` events. Maximum 50 events. Null is treated
   * as absent.
   */
  initial_events?: Array<EventsAPI.BetaManagedAgentsBedrockUserMessageEventParams> | null;

  /**
   * Body param: Arbitrary key-value metadata attached to the session. Maximum 16
   * pairs, keys up to 64 chars, values up to 512 chars.
   */
  metadata?: { [key: string]: string };

  /**
   * Body param: Resources for the session's sandbox. Maximum 8 `memory_store`
   * entries, and 20 of the other types together. Null is treated as absent.
   */
  resources?: Array<BetaManagedAgentsBedrockSessionResourceParams> | null;

  /**
   * Body param: IAM role the session runs as, in your account. Up to 2048
   * characters. This is the older name for `execution_identity`, and every rule in
   * that field's text applies to it. A request with both fields fails with a 400
   * error. An empty string does not leave this field out: the request fails with a
   * 400 error.
   */
  role_arn?: string;

  /**
   * Body param: Human-readable session title.
   */
  title?: string | null;

  /**
   * Body param: Absolute path in the sandbox where the session's built-in tools
   * start. Up to 1024 printable ASCII characters, with no ".." segment. Defaults to
   * `/mnt/workspace`, which null and an empty string also select.
   */
  working_directory?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockSessionRetrieveParams {
  /**
   * This endpoint is in beta: requests must send `managed-agents-2026-04-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockSessionUpdateParams {
  /**
   * Body param: Agent configuration update. Only `tools` and `mcp_servers` are
   * updatable mid-session. The session must not be running. Null is treated as
   * absent.
   */
  agent?: BetaManagedAgentsBedrockSessionAgentUpdate | null;

  /**
   * Body param: Enforced spend ceiling for the session. Set an object to replace the
   * budget of a session that was created with one, or `null` to remove it; omit this
   * field to keep the budget. A budget cannot be added to a session created without
   * one, and a removed budget cannot be re-added. You can change the budget until
   * the session is terminated. An object fails with a 400 error if its
   * `max_list_cost` is at or below the session's consumed list cost, or if the
   * session has used a model that has no list price. `null` skips those two checks,
   * and changes nothing on a session that has no budget. A change restarts the work
   * that the budget stopped, with no new event from the client. In a session that
   * has an `s3_mount` or `s3_object` resource, restarting the work also starts the
   * sandbox if none is running. If the sandbox does not start, the update still
   * succeeds. In such a session, `session.error` events report a failed mount or
   * copy, or a `working_directory` that cannot be created, and can report other
   * causes. If the service does not support this field, the request fails, even with
   * `null`, with a 400 error that says `budget` is an unknown field, and nothing is
   * saved. A retry does not help. To make the other changes, send the request again
   * without this field. The session's budget then stays as it was.
   */
  budget?: SessionsAPI.BetaManagedAgentsBudgetLimit | null;

  /**
   * Body param: Changes to the metadata. Set a key to a string to add or replace it,
   * or to null to delete it. Omit this field to keep the metadata as it is. Do not
   * set the whole field to null. It does not clear the metadata: the service either
   * ignores the null or fails the request with a 400 error and saves nothing. To
   * clear the metadata, set each key to null.
   */
  metadata?: { [key: string]: string | null } | null;

  /**
   * Body param: Human-readable session title.
   */
  title?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockSessionListParams extends BidirectionalPageCursorParams {
  /**
   * Query param: Filter sessions created with this agent ID.
   */
  agent_id?: string;

  /**
   * Query param: Filter by agent version. Only applies when `agent_id` is also set.
   */
  agent_version?: number;

  /**
   * Query param: Return sessions created after this time (exclusive).
   */
  'created_at[gt]'?: string;

  /**
   * Query param: Return sessions created at or after this time (inclusive).
   */
  'created_at[gte]'?: string;

  /**
   * Query param: Return sessions created before this time (exclusive).
   */
  'created_at[lt]'?: string;

  /**
   * Query param: Return sessions created at or before this time (inclusive).
   */
  'created_at[lte]'?: string;

  /**
   * Query param: When true, returns only sessions that the caller created. Default:
   * false.
   */
  created_by_me?: boolean;

  /**
   * Query param: When true, includes archived sessions. Default: false (exclude
   * archived).
   */
  include_archived?: boolean;

  /**
   * Query param: Filter sessions whose resources contain a `memory_store` with this
   * memory store ID.
   */
  memory_store_id?: string;

  /**
   * Query param: Sort direction for results, ordered by `created_at`. Defaults to
   * `desc` (newest first).
   */
  order?: 'asc' | 'desc';

  /**
   * Query param: Filter by session status. Repeat the parameter to match any of
   * multiple statuses.
   */
  statuses?: Array<'rescheduling' | 'running' | 'idle' | 'terminated'>;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockSessionDeleteParams {
  /**
   * This endpoint is in beta: requests must send `managed-agents-2026-04-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockSessionArchiveParams {
  /**
   * This endpoint is in beta: requests must send `managed-agents-2026-04-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

BedrockSessions.BedrockEvents = BedrockEvents;
BedrockSessions.BedrockThreads = BedrockThreads;

export declare namespace BedrockSessions {
  export {
    type BetaManagedAgentsBedrockAgentWithOverridesParams as BetaManagedAgentsBedrockAgentWithOverridesParams,
    type BetaManagedAgentsBedrockDeltaType as BetaManagedAgentsBedrockDeltaType,
    type BetaManagedAgentsBedrockMemoryStoreResource as BetaManagedAgentsBedrockMemoryStoreResource,
    type BetaManagedAgentsBedrockSession as BetaManagedAgentsBedrockSession,
    type BetaManagedAgentsBedrockSessionAgent as BetaManagedAgentsBedrockSessionAgent,
    type BetaManagedAgentsBedrockSessionAgentUpdate as BetaManagedAgentsBedrockSessionAgentUpdate,
    type BetaManagedAgentsBedrockSessionListItem as BetaManagedAgentsBedrockSessionListItem,
    type BetaManagedAgentsBedrockSessionListItemAgent as BetaManagedAgentsBedrockSessionListItemAgent,
    type BetaManagedAgentsBedrockSessionListItemMemoryStoreResource as BetaManagedAgentsBedrockSessionListItemMemoryStoreResource,
    type BetaManagedAgentsBedrockSessionListItemUsage as BetaManagedAgentsBedrockSessionListItemUsage,
    type BetaManagedAgentsBedrockSessionMultiagentCoordinator as BetaManagedAgentsBedrockSessionMultiagentCoordinator,
    type BetaManagedAgentsBedrockSessionResource as BetaManagedAgentsBedrockSessionResource,
    type BetaManagedAgentsBedrockSessionResourceParams as BetaManagedAgentsBedrockSessionResourceParams,
    type BetaManagedAgentsBedrockSessionThreadAgent as BetaManagedAgentsBedrockSessionThreadAgent,
    type BetaManagedAgentsBedrockSessionUpdatedEvent as BetaManagedAgentsBedrockSessionUpdatedEvent,
    type BetaManagedAgentsBedrockSystemMessageEvent as BetaManagedAgentsBedrockSystemMessageEvent,
    type BetaManagedAgentsS3MountResource as BetaManagedAgentsS3MountResource,
    type BetaManagedAgentsS3MountResourceParams as BetaManagedAgentsS3MountResourceParams,
    type BetaManagedAgentsS3ObjectResource as BetaManagedAgentsS3ObjectResource,
    type BetaManagedAgentsS3ObjectResourceParams as BetaManagedAgentsS3ObjectResourceParams,
    type BetaManagedAgentsSandboxPathResource as BetaManagedAgentsSandboxPathResource,
    type BetaManagedAgentsSandboxPathResourceParams as BetaManagedAgentsSandboxPathResourceParams,
    type BetaManagedAgentsBedrockSessionListItemsBidirectionalPageCursor as BetaManagedAgentsBedrockSessionListItemsBidirectionalPageCursor,
    type BedrockSessionCreateParams as BedrockSessionCreateParams,
    type BedrockSessionRetrieveParams as BedrockSessionRetrieveParams,
    type BedrockSessionUpdateParams as BedrockSessionUpdateParams,
    type BedrockSessionListParams as BedrockSessionListParams,
    type BedrockSessionDeleteParams as BedrockSessionDeleteParams,
    type BedrockSessionArchiveParams as BedrockSessionArchiveParams,
  };

  export {
    BedrockEvents as BedrockEvents,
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

  export {
    BedrockThreads as BedrockThreads,
    type BetaManagedAgentsBedrockSessionThread as BetaManagedAgentsBedrockSessionThread,
    type BetaManagedAgentsStreamBedrockSessionThreadEvents as BetaManagedAgentsStreamBedrockSessionThreadEvents,
    type BetaManagedAgentsBedrockSessionThreadsPageCursor as BetaManagedAgentsBedrockSessionThreadsPageCursor,
    type BedrockThreadRetrieveParams as BedrockThreadRetrieveParams,
    type BedrockThreadListParams as BedrockThreadListParams,
    type BedrockThreadArchiveParams as BedrockThreadArchiveParams,
  };
}

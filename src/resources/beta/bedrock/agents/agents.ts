import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as AgentsAPI from '../../agents/agents';
import * as SessionsAPI from '../../sessions/sessions';
import * as VersionsAPI from './versions';
import { BedrockVersionListParams, BedrockVersions } from './versions';
import { APIPromise } from '../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class BedrockAgents extends APIResource {
  versions: VersionsAPI.BedrockVersions = new VersionsAPI.BedrockVersions(this._client);

  /**
   * Create Agent
   */
  create(
    params: BedrockAgentCreateParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockAgent> {
    const { betas, ...body } = params;
    return this._client.post('/v1/agents', {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.agents.create', options, {
        route: '/v1/agents',
        createdIDAttribute: 'gen_ai.agent.id',
      }),
    });
  }

  /**
   * Get Agent
   */
  retrieve(
    agentID: string,
    params: BedrockAgentRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockAgent> {
    const { betas, ...query } = params ?? {};
    return this._client.get(path`/v1/agents/${agentID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.agents.retrieve', options, {
        route: '/v1/agents/{agent_id}',
        queryParams: ['version'],
        attributes: { 'gen_ai.agent.id': agentID },
      }),
    });
  }

  /**
   * Update Agent
   */
  update(
    agentID: string,
    params: BedrockAgentUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockAgent> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/agents/${agentID}`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.agents.update', options, {
        route: '/v1/agents/{agent_id}',
        attributes: { 'gen_ai.agent.id': agentID },
      }),
    });
  }

  /**
   * List Agents
   */
  list(
    params: BedrockAgentListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaManagedAgentsBedrockAgentListItemsPageCursor, BetaManagedAgentsBedrockAgentListItem> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList('/v1/agents', PageCursor<BetaManagedAgentsBedrockAgentListItem>, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.agents.list', options, {
        route: '/v1/agents',
        queryParams: ['created_at[gte]', 'created_at[lte]', 'include_archived', 'limit', 'page'],
      }),
    });
  }

  /**
   * Archive Agent
   */
  archive(
    agentID: string,
    params: BedrockAgentArchiveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockAgent> {
    const { betas } = params ?? {};
    return this._client.post(path`/v1/agents/${agentID}/archive`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.agents.archive', options, {
        route: '/v1/agents/{agent_id}/archive',
        attributes: { 'gen_ai.agent.id': agentID },
      }),
    });
  }
}

export type BetaManagedAgentsBedrockAgentListItemsPageCursor =
  PageCursor<BetaManagedAgentsBedrockAgentListItem>;

/**
 * MCP server connection through an Amazon Bedrock AgentCore gateway as returned in
 * API responses.
 */
export interface BetaManagedAgentsAWSAgentCoreGatewayMCPServer {
  /**
   * ARN of the gateway.
   */
  gateway_arn: string;

  /**
   * Unique name of this server, referenced by mcp_toolset configurations.
   */
  name: string;

  type: 'aws_agentcore_gateway';
}

/**
 * MCP server connection through an Amazon Bedrock AgentCore gateway.
 */
export interface BetaManagedAgentsAWSAgentCoreGatewayMCPServerParams {
  /**
   * ARN of the gateway. Each server of an agent names a different gateway.
   */
  gateway_arn: string;

  /**
   * Unique name for this server, referenced by mcp_toolset configurations. 1-255
   * characters.
   */
  name: string;

  type: 'aws_agentcore_gateway';
}

/**
 * A Managed Agents `agent` on Amazon Bedrock.
 */
export interface BetaManagedAgentsBedrockAgent {
  /**
   * Unique identifier of the agent.
   */
  id: string;

  /**
   * When the agent was archived. Null if not archived.
   */
  archived_at: string | null;

  /**
   * When version 1 was created. The same on every version.
   */
  created_at: string;

  /**
   * The caller that created the agent. The same on every version. Null when no
   * creator was recorded.
   */
  created_by: BetaManagedAgentsCallerIdentity | null;

  /**
   * Description of what the agent does. Null until set.
   */
  description: string | null;

  /**
   * MCP servers the agent connects to.
   */
  mcp_servers: Array<BetaManagedAgentsAWSAgentCoreGatewayMCPServer>;

  /**
   * Arbitrary key-value metadata.
   */
  metadata: { [key: string]: string };

  /**
   * Model the agent uses.
   */
  model: AgentsAPI.BetaManagedAgentsModelConfig;

  /**
   * Multiagent orchestration configuration. Null when the agent is single-threaded.
   */
  multiagent: BetaManagedAgentsBedrockMultiagentCoordinator | null;

  /**
   * Human-readable name of the agent.
   */
  name: string;

  /**
   * ARN of the agent itself, not of an IAM role. It never changes. Null for an agent
   * that was created without one.
   */
  resource_arn: string | null;

  /**
   * Folders of skills available to the agent.
   */
  skills: Array<BetaManagedAgentsSandboxSkill>;

  /**
   * System prompt. Null until set.
   */
  system: string | null;

  /**
   * Tool configurations available to the agent, with every default filled in.
   */
  tools: Array<BetaManagedAgentsBedrockAgentTool>;

  type: 'agent';

  /**
   * When this version was written.
   */
  updated_at: string;

  /**
   * The agent's current version. Starts at 1 and increments when an update changes
   * the agent.
   */
  version: number;

  /**
   * The IAM role that a session of this agent can take when its create-session
   * request names no role (see the text of `execution_identity` on create session),
   * as an object: `{"type": "aws_role", "role_arn": "<role ARN>"}`. This field does
   * not limit the roles of the agent's sessions: a create-session request can name
   * another role. It is not the execution role of the session's sandbox. This field
   * is null only for an agent that was stored with no role, which no request can
   * create.
   */
  execution_identity?: AgentsAPI.BetaManagedAgentsAWSRoleExecutionIdentity | null;
}

/**
 * A Managed Agents `agent` on Amazon Bedrock, as a list returns it, with only
 * these fields. To read the other fields, such as `system`, `tools` and
 * `metadata`, retrieve the agent by its `id`, with `version` for a version that is
 * not the current one.
 */
export interface BetaManagedAgentsBedrockAgentListItem {
  /**
   * Unique identifier of the agent.
   */
  id: string;

  /**
   * When the agent was archived. Null if not archived.
   */
  archived_at: string | null;

  /**
   * When version 1 was created. The same on every version.
   */
  created_at: string;

  /**
   * Model the agent uses. A list returns only the model's `id`.
   */
  model: BetaManagedAgentsBedrockAgentListItemModel;

  /**
   * Human-readable name of the agent.
   */
  name: string;

  /**
   * ARN of the agent itself, not of an IAM role. It never changes. Null for an agent
   * that was created without one.
   */
  resource_arn: string | null;

  type: 'agent';

  /**
   * When this version was written.
   */
  updated_at: string;

  /**
   * The version of the agent that this item shows. In the list of agents, it is the
   * agent's current version. In the list of an agent's versions, each item shows a
   * different version. Starts at 1 and increments when an update changes the agent.
   */
  version: number;
}

/**
 * The model of an `agent` in a list on Amazon Bedrock: its ID only. Retrieve the
 * agent to read the model's other settings.
 */
export interface BetaManagedAgentsBedrockAgentListItemModel {
  /**
   * The model that will power your agent.
   *
   * See [models](https://docs.anthropic.com/en/docs/models-overview) for additional
   * details and options.
   */
  id: AgentsAPI.BetaManagedAgentsModel;
}

/**
 * Union type for tool configurations returned in API responses on Amazon Bedrock.
 */
export type BetaManagedAgentsBedrockAgentTool =
  | AgentsAPI.BetaManagedAgentsAgentToolset20260401
  | AgentsAPI.BetaManagedAgentsMCPToolset
  | AgentsAPI.BetaManagedAgentsCustomTool
  | BetaManagedAgentsMemoryToolset20261030;

/**
 * Union type for tool configurations in the tools array of an agent on Amazon
 * Bedrock.
 *
 * Amazon Bedrock does not support the `web_fetch` and `web_search` tools, so
 * `agent_toolset_20260401` holds only `bash`, `read`, `write`, `edit`, `glob` and
 * `grep`. A request fails with a 400 error if a `configs` entry of an
 * `agent_toolset_20260401` tool names `web_fetch` or `web_search`, even with
 * `enabled: false`.
 */
export type BetaManagedAgentsBedrockAgentToolParams =
  | AgentsAPI.BetaManagedAgentsAgentToolset20260401Params
  | AgentsAPI.BetaManagedAgentsMCPToolsetParams
  | AgentsAPI.BetaManagedAgentsCustomToolParams
  | BetaManagedAgentsMemoryToolset20261030Params;

/**
 * An object that defines additional configuration control over model use
 */
export interface BetaManagedAgentsBedrockModelConfigParams {
  /**
   * The inference profile ID of the model, such as `us.anthropic.claude-sonnet-5-5`.
   */
  id: string;

  /**
   * How hard Claude works on each inference call. Accepts a bare level string
   * (`"high"`) or `{"type": "high"}`. When omitted, the model's default level
   * applies, if the model has one. An agent update that omits it and sends the
   * stored model ID keeps the stored level, if the model still accepts that level.
   */
  effort?:
    | 'low'
    | 'medium'
    | 'high'
    | 'xhigh'
    | 'max'
    | AgentsAPI.BetaManagedAgentsEffortLow
    | AgentsAPI.BetaManagedAgentsEffortMedium
    | AgentsAPI.BetaManagedAgentsEffortHigh
    | AgentsAPI.BetaManagedAgentsEffortXhigh
    | AgentsAPI.BetaManagedAgentsEffortMax
    | null;
}

/**
 * Resolved coordinator topology with a concrete agent roster.
 */
export interface BetaManagedAgentsBedrockMultiagentCoordinator {
  /**
   * Agents the coordinator may spawn as session threads, each resolved to a specific
   * version.
   */
  agents: Array<AgentsAPI.BetaManagedAgentsAgentReference>;

  type: 'coordinator';
}

/**
 * A coordinator topology: the session's primary thread orchestrates work by
 * spawning session threads, each running an agent drawn from the `agents` roster.
 */
export interface BetaManagedAgentsBedrockMultiagentCoordinatorParams {
  /**
   * Agents the coordinator may spawn as session threads. 1–20 entries. Each entry is
   * an agent ID string, a versioned `{"type":"agent","id","version"}` reference, or
   * `{"type":"self"}` to allow recursive self-invocation. Entries must reference
   * distinct agents (after resolving `self` and string forms); at most one `self`.
   * No two entries can name agents with the same name, in any letter case.
   * Referenced agents must exist, must not be archived, and must not themselves have
   * `multiagent` set (depth limit 1).
   */
  agents: Array<BetaManagedAgentsBedrockMultiagentRosterEntryParams>;

  type: 'coordinator';
}

/**
 * An entry in a multiagent roster: an agent ID string, a versioned agent
 * reference, or `self`.
 */
export type BetaManagedAgentsBedrockMultiagentRosterEntryParams =
  | string
  | SessionsAPI.BetaManagedAgentsAgentParams
  | AgentsAPI.BetaManagedAgentsMultiagentSelfParams;

/**
 * The caller that made a request: a person, an IAM role, an IAM user or an AWS
 * account's root user. Treat a `type` you don't know as an unknown caller.
 */
export type BetaManagedAgentsCallerIdentity =
  | BetaManagedAgentsPersonActor
  | BetaManagedAgentsRoleActor
  | BetaManagedAgentsIAMUserActor
  | BetaManagedAgentsRootUserActor;

/**
 * An IAM user.
 */
export interface BetaManagedAgentsIAMUserActor {
  /**
   * The IAM user's ARN at the time of the request. Renaming the user changes its ARN
   * and not its ID.
   */
  arn: string;

  /**
   * The IAM user's unique ID.
   */
  iam_user_id: string;

  type: 'iam_user_actor';
}

/**
 * Configuration for a specific memory tool, with every default filled in.
 */
export interface BetaManagedAgentsMemoryToolConfig {
  enabled: boolean;

  /**
   * Memory tool identifier. `memory_list`, `memory_read` and `memory_search` read.
   * `memory_write`, `memory_str_replace`, `memory_append` and `memory_delete` write.
   */
  name: BetaManagedAgentsMemoryToolName;

  /**
   * Permission policy for tool execution.
   */
  permission_policy:
    | AgentsAPI.BetaManagedAgentsAlwaysAllowPolicy
    | AgentsAPI.BetaManagedAgentsAlwaysAskPolicy
    | AgentsAPI.BetaManagedAgentsAutoPolicy;

  /**
   * The same value as `name`.
   */
  type: BetaManagedAgentsMemoryToolName;
}

/**
 * Configuration override for a specific memory tool.
 */
export interface BetaManagedAgentsMemoryToolConfigParams {
  /**
   * The memory tool this entry configures. At most one entry per tool.
   */
  name: BetaManagedAgentsMemoryToolName;

  /**
   * Whether this tool is enabled and available to Claude. Overrides the
   * default_config setting.
   */
  enabled?: boolean | null;

  /**
   * Permission policy for this tool. Overrides the default_config setting.
   */
  permission_policy?:
    | AgentsAPI.BetaManagedAgentsAlwaysAllowPolicy
    | AgentsAPI.BetaManagedAgentsAlwaysAskPolicy
    | AgentsAPI.BetaManagedAgentsAutoPolicy
    | null;

  /**
   * Optional. Must equal `name`.
   */
  type?: BetaManagedAgentsMemoryToolName;
}

/**
 * Memory tool identifier. `memory_list`, `memory_read` and `memory_search` read.
 * `memory_write`, `memory_str_replace`, `memory_append` and `memory_delete` write.
 */
export type BetaManagedAgentsMemoryToolName =
  | 'memory_list'
  | 'memory_read'
  | 'memory_search'
  | 'memory_write'
  | 'memory_str_replace'
  | 'memory_append'
  | 'memory_delete';

/**
 * The memory toolset of an agent, with every default filled in.
 */
export interface BetaManagedAgentsMemoryToolset20261030 {
  /**
   * The entries the request sent, in its order. Empty if it sent none.
   */
  configs: Array<BetaManagedAgentsMemoryToolConfig>;

  /**
   * Resolved default configuration for agent tools.
   */
  default_config: AgentsAPI.BetaManagedAgentsAgentToolsetDefaultConfig;

  type: 'memory_toolset_20261030';
}

/**
 * Gives an agent the memory tools, through which it reads and writes the memory
 * stores attached to its session. An entry with `type` alone enables every memory
 * tool with `always_allow`.
 *
 * A thread is offered a memory tool only if its own agent's entry enables it and
 * the session has a `memory_store` resource. A writing tool also needs a store
 * attached `read_write`.
 */
export interface BetaManagedAgentsMemoryToolset20261030Params {
  type: 'memory_toolset_20261030';

  /**
   * Per-tool configuration overrides. Null is treated as an empty array.
   */
  configs?: Array<BetaManagedAgentsMemoryToolConfigParams> | null;

  /**
   * Default configuration applied to all tools in this set. Defaults: `enabled`
   * true, `permission_policy` `always_allow`.
   */
  default_config?: AgentsAPI.BetaManagedAgentsAgentToolsetDefaultConfigParams | null;
}

/**
 * A person who signed in through an identity provider.
 */
export interface BetaManagedAgentsPersonActor {
  /**
   * The person's identity provider.
   */
  issuer: string;

  /**
   * The person's subject at that identity provider.
   */
  subject: string;

  type: 'person_actor';
}

/**
 * An IAM role.
 */
export interface BetaManagedAgentsRoleActor {
  /**
   * The IAM role's ARN.
   */
  arn: string;

  /**
   * The IAM role's unique ID.
   */
  role_id: string;

  type: 'role_actor';
}

/**
 * The root user of an AWS account.
 */
export interface BetaManagedAgentsRootUserActor {
  /**
   * The root user's ARN.
   */
  arn: string;

  type: 'root_user_actor';
}

/**
 * An S3 folder that contains skills, as returned in API responses.
 */
export interface BetaManagedAgentsS3MountSkill {
  /**
   * Where the folder is mounted in the sandbox.
   */
  mount_path: string;

  /**
   * AWS Region of the bucket.
   */
  region: string;

  /**
   * The S3 folder, with exactly one trailing `/`. `{session_id}` is returned as
   * written.
   */
  s3_uri: string;

  type: 's3_mount';
}

/**
 * An S3 folder that contains skills. It is mounted read-only at `mount_path` each
 * time the session's sandbox starts. S3 folders and files must be turned on for
 * your account (ask your AWS contact), or any request that names this entry fails
 * with a 400 error. The session's `environment_id` must name an AgentCore Runtime
 * on platform version V2, or an endpoint of one, and that runtime's image must be
 * able to mount S3 folders (the Claude Managed Agents for Amazon Bedrock guide
 * shows how to build one). Otherwise the create-session request fails with a 400
 * error, or every start of the sandbox fails with `s3_mount_error`. The session's
 * agent must have the `read` tool enabled. The runtime's execution role must be
 * able to list and read the folder. That role is not the one in
 * `execution_identity`.
 */
export interface BetaManagedAgentsS3MountSkillParams {
  /**
   * Where the folder is mounted in the sandbox: a path under `/mnt/` of letters,
   * digits, `.`, `_`, `-` and `/`, with no empty, "." or ".." segment and no
   * trailing `/`. Up to 1024 characters, and up to 255 characters in each segment. A
   * segment is the text between two `/`, or the text after the last `/`. Not
   * `/mnt/workspace`, `/mnt/memory`, or anything under either.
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
   * the service replaces them with each session's own ID when that session is
   * created.
   */
  s3_uri: string;

  type: 's3_mount';
}

/**
 * A folder in the session's sandbox that contains skills, as returned in API
 * responses.
 */
export interface BetaManagedAgentsSandboxPathSkill {
  /**
   * Absolute path of the folder.
   */
  path: string;

  type: 'sandbox_path';
}

/**
 * A folder in the session's sandbox that contains skills. The session's agent must
 * have the `read` tool enabled.
 */
export interface BetaManagedAgentsSandboxPathSkillParams {
  /**
   * Absolute path of the folder. Up to 1024 printable ASCII characters, with no ".."
   * segment and no template variable. Not `/mnt/memory` or anything under it,
   * because sessions write there.
   */
  path: string;

  type: 'sandbox_path';
}

/**
 * A folder of skills for the session's sandbox, as returned in API responses.
 */
export type BetaManagedAgentsSandboxSkill = BetaManagedAgentsSandboxPathSkill | BetaManagedAgentsS3MountSkill;

/**
 * A folder of skills for the session's sandbox. If the folder holds a `SKILL.md`
 * file, it is one skill. Otherwise, each direct subfolder that holds a `SKILL.md`
 * file is a skill. The model gets a list of the skills only if the session's agent
 * has the `bash` tool enabled. The service runs a fixed command in the sandbox to
 * make the list, and it never asks the client to confirm that command. If the
 * `bash` tool's permission policy is `auto`, the list can be missing. Only the
 * settings on the session's agent count, and they apply to every agent in that
 * agent's `multiagent` roster. The list can also be missing when the sandbox is
 * slow to start, or when those settings change to allow it only after the
 * session's first model request. Without the list of skills, the model gets only
 * the folder's path, and it must find the skills itself.
 */
export type BetaManagedAgentsSandboxSkillParams =
  | BetaManagedAgentsSandboxPathSkillParams
  | BetaManagedAgentsS3MountSkillParams;

export interface BedrockAgentCreateParams {
  /**
   * Body param: The IAM role, in your account, that a session of this agent can take
   * when its create-session request names no role (see the text of
   * `execution_identity` on create session), as an object:
   * `{"type": "aws_role", "role_arn": "<role ARN>"}`. This field is required: if a
   * create-agent request names no role, or an empty one, Amazon Bedrock refuses it
   * with a 400 error. This field does not limit the roles of the agent's sessions: a
   * create-session request can name another role. It is not the execution role of
   * the session's sandbox. Only a caller that signs in as an IAM role can send a
   * role, so only such a caller can create an agent.
   */
  execution_identity: AgentsAPI.BetaManagedAgentsAWSRoleExecutionIdentityParams;

  /**
   * Body param: Model identifier. Amazon Bedrock takes an inference profile ID, such
   * as `us.anthropic.claude-sonnet-5-5`. The prefix of the ID, such as `us.`, `eu.`
   * or `global.`, decides where the model runs. Amazon Bedrock refuses these with a
   * 400 error: a Claude model name (`claude-sonnet-5-5`), an ID with no geography
   * prefix (`anthropic.claude-sonnet-5-5`) and an inference profile ARN. Send the
   * inference profile ID as a string, or as `id` in an object.
   */
  model: string | BetaManagedAgentsBedrockModelConfigParams;

  /**
   * Body param: Human-readable name for the agent.
   */
  name: string;

  /**
   * Body param: Description of what the agent does.
   */
  description?: string | null;

  /**
   * Body param: MCP servers this agent connects to. Maximum 20. Names must be unique
   * within the array. Every server must be referenced by an `mcp_toolset` in
   * `tools`; unreferenced servers are rejected. Null is treated as an empty array.
   */
  mcp_servers?: Array<BetaManagedAgentsAWSAgentCoreGatewayMCPServerParams> | null;

  /**
   * Body param: Arbitrary key-value metadata. Maximum 16 pairs, keys up to 64 chars,
   * values up to 512 chars.
   */
  metadata?: { [key: string]: string };

  /**
   * Body param: Multiagent orchestration configuration. Amazon Bedrock supports only
   * the `coordinator` type: a request with any other type fails with a 400 error.
   */
  multiagent?: BetaManagedAgentsBedrockMultiagentCoordinatorParams | null;

  /**
   * Body param: Folders of skills available to the agent. Maximum 20. Null is
   * treated as an empty array.
   */
  skills?: Array<BetaManagedAgentsSandboxSkillParams> | null;

  /**
   * Body param: System prompt for the agent.
   */
  system?: string | null;

  /**
   * Body param: Tool configurations available to the agent. Maximum 256. Null is
   * treated as an empty array. `web_fetch` and `web_search` are not supported on
   * Amazon Bedrock: a `configs` entry that names either fails with a 400 error.
   */
  tools?: Array<BetaManagedAgentsBedrockAgentToolParams> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockAgentRetrieveParams {
  /**
   * Query param: Agent version. Omit for the most recent version. Must be at least 1
   * if specified.
   */
  version?: number;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockAgentUpdateParams {
  /**
   * Body param: Description. Omit to preserve; send null to clear.
   */
  description?: string | null;

  /**
   * Body param: MCP servers. Full replacement. Omit to preserve; send empty array or
   * `null` to clear. Names must be unique. Maximum 20. Every server must be
   * referenced by an `mcp_toolset` in the agent's resulting `tools`; unreferenced
   * servers are rejected.
   */
  mcp_servers?: Array<BetaManagedAgentsAWSAgentCoreGatewayMCPServerParams> | null;

  /**
   * Body param: Changes to the metadata. Set a key to a string to add or replace it,
   * or to null to delete it. Omit this field to keep the metadata as it is. Do not
   * set the whole field to null. It does not clear the metadata: the service either
   * ignores the null or fails the request with a 400 error and saves nothing. To
   * clear the metadata, set each key to null. The stored metadata is limited to 16
   * keys (up to 64 characters each) with values up to 512 characters.
   */
  metadata?: { [key: string]: string | null } | null;

  /**
   * Body param: Model identifier. Amazon Bedrock takes an inference profile ID, such
   * as `us.anthropic.claude-sonnet-5-5`. The prefix of the ID, such as `us.`, `eu.`
   * or `global.`, decides where the model runs. Amazon Bedrock refuses these with a
   * 400 error: a Claude model name (`claude-sonnet-5-5`), an ID with no geography
   * prefix (`anthropic.claude-sonnet-5-5`) and an inference profile ARN. Send the
   * inference profile ID as a string, or as `id` in an object. Full replacement.
   * Omit to preserve. Cannot be cleared.
   */
  model?: string | BetaManagedAgentsBedrockModelConfigParams;

  /**
   * Body param: Multiagent orchestration configuration. Amazon Bedrock supports only
   * the `coordinator` type: a request with any other type fails with a 400 error.
   * Full replacement. Omit to preserve; send null to clear.
   */
  multiagent?: BetaManagedAgentsBedrockMultiagentCoordinatorParams | null;

  /**
   * Body param: Human-readable name. Must be non-empty. Omit to preserve. Cannot be
   * cleared.
   */
  name?: string;

  /**
   * Body param: Folders of skills. Full replacement. Omit to preserve; send empty
   * array or null to clear. Maximum 20.
   */
  skills?: Array<BetaManagedAgentsSandboxSkillParams> | null;

  /**
   * Body param: System prompt. Omit to preserve; send null to clear.
   */
  system?: string | null;

  /**
   * Body param: Tool configurations available to the agent. Full replacement. Omit
   * to preserve; send empty array or null to clear. Maximum 256. `web_fetch` and
   * `web_search` are not supported on Amazon Bedrock: a `configs` entry that names
   * either fails with a 400 error.
   */
  tools?: Array<BetaManagedAgentsBedrockAgentToolParams> | null;

  /**
   * Body param: The agent's current version, used to prevent concurrent overwrites.
   * Obtain this value from a create or retrieve response. Must be at least 1 if
   * specified. When supplied, the request fails if it does not match the server's
   * current version; omit, or send null, to apply the update unconditionally.
   */
  version?: number | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockAgentListParams extends PageCursorParams {
  /**
   * Query param: Return agents created at or after this time (inclusive).
   */
  'created_at[gte]'?: string;

  /**
   * Query param: Return agents created at or before this time (inclusive).
   */
  'created_at[lte]'?: string;

  /**
   * Query param: Include archived agents in results. Defaults to false.
   */
  include_archived?: boolean;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockAgentArchiveParams {
  /**
   * This endpoint is in beta: requests must send `managed-agents-2026-04-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

BedrockAgents.BedrockVersions = BedrockVersions;

export declare namespace BedrockAgents {
  export {
    type BetaManagedAgentsAWSAgentCoreGatewayMCPServer as BetaManagedAgentsAWSAgentCoreGatewayMCPServer,
    type BetaManagedAgentsAWSAgentCoreGatewayMCPServerParams as BetaManagedAgentsAWSAgentCoreGatewayMCPServerParams,
    type BetaManagedAgentsBedrockAgent as BetaManagedAgentsBedrockAgent,
    type BetaManagedAgentsBedrockAgentListItem as BetaManagedAgentsBedrockAgentListItem,
    type BetaManagedAgentsBedrockAgentListItemModel as BetaManagedAgentsBedrockAgentListItemModel,
    type BetaManagedAgentsBedrockAgentTool as BetaManagedAgentsBedrockAgentTool,
    type BetaManagedAgentsBedrockAgentToolParams as BetaManagedAgentsBedrockAgentToolParams,
    type BetaManagedAgentsBedrockModelConfigParams as BetaManagedAgentsBedrockModelConfigParams,
    type BetaManagedAgentsBedrockMultiagentCoordinator as BetaManagedAgentsBedrockMultiagentCoordinator,
    type BetaManagedAgentsBedrockMultiagentCoordinatorParams as BetaManagedAgentsBedrockMultiagentCoordinatorParams,
    type BetaManagedAgentsBedrockMultiagentRosterEntryParams as BetaManagedAgentsBedrockMultiagentRosterEntryParams,
    type BetaManagedAgentsCallerIdentity as BetaManagedAgentsCallerIdentity,
    type BetaManagedAgentsIAMUserActor as BetaManagedAgentsIAMUserActor,
    type BetaManagedAgentsMemoryToolConfig as BetaManagedAgentsMemoryToolConfig,
    type BetaManagedAgentsMemoryToolConfigParams as BetaManagedAgentsMemoryToolConfigParams,
    type BetaManagedAgentsMemoryToolName as BetaManagedAgentsMemoryToolName,
    type BetaManagedAgentsMemoryToolset20261030 as BetaManagedAgentsMemoryToolset20261030,
    type BetaManagedAgentsMemoryToolset20261030Params as BetaManagedAgentsMemoryToolset20261030Params,
    type BetaManagedAgentsPersonActor as BetaManagedAgentsPersonActor,
    type BetaManagedAgentsRoleActor as BetaManagedAgentsRoleActor,
    type BetaManagedAgentsRootUserActor as BetaManagedAgentsRootUserActor,
    type BetaManagedAgentsS3MountSkill as BetaManagedAgentsS3MountSkill,
    type BetaManagedAgentsS3MountSkillParams as BetaManagedAgentsS3MountSkillParams,
    type BetaManagedAgentsSandboxPathSkill as BetaManagedAgentsSandboxPathSkill,
    type BetaManagedAgentsSandboxPathSkillParams as BetaManagedAgentsSandboxPathSkillParams,
    type BetaManagedAgentsSandboxSkill as BetaManagedAgentsSandboxSkill,
    type BetaManagedAgentsSandboxSkillParams as BetaManagedAgentsSandboxSkillParams,
    type BetaManagedAgentsBedrockAgentListItemsPageCursor as BetaManagedAgentsBedrockAgentListItemsPageCursor,
    type BedrockAgentCreateParams as BedrockAgentCreateParams,
    type BedrockAgentRetrieveParams as BedrockAgentRetrieveParams,
    type BedrockAgentUpdateParams as BedrockAgentUpdateParams,
    type BedrockAgentListParams as BedrockAgentListParams,
    type BedrockAgentArchiveParams as BedrockAgentArchiveParams,
  };

  export { BedrockVersions as BedrockVersions, type BedrockVersionListParams as BedrockVersionListParams };
}

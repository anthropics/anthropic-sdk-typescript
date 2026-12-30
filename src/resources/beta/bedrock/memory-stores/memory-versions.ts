import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as MemoriesAPI from '../../memory-stores/memories';
import * as MemoryVersionsAPI from '../../memory-stores/memory-versions';
import * as AgentsAPI from '../agents/agents';
import { APIPromise } from '../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class BedrockMemoryVersions extends APIResource {
  /**
   * Retrieve a Memory Version
   */
  retrieve(
    memoryVersionID: string,
    params: BedrockMemoryVersionRetrieveParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockMemoryVersion> {
    const { memory_store_id, betas, ...query } = params;
    return this._client.get(path`/v1/memory_stores/${memory_store_id}/memory_versions/${memoryVersionID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.memory_stores.memory_versions.retrieve', options, {
        route: '/v1/memory_stores/{memory_store_id}/memory_versions/{memory_version_id}',
        queryParams: ['view'],
        attributes: {
          'gen_ai.memory.store.id': memory_store_id,
          'anthropic.memory_store.memory_version.id': memoryVersionID,
        },
      }),
    });
  }

  /**
   * List Memory Versions
   */
  list(
    memoryStoreID: string,
    params: BedrockMemoryVersionListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaManagedAgentsBedrockMemoryVersionsPageCursor, BetaManagedAgentsBedrockMemoryVersion> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/memory_stores/${memoryStoreID}/memory_versions`,
      PageCursor<BetaManagedAgentsBedrockMemoryVersion>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.memory_stores.memory_versions.list', options, {
          route: '/v1/memory_stores/{memory_store_id}/memory_versions',
          queryParams: [
            'created_at[gte]',
            'created_at[lte]',
            'created_by_me',
            'limit',
            'memory_id',
            'operation',
            'page',
            'session_id',
            'session_thread_id',
            'tool_use_id',
            'view',
          ],
          attributes: { 'gen_ai.memory.store.id': memoryStoreID },
        }),
      },
    );
  }

  /**
   * Redact a Memory Version
   */
  redact(
    memoryVersionID: string,
    params: BedrockMemoryVersionRedactParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockMemoryVersion> {
    const { memory_store_id, betas } = params;
    return this._client.post(
      path`/v1/memory_stores/${memory_store_id}/memory_versions/${memoryVersionID}/redact`,
      {
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.memory_stores.memory_versions.redact', options, {
          route: '/v1/memory_stores/{memory_store_id}/memory_versions/{memory_version_id}/redact',
          attributes: {
            'gen_ai.memory.store.id': memory_store_id,
            'anthropic.memory_store.memory_version.id': memoryVersionID,
          },
        }),
      },
    );
  }
}

export type BetaManagedAgentsBedrockMemoryVersionsPageCursor =
  PageCursor<BetaManagedAgentsBedrockMemoryVersion>;

/**
 * Who wrote a memory version. A write through a memory tool is a `session_actor`.
 * A write through the API is the caller, with the fields `created_by` has on a
 * memory store. Treat a `type` you don't know as an unknown writer.
 */
export type BetaManagedAgentsBedrockMemoryActor =
  | BetaManagedAgentsBedrockSessionActor
  | AgentsAPI.BetaManagedAgentsPersonActor
  | AgentsAPI.BetaManagedAgentsRoleActor
  | AgentsAPI.BetaManagedAgentsIAMUserActor
  | AgentsAPI.BetaManagedAgentsRootUserActor;

/**
 * One entry in a memory's history on Amazon Bedrock, recording a single change and
 * who made it.
 *
 * Every change to a memory adds one version, whether it came through the API or
 * through a memory tool. Retrieving a redacted version succeeds, with `content`,
 * `path`, `content_size_bytes`, and `content_sha256` set to `null`. Check
 * `redacted_at` to find out whether a version was redacted.
 */
export interface BetaManagedAgentsBedrockMemoryVersion {
  /**
   * Unique identifier for this version (a `memver_...` value).
   */
  id: string;

  /**
   * The memory's UTF-8 text content as of this version. `null` when `view=basic`,
   * when `operation` is `deleted`, or when redacted.
   */
  content: string | null;

  /**
   * Lowercase hex SHA-256 digest of `content` as of this version (64 characters).
   * `null` when `operation` is `deleted` or when redacted.
   */
  content_sha256: string | null;

  /**
   * Size of `content` in bytes as of this version. `null` when `operation` is
   * `deleted` or when redacted.
   */
  content_size_bytes: number | null;

  /**
   * When this version was written.
   */
  created_at: string;

  /**
   * Who made this change to the memory. Redacting the version doesn't change this
   * field.
   */
  created_by: BetaManagedAgentsBedrockMemoryActor;

  /**
   * The ID of the memory that this version belongs to (`mem_...`). It stays valid as
   * a filter after the memory is deleted.
   */
  memory_id: string;

  /**
   * ID of the memory store this version belongs to (a `memstore_...` value).
   */
  memory_store_id: string;

  /**
   * The kind of change this version records: `created`, `modified`, or `deleted`.
   */
  operation: MemoryVersionsAPI.BetaManagedAgentsMemoryVersionOperation;

  /**
   * The memory's path at the time of this write. `null` when redacted.
   */
  path: string | null;

  /**
   * When the version was redacted, or `null` if it hasn't been.
   */
  redacted_at: string | null;

  /**
   * The caller that redacted this version, or `null` if it has not been redacted.
   * Never a session: no memory tool redacts.
   */
  redacted_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  type: 'memory_version';
}

/**
 * A write that an agent made through a memory tool.
 */
export interface BetaManagedAgentsBedrockSessionActor {
  /**
   * ID of the session (`sesn_...`).
   */
  session_id: string;

  /**
   * ID of the thread whose agent made the call (`sthr_...`).
   */
  session_thread_id: string;

  /**
   * The `id` of the call's `agent.tool_use` event (`sevt_...`).
   */
  tool_use_id: string;

  type: 'session_actor';
}

export interface BedrockMemoryVersionRetrieveParams {
  /**
   * Path param: The ID of the memory store that holds the version (`memstore_...`).
   */
  memory_store_id: string;

  /**
   * Query param: Whether a `memory` or `memory_version` in the response includes its
   * `content`. Defaults to `full` on retrieve operations and to `basic` on list,
   * create, and update operations.
   *
   * With `full`, list operations return at most 20 items per page.
   */
  view?: MemoriesAPI.BetaManagedAgentsMemoryView;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryVersionListParams extends PageCursorParams {
  /**
   * Query param: Return versions created at or after this time (inclusive).
   */
  'created_at[gte]'?: string;

  /**
   * Query param: Return versions created at or before this time (inclusive).
   */
  'created_at[lte]'?: string;

  /**
   * Query param: When true, returns only versions that the caller wrote through the
   * API. Default: false.
   */
  created_by_me?: boolean;

  /**
   * Query param: Return only versions of the memory with this ID (`mem_...`). The
   * filter follows renames and still works after the memory is deleted.
   */
  memory_id?: string;

  /**
   * Query param: Return only versions that record this kind of change.
   */
  operation?: MemoryVersionsAPI.BetaManagedAgentsMemoryVersionOperation;

  /**
   * Query param: Return only versions that an agent of the session with this ID
   * wrote.
   */
  session_id?: string;

  /**
   * Query param: Return only versions that the agent of the thread with this ID
   * wrote.
   */
  session_thread_id?: string;

  /**
   * Query param: Return only the version that the tool call with this
   * `agent.tool_use` event ID appended, if it appended one.
   */
  tool_use_id?: string;

  /**
   * Query param: Whether a `memory` or `memory_version` in the response includes its
   * `content`. Defaults to `full` on retrieve operations and to `basic` on list,
   * create, and update operations.
   *
   * With `full`, list operations return at most 20 items per page.
   */
  view?: MemoriesAPI.BetaManagedAgentsMemoryView;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryVersionRedactParams {
  /**
   * Path param: The ID of the memory store that holds the version (`memstore_...`).
   */
  memory_store_id: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace BedrockMemoryVersions {
  export {
    type BetaManagedAgentsBedrockMemoryActor as BetaManagedAgentsBedrockMemoryActor,
    type BetaManagedAgentsBedrockMemoryVersion as BetaManagedAgentsBedrockMemoryVersion,
    type BetaManagedAgentsBedrockSessionActor as BetaManagedAgentsBedrockSessionActor,
    type BetaManagedAgentsBedrockMemoryVersionsPageCursor as BetaManagedAgentsBedrockMemoryVersionsPageCursor,
    type BedrockMemoryVersionRetrieveParams as BedrockMemoryVersionRetrieveParams,
    type BedrockMemoryVersionListParams as BedrockMemoryVersionListParams,
    type BedrockMemoryVersionRedactParams as BedrockMemoryVersionRedactParams,
  };
}

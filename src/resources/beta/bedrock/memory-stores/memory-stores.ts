import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as MemoryStoresAPI from '../../memory-stores/memory-stores';
import * as AgentsAPI from '../agents/agents';
import * as MemoriesAPI from './memories';
import {
  BedrockMemories,
  BedrockMemoryCreateParams,
  BedrockMemoryDeleteParams,
  BedrockMemoryListParams,
  BedrockMemoryRetrieveParams,
  BedrockMemoryUpdateParams,
} from './memories';
import * as MemoryVersionsAPI from './memory-versions';
import {
  BedrockMemoryVersionListParams,
  BedrockMemoryVersionRedactParams,
  BedrockMemoryVersionRetrieveParams,
  BedrockMemoryVersions,
  BetaManagedAgentsBedrockMemoryActor,
  BetaManagedAgentsBedrockMemoryVersion,
  BetaManagedAgentsBedrockMemoryVersionsPageCursor,
  BetaManagedAgentsBedrockSessionActor,
} from './memory-versions';
import { APIPromise } from '../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startApiCallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class BedrockMemoryStores extends APIResource {
  memories: MemoriesAPI.BedrockMemories = new MemoriesAPI.BedrockMemories(this._client);
  memoryVersions: MemoryVersionsAPI.BedrockMemoryVersions = new MemoryVersionsAPI.BedrockMemoryVersions(
    this._client,
  );

  /**
   * Create a Memory Store
   */
  create(
    params: BedrockMemoryStoreCreateParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockMemoryStore> {
    const { betas, ...body } = params;
    return this._client.post('/v1/memory_stores', {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.create', options, {
        route: '/v1/memory_stores',
        createdIDAttribute: 'gen_ai.memory.store.id',
      }),
    });
  }

  /**
   * Retrieve a Memory Store
   */
  retrieve(
    memoryStoreID: string,
    params: BedrockMemoryStoreRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockMemoryStore> {
    const { betas } = params ?? {};
    return this._client.get(path`/v1/memory_stores/${memoryStoreID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.retrieve', options, {
        route: '/v1/memory_stores/{memory_store_id}',
        attributes: { 'gen_ai.memory.store.id': memoryStoreID },
      }),
    });
  }

  /**
   * Update a Memory Store
   */
  update(
    memoryStoreID: string,
    params: BedrockMemoryStoreUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockMemoryStore> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/memory_stores/${memoryStoreID}`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.update', options, {
        route: '/v1/memory_stores/{memory_store_id}',
        attributes: { 'gen_ai.memory.store.id': memoryStoreID },
      }),
    });
  }

  /**
   * List Memory Stores
   */
  list(
    params: BedrockMemoryStoreListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<
    BetaManagedAgentsBedrockMemoryStoreListItemsPageCursor,
    BetaManagedAgentsBedrockMemoryStoreListItem
  > {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      '/v1/memory_stores',
      PageCursor<BetaManagedAgentsBedrockMemoryStoreListItem>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startApiCallSpan(this._client, 'anthropic.memory_stores.list', options, {
          route: '/v1/memory_stores',
          queryParams: [
            'created_at[gte]',
            'created_at[lte]',
            'created_by_me',
            'include_archived',
            'limit',
            'page',
          ],
        }),
      },
    );
  }

  /**
   * Delete a Memory Store
   */
  delete(
    memoryStoreID: string,
    params: BedrockMemoryStoreDeleteParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<MemoryStoresAPI.BetaManagedAgentsDeletedMemoryStore> {
    const { betas } = params ?? {};
    return this._client.delete(path`/v1/memory_stores/${memoryStoreID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.delete', options, {
        route: '/v1/memory_stores/{memory_store_id}',
        attributes: { 'gen_ai.memory.store.id': memoryStoreID },
      }),
    });
  }

  /**
   * Archive a Memory Store
   */
  archive(
    memoryStoreID: string,
    params: BedrockMemoryStoreArchiveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaManagedAgentsBedrockMemoryStore> {
    const { betas } = params ?? {};
    return this._client.post(path`/v1/memory_stores/${memoryStoreID}/archive`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.archive', options, {
        route: '/v1/memory_stores/{memory_store_id}/archive',
        attributes: { 'gen_ai.memory.store.id': memoryStoreID },
      }),
    });
  }
}

export type BetaManagedAgentsBedrockMemoryStoreListItemsPageCursor =
  PageCursor<BetaManagedAgentsBedrockMemoryStoreListItem>;

/**
 * A `memory_store` on Amazon Bedrock: a named container for agent memories. Attach
 * a store to a session via `resources[]`.
 */
export interface BetaManagedAgentsBedrockMemoryStore {
  /**
   * The unique ID of the memory store (`memstore_...`). Use it to attach the store
   * to a session.
   */
  id: string;

  /**
   * When the memory store was archived. Null if it hasn't been.
   */
  archived_at: string | null;

  /**
   * Where the store's memories are kept. It never changes.
   */
  backend: BetaManagedAgentsManagedMemoryStoreBackend;

  /**
   * When the memory store was created.
   */
  created_at: string;

  /**
   * The caller that created the memory store. Null when no creator was recorded.
   */
  created_by: AgentsAPI.BetaManagedAgentsCallerIdentity | null;

  /**
   * Free-text description of what the store contains. Empty string when unset.
   */
  description: string;

  /**
   * Key-value pairs for your own use.
   */
  metadata: { [key: string]: string };

  /**
   * Human-readable name for the store.
   */
  name: string;

  /**
   * ARN of the memory store itself, not of an IAM role. It never changes. Null for a
   * store that was created without one.
   */
  resource_arn: string | null;

  type: 'memory_store';

  /**
   * When the memory store was last changed. Archiving the store sets it too, the
   * first time only.
   */
  updated_at: string;
}

/**
 * A `memory_store` on Amazon Bedrock, as the list of memory stores returns it.
 * This item has only these fields. To read the other fields, such as
 * `description`, `metadata` and `backend`, retrieve the store by its `id`.
 */
export interface BetaManagedAgentsBedrockMemoryStoreListItem {
  /**
   * The unique ID of the memory store (`memstore_...`). Use it to attach the store
   * to a session.
   */
  id: string;

  /**
   * When the memory store was archived. Null if it hasn't been.
   */
  archived_at: string | null;

  /**
   * When the memory store was created.
   */
  created_at: string;

  /**
   * True when the caller that made this list request created the memory store.
   * Otherwise false.
   */
  created_by_me: boolean;

  /**
   * Human-readable name for the store.
   */
  name: string;

  /**
   * ARN of the memory store itself, not of an IAM role. It never changes. Null for a
   * store that was created without one.
   */
  resource_arn: string | null;

  type: 'memory_store';

  /**
   * When the memory store was last changed. Archiving the store sets it too, the
   * first time only.
   */
  updated_at: string;
}

/**
 * The service manages the memories. You supply no S3 bucket, and nothing is
 * mounted in the sandbox.
 */
export interface BetaManagedAgentsManagedMemoryStoreBackend {
  type: 'managed';
}

export interface BedrockMemoryStoreCreateParams {
  /**
   * Body param: The name of the memory store, 1 to 255 characters long, without
   * control characters. Names don't have to be unique. Shown to the agent in
   * sessions that attach the store.
   */
  name: string;

  /**
   * Body param: Where the store's memories are kept. Omitted and null mean
   * `{"type": "managed"}`. Can't be changed after create.
   */
  backend?: BetaManagedAgentsManagedMemoryStoreBackend | null;

  /**
   * Body param: Free-text description of what the store contains, up to 1,024
   * characters. Shown to the agent in sessions that attach the store, so word it to
   * be useful to the agent.
   */
  description?: string;

  /**
   * Body param: Key-value pairs for your own use. At most 16 pairs, keys up to 64
   * characters, values up to 512 characters.
   */
  metadata?: { [key: string]: string };

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryStoreRetrieveParams {
  /**
   * This endpoint is in beta: requests must send `managed-agents-2026-04-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryStoreUpdateParams {
  /**
   * Body param: New description for the store, up to 1,024 characters. Pass an empty
   * string to clear it.
   */
  description?: string | null;

  /**
   * Body param: Changes to apply to the memory store's metadata. Keys you leave out
   * keep their values.
   *
   * Set a key to a string to add or replace it, or to `null` to remove it. After the
   * change, the metadata can hold at most 16 key-value pairs. Keys are 1 to 64
   * characters long and values at most 512 characters.
   */
  metadata?: { [key: string]: string | null } | null;

  /**
   * Body param: The new name of the memory store, 1 to 255 characters long, without
   * control characters.
   *
   * Sessions created after the change use the new name for the store's directory
   * under `/mnt/memory/`.
   */
  name?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryStoreListParams extends PageCursorParams {
  /**
   * Query param: Return only memory stores created at or after this time
   * (inclusive).
   */
  'created_at[gte]'?: string;

  /**
   * Query param: Return only memory stores created at or before this time.
   */
  'created_at[lte]'?: string;

  /**
   * Query param: When true, returns only memory stores that the caller created.
   * Default: false.
   */
  created_by_me?: boolean;

  /**
   * Query param: Include archived stores in results. Defaults to false.
   */
  include_archived?: boolean;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryStoreDeleteParams {
  /**
   * This endpoint is in beta: requests must send `managed-agents-2026-04-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryStoreArchiveParams {
  /**
   * This endpoint is in beta: requests must send `managed-agents-2026-04-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

BedrockMemoryStores.BedrockMemories = BedrockMemories;
BedrockMemoryStores.BedrockMemoryVersions = BedrockMemoryVersions;

export declare namespace BedrockMemoryStores {
  export {
    type BetaManagedAgentsBedrockMemoryStore as BetaManagedAgentsBedrockMemoryStore,
    type BetaManagedAgentsBedrockMemoryStoreListItem as BetaManagedAgentsBedrockMemoryStoreListItem,
    type BetaManagedAgentsManagedMemoryStoreBackend as BetaManagedAgentsManagedMemoryStoreBackend,
    type BetaManagedAgentsBedrockMemoryStoreListItemsPageCursor as BetaManagedAgentsBedrockMemoryStoreListItemsPageCursor,
    type BedrockMemoryStoreCreateParams as BedrockMemoryStoreCreateParams,
    type BedrockMemoryStoreRetrieveParams as BedrockMemoryStoreRetrieveParams,
    type BedrockMemoryStoreUpdateParams as BedrockMemoryStoreUpdateParams,
    type BedrockMemoryStoreListParams as BedrockMemoryStoreListParams,
    type BedrockMemoryStoreDeleteParams as BedrockMemoryStoreDeleteParams,
    type BedrockMemoryStoreArchiveParams as BedrockMemoryStoreArchiveParams,
  };

  export {
    BedrockMemories as BedrockMemories,
    type BedrockMemoryCreateParams as BedrockMemoryCreateParams,
    type BedrockMemoryRetrieveParams as BedrockMemoryRetrieveParams,
    type BedrockMemoryUpdateParams as BedrockMemoryUpdateParams,
    type BedrockMemoryListParams as BedrockMemoryListParams,
    type BedrockMemoryDeleteParams as BedrockMemoryDeleteParams,
  };

  export {
    BedrockMemoryVersions as BedrockMemoryVersions,
    type BetaManagedAgentsBedrockMemoryActor as BetaManagedAgentsBedrockMemoryActor,
    type BetaManagedAgentsBedrockMemoryVersion as BetaManagedAgentsBedrockMemoryVersion,
    type BetaManagedAgentsBedrockSessionActor as BetaManagedAgentsBedrockSessionActor,
    type BetaManagedAgentsBedrockMemoryVersionsPageCursor as BetaManagedAgentsBedrockMemoryVersionsPageCursor,
    type BedrockMemoryVersionRetrieveParams as BedrockMemoryVersionRetrieveParams,
    type BedrockMemoryVersionListParams as BedrockMemoryVersionListParams,
    type BedrockMemoryVersionRedactParams as BedrockMemoryVersionRedactParams,
  };
}

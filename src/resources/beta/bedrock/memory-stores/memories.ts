import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as MemoriesAPI from '../../memory-stores/memories';
import { BetaManagedAgentsMemoryListItemsPageCursor } from '../../memory-stores/memories';
import { APIPromise } from '../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startApiCallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class BedrockMemories extends APIResource {
  /**
   * Create a Memory
   */
  create(
    memoryStoreID: string,
    params: BedrockMemoryCreateParams,
    options?: RequestOptions,
  ): APIPromise<MemoriesAPI.BetaManagedAgentsMemory> {
    const { view, betas, ...body } = params;
    return this._client.post(path`/v1/memory_stores/${memoryStoreID}/memories`, {
      query: { view },
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.memories.create', options, {
        route: '/v1/memory_stores/{memory_store_id}/memories',
        queryParams: ['view'],
        attributes: { 'gen_ai.memory.store.id': memoryStoreID },
        createdIDAttribute: 'gen_ai.memory.record.id',
      }),
    });
  }

  /**
   * Retrieve a Memory
   */
  retrieve(
    memoryID: string,
    params: BedrockMemoryRetrieveParams,
    options?: RequestOptions,
  ): APIPromise<MemoriesAPI.BetaManagedAgentsMemory> {
    const { memory_store_id, betas, ...query } = params;
    return this._client.get(path`/v1/memory_stores/${memory_store_id}/memories/${memoryID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.memories.retrieve', options, {
        route: '/v1/memory_stores/{memory_store_id}/memories/{memory_id}',
        queryParams: ['view'],
        attributes: { 'gen_ai.memory.store.id': memory_store_id, 'gen_ai.memory.record.id': memoryID },
      }),
    });
  }

  /**
   * Update a Memory
   */
  update(
    memoryID: string,
    params: BedrockMemoryUpdateParams,
    options?: RequestOptions,
  ): APIPromise<MemoriesAPI.BetaManagedAgentsMemory> {
    const { memory_store_id, view, betas, ...body } = params;
    return this._client.post(path`/v1/memory_stores/${memory_store_id}/memories/${memoryID}`, {
      query: { view },
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.memories.update', options, {
        route: '/v1/memory_stores/{memory_store_id}/memories/{memory_id}',
        queryParams: ['view'],
        attributes: { 'gen_ai.memory.store.id': memory_store_id, 'gen_ai.memory.record.id': memoryID },
      }),
    });
  }

  /**
   * List Memories
   */
  list(
    memoryStoreID: string,
    params: BedrockMemoryListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaManagedAgentsMemoryListItemsPageCursor, MemoriesAPI.BetaManagedAgentsMemoryListItem> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/memory_stores/${memoryStoreID}/memories`,
      PageCursor<MemoriesAPI.BetaManagedAgentsMemoryListItem>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true', bedrock: 'true' },
        __span: startApiCallSpan(this._client, 'anthropic.memory_stores.memories.list', options, {
          route: '/v1/memory_stores/{memory_store_id}/memories',
          queryParams: ['depth', 'limit', 'page', 'path_prefix', 'view'],
          contentQueryParams: ['page'],
          attributes: { 'gen_ai.memory.store.id': memoryStoreID },
        }),
      },
    );
  }

  /**
   * Delete a Memory
   */
  delete(
    memoryID: string,
    params: BedrockMemoryDeleteParams,
    options?: RequestOptions,
  ): APIPromise<MemoriesAPI.BetaManagedAgentsDeletedMemory> {
    const { memory_store_id, expected_content_sha256, betas } = params;
    return this._client.delete(path`/v1/memory_stores/${memory_store_id}/memories/${memoryID}`, {
      query: { expected_content_sha256 },
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'managed-agents-2026-04-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true', bedrock: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.memory_stores.memories.delete', options, {
        route: '/v1/memory_stores/{memory_store_id}/memories/{memory_id}',
        queryParams: ['expected_content_sha256'],
        attributes: { 'gen_ai.memory.store.id': memory_store_id, 'gen_ai.memory.record.id': memoryID },
      }),
    });
  }
}

export interface BedrockMemoryCreateParams {
  /**
   * Body param: The UTF-8 text content of the new memory. Pass `""` to create an
   * empty memory.
   *
   * The maximum size is 100 kB (102,400 bytes).
   */
  content: string | null;

  /**
   * Body param: The path of the new memory, such as `/projects/foo/notes.md`. Paths
   * are case-sensitive.
   *
   * A path starts with `/` and has 1 to 20 segments. A segment can't be empty and
   * can't be `.` or `..`. A path can't contain control characters, format
   * characters, or the line and paragraph separators U+2028 and U+2029. It must be
   * in Unicode Normalization Form C and at most 1,024 bytes long.
   */
  path: string;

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

export interface BedrockMemoryRetrieveParams {
  /**
   * Path param: The ID of the memory store that holds the memory (`memstore_...`).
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

export interface BedrockMemoryUpdateParams {
  /**
   * Path param: The ID of the memory store that holds the memory (`memstore_...`).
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
   * Body param: New UTF-8 text content for the memory. Maximum 100 kB (102,400
   * bytes). Omit to leave the content unchanged (e.g., for a rename-only update).
   */
  content?: string | null;

  /**
   * Body param: The new path of the memory, which renames it. Omit it to keep the
   * current path.
   *
   * The memory keeps its `id`. A path starts with `/` and has 1 to 20 segments. A
   * segment can't be empty and can't be `.` or `..`. A path can't contain control
   * characters, format characters, or the line and paragraph separators U+2028 and
   * U+2029. It must be in Unicode Normalization Form C and at most 1,024 bytes long.
   * Paths are case-sensitive.
   */
  path?: string | null;

  /**
   * Body param: The condition that the memory must meet for the update to apply.
   * Omit it to update unconditionally.
   *
   * If the condition fails, the request fails with HTTP status 409.
   */
  precondition?: MemoriesAPI.BetaManagedAgentsPrecondition;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryListParams extends PageCursorParams {
  /**
   * Query param: How far below `path_prefix` to list. Defaults to `0`, which lists
   * every memory below the prefix.
   *
   * Pass `1` to list only the direct children. Deeper memories are then grouped into
   * `memory_prefix` items.
   */
  depth?: number;

  /**
   * Query param: Return only memories whose path starts with this prefix, such as
   * `/notes/`. This value appears in request URLs. Do not include secrets or
   * personally identifiable information.
   *
   * Omit it to list the whole store. The prefix must end with `/` and matches whole
   * segments, so `/notes/` matches `/notes/todo.md` but not
   * `/notes-archive/todo.md`.
   */
  path_prefix?: string;

  /**
   * Query param: Whether each memory in the response includes `content`. Defaults to
   * `basic`, which sets it to `null`.
   *
   * With `full`, a page holds at most 20 items.
   */
  view?: MemoriesAPI.BetaManagedAgentsMemoryView;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BedrockMemoryDeleteParams {
  /**
   * Path param: The ID of the memory store that holds the memory (`memstore_...`).
   */
  memory_store_id: string;

  /**
   * Query param: Delete the memory only if its current `content_sha256` equals this
   * value, given as 64 lowercase hexadecimal characters. Omit it to delete
   * unconditionally. If the hashes differ, the request fails with HTTP status 409
   * and nothing is deleted.
   */
  expected_content_sha256?: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `managed-agents-2026-04-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace BedrockMemories {
  export {
    type BedrockMemoryCreateParams as BedrockMemoryCreateParams,
    type BedrockMemoryRetrieveParams as BedrockMemoryRetrieveParams,
    type BedrockMemoryUpdateParams as BedrockMemoryUpdateParams,
    type BedrockMemoryListParams as BedrockMemoryListParams,
    type BedrockMemoryDeleteParams as BedrockMemoryDeleteParams,
  };
}

export { type BetaManagedAgentsMemoryListItemsPageCursor };

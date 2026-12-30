import { APIResource } from '../../../core/resource';
import * as BetaAPI from '../beta';
import * as ConnectorsAPI from './connectors/connectors';
import { APIPromise } from '../../../core/api-promise';
import { ServiceUnavailableError } from '../../../core/error';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../core/pagination';
import { buildHeaders } from '../../../internal/headers';
import { RequestOptions } from '../../../internal/request-options';
import { startAPICallSpan } from '../../../internal/tracing';
import { path } from '../../../internal/utils/path';

/**
 * The members waiting on the connector were denied, but the Connector Request
 * Block could not be recorded. Repeat the request to finish.
 */
export class BetaBlockNotRecordedError extends ServiceUnavailableError {
  declare readonly errorCode: 'block_not_recorded';
  declare readonly details: BetaBlockNotRecordedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaBlockNotRecordedError';
}

/**
 * The connector was enabled and the Connector Request approved, but its Connector
 * Request Block could not be removed. Repeat the request, or delete the block, to
 * finish.
 */
export class BetaBlockNotRemovedError extends ServiceUnavailableError {
  declare readonly errorCode: 'block_not_removed';
  declare readonly details: BetaBlockNotRemovedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaBlockNotRemovedError';
}

export class ConnectorRequestBlocks extends APIResource {
  /**
   * Retrieve the organization's Connector Request Block for one directory connector.
   *
   * Returns `404` when the connector is not blocked.
   *
   * **Accepted credentials:** an Admin API key with the `read:connectors` or
   * `read:org_audit` scope, or a Compliance Access Key with the
   * `read:compliance_org_data` scope. That scope is accepted only while the
   * Compliance API is enabled.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-connectors-2026-09-16`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Connectors API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @example
   * ```ts
   * const betaConnectorRequestBlock =
   *   await client.beta.organization.connectorRequestBlocks.retrieve(
   *     'directory_connector_id',
   *   );
   * ```
   */
  retrieve(
    directoryConnectorID: string,
    params: ConnectorRequestBlockRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaConnectorRequestBlock> {
    const { betas, ...query } = params ?? {};
    return this._client.get(path`/v1/organizations/connector_request_blocks/${directoryConnectorID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.connector_request_blocks.retrieve',
        options,
        {
          route: '/v1/organizations/connector_request_blocks/{directory_connector_id}',
          queryParams: ['organization_id'],
          attributes: { 'anthropic.organization.connector_request_block.id': directoryConnectorID },
        },
      ),
    });
  }

  /**
   * List the organization's Connector Request Blocks, the most recently set first.
   *
   * A Connector Request Block stops the organization's members from asking for one
   * directory connector in claude.ai. It is identified by `directory_connector.id`
   * and has no ID of its own. A block is set with the Set Connector Request Block
   * endpoint, by denying a Connector Request with `block`, or by an owner who
   * declines the connector with a block in claude.ai, and it does not expire. It is
   * removed with the Delete Connector Request Block endpoint, by approving the
   * connector's Connector Request, or when an owner enables the connector in
   * claude.ai. A block can exist for a connector that nobody asked for, and is
   * independent of a Connector Request's `status`.
   *
   * **Accepted credentials:** an Admin API key with the `read:connectors` or
   * `read:org_audit` scope, or a Compliance Access Key with the
   * `read:compliance_org_data` scope. That scope is accepted only while the
   * Compliance API is enabled.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-connectors-2026-09-16`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Connectors API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaConnectorRequestBlock of client.beta.organization.connectorRequestBlocks.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: ConnectorRequestBlockListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaConnectorRequestBlocksPageCursor, BetaConnectorRequestBlock> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      '/v1/organizations/connector_request_blocks',
      PageCursor<BetaConnectorRequestBlock>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.connector_request_blocks.list',
          options,
          {
            route: '/v1/organizations/connector_request_blocks',
            queryParams: ['limit', 'organization_id', 'page'],
          },
        ),
      },
    );
  }

  /**
   * Remove the organization's Connector Request Block for one directory connector,
   * so that members can ask for the connector again.
   *
   * Nothing else changes: members waiting on the connector keep waiting, and the
   * connector is not enabled. Returns `404` when the connector is not blocked,
   * including when its block was already removed.
   *
   * **Accepted credentials:** an Admin API key with the `write:connector_requests`
   * scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-connectors-2026-09-16`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Connectors API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaDeletedConnectorRequestBlock =
   *   await client.beta.organization.connectorRequestBlocks.delete(
   *     'directory_connector_id',
   *   );
   * ```
   */
  delete(
    directoryConnectorID: string,
    params: ConnectorRequestBlockDeleteParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaDeletedConnectorRequestBlock> {
    const { betas } = params ?? {};
    return this._client.delete(path`/v1/organizations/connector_request_blocks/${directoryConnectorID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.connector_request_blocks.delete',
        options,
        {
          route: '/v1/organizations/connector_request_blocks/{directory_connector_id}',
          attributes: { 'anthropic.organization.connector_request_block.id': directoryConnectorID },
        },
      ),
    });
  }

  /**
   * Block one directory connector for the organization, whether or not any member
   * asked for it.
   *
   * Members can no longer ask for the connector, and every member waiting on it is
   * denied, as the Deny Connector Request endpoint does. The block is set whatever
   * the Connector Request's `status`. A block that is already present is left as it
   * is and returned. Only a connector that the connector directory lists and shows
   * to the organization can be blocked with this endpoint, and any other returns
   * `404`. To block one that it no longer shows, deny its Connector Request with
   * `block`. A block on a connector that the organization has enabled takes effect
   * once the connector is removed.
   *
   * Setting a block is done in steps that each take effect on their own. A `503`
   * means the call may have stopped part of the way: members it denied stay denied,
   * no block was recorded, and repeating the call finishes it. A `503` with error
   * code `block_not_recorded` means that every waiting member was denied but the
   * block was not recorded. Repeat the call to finish. If the directory has stopped
   * showing the connector meanwhile, the repeat returns `404`, and denying its
   * Connector Request with `block` sets the block instead.
   *
   * **Accepted credentials:** an Admin API key with the `write:connector_requests`
   * scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-connectors-2026-09-16`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Connectors API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaBlockNotRecordedError}
   *
   * @example
   * ```ts
   * const betaConnectorRequestBlock =
   *   await client.beta.organization.connectorRequestBlocks.set(
   *     'directory_connector_id',
   *   );
   * ```
   */
  set(
    directoryConnectorID: string,
    params: ConnectorRequestBlockSetParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaConnectorRequestBlock> {
    const { betas } = params ?? {};
    return this._client.post(path`/v1/organizations/connector_request_blocks/${directoryConnectorID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.connector_request_blocks.set', options, {
        route: '/v1/organizations/connector_request_blocks/{directory_connector_id}',
        attributes: { 'anthropic.organization.connector_request_block.id': directoryConnectorID },
      }),
    });
  }
}

export type BetaConnectorRequestBlocksPageCursor = PageCursor<BetaConnectorRequestBlock>;

/**
 * The members waiting on the connector were denied, but the Connector Request
 * Block could not be recorded. Repeat the request to finish.
 */
export interface BetaBlockNotRecordedErrorDetails {
  error_code: 'block_not_recorded';
}

/**
 * The connector was enabled and the Connector Request approved, but its Connector
 * Request Block could not be removed. Repeat the request, or delete the block, to
 * finish.
 */
export interface BetaBlockNotRemovedErrorDetails {
  error_code: 'block_not_removed';
}

/**
 * Stops the organization's members from asking for one directory connector. It has
 * no ID of its own and is addressed by `directory_connector.id`.
 */
export interface BetaConnectorRequestBlock {
  /**
   * RFC 3339 datetime string: when the block was last set. Setting a block through
   * this API when one is already present does not change it, and an owner who
   * declines the connector with a block again in claude.ai moves it.
   */
  created_at: string;

  /**
   * The blocked directory connector. When the connector directory does not show the
   * listing to the organization, only `id` is set.
   */
  directory_connector: ConnectorsAPI.BetaDirectoryConnector;

  /**
   * Object type. Always `connector_request_block`.
   */
  type: 'connector_request_block';
}

export interface BetaDeletedConnectorRequestBlock {
  /**
   * The directory connector whose block was removed (prefixed `mcpd_`).
   */
  directory_connector_id: string;

  /**
   * Object type. Always `connector_request_block_deleted`.
   */
  type: 'connector_request_block_deleted';
}

export interface ConnectorRequestBlockRetrieveParams {
  /**
   * Query param: For a `read:compliance_org_data` or `read:org_audit` key created
   * for all of a parent organization's linked organizations: a child organization of
   * that parent to read instead of the organization the key was created in, given as
   * the organization's UUID or its `org_`-prefixed ID. A value that is neither
   * returns a 400; an organization that is not a child of the key's parent, or where
   * the Connectors API is not available, returns a 404. Any other key may pass only
   * its own organization's ID here; another organization returns a 404. A key with
   * no organization of its own must always pass `organization_id`.
   */
  organization_id?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-connectors-2026-09-16` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface ConnectorRequestBlockListParams extends PageCursorParams {
  /**
   * Query param: For a `read:compliance_org_data` or `read:org_audit` key created
   * for all of a parent organization's linked organizations: a child organization of
   * that parent to read instead of the organization the key was created in, given as
   * the organization's UUID or its `org_`-prefixed ID. A value that is neither
   * returns a 400; an organization that is not a child of the key's parent, or where
   * the Connectors API is not available, returns a 404. Any other key may pass only
   * its own organization's ID here; another organization returns a 404. A key with
   * no organization of its own must always pass `organization_id`.
   */
  organization_id?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-connectors-2026-09-16` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface ConnectorRequestBlockDeleteParams {
  /**
   * This endpoint is in beta: requests must send `ce-connectors-2026-09-16` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface ConnectorRequestBlockSetParams {
  /**
   * This endpoint is in beta: requests must send `ce-connectors-2026-09-16` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

ConnectorRequestBlocks.BetaBlockNotRecordedError = BetaBlockNotRecordedError;
ConnectorRequestBlocks.BetaBlockNotRemovedError = BetaBlockNotRemovedError;

export declare namespace ConnectorRequestBlocks {
  export {
    BetaBlockNotRecordedError as BetaBlockNotRecordedError,
    BetaBlockNotRemovedError as BetaBlockNotRemovedError,
    type BetaBlockNotRecordedErrorDetails as BetaBlockNotRecordedErrorDetails,
    type BetaBlockNotRemovedErrorDetails as BetaBlockNotRemovedErrorDetails,
    type BetaConnectorRequestBlock as BetaConnectorRequestBlock,
    type BetaDeletedConnectorRequestBlock as BetaDeletedConnectorRequestBlock,
    type BetaConnectorRequestBlocksPageCursor as BetaConnectorRequestBlocksPageCursor,
    type ConnectorRequestBlockRetrieveParams as ConnectorRequestBlockRetrieveParams,
    type ConnectorRequestBlockListParams as ConnectorRequestBlockListParams,
    type ConnectorRequestBlockDeleteParams as ConnectorRequestBlockDeleteParams,
    type ConnectorRequestBlockSetParams as ConnectorRequestBlockSetParams,
  };
}

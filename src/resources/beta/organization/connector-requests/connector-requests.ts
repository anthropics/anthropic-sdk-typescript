import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as RequestersAPI from './requesters';
import {
  BetaConnectorRequestRequester,
  BetaConnectorRequestRequestersPageCursor,
  RequesterListParams,
  Requesters,
} from './requesters';
import * as ConnectorsAPI from '../connectors/connectors';
import { APIPromise } from '../../../../core/api-promise';
import { BadRequestError } from '../../../../core/error';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

/**
 * The Connector Request is already approved and no member is waiting on it, so it
 * cannot be denied. Set a Connector Request Block if members should not be able to
 * ask for the connector again.
 */
export class BetaConnectorRequestApprovedError extends BadRequestError {
  declare readonly errorCode: 'connector_request_approved';
  declare readonly details: BetaConnectorRequestApprovedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaConnectorRequestApprovedError';
}

/**
 * The Connector Request was denied and no member is waiting on it, so it cannot be
 * approved. Enable the connector in claude.ai's settings, or remove any Connector
 * Request Block and approve after a member asks again.
 */
export class BetaConnectorRequestDeniedError extends BadRequestError {
  declare readonly errorCode: 'connector_request_denied';
  declare readonly details: BetaConnectorRequestDeniedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaConnectorRequestDeniedError';
}

/**
 * There are more connector requests than this endpoint can read in one call, and
 * retrying will not help. The message says which filter, if any, narrows the call.
 */
export class BetaTooManyConnectorRequestsError extends BadRequestError {
  declare readonly errorCode: 'too_many_connector_requests';
  declare readonly details: BetaTooManyConnectorRequestsErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTooManyConnectorRequestsError';
}

export class ConnectorRequests extends APIResource {
  requesters: RequestersAPI.Requesters = new RequestersAPI.Requesters(this._client);

  /**
   * Retrieve the organization's Connector Request for one directory connector.
   *
   * Returns `404` when no current member of the organization has asked for the
   * connector.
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
   * @throws {BetaTooManyConnectorRequestsError}
   *
   * @example
   * ```ts
   * const betaConnectorRequest =
   *   await client.beta.organization.connectorRequests.retrieve(
   *     'directory_connector_id',
   *   );
   * ```
   */
  retrieve(
    directoryConnectorID: string,
    params: ConnectorRequestRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaConnectorRequest> {
    const { betas, ...query } = params ?? {};
    return this._client.get(path`/v1/organizations/connector_requests/${directoryConnectorID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.connector_requests.retrieve', options, {
        route: '/v1/organizations/connector_requests/{directory_connector_id}',
        queryParams: ['organization_id'],
        attributes: { 'anthropic.organization.connector_request.id': directoryConnectorID },
      }),
    });
  }

  /**
   * List the organization's Connector Requests, the most recently requested first.
   *
   * A Connector Request gathers the requests that the organization's members make,
   * in claude.ai's connector directory, for one connector. There is one per
   * directory connector that a current member has asked for, identified by
   * `directory_connector.id`, with no ID of its own. Its `status` is `pending` while
   * any member is waiting for a decision, and otherwise reports the most recent
   * decision, made through this API or by an owner in claude.ai. When a member asks
   * again after a decision, the same Connector Request returns to `pending`. Only
   * current members' requests count: when a member leaves, their requests stop
   * counting, and a Connector Request with no requester left is no longer returned.
   *
   * Filters combine, and apply again on every page, so a Connector Request decided
   * while you page through `status[]=pending` drops out of later pages, and one
   * asked for again while you page can appear twice or be skipped. A recent decision
   * or block change, made through this API or in claude.ai, may not show in reads
   * right away.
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
   * @throws {BetaTooManyConnectorRequestsError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaConnectorRequest of client.beta.organization.connectorRequests.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: ConnectorRequestListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaConnectorRequestsPageCursor, BetaConnectorRequest> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList('/v1/organizations/connector_requests', PageCursor<BetaConnectorRequest>, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.connector_requests.list', options, {
        route: '/v1/organizations/connector_requests',
        queryParams: ['actor_ids', 'directory_connector_ids', 'limit', 'organization_id', 'page', 'status'],
      }),
    });
  }

  /**
   * Approve the organization's Connector Request for one directory connector: enable
   * the connector for the organization and approve every member waiting on it.
   *
   * The connector is enabled exactly as when an owner enables it in claude.ai with
   * no options: under the listing's name and URL, without managed sign-in, and with
   * no RBAC Role assignment, so members whose role grants all connectors can use it
   * at once. Every waiting member is approved, with this key as `resolved_by` and
   * one new `resolution_id`, any Connector Request Block on the connector is
   * removed, and the returned Connector Request's `connector_id` is the enabled
   * Connector's ID. If the organization already has a Connector for the listing,
   * nothing is created and the members are approved against it.
   *
   * The call is accepted while the Connector Request is `pending` or `approved`.
   * While it is `approved` and the organization still has the Connector, the call
   * enables nothing and only removes any block. While it is `denied`, the call
   * returns a `400` with error code `connector_request_denied`, because enabling a
   * connector with nobody waiting would leave the status `denied`. Enable the
   * connector in claude.ai's settings instead, or remove any Connector Request Block
   * and approve after a member asks again.
   *
   * Some connectors cannot be enabled through this API while the organization has no
   * Connector for the listing, and return a `400`: one that needs input at enable
   * time that only claude.ai's settings can take (`connector_requires_setup`, whose
   * `details.setup` says which input), one the organization enabled earlier and has
   * since removed (`connector_previously_removed`), any connector while the
   * organization must accept legal terms each time it enables one
   * (`legal_attestation_required`), and one that cannot be enabled in claude.ai
   * either (`connector_unavailable`). In the first three cases an owner can enable
   * the connector in claude.ai, which approves this request; in the last, deny the
   * request so that the members waiting on it are answered. Approvals that enable a
   * connector are also rate limited for each organization, beyond the Admin API's
   * request limits, and a `429` means nothing changed.
   *
   * Approving is done in steps that each take effect on their own. A `503` means the
   * call may have stopped part of the way: a Connector it enabled stays enabled,
   * members it approved stay approved, and repeating the call finishes it. A `503`
   * with error code `block_not_removed` means that everything but removing the block
   * was done. Repeat the call, or delete the Connector Request Block, to finish.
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
   * @throws {CMEKKeyDisabledError}
   * @throws {BetaConnectorPreviouslyRemovedError}
   * @throws {BetaConnectorRequestDeniedError}
   * @throws {BetaConnectorRequiresSetupError}
   * @throws {BetaConnectorUnavailableError}
   * @throws {BetaLegalAttestationRequiredError}
   * @throws {BetaTooManyConnectorRequestsError}
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaBlockNotRemovedError}
   *
   * @example
   * ```ts
   * const betaConnectorRequest =
   *   await client.beta.organization.connectorRequests.approve(
   *     'directory_connector_id',
   *   );
   * ```
   */
  approve(
    directoryConnectorID: string,
    params: ConnectorRequestApproveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaConnectorRequest> {
    const { betas } = params ?? {};
    return this._client.post(path`/v1/organizations/connector_requests/${directoryConnectorID}/approve`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.connector_requests.approve', options, {
        route: '/v1/organizations/connector_requests/{directory_connector_id}/approve',
        attributes: { 'anthropic.organization.connector_request.id': directoryConnectorID },
      }),
    });
  }

  /**
   * Deny the organization's Connector Request for one directory connector: every
   * member waiting on it is denied, and with `block` the connector is also blocked,
   * so that members can no longer ask for it.
   *
   * The denial uses this key as `resolved_by` and one new `resolution_id`. Members
   * are not emailed, and claude.ai shows them the outcome. The call is also accepted
   * as a retry while the Connector Request is `denied`, and then sets the block if
   * `block` is true and no block is set yet. While the Connector Request is
   * `approved`, the call returns a `400` with error code
   * `connector_request_approved`. Set a Connector Request Block instead if members
   * should not be able to ask for the connector again.
   *
   * Denying is done in steps that each take effect on their own. A `503` means the
   * call may have stopped part of the way: members it denied stay denied, and
   * repeating the call finishes it. A `503` with error code `block_not_recorded`
   * means that the members were denied but the block was not recorded. Repeat the
   * call to finish.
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
   * @throws {BetaConnectorRequestApprovedError}
   * @throws {BetaTooManyConnectorRequestsError}
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaBlockNotRecordedError}
   *
   * @example
   * ```ts
   * const betaConnectorRequest =
   *   await client.beta.organization.connectorRequests.deny(
   *     'directory_connector_id',
   *   );
   * ```
   */
  deny(
    directoryConnectorID: string,
    params: ConnectorRequestDenyParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaConnectorRequest> {
    const { betas, ...body } = params ?? {};
    return this._client.post(path`/v1/organizations/connector_requests/${directoryConnectorID}/deny`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.connector_requests.deny', options, {
        route: '/v1/organizations/connector_requests/{directory_connector_id}/deny',
        attributes: { 'anthropic.organization.connector_request.id': directoryConnectorID },
      }),
    });
  }
}

export type BetaConnectorRequestsPageCursor = PageCursor<BetaConnectorRequest>;

/**
 * The requests the organization's current members made for one directory
 * connector, gathered into one object. It has no ID of its own and is addressed by
 * `directory_connector.id`.
 */
export interface BetaConnectorRequest {
  /**
   * Whether a Connector Request Block is set on the connector, so that members
   * cannot ask for it.
   */
  blocked: boolean;

  /**
   * ID of the organization's Connector for this listing (prefixed `mcpsrv_`),
   * however it was added. null while the organization has none, including after it
   * removed one.
   */
  connector_id: string | null;

  /**
   * RFC 3339 datetime string: when the earliest of its current requesters asked.
   */
  created_at: string;

  /**
   * The directory connector the members asked for.
   */
  directory_connector: ConnectorsAPI.BetaDirectoryConnector;

  /**
   * RFC 3339 datetime string: when a member most recently asked.
   */
  latest_requested_at: string;

  /**
   * Identifies the decision that `status` reports (prefixed `rsln_`); the same on
   * every requester that decision answered. null while `pending`, or when that
   * decision was made before decisions had identifiers.
   */
  resolution_id: string | null;

  /**
   * RFC 3339 datetime string: when the decision that `status` reports was made; null
   * while `pending`.
   */
  resolved_at: string | null;

  /**
   * Who made the decision that `status` reports: an `api_actor` for an Admin API
   * key, named even after the key is deleted, or a `user_actor` for an owner in
   * claude.ai. null while `pending`, when the deciding owner has left the
   * organization or deleted their account, or when Anthropic enabled the connector.
   */
  resolved_by: BetaConnectorRequestResolvedBy | null;

  /**
   * `pending` while any member is waiting for a decision; otherwise the most recent
   * decision, `approved` or `denied`, whether made through this API or in claude.ai.
   * It reports the requests, not whether the connector is enabled now.
   */
  status: BetaConnectorRequestStatus;

  /**
   * Object type. Always `connector_request`.
   */
  type: 'connector_request';
}

/**
 * The Connector Request is already approved and no member is waiting on it, so it
 * cannot be denied. Set a Connector Request Block if members should not be able to
 * ask for the connector again.
 */
export interface BetaConnectorRequestApprovedErrorDetails {
  error_code: 'connector_request_approved';
}

/**
 * The Connector Request was denied and no member is waiting on it, so it cannot be
 * approved. Enable the connector in claude.ai's settings, or remove any Connector
 * Request Block and approve after a member asks again.
 */
export interface BetaConnectorRequestDeniedErrorDetails {
  error_code: 'connector_request_denied';
}

export type BetaConnectorRequestResolvedBy =
  | ConnectorsAPI.BetaConnectorUserActor
  | ConnectorsAPI.BetaConnectorAPIActor;

export type BetaConnectorRequestStatus = 'approved' | 'denied' | 'pending';

/**
 * There are more connector requests than this endpoint can read in one call, and
 * retrying will not help. The message says which filter, if any, narrows the call.
 */
export interface BetaTooManyConnectorRequestsErrorDetails {
  error_code: 'too_many_connector_requests';
}

export interface ConnectorRequestRetrieveParams {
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

export interface ConnectorRequestListParams extends PageCursorParams {
  /**
   * Query param: Only the Connector Requests these members asked for (user IDs,
   * prefixed `user_`); at most 100.
   */
  actor_ids?: Array<string> | null;

  /**
   * Query param: Only the Connector Requests for these directory connectors
   * (prefixed `mcpd_`); at most 100.
   */
  directory_connector_ids?: Array<string> | null;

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
   * Query param: Only Connector Requests with these statuses. Omit for all.
   */
  status?: Array<BetaConnectorRequestStatus> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-connectors-2026-09-16` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface ConnectorRequestApproveParams {
  /**
   * This endpoint is in beta: requests must send `ce-connectors-2026-09-16` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface ConnectorRequestDenyParams {
  /**
   * Body param: Also set a Connector Request Block on the connector, so that members
   * can no longer ask for it. Defaults to `false`.
   */
  block?: boolean;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-connectors-2026-09-16` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

ConnectorRequests.BetaConnectorRequestApprovedError = BetaConnectorRequestApprovedError;
ConnectorRequests.BetaConnectorRequestDeniedError = BetaConnectorRequestDeniedError;
ConnectorRequests.BetaTooManyConnectorRequestsError = BetaTooManyConnectorRequestsError;
ConnectorRequests.Requesters = Requesters;

export declare namespace ConnectorRequests {
  export {
    BetaConnectorRequestApprovedError as BetaConnectorRequestApprovedError,
    BetaConnectorRequestDeniedError as BetaConnectorRequestDeniedError,
    BetaTooManyConnectorRequestsError as BetaTooManyConnectorRequestsError,
    type BetaConnectorRequest as BetaConnectorRequest,
    type BetaConnectorRequestApprovedErrorDetails as BetaConnectorRequestApprovedErrorDetails,
    type BetaConnectorRequestDeniedErrorDetails as BetaConnectorRequestDeniedErrorDetails,
    type BetaConnectorRequestResolvedBy as BetaConnectorRequestResolvedBy,
    type BetaConnectorRequestStatus as BetaConnectorRequestStatus,
    type BetaTooManyConnectorRequestsErrorDetails as BetaTooManyConnectorRequestsErrorDetails,
    type BetaConnectorRequestsPageCursor as BetaConnectorRequestsPageCursor,
    type ConnectorRequestRetrieveParams as ConnectorRequestRetrieveParams,
    type ConnectorRequestListParams as ConnectorRequestListParams,
    type ConnectorRequestApproveParams as ConnectorRequestApproveParams,
    type ConnectorRequestDenyParams as ConnectorRequestDenyParams,
  };

  export {
    Requesters as Requesters,
    type BetaConnectorRequestRequester as BetaConnectorRequestRequester,
    type BetaConnectorRequestRequestersPageCursor as BetaConnectorRequestRequestersPageCursor,
    type RequesterListParams as RequesterListParams,
  };
}

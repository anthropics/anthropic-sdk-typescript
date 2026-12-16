import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as ConnectorRequestsAPI from './connector-requests';
import * as ConnectorsAPI from '../connectors/connectors';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class Requesters extends APIResource {
  /**
   * List the members who asked for one directory connector, one entry per request,
   * newest first.
   *
   * A member who asked again after a decision has one entry per request, and only
   * current members' requests are listed. The entries that one decision answered
   * share its `resolution_id`, so filter by `resolution_ids[]` to list the members
   * one decision answered. Returns `404` when no current member of the organization
   * has asked for the connector.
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
   * for await (const betaConnectorRequestRequester of client.beta.organization.connectorRequests.requesters.list(
   *   'directory_connector_id',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    directoryConnectorID: string,
    params: RequesterListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaConnectorRequestRequestersPageCursor, BetaConnectorRequestRequester> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/organizations/connector_requests/${directoryConnectorID}/requesters`,
      PageCursor<BetaConnectorRequestRequester>,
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
          'anthropic.organization.connector_requests.requesters.list',
          options,
          {
            route: '/v1/organizations/connector_requests/{directory_connector_id}/requesters',
            queryParams: ['actor_ids', 'limit', 'organization_id', 'page', 'resolution_ids', 'status'],
            attributes: { 'anthropic.organization.connector_request.id': directoryConnectorID },
          },
        ),
      },
    );
  }
}

export type BetaConnectorRequestRequestersPageCursor = PageCursor<BetaConnectorRequestRequester>;

/**
 * One member's request for the connector, listed under its Connector Request. A
 * member who asked again after a decision appears once per request. It has no ID.
 */
export interface BetaConnectorRequestRequester {
  /**
   * The member who asked, as a `user_actor`.
   */
  actor: ConnectorsAPI.BetaConnectorUserActor | ConnectorsAPI.BetaConnectorAPIActor;

  /**
   * RFC 3339 datetime string: when the member asked.
   */
  created_at: string;

  /**
   * The Connector Request this entry belongs to: the directory connector's ID
   * (prefixed `mcpd_`).
   */
  directory_connector_id: string;

  /**
   * Identifies the decision that answered this request (prefixed `rsln_`), as on a
   * Connector Request's `resolution_id`, and null in the same cases.
   */
  resolution_id: string | null;

  /**
   * RFC 3339 datetime string: when this request was decided; null while `pending`.
   */
  resolved_at: string | null;

  /**
   * Who decided this request, as on a Connector Request's `resolved_by`, and null in
   * the same cases.
   */
  resolved_by: ConnectorRequestsAPI.BetaConnectorRequestResolvedBy | null;

  /**
   * `pending` until this request is decided, then `approved` or `denied`.
   */
  status: ConnectorRequestsAPI.BetaConnectorRequestStatus;

  /**
   * Object type. Always `connector_request_requester`.
   */
  type: 'connector_request_requester';
}

export interface RequesterListParams extends PageCursorParams {
  /**
   * Query param: Only these members' requests (user IDs, prefixed `user_`); at
   * most 100.
   */
  actor_ids?: Array<string> | null;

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
   * Query param: Only the requests these decisions answered (`resolution_id` values,
   * prefixed `rsln_`); at most 100.
   */
  resolution_ids?: Array<string> | null;

  /**
   * Query param: Only requests with these statuses. Omit for all.
   */
  status?: Array<ConnectorRequestsAPI.BetaConnectorRequestStatus> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-connectors-2026-09-16` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace Requesters {
  export {
    type BetaConnectorRequestRequester as BetaConnectorRequestRequester,
    type BetaConnectorRequestRequestersPageCursor as BetaConnectorRequestRequestersPageCursor,
    type RequesterListParams as RequesterListParams,
  };
}

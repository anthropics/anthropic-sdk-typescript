import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class RBACRoles extends APIResource {
  /**
   * List what each of the organization's RBAC Roles grants for one Connector.
   *
   * There is one entry per RBAC Role the organization has, whether or not the role
   * grants the connector, in the order the List RBAC Roles endpoint returns the
   * roles. RBAC Roles limit only members whose organization role is `managed`. Such
   * a member may use the connector when any RBAC Role they hold grants it, and the
   * Connector's `enabled` switch and `tool_policies` still apply. An organization
   * with no RBAC Roles gets an empty list. Read a role's `display_name` with the Get
   * RBAC Role endpoint, which needs its own scopes.
   *
   * An entry's `permission` is `unknown` when this endpoint did not determine that
   * role's access, because the role holds more permissions than this endpoint reads
   * or was no longer found when its permissions were read. Do not read `unknown` as
   * `blocked`. Read the page again, and if the value persists, list that role's
   * permissions with the List RBAC Role Permissions endpoint, which needs one of its
   * own scopes, such as `read:org_audit`.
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
   * for await (const betaConnectorRBACRole of client.beta.organization.connectors.rbacRoles.list(
   *   'connector_id',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    connectorID: string,
    params: RBACRoleListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaConnectorRBACRolesPageCursor, BetaConnectorRBACRole> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/organizations/connectors/${connectorID}/rbac_roles`,
      PageCursor<BetaConnectorRBACRole>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.organization.connectors.rbac_roles.list', options, {
          route: '/v1/organizations/connectors/{connector_id}/rbac_roles',
          queryParams: ['limit', 'organization_id', 'page'],
          attributes: { 'anthropic.organization.connector.id': connectorID },
        }),
      },
    );
  }
}

export type BetaConnectorRBACRolesPageCursor = PageCursor<BetaConnectorRBACRole>;

/**
 * One of the organization's RBAC Roles paired with what it grants for the
 * connector. RBAC Roles limit only members whose organization role is `managed`,
 * who can use the connector when any RBAC Role they hold grants it, and the
 * connector's `enabled` switch and `tool_policies` still apply.
 */
export interface BetaConnectorRBACRole {
  /**
   * Tagged ID of the connector (`mcpsrv_` prefix).
   */
  connector_id: string;

  /**
   * null when `permission` is `blocked` or `unknown`; otherwise `connector` when a
   * tool-access grant of the role is on this connector or one of its tools, and
   * `all_connectors` when only the role's grant on all connectors grants it. It says
   * where a grant exists, not which grant set the level.
   */
  granted_via: 'all_connectors' | 'connector' | null;

  /**
   * `allow` (members need not approve each tool call), `ask` (members approve tool
   * calls), `blocked` (the role does not grant the connector), `custom` (the role
   * grants some of the connector's tools individually) or `unknown` (this endpoint
   * did not read the role's grants, because the role holds more permissions than
   * this endpoint reads or was no longer found when its grants were read; list them
   * with the List RBAC Role Permissions endpoint).
   */
  permission: 'allow' | 'ask' | 'blocked' | 'custom' | 'unknown';

  /**
   * Tagged ID of the RBAC Role (`rbac_role_` prefix), as the RBAC Roles endpoints
   * list it.
   */
  rbac_role_id: string;

  /**
   * Object type. Always `connector_rbac_role`.
   */
  type: 'connector_rbac_role';
}

export interface RBACRoleListParams extends PageCursorParams {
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

export declare namespace RBACRoles {
  export {
    type BetaConnectorRBACRole as BetaConnectorRBACRole,
    type BetaConnectorRBACRolesPageCursor as BetaConnectorRBACRolesPageCursor,
    type RBACRoleListParams as RBACRoleListParams,
  };
}

import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as RBACRolesAPI from './rbac-roles';
import {
  BetaConnectorRBACRole,
  BetaConnectorRBACRolesPageCursor,
  RBACRoleListParams,
  RBACRoles,
} from './rbac-roles';
import { APIPromise } from '../../../../core/api-promise';
import { BadRequestError } from '../../../../core/error';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

/**
 * The organization enabled this connector earlier and has since removed it, and
 * only an owner in claude.ai can enable it again, which approves the Connector
 * Request.
 */
export class BetaConnectorPreviouslyRemovedError extends BadRequestError {
  declare readonly errorCode: 'connector_previously_removed';
  declare readonly details: BetaConnectorPreviouslyRemovedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaConnectorPreviouslyRemovedError';
}

/**
 * Enabling the connector needs input that only claude.ai's settings can take, so
 * it cannot be enabled through this API. An owner who enables it in claude.ai
 * approves the Connector Request.
 */
export class BetaConnectorRequiresSetupError extends BadRequestError {
  declare readonly errorCode: 'connector_requires_setup';
  declare readonly details: BetaConnectorRequiresSetupErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaConnectorRequiresSetupError';
}

/**
 * The connector cannot be enabled for the organization, through this API or in
 * claude.ai: for example, the connector directory no longer lists it or does not
 * offer it to the organization. Deny the Connector Request so that the members
 * waiting on it are answered.
 */
export class BetaConnectorUnavailableError extends BadRequestError {
  declare readonly errorCode: 'connector_unavailable';
  declare readonly details: BetaConnectorUnavailableErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaConnectorUnavailableError';
}

/**
 * The organization has more connectors than this endpoint can list or, with the
 * `enabled` filter, more connector tool restrictions than it can filter by, and
 * retrying will not help. The message says whether listing without `enabled` will.
 */
export class BetaTooManyConnectorsError extends BadRequestError {
  declare readonly errorCode: 'too_many_connectors';
  declare readonly details: BetaTooManyConnectorsErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTooManyConnectorsError';
}

export class Connectors extends APIResource {
  rbacRoles: RBACRolesAPI.RBACRoles = new RBACRolesAPI.RBACRoles(this._client);

  /**
   * Retrieve one of the organization's Connectors by ID.
   *
   * A connector the organization has removed returns `404`.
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
   * const betaConnector =
   *   await client.beta.organization.connectors.retrieve(
   *     'connector_id',
   *   );
   * ```
   */
  retrieve(
    connectorID: string,
    params: ConnectorRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaConnector> {
    const { betas, ...query } = params ?? {};
    return this._client.get(path`/v1/organizations/connectors/${connectorID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.connectors.retrieve', options, {
        route: '/v1/organizations/connectors/{connector_id}',
        queryParams: ['organization_id'],
        attributes: { 'anthropic.organization.connector.id': connectorID },
      }),
    });
  }

  /**
   * List the organization's Connectors, the most recently added first.
   *
   * A Connector is a remote MCP server the organization has added for its members:
   * from the connector directory in claude.ai, as a custom connector by URL, by
   * approving a Connector Request, or added by Anthropic (see `created_by`). A
   * removed connector is not listed. `enabled` is the owner's on/off switch, and
   * `tool_policies` are the most the owner lets members allow for each tool, with
   * `*` as the connector-wide default. What each RBAC Role grants for a connector is
   * on the List Connector RBAC Roles endpoint.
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
   * @throws {BetaTooManyConnectorsError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaConnector of client.beta.organization.connectors.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: ConnectorListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaConnectorsPageCursor, BetaConnector> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList('/v1/organizations/connectors', PageCursor<BetaConnector>, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-connectors-2026-09-16'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.connectors.list', options, {
        route: '/v1/organizations/connectors',
        queryParams: [
          'created_at[gt]',
          'created_at[gte]',
          'created_at[lt]',
          'created_at[lte]',
          'directory_connector_ids',
          'enabled',
          'installation_source',
          'limit',
          'organization_id',
          'page',
        ],
      }),
    });
  }
}

export type BetaConnectorsPageCursor = PageCursor<BetaConnector>;

/**
 * A remote MCP server the organization has added. `enabled` is false exactly when
 * `tool_policies` has a `*` entry of `blocked`, and `installation_source` is
 * `directory` exactly when `directory_connector` is set.
 */
export interface BetaConnector {
  /**
   * Tagged ID of the connector (`mcpsrv_` prefix).
   */
  id: string;

  /**
   * RFC 3339 datetime string: when the organization added the connector.
   */
  created_at: string;

  /**
   * Who added the connector: a `user_actor` for a member, an `api_actor` for an
   * Admin API key, or a `system_actor` for an automated Anthropic process (see its
   * `service`). null when this is not known: a connector at the URL of one of the
   * default connectors Anthropic adds to organizations, added before 2026-07-01 UTC,
   * when either Anthropic or a member may have added it; or, rarely, one added by an
   * account that no longer exists. A `user_actor`'s `name` and `email_address` are
   * null once the person has left the organization or deleted their account.
   */
  created_by: BetaConnectorUserActor | BetaConnectorAPIActor | BetaConnectorSystemActor | null;

  /**
   * The directory listing the connector was added from; null for a custom connector.
   */
  directory_connector: BetaDirectoryConnector | null;

  /**
   * The owner's on/off switch: false exactly when `tool_policies` has a `*` entry of
   * `blocked`.
   */
  enabled: boolean;

  /**
   * `directory` when added from a directory listing, otherwise `custom`.
   */
  installation_source: 'custom' | 'directory';

  /**
   * Whether managed sign-in through the organization's identity provider is on.
   */
  managed_auth: boolean;

  /**
   * Display name; null when it cannot currently be read.
   */
  name: string | null;

  /**
   * The most the owner lets members allow for each tool. A tool without an entry is
   * unrestricted; `*` comes first, then entries by `tool_name`, each name once.
   */
  tool_policies: Array<BetaConnectorToolPolicy>;

  /**
   * Object type. Always `connector`.
   */
  type: 'connector';

  /**
   * RFC 3339 datetime string: when the connector's name, URL or other settings last
   * changed. Setting a tool restriction alone does not change it.
   */
  updated_at: string;

  /**
   * Who last changed the connector's own settings; null until someone has, or when
   * the last change was Anthropic's. A `user_actor`'s `name` and `email_address`
   * follow the same rule as on `created_by`.
   */
  updated_by: BetaConnectorUserActor | BetaConnectorAPIActor | null;

  /**
   * The origin (scheme://host[:port]) of the connector's URL, never its path or
   * query; null when the stored URL has no publishable origin.
   */
  url: string | null;
}

/**
 * The Admin API key that acted, identified by its ID.
 */
export interface BetaConnectorAPIActor {
  /**
   * Tagged ID of the API key (`apikey_` prefix).
   */
  api_key_id: string;

  /**
   * Actor type. Always `api_actor`.
   */
  type: 'api_actor';
}

/**
 * The organization enabled this connector earlier and has since removed it, and
 * only an owner in claude.ai can enable it again, which approves the Connector
 * Request.
 */
export interface BetaConnectorPreviouslyRemovedErrorDetails {
  error_code: 'connector_previously_removed';
}

/**
 * Enabling the connector needs input that only claude.ai's settings can take, so
 * it cannot be enabled through this API. An owner who enables it in claude.ai
 * approves the Connector Request.
 */
export interface BetaConnectorRequiresSetupErrorDetails {
  error_code: 'connector_requires_setup';

  /**
   * The input the connector needs: `url_choice`, a choice of URL;
   * `organization_url`, an organization-specific URL; `oauth_client`, the
   * organization's own OAuth client; `install_settings`, a choice of sign-in method
   * or other install settings; `publisher_confirmation`, an owner's confirmation of
   * its unverified publisher; `owner_account`, a signed-in owner's account. Values
   * may be added, and any value means that an owner must enable the connector in
   * claude.ai.
   */
  setup:
    | 'install_settings'
    | 'oauth_client'
    | 'organization_url'
    | 'owner_account'
    | 'publisher_confirmation'
    | 'url_choice';
}

/**
 * An automated Anthropic process, acting without a member or an API key.
 */
export interface BetaConnectorSystemActor {
  /**
   * Which Anthropic process acted: `default-connectors`, which adds an
   * organization's default connectors, or `connector-migration`, which turned the
   * organization's earlier Google integrations (Gmail, Google Calendar, Google
   * Drive) into connectors. Always set on a Connector.
   */
  service: string | null;

  /**
   * Actor type. Always `system_actor`.
   */
  type: 'system_actor';
}

/**
 * The most that members may allow for one tool, set by an owner. The `*` entry
 * applies to tools without their own entry.
 */
export interface BetaConnectorToolPolicy {
  /**
   * The most a member may choose for the tool: `allow` (Claude calls it without
   * asking), `ask` (the member approves each call) or `blocked` (the tool cannot be
   * used).
   */
  max_permission: 'allow' | 'ask' | 'blocked';

  /**
   * The tool's name, or `*` for the connector-wide default.
   */
  tool_name: string;
}

/**
 * The connector cannot be enabled for the organization, through this API or in
 * claude.ai: for example, the connector directory no longer lists it or does not
 * offer it to the organization. Deny the Connector Request so that the members
 * waiting on it are answered.
 */
export interface BetaConnectorUnavailableErrorDetails {
  error_code: 'connector_unavailable';
}

/**
 * A member of the organization, by identity only: their user ID, name and email
 * address.
 */
export interface BetaConnectorUserActor {
  /**
   * The member's email address; null if the account was deleted.
   */
  email_address: string | null;

  /**
   * The member's full name; null if not set or the account was deleted.
   */
  name: string | null;

  /**
   * Actor type. Always `user_actor`.
   */
  type: 'user_actor';

  /**
   * Tagged ID of the user (`user_` prefix).
   */
  user_id: string;
}

/**
 * A connector's listing in the connector directory, embedded to identify a
 * Connector Request, a Connector Request Block or the listing a Connector was
 * added from. Not a resource of this API.
 */
export interface BetaDirectoryConnector {
  /**
   * Tagged ID of the directory listing (`mcpd_` prefix). The same for every
   * organization; distinct from the `mcpsrv_` ID an organization's enabled connector
   * has.
   */
  id: string;

  /**
   * The listing's one-line description; null when the listing gives none, or once
   * delisted.
   */
  description: string | null;

  /**
   * The listing's page in the connector directory on claude.ai; null when the
   * listing has no page yet, or once delisted.
   */
  directory_url: string | null;

  /**
   * The listing's display name as members see it; when the directory no longer lists
   * the connector, the name it last gave it, or null.
   */
  name: string | null;

  /**
   * Object type. Always `directory_connector`.
   */
  type: 'directory_connector';

  /**
   * The origin (scheme://host[:port]) of the server's URL, never its path or query;
   * null when the listing has no fixed URL (none, or one chosen at enable time), or
   * once delisted.
   */
  url: string | null;
}

/**
 * The organization has more connectors than this endpoint can list or, with the
 * `enabled` filter, more connector tool restrictions than it can filter by, and
 * retrying will not help. The message says whether listing without `enabled` will.
 */
export interface BetaTooManyConnectorsErrorDetails {
  error_code: 'too_many_connectors';
}

export interface ConnectorRetrieveParams {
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

export interface ConnectorListParams extends PageCursorParams {
  /**
   * Query param: RFC 3339 timestamp bound; combine [gte], [gt], [lte], [lt].
   */
  'created_at[gt]'?: string | null;

  /**
   * Query param: RFC 3339 timestamp bound; combine [gte], [gt], [lte], [lt].
   */
  'created_at[gte]'?: string | null;

  /**
   * Query param: RFC 3339 timestamp bound; combine [gte], [gt], [lte], [lt].
   */
  'created_at[lt]'?: string | null;

  /**
   * Query param: RFC 3339 timestamp bound; combine [gte], [gt], [lte], [lt].
   */
  'created_at[lte]'?: string | null;

  /**
   * Query param: Only connectors added from these directory listings (prefixed
   * `mcpd_`); at most 100.
   */
  directory_connector_ids?: Array<string> | null;

  /**
   * Query param: Only connectors whose `enabled` switch has this value.
   */
  enabled?: boolean | null;

  /**
   * Query param: Only connectors added this way: `directory` or `custom`.
   */
  installation_source?: 'custom' | 'directory' | null;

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

Connectors.BetaConnectorPreviouslyRemovedError = BetaConnectorPreviouslyRemovedError;
Connectors.BetaConnectorRequiresSetupError = BetaConnectorRequiresSetupError;
Connectors.BetaConnectorUnavailableError = BetaConnectorUnavailableError;
Connectors.BetaTooManyConnectorsError = BetaTooManyConnectorsError;
Connectors.RBACRoles = RBACRoles;

export declare namespace Connectors {
  export {
    BetaConnectorPreviouslyRemovedError as BetaConnectorPreviouslyRemovedError,
    BetaConnectorRequiresSetupError as BetaConnectorRequiresSetupError,
    BetaConnectorUnavailableError as BetaConnectorUnavailableError,
    BetaTooManyConnectorsError as BetaTooManyConnectorsError,
    type BetaConnector as BetaConnector,
    type BetaConnectorAPIActor as BetaConnectorAPIActor,
    type BetaConnectorPreviouslyRemovedErrorDetails as BetaConnectorPreviouslyRemovedErrorDetails,
    type BetaConnectorRequiresSetupErrorDetails as BetaConnectorRequiresSetupErrorDetails,
    type BetaConnectorSystemActor as BetaConnectorSystemActor,
    type BetaConnectorToolPolicy as BetaConnectorToolPolicy,
    type BetaConnectorUnavailableErrorDetails as BetaConnectorUnavailableErrorDetails,
    type BetaConnectorUserActor as BetaConnectorUserActor,
    type BetaDirectoryConnector as BetaDirectoryConnector,
    type BetaTooManyConnectorsErrorDetails as BetaTooManyConnectorsErrorDetails,
    type BetaConnectorsPageCursor as BetaConnectorsPageCursor,
    type ConnectorRetrieveParams as ConnectorRetrieveParams,
    type ConnectorListParams as ConnectorListParams,
  };

  export {
    RBACRoles as RBACRoles,
    type BetaConnectorRBACRole as BetaConnectorRBACRole,
    type BetaConnectorRBACRolesPageCursor as BetaConnectorRBACRolesPageCursor,
    type RBACRoleListParams as RBACRoleListParams,
  };
}

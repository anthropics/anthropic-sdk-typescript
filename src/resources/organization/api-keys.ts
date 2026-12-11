import { APIResource } from '../../core/resource';
import { APIPromise } from '../../core/api-promise';
import { BadRequestError } from '../../core/error';
import { Page, type PageParams, PagePromise } from '../../core/pagination';
import { RequestOptions } from '../../internal/request-options';
import { startAPICallSpan } from '../../internal/tracing';
import { path } from '../../internal/utils/path';

/**
 * The organization has reached its limit of active API keys.
 */
export class OrgAPIKeyLimitExceededError extends BadRequestError {
  declare readonly errorCode: 'org_api_key_limit_exceeded';
  declare readonly details: OrgAPIKeyLimitExceededErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'OrgAPIKeyLimitExceededError';
}

/**
 * The workspace has reached its limit of active API keys.
 */
export class WorkspaceAPIKeyLimitExceededError extends BadRequestError {
  declare readonly errorCode: 'workspace_api_key_limit_exceeded';
  declare readonly details: WorkspaceAPIKeyLimitExceededErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'WorkspaceAPIKeyLimitExceededError';
}

export class APIKeys extends APIResource {
  /**
   * Get API Key
   *
   * @example
   * ```ts
   * const apiKey = await client.organization.apiKeys.retrieve(
   *   'api_key_id',
   * );
   * ```
   */
  retrieve(apiKeyID: string, options?: RequestOptions): APIPromise<APIKey> {
    return this._client.get(path`/v1/organizations/api_keys/${apiKeyID}`, {
      ...options,
      __span: startAPICallSpan(this._client, 'anthropic.organization.api_keys.retrieve', options, {
        route: '/v1/organizations/api_keys/{api_key_id}',
        attributes: { 'anthropic.organization.api_key.id': apiKeyID },
      }),
    });
  }

  /**
   * Update API Key
   *
   * @throws {OrgAPIKeyLimitExceededError}
   * @throws {WorkspaceAPIKeyLimitExceededError}
   * @throws {APIKeyRequesterUnconfirmedError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const apiKey = await client.organization.apiKeys.update(
   *   'api_key_id',
   *   {},
   * );
   * ```
   */
  update(apiKeyID: string, body: APIKeyUpdateParams, options?: RequestOptions): APIPromise<APIKey> {
    return this._client.post(path`/v1/organizations/api_keys/${apiKeyID}`, {
      body,
      ...options,
      __span: startAPICallSpan(this._client, 'anthropic.organization.api_keys.update', options, {
        route: '/v1/organizations/api_keys/{api_key_id}',
        attributes: { 'anthropic.organization.api_key.id': apiKeyID },
      }),
    });
  }

  /**
   * List API Keys
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const apiKey of client.organization.apiKeys.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    query: APIKeyListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<APIKeysPage, APIKey> {
    return this._client.getAPIList('/v1/organizations/api_keys', Page<APIKey>, {
      query,
      ...options,
      __span: startAPICallSpan(this._client, 'anthropic.organization.api_keys.list', options, {
        route: '/v1/organizations/api_keys',
        queryParams: [
          'after_id',
          'before_id',
          'created_by_user_id',
          'key_types',
          'limit',
          'principal_ids',
          'status',
          'workspace_id',
        ],
      }),
    });
  }

  /**
   * Only an Admin API key can be deleted. Archive any other API key instead.
   *
   * Requires an API key that acts as a user or service account.
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const deletedAPIKey =
   *   await client.organization.apiKeys.delete('api_key_id');
   * ```
   */
  delete(apiKeyID: string, options?: RequestOptions): APIPromise<DeletedAPIKey> {
    return this._client.delete(path`/v1/organizations/api_keys/${apiKeyID}`, {
      ...options,
      __span: startAPICallSpan(this._client, 'anthropic.organization.api_keys.delete', options, {
        route: '/v1/organizations/api_keys/{api_key_id}',
        attributes: { 'anthropic.organization.api_key.id': apiKeyID },
      }),
    });
  }
}

export type APIKeysPage = Page<APIKey>;

export interface APIKey {
  /**
   * ID of the API key.
   */
  id: string;

  /**
   * RFC 3339 datetime string indicating when the API Key was created.
   */
  created_at: string;

  /**
   * The ID and type of the actor that created the API key, or `null` when the
   * creator is not recorded (legacy, workload-identity-federated, or system-created
   * keys).
   */
  created_by: APIKeyCreatedBy | null;

  /**
   * RFC 3339 datetime string indicating when the API Key expires, or `null` if it
   * never expires.
   */
  expires_at: string | null;

  /**
   * Type of the API key.
   *
   * - `"user"` or `"service_account"`: acts as the user or service account in
   *   `principal`.
   * - `"legacy_workspace"`: has a Workspace and no `principal`.
   * - `"legacy_admin"`: an Admin API key, which has no Workspace and no `principal`.
   *
   * No type will ever need more data, because `principal` and `scope` hold it.
   */
  key_type: APIKeyType;

  /**
   * Name of the API key.
   */
  name: string;

  /**
   * Partially redacted hint for the API key.
   */
  partial_key_hint: string | null;

  /**
   * The principal the API key acts as (a User or a Service Account), or `null` if
   * the API key is not bound to a principal.
   */
  principal: APIKeyUserActor | APIKeyServiceAccountActor | null;

  /**
   * Where the API key belongs: its Workspace
   * (`{"type": "workspace", "workspace_id": "wrkspc_..."}`, with the Workspace's
   * real ID even when it is the organization's default Workspace), or the
   * organization (`{"type": "organization"}`) for an Admin API key or a
   * principal-bound API key that has no Workspace.
   */
  scope: APIKeyOrganizationScope | APIKeyWorkspaceScope;

  /**
   * Status of the API key.
   */
  status: 'active' | 'archived' | 'expired' | 'inactive';

  /**
   * Object type.
   *
   * For API Keys, this is always `"api_key"`.
   */
  type: 'api_key';
}

export interface APIKeyCreatedBy {
  /**
   * ID of the actor that created the object.
   */
  id: string;

  /**
   * Type of the actor that created the object.
   */
  type: 'service_account' | 'user';
}

export interface APIKeyOrganizationScope {
  /**
   * Scope type. Always `"organization"`: the API key has no Workspace. Only a
   * principal-bound API key or an Admin API key can have this scope.
   */
  type: 'organization';
}

export interface APIKeyServiceAccountActor {
  /**
   * ID of the Service Account the API key acts as.
   */
  service_account_id: string;

  /**
   * Principal type. Always `"service_account_actor"` for a Service Account.
   */
  type: 'service_account_actor';
}

/**
 * Type of an API key.
 */
export type APIKeyType = 'legacy_admin' | 'legacy_workspace' | 'service_account' | 'user';

export interface APIKeyUserActor {
  /**
   * Principal type. Always `"user_actor"` for a User.
   */
  type: 'user_actor';

  /**
   * ID of the User the API key acts as.
   */
  user_id: string;
}

export interface APIKeyWorkspaceScope {
  /**
   * Scope type. Always `"workspace"`: the API key belongs to one Workspace.
   */
  type: 'workspace';

  /**
   * ID of the Workspace the API key belongs to, including when it is the
   * organization's default Workspace.
   */
  workspace_id: string;
}

/**
 * A deleted Admin API key.
 */
export interface DeletedAPIKey {
  /**
   * ID of the deleted API key.
   */
  api_key_id: string;

  /**
   * Deleted object type. Always `"api_key_deleted"`.
   */
  type: 'api_key_deleted';
}

/**
 * The organization has reached its limit of active API keys.
 */
export interface OrgAPIKeyLimitExceededErrorDetails {
  error_code: 'org_api_key_limit_exceeded';
}

/**
 * The workspace has reached its limit of active API keys.
 */
export interface WorkspaceAPIKeyLimitExceededErrorDetails {
  error_code: 'workspace_api_key_limit_exceeded';
}

export interface APIKeyUpdateParams {
  /**
   * Name of the API key.
   */
  name?: string | null;

  /**
   * Status of the API key.
   */
  status?: 'active' | 'archived' | 'inactive' | null;
}

export interface APIKeyListParams extends PageParams {
  /**
   * Filter by the ID of the User who created the object.
   */
  created_by_user_id?: string | null;

  /**
   * Filter by type of API key. Admin API keys are listed only if you ask for them.
   */
  key_types?: Array<APIKeyType>;

  /**
   * Filter by the ID of the user or service account that the API key acts as. An
   * empty value matches the API keys that act as neither.
   */
  principal_ids?: Array<string>;

  /**
   * Filter by API key status.
   */
  status?: 'active' | 'archived' | 'expired' | 'inactive' | null;

  /**
   * Filter by Workspace ID.
   */
  workspace_id?: string | null;
}

APIKeys.OrgAPIKeyLimitExceededError = OrgAPIKeyLimitExceededError;
APIKeys.WorkspaceAPIKeyLimitExceededError = WorkspaceAPIKeyLimitExceededError;

export declare namespace APIKeys {
  export {
    OrgAPIKeyLimitExceededError as OrgAPIKeyLimitExceededError,
    WorkspaceAPIKeyLimitExceededError as WorkspaceAPIKeyLimitExceededError,
    type APIKey as APIKey,
    type APIKeyCreatedBy as APIKeyCreatedBy,
    type APIKeyOrganizationScope as APIKeyOrganizationScope,
    type APIKeyServiceAccountActor as APIKeyServiceAccountActor,
    type APIKeyType as APIKeyType,
    type APIKeyUserActor as APIKeyUserActor,
    type APIKeyWorkspaceScope as APIKeyWorkspaceScope,
    type DeletedAPIKey as DeletedAPIKey,
    type OrgAPIKeyLimitExceededErrorDetails as OrgAPIKeyLimitExceededErrorDetails,
    type WorkspaceAPIKeyLimitExceededErrorDetails as WorkspaceAPIKeyLimitExceededErrorDetails,
    type APIKeysPage as APIKeysPage,
    type APIKeyUpdateParams as APIKeyUpdateParams,
    type APIKeyListParams as APIKeyListParams,
  };
}

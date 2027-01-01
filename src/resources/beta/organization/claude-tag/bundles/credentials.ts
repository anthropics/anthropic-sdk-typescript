import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import { APIPromise } from '../../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../../core/pagination';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startAPICallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class Credentials extends APIResource {
  /**
   * Add a credential to a Bundle. Sessions that use the Bundle can then reach the
   * credential's hosts and paths with any HTTP method. Claude Tag adds the
   * credential to those requests. In an Anthropic-hosted environment, this does not
   * apply to Claude's fetch tool or to API requests and Git operations on GitHub.
   * The secret is not tried against the service, and no response returns it. The
   * request can be sent again after a timeout or a 5xx: it returns 409 if the
   * credential was stored.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaCredentialAuthRequiredError}
   * @throws {BetaCredentialHostNotAllowedError}
   * @throws {BetaCredentialHostRestrictedError}
   * @throws {BetaCredentialLimitExceededError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   * @throws {BetaCredentialAlreadyExistsError}
   * @throws {BetaCredentialHostInUseError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleCredential =
   *   await client.beta.organization.claudeTag.bundles.credentials.create(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *     {
   *       allowed_hosts: ['api.example.com'],
   *       auth: {
   *         type: 'bearer',
   *         headers: [
   *           {
   *             name: 'Authorization',
   *             value: 'Bearer YOUR_TOKEN',
   *           },
   *         ],
   *       },
   *       display_name: 'Internal billing API',
   *     },
   *   );
   * ```
   */
  create(
    bundleID: string,
    params: CredentialCreateParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleCredential> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/claude_tag/bundles/${bundleID}/credentials`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __sensitiveProperties: [['auth', 'token_endpoint']],
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.credentials.create',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/credentials',
          attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
          createdIDAttribute: 'anthropic.organization.claude_tag.bundle.credential.id',
        },
      ),
    });
  }

  /**
   * Get one credential of a Bundle. No secret is returned.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleCredential =
   *   await client.beta.organization.claudeTag.bundles.credentials.retrieve(
   *     'apc_01SvpyRQK3nN6eH9uhRA7n1q',
   *     { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq' },
   *   );
   * ```
   */
  retrieve(
    credentialID: string,
    params: CredentialRetrieveParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleCredential> {
    const { bundle_id, betas } = params;
    return this._client.get(
      path`/v1/organizations/claude_tag/bundles/${bundle_id}/credentials/${credentialID}`,
      {
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __sensitiveProperties: [['auth', 'token_endpoint']],
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.claude_tag.bundles.credentials.retrieve',
          options,
          {
            route: '/v1/organizations/claude_tag/bundles/{bundle_id}/credentials/{credential_id}',
            attributes: {
              'anthropic.organization.claude_tag.bundle.id': bundle_id,
              'anthropic.organization.claude_tag.bundle.credential.id': credentialID,
            },
          },
        ),
      },
    );
  }

  /**
   * Change a credential of a Bundle. It keeps its identifier. If any field is
   * refused, no field is stored. A field left out is unchanged. You must include the
   * secret if the update lets the credential match requests that it did not match
   * before or changes a setting in `auth`. A credential whose `read_only` is true is
   * changed in claude.ai.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaCredentialAuthRequiredError}
   * @throws {BetaCredentialHostNotAllowedError}
   * @throws {BetaCredentialHostRestrictedError}
   * @throws {BetaCredentialLimitExceededError}
   * @throws {BetaCredentialReadOnlyError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   * @throws {BetaCredentialAlreadyExistsError}
   * @throws {BetaCredentialHostInUseError}
   * @throws {BetaSlackChannelSetUpSettingsConflictError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleCredential =
   *   await client.beta.organization.claudeTag.bundles.credentials.update(
   *     'apc_01SvpyRQK3nN6eH9uhRA7n1q',
   *     {
   *       bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *       display_name: 'Internal billing API',
   *     },
   *   );
   * ```
   */
  update(
    credentialID: string,
    params: CredentialUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleCredential> {
    const { bundle_id, betas, ...body } = params;
    return this._client.post(
      path`/v1/organizations/claude_tag/bundles/${bundle_id}/credentials/${credentialID}`,
      {
        body,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __sensitiveProperties: [['auth', 'token_endpoint']],
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.claude_tag.bundles.credentials.update',
          options,
          {
            route: '/v1/organizations/claude_tag/bundles/{bundle_id}/credentials/{credential_id}',
            attributes: {
              'anthropic.organization.claude_tag.bundle.id': bundle_id,
              'anthropic.organization.claude_tag.bundle.credential.id': credentialID,
            },
          },
        ),
      },
    );
  }

  /**
   * List the credentials a Bundle holds, newest first by `created_at`. No secret is
   * returned.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaClaudeTagBundleCredential of client.beta.organization.claudeTag.bundles.credentials.list(
   *   'capp_011CZkZjLP1cWxj5EtMmdgbq',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    bundleID: string,
    params: CredentialListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaClaudeTagBundleCredentialsPageCursor, BetaClaudeTagBundleCredential> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/organizations/claude_tag/bundles/${bundleID}/credentials`,
      PageCursor<BetaClaudeTagBundleCredential>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __sensitiveProperties: [['data', 'auth', 'token_endpoint']],
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.claude_tag.bundles.credentials.list',
          options,
          {
            route: '/v1/organizations/claude_tag/bundles/{bundle_id}/credentials',
            queryParams: ['limit', 'page'],
            attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
          },
        ),
      },
    );
  }

  /**
   * Delete a credential and the access to hosts that it gave. Claude Tag stops
   * sending it within about a minute. This does not revoke the secret at the
   * service. You cannot undo a deletion.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCredentialReadOnlyError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagCredentialsNotEnabledError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaSlackChannelSetUpSettingsConflictError}
   *
   * @example
   * ```ts
   * const betaClaudeTagDeletedBundleCredential =
   *   await client.beta.organization.claudeTag.bundles.credentials.delete(
   *     'apc_01SvpyRQK3nN6eH9uhRA7n1q',
   *     { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq' },
   *   );
   * ```
   */
  delete(
    credentialID: string,
    params: CredentialDeleteParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagDeletedBundleCredential> {
    const { bundle_id, betas } = params;
    return this._client.delete(
      path`/v1/organizations/claude_tag/bundles/${bundle_id}/credentials/${credentialID}`,
      {
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.claude_tag.bundles.credentials.delete',
          options,
          {
            route: '/v1/organizations/claude_tag/bundles/{bundle_id}/credentials/{credential_id}',
            attributes: {
              'anthropic.organization.claude_tag.bundle.id': bundle_id,
              'anthropic.organization.claude_tag.bundle.credential.id': credentialID,
            },
          },
        ),
      },
    );
  }
}

export type BetaClaudeTagBundleCredentialsPageCursor = PageCursor<BetaClaudeTagBundleCredential>;

/**
 * A secret a Bundle holds for an outside service. Claude Tag adds it to the
 * requests that a session sends to that service, and does not give it to the
 * session.
 */
export interface BetaClaudeTagBundleCredential {
  /**
   * The credential's identifier. Starts with `apc_`.
   */
  id: string;

  /**
   * The hosts the credential is sent to. An entry is a hostname, or `*.` followed by
   * a domain, which covers the hosts under that domain and not the domain itself.
   * Never empty.
   */
  allowed_hosts: Array<string>;

  /**
   * How the credential authenticates.
   */
  auth: BetaClaudeTagBundleCredentialAuth;

  /**
   * The Bundle's identifier. Starts with `capp_`.
   */
  bundle_id: string;

  /**
   * Time the credential was created.
   */
  created_at: string;

  /**
   * The credential's name. Always set.
   */
  display_name: string;

  /**
   * Time the credential was last sent. Null when it never was. It can trail the last
   * use.
   */
  last_used_at: string | null;

  /**
   * The starts of the paths the credential is sent to. Empty when every path is
   * allowed. Null when `read_only` is true.
   */
  path_prefixes: Array<string> | null;

  /**
   * True when this API cannot update or delete the credential. A person changes it
   * in claude.ai.
   */
  read_only: boolean;

  type: 'bundle_credential';

  /**
   * Time of the last change to the credential.
   */
  updated_at: string;
}

/**
 * A credential of the type `anthropic_oidc`, which is managed in claude.ai.
 */
export interface BetaClaudeTagBundleCredentialAnthropicOIDCAuth {
  type: 'anthropic_oidc';
}

/**
 * How a credential authenticates. A response can have a type that is not listed
 * here.
 */
export type BetaClaudeTagBundleCredentialAuth =
  | BetaClaudeTagBundleCredentialBearerAuth
  | BetaClaudeTagBundleCredentialBasicAuth
  | BetaClaudeTagBundleCredentialAnthropicOIDCAuth
  | BetaClaudeTagBundleCredentialAWSSigV4Auth
  | BetaClaudeTagBundleCredentialBodyParamAuth
  | BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuth
  | BetaClaudeTagBundleCredentialMCPOAuthAuth
  | BetaClaudeTagBundleCredentialOAuth2AuthorizationCodeAuth
  | BetaClaudeTagBundleCredentialOAuth2ClientCredentialsAuth
  | BetaClaudeTagBundleCredentialOAuth2JWTBearerAuth
  | BetaClaudeTagBundleCredentialGCPIAPAuth;

/**
 * How the credential authenticates, with its secret.
 */
export type BetaClaudeTagBundleCredentialAuthParam =
  | BetaClaudeTagBundleCredentialBearerAuthParam
  | BetaClaudeTagBundleCredentialBasicAuthParam
  | BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthParam
  | BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthParam;

/**
 * How the credential authenticates.
 */
export type BetaClaudeTagBundleCredentialAuthUpdate =
  | BetaClaudeTagBundleCredentialBearerAuthParam
  | BetaClaudeTagBundleCredentialBasicAuthParam
  | BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthUpdate
  | BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthUpdate;

/**
 * A credential of the type `aws_sigv4`, which is managed in claude.ai.
 */
export interface BetaClaudeTagBundleCredentialAWSSigV4Auth {
  type: 'aws_sigv4';
}

/**
 * The credential sends a username and password by HTTP Basic authentication.
 * Neither is returned.
 */
export interface BetaClaudeTagBundleCredentialBasicAuth {
  type: 'basic';
}

/**
 * Send a username and password by HTTP Basic authentication.
 */
export interface BetaClaudeTagBundleCredentialBasicAuthParam {
  /**
   * The password, up to 8,192 bytes. It can be empty. Never returned.
   */
  password: string;

  type: 'basic';

  /**
   * The username, 1 to 512 bytes. Never returned.
   */
  username: string;
}

/**
 * The credential sends fixed headers.
 */
export interface BetaClaudeTagBundleCredentialBearerAuth {
  /**
   * The headers it sends. Their values are never returned.
   */
  headers: Array<BetaClaudeTagBundleCredentialHeader>;

  type: 'bearer';
}

/**
 * Send fixed headers. Each replaces a header of the same name that the session
 * sent.
 */
export interface BetaClaudeTagBundleCredentialBearerAuthParam {
  /**
   * The headers to send, 1 to 16.
   */
  headers: Array<BetaClaudeTagBundleCredentialHeaderParam>;

  type: 'bearer';
}

/**
 * A credential of the type `body_param`, which is managed in claude.ai.
 */
export interface BetaClaudeTagBundleCredentialBodyParamAuth {
  type: 'body_param';
}

/**
 * A credential of the type `gcp_iap`, which is managed in claude.ai.
 */
export interface BetaClaudeTagBundleCredentialGCPIAPAuth {
  type: 'gcp_iap';
}

/**
 * An access token that Claude Tag gets with a Google Cloud service-account key.
 */
export interface BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuth {
  /**
   * The scope of its access tokens.
   */
  scope: string;

  /**
   * The email address of the Google Workspace user it acts as. Null when it acts as
   * the service account.
   */
  subject: string | null;

  type: 'gcp_service_account_key';
}

/**
 * Send an access token that Claude Tag gets with a Google Cloud service-account
 * key.
 */
export interface BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthParam {
  /**
   * The JSON key file of a Google Cloud service account. Never returned.
   */
  key: string;

  /**
   * One or more OAuth scopes, separated by spaces.
   */
  scope: string;

  type: 'gcp_service_account_key';

  /**
   * The email address of the Google Workspace user to act as. Null acts as the
   * service account.
   */
  subject?: string | null;
}

/**
 * Send an access token that Claude Tag gets with a Google Cloud service-account
 * key. A field left out is unchanged.
 */
export interface BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthUpdate {
  type: 'gcp_service_account_key';

  /**
   * The JSON key file of a Google Cloud service account. Required when the update
   * changes another field of `auth` or lets the credential match requests that it
   * did not match before. Never returned.
   */
  key?: string;

  /**
   * One or more OAuth scopes, separated by spaces.
   */
  scope?: string;

  /**
   * The email address of the Google Workspace user to act as. Null acts as the
   * service account.
   */
  subject?: string | null;
}

/**
 * A header a credential sends.
 */
export interface BetaClaudeTagBundleCredentialHeader {
  /**
   * The header's name.
   */
  name: string;
}

/**
 * A header for a credential to send.
 */
export interface BetaClaudeTagBundleCredentialHeaderParam {
  /**
   * An HTTP header name, up to 128 bytes.
   */
  name: string;

  /**
   * The header's whole value, with any scheme, as in `Bearer sk_...`. Up to 8,192
   * bytes. Never returned.
   */
  value: string;
}

/**
 * A credential of the type `mcp_oauth`, which is managed in claude.ai.
 */
export interface BetaClaudeTagBundleCredentialMCPOAuthAuth {
  type: 'mcp_oauth';
}

/**
 * A credential of the type `oauth2_authorization_code`, which is managed in
 * claude.ai.
 */
export interface BetaClaudeTagBundleCredentialOAuth2AuthorizationCodeAuth {
  type: 'oauth2_authorization_code';
}

/**
 * A credential of the type `oauth2_client_credentials`, which is managed in
 * claude.ai.
 */
export interface BetaClaudeTagBundleCredentialOAuth2ClientCredentialsAuth {
  type: 'oauth2_client_credentials';
}

/**
 * An access token that Claude Tag gets with a signed JWT (RFC 7523).
 */
export interface BetaClaudeTagBundleCredentialOAuth2JWTBearerAuth {
  /**
   * The JWT's `aud` claim.
   */
  audience: string;

  /**
   * The JWT's `iss` claim.
   */
  issuer: string;

  /**
   * How many seconds each JWT is valid.
   */
  jwt_lifetime_seconds: number;

  /**
   * The JWT's `scope` claim. Null when it has none.
   */
  scope: string | null;

  /**
   * The JWT's `sub` claim. Null when it has none.
   */
  subject: string | null;

  /**
   * The URL that exchanges the JWT for an access token.
   */
  token_endpoint: string;

  type: 'oauth2_jwt_bearer';
}

/**
 * Send an access token that Claude Tag gets with a signed JWT (RFC 7523).
 */
export interface BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthParam {
  /**
   * The JWT's `aud` claim.
   */
  audience: string;

  /**
   * The JWT's `iss` claim.
   */
  issuer: string;

  /**
   * An unencrypted RSA private key in PEM format. Never returned.
   */
  private_key: string;

  /**
   * The HTTPS URL that exchanges the JWT for an access token.
   */
  token_endpoint: string;

  type: 'oauth2_jwt_bearer';

  /**
   * How many seconds each JWT is valid, 1 to 3,600. Defaults to 300.
   */
  jwt_lifetime_seconds?: number | null;

  /**
   * The JWT's `scope` claim. Null sends none.
   */
  scope?: string | null;

  /**
   * The JWT's `sub` claim. Null sends none.
   */
  subject?: string | null;
}

/**
 * Send an access token that Claude Tag gets with a signed JWT (RFC 7523). A field
 * left out is unchanged.
 */
export interface BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthUpdate {
  type: 'oauth2_jwt_bearer';

  /**
   * The JWT's `aud` claim.
   */
  audience?: string;

  /**
   * The JWT's `iss` claim.
   */
  issuer?: string;

  /**
   * How many seconds each JWT is valid, 1 to 3,600. Null resets it to 300.
   */
  jwt_lifetime_seconds?: number | null;

  /**
   * An unencrypted RSA private key in PEM format. Required when the update changes
   * another field of `auth` or lets the credential match requests that it did not
   * match before. A new key sent alone keeps the current `token_endpoint`, so check
   * that URL first. Never returned.
   */
  private_key?: string;

  /**
   * The JWT's `scope` claim. Null sends none.
   */
  scope?: string | null;

  /**
   * The JWT's `sub` claim. Null sends none.
   */
  subject?: string | null;

  /**
   * The HTTPS URL that exchanges the JWT for an access token.
   */
  token_endpoint?: string;
}

/**
 * Confirms that a credential was deleted.
 */
export interface BetaClaudeTagDeletedBundleCredential {
  /**
   * The identifier the credential had.
   */
  bundle_credential_id: string;

  type: 'bundle_credential_deleted';
}

export interface CredentialCreateParams {
  /**
   * Body param: The hosts to send the credential to. 1 to 100 entries. An entry is a
   * hostname, or `*.` followed by a domain.
   */
  allowed_hosts: Array<string>;

  /**
   * Body param: How the credential authenticates.
   */
  auth: BetaClaudeTagBundleCredentialAuthParam;

  /**
   * Body param: A single-line name, up to 255 characters.
   */
  display_name: string;

  /**
   * Body param: The starts of the paths to send the credential to. Up to 8 entries
   * of up to 128 bytes, each starting with `/`. Null or an empty list allows every
   * path.
   */
  path_prefixes?: Array<string> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface CredentialRetrieveParams {
  /**
   * Path param: The Bundle's identifier, starting with `capp_`.
   */
  bundle_id: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface CredentialUpdateParams {
  /**
   * Path param: The Bundle's identifier, starting with `capp_`.
   */
  bundle_id: string;

  /**
   * Body param: The hosts to send the credential to, as the whole list. 1 to 100
   * entries. An entry is a hostname, or `*.` followed by a domain.
   */
  allowed_hosts?: Array<string>;

  /**
   * Body param: How the credential authenticates. Its `type` must match the
   * credential's. For `bearer` and `basic`, it replaces the whole object. For
   * `gcp_service_account_key` and `oauth2_jwt_bearer`, a field left out is
   * unchanged.
   */
  auth?: BetaClaudeTagBundleCredentialAuthUpdate;

  /**
   * Body param: A single-line name, up to 255 characters.
   */
  display_name?: string;

  /**
   * Body param: The starts of the paths to send the credential to, as the whole
   * list. Up to 8 entries of up to 128 bytes, each starting with `/`. Null or an
   * empty list allows every path.
   */
  path_prefixes?: Array<string> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface CredentialListParams extends PageCursorParams {
  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface CredentialDeleteParams {
  /**
   * Path param: The Bundle's identifier, starting with `capp_`.
   */
  bundle_id: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace Credentials {
  export {
    type BetaClaudeTagBundleCredential as BetaClaudeTagBundleCredential,
    type BetaClaudeTagBundleCredentialAnthropicOIDCAuth as BetaClaudeTagBundleCredentialAnthropicOIDCAuth,
    type BetaClaudeTagBundleCredentialAuth as BetaClaudeTagBundleCredentialAuth,
    type BetaClaudeTagBundleCredentialAuthParam as BetaClaudeTagBundleCredentialAuthParam,
    type BetaClaudeTagBundleCredentialAuthUpdate as BetaClaudeTagBundleCredentialAuthUpdate,
    type BetaClaudeTagBundleCredentialAWSSigV4Auth as BetaClaudeTagBundleCredentialAWSSigV4Auth,
    type BetaClaudeTagBundleCredentialBasicAuth as BetaClaudeTagBundleCredentialBasicAuth,
    type BetaClaudeTagBundleCredentialBasicAuthParam as BetaClaudeTagBundleCredentialBasicAuthParam,
    type BetaClaudeTagBundleCredentialBearerAuth as BetaClaudeTagBundleCredentialBearerAuth,
    type BetaClaudeTagBundleCredentialBearerAuthParam as BetaClaudeTagBundleCredentialBearerAuthParam,
    type BetaClaudeTagBundleCredentialBodyParamAuth as BetaClaudeTagBundleCredentialBodyParamAuth,
    type BetaClaudeTagBundleCredentialGCPIAPAuth as BetaClaudeTagBundleCredentialGCPIAPAuth,
    type BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuth as BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuth,
    type BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthParam as BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthParam,
    type BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthUpdate as BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthUpdate,
    type BetaClaudeTagBundleCredentialHeader as BetaClaudeTagBundleCredentialHeader,
    type BetaClaudeTagBundleCredentialHeaderParam as BetaClaudeTagBundleCredentialHeaderParam,
    type BetaClaudeTagBundleCredentialMCPOAuthAuth as BetaClaudeTagBundleCredentialMCPOAuthAuth,
    type BetaClaudeTagBundleCredentialOAuth2AuthorizationCodeAuth as BetaClaudeTagBundleCredentialOAuth2AuthorizationCodeAuth,
    type BetaClaudeTagBundleCredentialOAuth2ClientCredentialsAuth as BetaClaudeTagBundleCredentialOAuth2ClientCredentialsAuth,
    type BetaClaudeTagBundleCredentialOAuth2JWTBearerAuth as BetaClaudeTagBundleCredentialOAuth2JWTBearerAuth,
    type BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthParam as BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthParam,
    type BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthUpdate as BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthUpdate,
    type BetaClaudeTagDeletedBundleCredential as BetaClaudeTagDeletedBundleCredential,
    type BetaClaudeTagBundleCredentialsPageCursor as BetaClaudeTagBundleCredentialsPageCursor,
    type CredentialCreateParams as CredentialCreateParams,
    type CredentialRetrieveParams as CredentialRetrieveParams,
    type CredentialUpdateParams as CredentialUpdateParams,
    type CredentialListParams as CredentialListParams,
    type CredentialDeleteParams as CredentialDeleteParams,
  };
}

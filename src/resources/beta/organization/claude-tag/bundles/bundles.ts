import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import * as CredentialsAPI from './credentials';
import {
  BetaClaudeTagBundleCredential,
  BetaClaudeTagBundleCredentialAWSSigV4Auth,
  BetaClaudeTagBundleCredentialAnthropicOIDCAuth,
  BetaClaudeTagBundleCredentialAuth,
  BetaClaudeTagBundleCredentialAuthParam,
  BetaClaudeTagBundleCredentialAuthUpdate,
  BetaClaudeTagBundleCredentialBasicAuth,
  BetaClaudeTagBundleCredentialBasicAuthParam,
  BetaClaudeTagBundleCredentialBearerAuth,
  BetaClaudeTagBundleCredentialBearerAuthParam,
  BetaClaudeTagBundleCredentialBodyParamAuth,
  BetaClaudeTagBundleCredentialGCPIAPAuth,
  BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuth,
  BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthParam,
  BetaClaudeTagBundleCredentialGCPServiceAccountKeyAuthUpdate,
  BetaClaudeTagBundleCredentialHeader,
  BetaClaudeTagBundleCredentialHeaderParam,
  BetaClaudeTagBundleCredentialMCPOAuthAuth,
  BetaClaudeTagBundleCredentialOAuth2AuthorizationCodeAuth,
  BetaClaudeTagBundleCredentialOAuth2ClientCredentialsAuth,
  BetaClaudeTagBundleCredentialOAuth2JWTBearerAuth,
  BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthParam,
  BetaClaudeTagBundleCredentialOAuth2JWTBearerAuthUpdate,
  BetaClaudeTagBundleCredentialsPageCursor,
  BetaClaudeTagDeletedBundleCredential,
  CredentialCreateParams,
  CredentialDeleteParams,
  CredentialListParams,
  CredentialRetrieveParams,
  CredentialUpdateParams,
  Credentials,
} from './credentials';
import * as DomainsAPI from './domains';
import {
  BetaClaudeTagBundleDomain,
  BetaClaudeTagBundleDomainAction,
  BetaClaudeTagBundleDomainAllow,
  BetaClaudeTagBundleDomainBlock,
  BetaClaudeTagBundleDomainMatch,
  BetaClaudeTagBundleDomainMatchParam,
  BetaClaudeTagBundleDomainMatchUpdate,
  BetaClaudeTagBundleDomainMethod,
  BetaClaudeTagBundleDomainsPageCursor,
  BetaClaudeTagDeletedBundleDomain,
  DomainCreateParams,
  DomainDeleteParams,
  DomainListParams,
  DomainRetrieveParams,
  DomainUpdateParams,
  Domains,
} from './domains';
import * as PluginsAPI from './plugins';
import { BetaClaudeTagBundlePlugins, PluginRetrieveParams, PluginUpdateParams, Plugins } from './plugins';
import * as RepositoriesAPI from './repositories';
import {
  BetaClaudeTagBundleRepositories,
  Repositories,
  RepositoryRetrieveParams,
  RepositoryUpdateParams,
} from './repositories';
import * as TargetsAPI from './targets';
import {
  BetaClaudeTagBundleTarget,
  BetaClaudeTagBundleTargetCreate,
  BetaClaudeTagBundleTargetsPageCursor,
  BetaClaudeTagDeletedBundleTarget,
  BetaClaudeTagSlackChannelBundleTarget,
  BetaClaudeTagSlackChannelBundleTargetCreate,
  BetaClaudeTagSlackWorkspaceBundleTarget,
  BetaClaudeTagSlackWorkspaceBundleTargetCreate,
  TargetCreateParams,
  TargetDeleteParams,
  TargetListParams,
  TargetRetrieveParams,
  Targets,
} from './targets';
import { APIPromise } from '../../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../../core/pagination';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startAPICallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class Bundles extends APIResource {
  plugins: PluginsAPI.Plugins = new PluginsAPI.Plugins(this._client);
  repositories: RepositoriesAPI.Repositories = new RepositoriesAPI.Repositories(this._client);
  credentials: CredentialsAPI.Credentials = new CredentialsAPI.Credentials(this._client);
  domains: DomainsAPI.Domains = new DomainsAPI.Domains(this._client);
  targets: TargetsAPI.Targets = new TargetsAPI.Targets(this._client);

  /**
   * Create a Bundle. The new Bundle grants nothing and is not attached to anything.
   * Two Bundles can have the same `display_name`, so sending the request again
   * creates a second Bundle. After a timeout or a 5xx error, wait briefly, then list
   * the Bundles before you send the request again. The request returns 400 if the
   * organization already has 400 or more Bundles.
   *
   * @throws {BetaBundleLimitExceededError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundle =
   *   await client.beta.organization.claudeTag.bundles.create({
   *     display_name: 'display_name',
   *   });
   * ```
   */
  create(params: BundleCreateParams, options?: RequestOptions): APIPromise<BetaClaudeTagBundle> {
    const { betas, ...body } = params;
    return this._client.post('/v1/organizations/claude_tag/bundles', {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.claude_tag.bundles.create', options, {
        route: '/v1/organizations/claude_tag/bundles',
        createdIDAttribute: 'anthropic.organization.claude_tag.bundle.id',
      }),
    });
  }

  /**
   * Get one Bundle. What the Bundle grants is not returned. Get Bundle Plugins, Get
   * Bundle Repositories, List Bundle Credentials, and List Bundle Domains return its
   * Plugins, repositories, credentials (without any secret), and domains.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundle =
   *   await client.beta.organization.claudeTag.bundles.retrieve(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *   );
   * ```
   */
  retrieve(
    bundleID: string,
    params: BundleRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundle> {
    const { betas } = params ?? {};
    return this._client.get(path`/v1/organizations/claude_tag/bundles/${bundleID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.claude_tag.bundles.retrieve', options, {
        route: '/v1/organizations/claude_tag/bundles/{bundle_id}',
        attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
      }),
    });
  }

  /**
   * Change a Bundle's name, description, or instructions. The update is partial: a
   * field left out is unchanged. To clear `description` or `instructions`, send null
   * or an empty string. The later of two updates wins. Sessions that start after the
   * change use the new instructions; sessions already running keep the ones they
   * started with. Some Bundles are managed in claude.ai, and an update of one
   * returns 400.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   * @throws {BetaSlackChannelSetUpSettingsConflictError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundle =
   *   await client.beta.organization.claudeTag.bundles.update(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *     {},
   *   );
   * ```
   */
  update(
    bundleID: string,
    params: BundleUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundle> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/claude_tag/bundles/${bundleID}`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.claude_tag.bundles.update', options, {
        route: '/v1/organizations/claude_tag/bundles/{bundle_id}',
        attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
      }),
    });
  }

  /**
   * List the organization's Bundles, newest first by `created_at`. A Bundle that
   * Claude Tag manages for itself is not listed.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaClaudeTagBundle of client.beta.organization.claudeTag.bundles.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: BundleListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaClaudeTagBundlesPageCursor, BetaClaudeTagBundle> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList('/v1/organizations/claude_tag/bundles', PageCursor<BetaClaudeTagBundle>, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.claude_tag.bundles.list', options, {
        route: '/v1/organizations/claude_tag/bundles',
        queryParams: ['limit', 'page'],
      }),
    });
  }
}

export type BetaClaudeTagBundlesPageCursor = PageCursor<BetaClaudeTagBundle>;

/**
 * A named set of access that Claude can use in a Slack channel or a Slack
 * workspace: connectors, Plugins, repositories, credentials, and domains. You can
 * create and edit a Bundle in claude.ai or through this API. You can change its
 * connectors or delete the Bundle only in claude.ai.
 */
export interface BetaClaudeTagBundle {
  /**
   * The Bundle's identifier. Starts with `capp_`.
   */
  id: string;

  /**
   * Time the Bundle was created.
   */
  created_at: string;

  /**
   * What the Bundle is for. Null when it has none.
   */
  description: string | null;

  /**
   * The Bundle's name. Always set.
   */
  display_name: string;

  /**
   * Instructions for Claude, added to the instructions of every session that can use
   * the Bundle. Null when it has none.
   */
  instructions: string | null;

  type: 'bundle';

  /**
   * Time of the last change to the Bundle.
   */
  updated_at: string;
}

export interface BundleCreateParams {
  /**
   * Body param: The Bundle's name: a single line of up to 200 bytes (UTF-8) that is
   * not blank. Another Bundle can have the same name.
   */
  display_name: string;

  /**
   * Body param: What the Bundle is for, up to 2,000 bytes (UTF-8). Leading and
   * trailing white space is removed. If null or blank, the Bundle has no
   * description.
   */
  description?: string | null;

  /**
   * Body param: Instructions for Claude, up to 10,000 bytes (UTF-8), added to the
   * instructions of every session that can use the Bundle. If null or empty, the
   * Bundle has no instructions.
   */
  instructions?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BundleRetrieveParams {
  /**
   * This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BundleUpdateParams {
  /**
   * Body param: What the Bundle is for, up to 2,000 bytes (UTF-8). Leading and
   * trailing white space is removed. Null or blank clears it.
   */
  description?: string | null;

  /**
   * Body param: The Bundle's name: a single line of up to 200 bytes (UTF-8) that is
   * not blank. Another Bundle can have the same name.
   */
  display_name?: string;

  /**
   * Body param: Instructions for Claude, up to 10,000 bytes (UTF-8), added to the
   * instructions of every session that can use the Bundle. Null or an empty string
   * clears them.
   */
  instructions?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface BundleListParams extends PageCursorParams {
  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

Bundles.Plugins = Plugins;
Bundles.Repositories = Repositories;
Bundles.Credentials = Credentials;
Bundles.Domains = Domains;
Bundles.Targets = Targets;

export declare namespace Bundles {
  export {
    type BetaClaudeTagBundle as BetaClaudeTagBundle,
    type BetaClaudeTagBundlesPageCursor as BetaClaudeTagBundlesPageCursor,
    type BundleCreateParams as BundleCreateParams,
    type BundleRetrieveParams as BundleRetrieveParams,
    type BundleUpdateParams as BundleUpdateParams,
    type BundleListParams as BundleListParams,
  };

  export {
    Plugins as Plugins,
    type BetaClaudeTagBundlePlugins as BetaClaudeTagBundlePlugins,
    type PluginRetrieveParams as PluginRetrieveParams,
    type PluginUpdateParams as PluginUpdateParams,
  };

  export {
    Repositories as Repositories,
    type BetaClaudeTagBundleRepositories as BetaClaudeTagBundleRepositories,
    type RepositoryRetrieveParams as RepositoryRetrieveParams,
    type RepositoryUpdateParams as RepositoryUpdateParams,
  };

  export {
    Credentials as Credentials,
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

  export {
    Domains as Domains,
    type BetaClaudeTagBundleDomain as BetaClaudeTagBundleDomain,
    type BetaClaudeTagBundleDomainAction as BetaClaudeTagBundleDomainAction,
    type BetaClaudeTagBundleDomainAllow as BetaClaudeTagBundleDomainAllow,
    type BetaClaudeTagBundleDomainBlock as BetaClaudeTagBundleDomainBlock,
    type BetaClaudeTagBundleDomainMatch as BetaClaudeTagBundleDomainMatch,
    type BetaClaudeTagBundleDomainMatchParam as BetaClaudeTagBundleDomainMatchParam,
    type BetaClaudeTagBundleDomainMatchUpdate as BetaClaudeTagBundleDomainMatchUpdate,
    type BetaClaudeTagBundleDomainMethod as BetaClaudeTagBundleDomainMethod,
    type BetaClaudeTagDeletedBundleDomain as BetaClaudeTagDeletedBundleDomain,
    type BetaClaudeTagBundleDomainsPageCursor as BetaClaudeTagBundleDomainsPageCursor,
    type DomainCreateParams as DomainCreateParams,
    type DomainRetrieveParams as DomainRetrieveParams,
    type DomainUpdateParams as DomainUpdateParams,
    type DomainListParams as DomainListParams,
    type DomainDeleteParams as DomainDeleteParams,
  };

  export {
    Targets as Targets,
    type BetaClaudeTagBundleTarget as BetaClaudeTagBundleTarget,
    type BetaClaudeTagBundleTargetCreate as BetaClaudeTagBundleTargetCreate,
    type BetaClaudeTagDeletedBundleTarget as BetaClaudeTagDeletedBundleTarget,
    type BetaClaudeTagSlackChannelBundleTarget as BetaClaudeTagSlackChannelBundleTarget,
    type BetaClaudeTagSlackChannelBundleTargetCreate as BetaClaudeTagSlackChannelBundleTargetCreate,
    type BetaClaudeTagSlackWorkspaceBundleTarget as BetaClaudeTagSlackWorkspaceBundleTarget,
    type BetaClaudeTagSlackWorkspaceBundleTargetCreate as BetaClaudeTagSlackWorkspaceBundleTargetCreate,
    type BetaClaudeTagBundleTargetsPageCursor as BetaClaudeTagBundleTargetsPageCursor,
    type TargetCreateParams as TargetCreateParams,
    type TargetRetrieveParams as TargetRetrieveParams,
    type TargetListParams as TargetListParams,
    type TargetDeleteParams as TargetDeleteParams,
  };
}

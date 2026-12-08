import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import { APIPromise } from '../../../../../core/api-promise';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startApiCallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class Repositories extends APIResource {
  /**
   * Get the GitHub repositories a Bundle grants Claude read and write access to, by
   * their current names. Read-only access, access to a personal account's
   * repositories, and access that Claude's GitHub App cannot use now are not
   * returned.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleRepositories =
   *   await client.beta.organization.claudeTag.bundles.repositories.retrieve(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *   );
   * ```
   */
  retrieve(
    bundleID: string,
    params: RepositoryRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleRepositories> {
    const { betas } = params ?? {};
    return this._client.get(path`/v1/organizations/claude_tag/bundles/${bundleID}/repositories`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.repositories.retrieve',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/repositories',
          attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
        },
      ),
    });
  }

  /**
   * Replace the GitHub repositories a Bundle grants Claude read and write access to.
   * `repositories` left out changes nothing, and null or an empty list clears them.
   * An entry the Bundle does not hold must be available to the organization. Access
   * that a read does not return is left as it is, except that adding `owner/*`
   * removes access to a repository that Claude's GitHub App no longer reaches in
   * that GitHub organization. The later of two updates wins. Some Bundles are
   * managed in claude.ai, and an update of one returns 400.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaRepositoryLimitExceededError}
   * @throws {BetaRepositoryNotAvailableError}
   * @throws {BetaRepositoryReadOnlyError}
   * @throws {BetaRepositoryRenamedError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   * @throws {BetaSlackChannelSetUpSettingsConflictError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleRepositories =
   *   await client.beta.organization.claudeTag.bundles.repositories.update(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *     { repositories: ['acme/api', 'acme-labs/*'] },
   *   );
   * ```
   */
  update(
    bundleID: string,
    params: RepositoryUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleRepositories> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/claude_tag/bundles/${bundleID}/repositories`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.repositories.update',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/repositories',
          attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
        },
      ),
    });
  }
}

/**
 * The GitHub repositories a Bundle grants Claude read and write access to.
 */
export interface BetaClaudeTagBundleRepositories {
  /**
   * The Bundle's identifier, starting with `capp_`.
   */
  bundle_id: string;

  /**
   * Entries of the form `owner/repo`, or `owner/*` for every repository Claude's
   * GitHub App reaches in that GitHub organization, with `host/` in front on a
   * GitHub Enterprise host. Each is spelled as GitHub spells it now, and the list is
   * sorted by code point after lowercasing.
   */
  repositories: Array<string>;

  type: 'bundle_repositories';
}

export interface RepositoryRetrieveParams {
  /**
   * This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface RepositoryUpdateParams {
  /**
   * Body param: The whole list, in the forms a read returns. Order and letter case
   * are ignored. At most 1,000 distinct entries when the update adds one. Null or an
   * empty list clears it.
   */
  repositories?: Array<string> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace Repositories {
  export {
    type BetaClaudeTagBundleRepositories as BetaClaudeTagBundleRepositories,
    type RepositoryRetrieveParams as RepositoryRetrieveParams,
    type RepositoryUpdateParams as RepositoryUpdateParams,
  };
}

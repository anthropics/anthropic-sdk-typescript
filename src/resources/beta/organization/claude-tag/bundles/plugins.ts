import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import { APIPromise } from '../../../../../core/api-promise';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startApiCallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class Plugins extends APIResource {
  /**
   * Get the identifiers of the Plugins a Bundle holds.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundlePlugins =
   *   await client.beta.organization.claudeTag.bundles.plugins.retrieve(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *   );
   * ```
   */
  retrieve(
    bundleID: string,
    params: PluginRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundlePlugins> {
    const { betas } = params ?? {};
    return this._client.get(path`/v1/organizations/claude_tag/bundles/${bundleID}/plugins`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.plugins.retrieve',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/plugins',
          attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
        },
      ),
    });
  }

  /**
   * Replace the Plugins a Bundle holds. `plugin_ids` replaces the whole list, null
   * or an empty list clears it, and leaving it out changes nothing. Each Plugin the
   * update adds must be available to the organization; one the Bundle already holds
   * can always be kept. The later of two updates wins. Some Bundles are managed in
   * claude.ai, and an update of one returns 400.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaPluginLimitExceededError}
   * @throws {BetaPluginNotAvailableError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   * @throws {BetaSlackChannelSetUpSettingsConflictError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundlePlugins =
   *   await client.beta.organization.claudeTag.bundles.plugins.update(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *     { plugin_ids: ['plugin_01JyHfbRkZvD1gW7oTqXc3Ne'] },
   *   );
   * ```
   */
  update(
    bundleID: string,
    params: PluginUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundlePlugins> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/claude_tag/bundles/${bundleID}/plugins`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.plugins.update',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/plugins',
          attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
        },
      ),
    });
  }
}

/**
 * The Plugins a Bundle holds, which load in the sessions that can use the Bundle.
 */
export interface BetaClaudeTagBundlePlugins {
  /**
   * The Bundle's identifier. Starts with `capp_`.
   */
  bundle_id: string;

  /**
   * The Plugins' identifiers, in the order the Bundle holds them. Each starts with
   * `plugin_`, except that an entry added in claude.ai can have another form. Empty
   * when it holds none.
   */
  plugin_ids: Array<string>;

  type: 'bundle_plugins';
}

export interface PluginRetrieveParams {
  /**
   * This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginUpdateParams {
  /**
   * Body param: The Plugins the Bundle is to hold, which replace the whole list.
   * Each one the update adds is an identifier starting with `plugin_`, and entries
   * the Bundle already holds can be sent back as they are. At most 200 distinct
   * entries when the update adds one. Null or an empty list clears it.
   */
  plugin_ids?: Array<string> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace Plugins {
  export {
    type BetaClaudeTagBundlePlugins as BetaClaudeTagBundlePlugins,
    type PluginRetrieveParams as PluginRetrieveParams,
    type PluginUpdateParams as PluginUpdateParams,
  };
}

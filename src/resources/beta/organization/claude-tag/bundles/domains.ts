import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import { APIPromise } from '../../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../../core/pagination';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startAPICallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class Domains extends APIResource {
  /**
   * Allow or block requests in the sessions that can use a Bundle. In an
   * Anthropic-hosted environment, this does not apply to Claude's fetch tool or to
   * API requests and Git operations on GitHub. A Bundle attached closer to the
   * channel can override a block. Allowing a named host covers only `GET`, `HEAD`,
   * and `OPTIONS` by default and stops other methods that only the environment
   * allowed. The request can be sent again after a timeout or a 5xx: it returns 409
   * if the Bundle Domain was stored.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaCredentialHostRestrictedError}
   * @throws {BetaDomainLimitExceededError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   * @throws {BetaDomainAlreadyExistsError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleDomain =
   *   await client.beta.organization.claudeTag.bundles.domains.create(
   *     'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *     {
   *       action: { type: 'allow' },
   *       match: { hosts: ['example.com'] },
   *     },
   *   );
   * ```
   */
  create(
    bundleID: string,
    params: DomainCreateParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleDomain> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/claude_tag/bundles/${bundleID}/domains`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.domains.create',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/domains',
          attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
          createdIDAttribute: 'anthropic.organization.claude_tag.bundle.domain.id',
        },
      ),
    });
  }

  /**
   * Get one Bundle Domain.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleDomain =
   *   await client.beta.organization.claudeTag.bundles.domains.retrieve(
   *     'apr_01SvpyRQK3nN6eH9uhRA7n1q',
   *     { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq' },
   *   );
   * ```
   */
  retrieve(
    domainID: string,
    params: DomainRetrieveParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleDomain> {
    const { bundle_id, betas } = params;
    return this._client.get(path`/v1/organizations/claude_tag/bundles/${bundle_id}/domains/${domainID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.domains.retrieve',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/domains/{domain_id}',
          attributes: {
            'anthropic.organization.claude_tag.bundle.id': bundle_id,
            'anthropic.organization.claude_tag.bundle.domain.id': domainID,
          },
        },
      ),
    });
  }

  /**
   * Change a Bundle Domain. It keeps its identifier. A field left out is unchanged,
   * also inside `match`. A change of `action` must also send `ports`, `methods`, and
   * `path_patterns`.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaCMEKNotRuledOutError}
   * @throws {BetaCMEKOperationUnsupportedError}
   * @throws {BetaCredentialHostRestrictedError}
   * @throws {BetaDomainLimitExceededError}
   * @throws {BetaDomainReadOnlyError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaRemoteSessionsNotEnabledError}
   * @throws {BetaDomainAlreadyExistsError}
   * @throws {BetaSlackChannelSetUpSettingsConflictError}
   *
   * @example
   * ```ts
   * const betaClaudeTagBundleDomain =
   *   await client.beta.organization.claudeTag.bundles.domains.update(
   *     'apr_01SvpyRQK3nN6eH9uhRA7n1q',
   *     {
   *       bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq',
   *       match: { hosts: ['example.com', '*.example.com'] },
   *     },
   *   );
   * ```
   */
  update(
    domainID: string,
    params: DomainUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagBundleDomain> {
    const { bundle_id, betas, ...body } = params;
    return this._client.post(path`/v1/organizations/claude_tag/bundles/${bundle_id}/domains/${domainID}`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.domains.update',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/domains/{domain_id}',
          attributes: {
            'anthropic.organization.claude_tag.bundle.id': bundle_id,
            'anthropic.organization.claude_tag.bundle.domain.id': domainID,
          },
        },
      ),
    });
  }

  /**
   * List the hosts that a Bundle allows or blocks, newest first by `created_at`.
   *
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaClaudeTagBundleDomain of client.beta.organization.claudeTag.bundles.domains.list(
   *   'capp_011CZkZjLP1cWxj5EtMmdgbq',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    bundleID: string,
    params: DomainListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaClaudeTagBundleDomainsPageCursor, BetaClaudeTagBundleDomain> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/organizations/claude_tag/bundles/${bundleID}/domains`,
      PageCursor<BetaClaudeTagBundleDomain>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.claude_tag.bundles.domains.list',
          options,
          {
            route: '/v1/organizations/claude_tag/bundles/{bundle_id}/domains',
            queryParams: ['limit', 'page'],
            attributes: { 'anthropic.organization.claude_tag.bundle.id': bundleID },
          },
        ),
      },
    );
  }

  /**
   * Delete a Bundle Domain. Requests that it allowed or blocked are then decided by
   * what else covers them.
   *
   * @throws {BetaBundleAttachmentNotSupportedError}
   * @throws {BetaBundleOnCallError}
   * @throws {BetaDomainReadOnlyError}
   * @throws {BetaAPIKeyScopeMissingError}
   * @throws {BetaClaudeTagWritesNotEnabledError}
   * @throws {BetaComplianceConfigurationRestrictedError}
   * @throws {BetaOrganizationLevelScopedAPIKeyRequiredError}
   * @throws {BetaSlackChannelSetUpSettingsConflictError}
   *
   * @example
   * ```ts
   * const betaClaudeTagDeletedBundleDomain =
   *   await client.beta.organization.claudeTag.bundles.domains.delete(
   *     'apr_01SvpyRQK3nN6eH9uhRA7n1q',
   *     { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq' },
   *   );
   * ```
   */
  delete(
    domainID: string,
    params: DomainDeleteParams,
    options?: RequestOptions,
  ): APIPromise<BetaClaudeTagDeletedBundleDomain> {
    const { bundle_id, betas } = params;
    return this._client.delete(path`/v1/organizations/claude_tag/bundles/${bundle_id}/domains/${domainID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'experimental-claude-tag-2026-10-21'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.claude_tag.bundles.domains.delete',
        options,
        {
          route: '/v1/organizations/claude_tag/bundles/{bundle_id}/domains/{domain_id}',
          attributes: {
            'anthropic.organization.claude_tag.bundle.id': bundle_id,
            'anthropic.organization.claude_tag.bundle.domain.id': domainID,
          },
        },
      ),
    });
  }
}

export type BetaClaudeTagBundleDomainsPageCursor = PageCursor<BetaClaudeTagBundleDomain>;

/**
 * A network rule of a Bundle. It allows or blocks requests in the sessions that
 * can use the Bundle.
 */
export interface BetaClaudeTagBundleDomain {
  /**
   * The Bundle Domain's identifier. Starts with `apr_`.
   */
  id: string;

  /**
   * What happens to those requests.
   */
  action: BetaClaudeTagBundleDomainAction;

  /**
   * The Bundle's identifier. Starts with `capp_`.
   */
  bundle_id: string;

  /**
   * Time the Bundle Domain was created.
   */
  created_at: string;

  /**
   * The requests it covers.
   */
  match: BetaClaudeTagBundleDomainMatch;

  /**
   * True when this API cannot update or delete the Bundle Domain.
   */
  read_only: boolean;

  type: 'bundle_domain';

  /**
   * Time of the last change to the Bundle Domain.
   */
  updated_at: string;
}

/**
 * What happens to the requests. More types can be added.
 */
export type BetaClaudeTagBundleDomainAction = BetaClaudeTagBundleDomainAllow | BetaClaudeTagBundleDomainBlock;

/**
 * Let the requests through.
 */
export interface BetaClaudeTagBundleDomainAllow {
  type: 'allow';
}

/**
 * Refuse the requests.
 */
export interface BetaClaudeTagBundleDomainBlock {
  type: 'block';
}

/**
 * The requests that a Bundle Domain covers: those that fit every field.
 */
export interface BetaClaudeTagBundleDomainMatch {
  /**
   * A CEL expression that the requests also fit. Null when there is none. This API
   * cannot set it.
   */
  condition: string | null;

  /**
   * The hosts. An entry is a hostname, or `*.` followed by a domain, which covers
   * the hosts under that domain and not the domain itself. `["*"]` covers every
   * host. Never empty.
   */
  hosts: Array<string>;

  /**
   * The HTTP methods. Null for every method.
   */
  methods: Array<BetaClaudeTagBundleDomainMethod> | null;

  /**
   * RE2 regular expressions for the paths. Null for every path.
   */
  path_patterns: Array<string> | null;

  /**
   * The ports. Null for every port.
   */
  ports: Array<number> | null;
}

/**
 * The requests to cover.
 */
export interface BetaClaudeTagBundleDomainMatchParam {
  /**
   * The hosts. An entry is a hostname, or `*.` followed by a domain. `*.example.com`
   * does not cover `example.com` itself. To allow every host, send `["*"]`. You
   * cannot use `*` in a block or with other hosts.
   */
  hosts: Array<string>;

  /**
   * The HTTP methods. Null covers every method, including `POST` and `DELETE`.
   * Defaults to `GET`, `HEAD`, and `OPTIONS` for an allow and to every method for a
   * block.
   */
  methods?: Array<BetaClaudeTagBundleDomainMethod> | null;

  /**
   * RE2 regular expressions for the paths. A pattern can match anywhere in the path.
   * Null, the default, covers every path.
   */
  path_patterns?: Array<string> | null;

  /**
   * The port numbers. Defaults to `[443]` for an allow, and to null, which covers
   * every port, for a block. It cannot be null for an allow.
   */
  ports?: Array<number> | null;
}

/**
 * The requests to cover. A field left out is unchanged.
 */
export interface BetaClaudeTagBundleDomainMatchUpdate {
  /**
   * The hosts, as the whole list. An entry is a hostname, or `*.` followed by a
   * domain. `*.example.com` does not cover `example.com` itself. To allow every
   * host, send `["*"]`. You cannot use `*` in a block or with other hosts.
   */
  hosts?: Array<string>;

  /**
   * The HTTP methods, as the whole list. Null covers every method, including `POST`
   * and `DELETE`.
   */
  methods?: Array<BetaClaudeTagBundleDomainMethod> | null;

  /**
   * RE2 regular expressions for the paths, as the whole list. A pattern can match
   * anywhere in the path. Null covers every path.
   */
  path_patterns?: Array<string> | null;

  /**
   * The port numbers, as the whole list. Null covers every port. It cannot be null
   * for an allow.
   */
  ports?: Array<number> | null;
}

/**
 * An HTTP method.
 */
export type BetaClaudeTagBundleDomainMethod =
  | 'GET'
  | 'HEAD'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'OPTIONS';

/**
 * Confirms that a Bundle Domain was deleted.
 */
export interface BetaClaudeTagDeletedBundleDomain {
  /**
   * The identifier the Bundle Domain had.
   */
  bundle_domain_id: string;

  type: 'bundle_domain_deleted';
}

export interface DomainCreateParams {
  /**
   * Body param: What happens to those requests.
   */
  action: BetaClaudeTagBundleDomainAction;

  /**
   * Body param: The requests to cover.
   */
  match: BetaClaudeTagBundleDomainMatchParam;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface DomainRetrieveParams {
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

export interface DomainUpdateParams {
  /**
   * Path param: The Bundle's identifier, starting with `capp_`.
   */
  bundle_id: string;

  /**
   * Body param: What happens to those requests.
   */
  action?: BetaClaudeTagBundleDomainAction;

  /**
   * Body param: The requests to cover.
   */
  match?: BetaClaudeTagBundleDomainMatchUpdate;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface DomainListParams extends PageCursorParams {
  /**
   * Header param: This endpoint is in beta: requests must send
   * `experimental-claude-tag-2026-10-21` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface DomainDeleteParams {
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

export declare namespace Domains {
  export {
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
}

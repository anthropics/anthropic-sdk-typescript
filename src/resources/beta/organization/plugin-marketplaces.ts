import { APIResource } from '../../../core/resource';
import * as BetaAPI from '../beta';
import * as PluginsAPI from './plugins/plugins';
import { APIPromise } from '../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../core/pagination';
import { type Uploadable } from '../../../core/uploads';
import { buildHeaders } from '../../../internal/headers';
import { RequestOptions } from '../../../internal/request-options';
import { startAPICallSpan } from '../../../internal/tracing';
import { multipartFormRequestOptions } from '../../../internal/uploads';
import { path } from '../../../internal/utils/path';

export class PluginMarketplaces extends APIResource {
  /**
   * Retrieve a plugin marketplace by ID.
   *
   * **Accepted credentials:** an Admin API key with the `read:plugins` or
   * `read:org_audit` scope, or a Compliance Access Key with the
   * `read:compliance_org_data` scope. That scope is accepted only while the
   * Compliance API is enabled.
   *
   * **Rate limit:** 300 requests per minute for the organization the key was created
   * in (the parent organization, if the key has no organization of its own), shared
   * by all Plugins API `GET` and validation requests.
   *
   * The `anthropic-beta: ce-plugins-2026-09-01` header is accepted but not required.
   * A request without it must send `anthropic-version`. The Plugins API is available
   * to Claude Enterprise organizations only. It is not available to Claude Platform
   * (Claude Console) organizations, or to organizations with HIPAA readiness
   * enabled.
   *
   * @example
   * ```ts
   * const betaPluginMarketplace =
   *   await client.beta.organization.pluginMarketplaces.retrieve(
   *     'marketplace_id',
   *   );
   * ```
   */
  retrieve(
    marketplaceID: string,
    params: PluginMarketplaceRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaPluginMarketplace> {
    const { betas, ...query } = params ?? {};
    return this._client.get(path`/v1/organizations/plugin_marketplaces/${marketplaceID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugin_marketplaces.retrieve', options, {
        route: '/v1/organizations/plugin_marketplaces/{marketplace_id}',
        queryParams: ['organization_id'],
        attributes: { 'anthropic.organization.plugin_marketplace.id': marketplaceID },
      }),
    });
  }

  /**
   * Set the default installation setting of one of the organization's own plugin
   * marketplaces. Every Plugin in it without a setting of its own gets this default
   * as its organization-wide setting, including Plugins added later.
   *
   * Pass it as `default_installation_preference`. A member's personal marketplace
   * cannot be updated here (403).
   *
   * **Accepted credentials:** an Admin API key with the `write:plugins` scope.
   *
   * **Rate limit:** 60 requests per minute per organization, shared by all Plugins
   * API requests that create, change, or delete something.
   *
   * The `anthropic-beta: ce-plugins-2026-09-01` header is accepted but not required.
   * A request without it must send `anthropic-version`. The Plugins API is available
   * to Claude Enterprise organizations only. It is not available to Claude Platform
   * (Claude Console) organizations, or to organizations with HIPAA readiness
   * enabled.
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaPluginMarketplace =
   *   await client.beta.organization.pluginMarketplaces.update(
   *     'marketplace_id',
   *     { default_installation_preference: 'available' },
   *   );
   * ```
   */
  update(
    marketplaceID: string,
    params: PluginMarketplaceUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaPluginMarketplace> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/plugin_marketplaces/${marketplaceID}`, {
      body,
      ...options,
      headers: buildHeaders([
        { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugin_marketplaces.update', options, {
        route: '/v1/organizations/plugin_marketplaces/{marketplace_id}',
        attributes: { 'anthropic.organization.plugin_marketplace.id': marketplaceID },
      }),
    });
  }

  /**
   * List the plugin marketplaces Plugins live in, newest first: the organization's
   * own and its members' personal ones.
   *
   * Plugin marketplaces are created, connected to a repository and deleted in
   * claude.ai, not through this API. The organization's library marketplace, the
   * organization-owned `manual` marketplace that uploads go to when no marketplace
   * is named, is created the first time something is put in it and is listed from
   * then on.
   *
   * **Accepted credentials:** an Admin API key with the `read:plugins` or
   * `read:org_audit` scope, or a Compliance Access Key with the
   * `read:compliance_org_data` scope. That scope is accepted only while the
   * Compliance API is enabled.
   *
   * **Rate limit:** 300 requests per minute for the organization the key was created
   * in (the parent organization, if the key has no organization of its own), shared
   * by all Plugins API `GET` and validation requests.
   *
   * The `anthropic-beta: ce-plugins-2026-09-01` header is accepted but not required.
   * A request without it must send `anthropic-version`. The Plugins API is available
   * to Claude Enterprise organizations only. It is not available to Claude Platform
   * (Claude Console) organizations, or to organizations with HIPAA readiness
   * enabled.
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaPluginMarketplace of client.beta.organization.pluginMarketplaces.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: PluginMarketplaceListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaPluginMarketplacesPageCursor, BetaPluginMarketplace> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      '/v1/organizations/plugin_marketplaces',
      PageCursor<BetaPluginMarketplace>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.organization.plugin_marketplaces.list', options, {
          route: '/v1/organizations/plugin_marketplaces',
          queryParams: ['limit', 'organization_id', 'owner_type', 'page', 'source'],
        }),
      },
    );
  }

  /**
   * Check whether a plugin marketplace, uploaded as a `.zip` of the marketplace
   * directory, would synchronize into claude.ai, without connecting or storing it.
   *
   * To check a public GitHub repository instead, use Validate Plugin Marketplace
   * Repository.
   *
   * The report says whether `marketplace.json` is well-formed, which plugins a
   * synchronization would skip and why, and which plugins have warnings. An archive
   * that cannot be read as a marketplace is reported, not refused: the response is a
   * report with `valid: false`. Plugin sources outside the marketplace are fetched
   * anonymously from GitHub, so a private one is reported as not found or as needing
   * a GitHub sign-in; a source on any other host is not fetched here, and the report
   * notes that it will be checked when the marketplace actually synchronizes.
   *
   * Nothing is recorded on the Compliance API activity feed.
   *
   * For a worked example, see
   * [Validate marketplace content](/docs/en/manage-claude/plugins-api#validate-marketplace-content)
   * in the Plugins API guide.
   *
   * **Accepted credentials:** an Admin API key with the `read:plugins` or
   * `write:plugins` scope; `read:org_audit` and `read:compliance_org_data` do not
   * grant it.
   *
   * **Rate limit:** 10 requests per minute per organization, shared by both
   * validation endpoints. Each request also counts toward the 300 per minute that
   * Plugins API `GET` requests share.
   *
   * The `anthropic-beta: ce-plugins-2026-09-01` header is accepted but not required.
   * A request without it must send `anthropic-version`. The Plugins API is available
   * to Claude Enterprise organizations only. It is not available to Claude Platform
   * (Claude Console) organizations, or to organizations with HIPAA readiness
   * enabled.
   *
   * @throws {UnsupportedCharsetError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaPluginMarketplaceValidationReport =
   *   await client.beta.organization.pluginMarketplaces.validateArchive(
   *     { archive: fs.createReadStream('path/to/file') },
   *   );
   * ```
   */
  validateArchive(
    params: PluginMarketplaceValidateArchiveParams,
    options?: RequestOptions,
  ): APIPromise<BetaPluginMarketplaceValidationReport> {
    const { betas, ...body } = params;
    return this._client.post(
      '/v1/organizations/plugin_marketplaces/validate_archive',
      multipartFormRequestOptions(
        {
          body,
          ...options,
          headers: buildHeaders([
            { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
            options?.headers,
          ]),
          __qualifiers: { beta: 'true' },
          __span: startAPICallSpan(
            this._client,
            'anthropic.organization.plugin_marketplaces.validate_archive',
            options,
            { route: '/v1/organizations/plugin_marketplaces/validate_archive' },
          ),
        },
        this._client,
      ),
    );
  }

  /**
   * Check whether a plugin marketplace held in a public GitHub repository would
   * synchronize into claude.ai, without connecting or storing it.
   *
   * To check a `.zip` of the marketplace directory instead, use Validate Plugin
   * Marketplace Archive.
   *
   * The report says whether `marketplace.json` is well-formed, which plugins a
   * synchronization would skip and why, and which plugins have warnings. A
   * repository that is missing, private, or has no such branch or commit is
   * reported, not refused: the response is a report with `valid: false`. Plugin
   * sources outside the marketplace are fetched anonymously from GitHub, so a
   * private one is reported as not found or as needing a GitHub sign-in; a source on
   * any other host is not fetched here, and the report notes that it will be checked
   * when the marketplace actually synchronizes.
   *
   * Nothing is recorded on the Compliance API activity feed.
   *
   * For a worked example, see
   * [Validate marketplace content](/docs/en/manage-claude/plugins-api#validate-marketplace-content)
   * in the Plugins API guide.
   *
   * **Accepted credentials:** an Admin API key with the `read:plugins` or
   * `write:plugins` scope; `read:org_audit` and `read:compliance_org_data` do not
   * grant it.
   *
   * **Rate limit:** 10 requests per minute per organization, shared by both
   * validation endpoints. Each request also counts toward the 300 per minute that
   * Plugins API `GET` requests share.
   *
   * The `anthropic-beta: ce-plugins-2026-09-01` header is accepted but not required.
   * A request without it must send `anthropic-version`. The Plugins API is available
   * to Claude Enterprise organizations only. It is not available to Claude Platform
   * (Claude Console) organizations, or to organizations with HIPAA readiness
   * enabled.
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaPluginMarketplaceValidationReport =
   *   await client.beta.organization.pluginMarketplaces.validateRepository(
   *     {
   *       repository_url:
   *         'https://github.com/example-org/example-marketplace',
   *     },
   *   );
   * ```
   */
  validateRepository(
    params: PluginMarketplaceValidateRepositoryParams,
    options?: RequestOptions,
  ): APIPromise<BetaPluginMarketplaceValidationReport> {
    const { betas, ...body } = params;
    return this._client.post('/v1/organizations/plugin_marketplaces/validate_repository', {
      body,
      ...options,
      headers: buildHeaders([
        { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.plugin_marketplaces.validate_repository',
        options,
        { route: '/v1/organizations/plugin_marketplaces/validate_repository' },
      ),
    });
  }
}

export type BetaPluginMarketplacesPageCursor = PageCursor<BetaPluginMarketplace>;

export interface BetaPluginMarketplace {
  /**
   * The plugin marketplace's ID, prefixed `marketplace_`.
   */
  id: string;

  /**
   * RFC 3339.
   */
  created_at: string;

  /**
   * Organization plugin marketplace: the organization-wide setting every Plugin in
   * it with no setting of its own gets. Null for a member's personal plugin
   * marketplace. One of `required`, `auto_install`, `available`, `not_available`; a
   * value this API does not yet name is returned as stored.
   */
  default_installation_preference: PluginsAPI.BetaPluginInstallationPreference | null;

  /**
   * RFC 3339. When the most recent synchronization attempt to finish did so,
   * whatever its outcome; for a repository plugin marketplace no synchronization has
   * run on yet, when it was created. Null for a plugin marketplace that is not
   * synchronized from a repository.
   */
  last_sync_ended_at: string | null;

  /**
   * The commit the last synchronization attempt that reached the repository read,
   * whether or not its content was then accepted (see `sync_status`); an attempt
   * that ends `failed_auth` or `failed_transient` leaves it unchanged. Null until an
   * attempt has first read the repository, and for a plugin marketplace that is not
   * synchronized from a repository.
   */
  last_sync_read_sha: string | null;

  /**
   * Fixed for the plugin marketplace's lifetime.
   */
  name: string;

  /**
   * The organization, or the member whose personal plugin marketplace it is.
   */
  owner: PluginsAPI.BetaPluginOwner;

  /**
   * Where the plugin marketplace's Plugins come from: `manual` when they are
   * uploaded; `github`, `gitlab` or `public_git` when they are synchronized from the
   * Git repository the owner connected, into which nothing can be uploaded;
   * `directory` is Anthropic's own catalog, which this API does not list. A value
   * this API does not yet name is returned as stored.
   */
  source: BetaPluginMarketplaceSource;

  /**
   * Outcome of the plugin marketplace's most recent synchronization: one of
   * `success`, `in_progress`, `failed_content`, `failed_transient`, `failed_auth`,
   * `failed_limits`; a value this API does not yet name is returned as stored. Null
   * until a synchronization is first attempted — so always for a `manual` plugin
   * marketplace.
   */
  sync_status:
    | 'failed_auth'
    | 'failed_content'
    | 'failed_limits'
    | 'failed_transient'
    | 'in_progress'
    | 'success'
    | null;

  /**
   * Always `plugin_marketplace`.
   */
  type: 'plugin_marketplace';
}

export type BetaPluginMarketplaceSource = 'directory' | 'github' | 'gitlab' | 'manual' | 'public_git';

export interface BetaPluginMarketplaceValidationPluginErrorObject {
  /**
   * Why the plugin would be skipped by a synchronization.
   */
  error: string;

  /**
   * A stable identifier for the reason — the value to branch on. For these codes,
   * try the same request again later: `marketplace_host_rate_limited`,
   * `marketplace_host_server_error`, `marketplace_host_timeout`,
   * `marketplace_host_unreachable`, `marketplace_repo_access_denied`,
   * `marketplace_sync_transient_fetch_budget_exhausted`. Any other code usually
   * means something to fix, which `error` describes. More codes may be added.
   */
  error_code: string;

  /**
   * The plugin's name, as its entry in marketplace.json declares it.
   */
  name: string;
}

export interface BetaPluginMarketplaceValidationPluginWarning {
  /**
   * A stable identifier for the kind of warning. `message` says what to do, if
   * anything. More codes may be added.
   */
  error_code: string;

  /**
   * What the warning is about, such as what would be left out and why.
   */
  message: string;
}

export interface BetaPluginMarketplaceValidationPluginWarnings {
  /**
   * The plugin's name, as its entry in marketplace.json declares it.
   */
  name: string;

  /**
   * The plugin's warnings.
   */
  warnings: Array<BetaPluginMarketplaceValidationPluginWarning>;
}

/**
 * The outcome of validating plugin marketplace content: a report, not a stored
 * object, so nothing in it can be retrieved afterwards.
 */
export interface BetaPluginMarketplaceValidationReport {
  /**
   * The full SHA of the commit that was validated: for a repository, the commit that
   * was read; for an uploaded archive, the commit recorded in the archive's comment
   * (as a Git host's download writes it; not verified), else null.
   */
  commit_sha: string | null;

  /**
   * Set when nothing could be validated: the repository or archive could not be
   * read, or marketplace.json is missing, malformed or over a limit. Null otherwise.
   */
  manifest_error: string | null;

  /**
   * A stable identifier for `manifest_error`; null when that is. For these codes,
   * try the same request again later: `marketplace_host_rate_limited`,
   * `marketplace_host_server_error`, `marketplace_host_timeout`,
   * `marketplace_host_unreachable`, `marketplace_repo_access_denied`,
   * `marketplace_validate_deadline_exceeded`, `marketplace_validate_network_error`.
   * Any other code usually means something to fix, which `manifest_error` describes.
   * More codes may be added. `marketplace_validate_deadline_exceeded` can recur when
   * plugin sources outside the marketplace are too many or too large.
   */
  manifest_error_code: string | null;

  /**
   * One entry per plugin a synchronization would skip entirely, keyed by the
   * plugin's name in marketplace.json.
   */
  plugin_errors: Array<BetaPluginMarketplaceValidationPluginErrorObject>;

  /**
   * One entry per plugin that has warnings, keyed by the plugin's name in
   * marketplace.json.
   */
  plugin_warnings: Array<BetaPluginMarketplaceValidationPluginWarnings>;

  /**
   * For a repository, the branch that was read by name: the one requested, or else
   * the branch a synchronization of this repository is set to read. Null when no
   * branch is named or set and the repository's default branch was read, for a
   * request by commit SHA, and for an uploaded archive.
   */
  ref: string | null;

  /**
   * How many plugins marketplace.json declares; 0 when it could not be read.
   */
  total_plugin_count: number;

  /**
   * Always `plugin_marketplace_validation_report`.
   */
  type: 'plugin_marketplace_validation_report';

  /**
   * True when marketplace.json is well-formed and no plugin would be skipped;
   * warnings never make it false.
   */
  valid: boolean;
}

/**
 * @deprecated BetaPluginMarketplaceValidationPluginError has been renamed to BetaPluginMarketplaceValidationPluginErrorObject
 */
export type BetaPluginMarketplaceValidationPluginError = BetaPluginMarketplaceValidationPluginErrorObject;

export interface PluginMarketplaceRetrieveParams {
  /**
   * Query param: For a `read:org_audit` or `read:compliance_org_data` key created
   * for all of a parent organization's linked organizations: a child organization of
   * that parent to read instead of the organization the key was created in, given as
   * the organization's UUID or its `org_`-prefixed ID. A value that is neither
   * returns a 400; an organization that is not a child of the key's parent, or where
   * the Plugins API is not available, returns a 404. Any other key may pass only its
   * own organization's ID here; another organization returns a 404. A key with no
   * organization of its own must always pass `organization_id`.
   */
  organization_id?: string | null;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginMarketplaceUpdateParams {
  /**
   * Body param: The organization-wide installation setting every Plugin in the
   * marketplace without one of its own gets: one of `required`, `auto_install`,
   * `available`, `not_available`. Once set it can be changed but not removed.
   */
  default_installation_preference: PluginsAPI.BetaPluginInstallationPreference;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginMarketplaceListParams extends PageCursorParams {
  /**
   * Query param: For a `read:org_audit` or `read:compliance_org_data` key created
   * for all of a parent organization's linked organizations: a child organization of
   * that parent to read instead of the organization the key was created in, given as
   * the organization's UUID or its `org_`-prefixed ID. A value that is neither
   * returns a 400; an organization that is not a child of the key's parent, or where
   * the Plugins API is not available, returns a 404. Any other key may pass only its
   * own organization's ID here; another organization returns a 404. A key with no
   * organization of its own must always pass `organization_id`.
   */
  organization_id?: string | null;

  /**
   * Query param: `organization` for the organization's plugin marketplaces, `user`
   * for members' personal plugin marketplaces.
   */
  owner_type?: PluginsAPI.BetaPluginOwnerType | null;

  /**
   * Query param: Only plugin marketplaces with this `source`: `manual` for those
   * whose Plugins are uploaded; `github`, `gitlab` or `public_git` for those
   * synchronized from a Git repository. `directory` (Anthropic's catalog) is never
   * listed here.
   */
  source?: BetaPluginMarketplaceSource | null;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginMarketplaceValidateArchiveParams {
  /**
   * Body param: A .zip of the marketplace directory (its contents at the root, or
   * wrapped in one folder as a Git host's download produces), sent as a file part
   * with a filename; DEFLATE- or STORE-compressed, at most 32 MB. A part sent
   * without a filename, a second archive part, or any other form field is a 400; a
   * larger archive is a 413.
   */
  archive: Uploadable;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginMarketplaceValidateRepositoryParams {
  /**
   * Body param: The `https://` URL of a public repository on github.com that holds
   * the marketplace. A URL longer than 2,048 characters, on any other host or
   * scheme, with a port other than 443 or 80, with credentials in it, or that does
   * not name exactly `owner/repo` (a trailing `.git` or `/` is accepted) is a 400. A
   * private or missing repository is reported in the response, not refused.
   */
  repository_url: string;

  /**
   * Body param: The branch to validate the tip of, or the full 40-character SHA of
   * the commit to validate. When omitted, the branch a synchronization would read
   * (usually the repository's default branch); if that is not the default branch,
   * the report's `ref` says which branch was read. An empty string, a value longer
   * than 255 characters, or one that contains `..` or a character other than ASCII
   * letters, digits, `.`, `_`, `-`, `+`, and `/`, is a 400. Any other value that is
   * not a 40-character SHA is read as a branch name; if the repository has no such
   * branch, the response is a report with `valid: false`, not a 400.
   */
  ref?: string | null;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace PluginMarketplaces {
  export {
    type BetaPluginMarketplace as BetaPluginMarketplace,
    type BetaPluginMarketplaceSource as BetaPluginMarketplaceSource,
    type BetaPluginMarketplaceValidationPluginErrorObject as BetaPluginMarketplaceValidationPluginErrorObject,
    type BetaPluginMarketplaceValidationPluginWarning as BetaPluginMarketplaceValidationPluginWarning,
    type BetaPluginMarketplaceValidationPluginWarnings as BetaPluginMarketplaceValidationPluginWarnings,
    type BetaPluginMarketplaceValidationReport as BetaPluginMarketplaceValidationReport,
    type BetaPluginMarketplaceValidationPluginError as BetaPluginMarketplaceValidationPluginError,
    type BetaPluginMarketplacesPageCursor as BetaPluginMarketplacesPageCursor,
    type PluginMarketplaceRetrieveParams as PluginMarketplaceRetrieveParams,
    type PluginMarketplaceUpdateParams as PluginMarketplaceUpdateParams,
    type PluginMarketplaceListParams as PluginMarketplaceListParams,
    type PluginMarketplaceValidateArchiveParams as PluginMarketplaceValidateArchiveParams,
    type PluginMarketplaceValidateRepositoryParams as PluginMarketplaceValidateRepositoryParams,
  };
}

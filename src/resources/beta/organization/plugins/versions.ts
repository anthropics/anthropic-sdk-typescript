import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as PluginsAPI from './plugins';
import { APIPromise } from '../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { type Uploadable } from '../../../../core/uploads';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { multipartFormRequestOptions } from '../../../../internal/uploads';
import { path } from '../../../../internal/utils/path';

export class Versions extends APIResource {
  /**
   * Add a version to an organization-owned Plugin by uploading the new version's
   * files; it becomes the version served to members unless the Plugin's served
   * version has been pinned.
   *
   * The upload is the same `multipart/form-data` as creating a Plugin: the version's
   * files (`files`, each part sent as `files[]`) and optional `release_notes`. The
   * uploaded manifest's `name` must equal the Plugin's `name`. Returns the stored
   * version; read the Plugin back to see which version it serves.
   *
   * Only a Plugin in a `manual` marketplace takes uploads; a Plugin synchronized
   * from a repository gets its versions from the repository. When the Plugin is in
   * the organization's library marketplace, a version that adds a skill with the
   * name of an organization skill that this API does not list is refused with a 409:
   * `error_code` `skill_name_taken`, with that name in `details.skill_name`. A 503
   * with `error_code` `registration_pending` means the version was stored but is not
   * yet usable; a later version create on the Plugin completes it.
   *
   * For a worked example, see
   * [Create a version](/docs/en/manage-claude/plugins-api#create-a-version) in the
   * Plugins API guide.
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
   * @throws {CMEKKeyDisabledError}
   * @throws {CMEKKeyNetworkBlockedError}
   * @throws {UnsupportedCharsetError}
   * @throws {SandboxEgressRestrictedError}
   * @throws {SkillNameTakenError}
   * @throws {RegistrationPendingError}
   *
   * @example
   * ```ts
   * const betaPluginVersion =
   *   await client.beta.organization.plugins.versions.create(
   *     'plugin_id',
   *     { files: [fs.createReadStream('path/to/file')] },
   *   );
   * ```
   */
  create(
    pluginID: string,
    params: VersionCreateParams,
    options?: RequestOptions,
  ): APIPromise<BetaPluginVersion> {
    const { betas, ...body } = params;
    return this._client.post(
      path`/v1/organizations/plugins/${pluginID}/versions`,
      multipartFormRequestOptions(
        {
          body,
          ...options,
          headers: buildHeaders([
            { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
            options?.headers,
          ]),
          __qualifiers: { beta: 'true' },
          __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.versions.create', options, {
            route: '/v1/organizations/plugins/{plugin_id}/versions',
            attributes: { 'anthropic.organization.plugin.id': pluginID },
            createdIDAttribute: 'anthropic.organization.plugin.version.id',
          }),
        },
        this._client,
      ),
    );
  }

  /**
   * Retrieve one version of a Plugin by its ID, or the Plugin's newest version.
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
   * const betaPluginVersion =
   *   await client.beta.organization.plugins.versions.retrieve(
   *     'version',
   *     { plugin_id: 'plugin_id' },
   *   );
   * ```
   */
  retrieve(
    version: string,
    params: VersionRetrieveParams,
    options?: RequestOptions,
  ): APIPromise<BetaPluginVersion> {
    const { plugin_id, betas, ...query } = params;
    return this._client.get(path`/v1/organizations/plugins/${plugin_id}/versions/${version}`, {
      query,
      ...options,
      headers: buildHeaders([
        { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.versions.retrieve', options, {
        route: '/v1/organizations/plugins/{plugin_id}/versions/{version}',
        queryParams: ['organization_id'],
        attributes: {
          'anthropic.organization.plugin.id': plugin_id,
          'anthropic.organization.plugin.version.id': version,
        },
      }),
    });
  }

  /**
   * List a Plugin's versions, newest first.
   *
   * The first item of the first page is the version the Plugin's `latest_version_id`
   * refers to.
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
   * for await (const betaPluginVersion of client.beta.organization.plugins.versions.list(
   *   'plugin_id',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    pluginID: string,
    params: VersionListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaPluginVersionsPageCursor, BetaPluginVersion> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/organizations/plugins/${pluginID}/versions`,
      PageCursor<BetaPluginVersion>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.versions.list', options, {
          route: '/v1/organizations/plugins/{plugin_id}/versions',
          queryParams: ['limit', 'organization_id', 'page'],
          attributes: { 'anthropic.organization.plugin.id': pluginID },
        }),
      },
    );
  }

  /**
   * Download one version's `.zip` archive, exactly as stored. Downloads of Plugins
   * from members' personal plugin marketplaces can be recorded on the Compliance API
   * activity feed.
   *
   * The response body is the archive (`Content-Type: application/zip`), sent as an
   * attachment whose filename is derived from the Plugin's name; name saved files
   * from the IDs in the request path, since that filename is not unique.
   *
   * **Accepted credentials:** an Admin API key with the `read:plugins` or
   * `read:org_audit` scope, or a Compliance Access Key with the
   * `read:compliance_org_data` scope. That scope is accepted only while the
   * Compliance API is enabled.
   *
   * Every read scope above (`read:plugins`, `read:org_audit`, and
   * `read:compliance_org_data`) can download the files of plugins in members'
   * personal marketplaces, including files that claude.ai's admin settings do not
   * show, and a `read:org_audit` or `read:compliance_org_data` key created for all
   * of your parent organization's linked organizations can do this in any
   * organization under it that has access to this API, by passing `organization_id`.
   * The Compliance API activity feed can record such a download as a
   * `claude_plugin_archive_accessed` event, which identifies the key, the plugin,
   * the version, and the member. It does so only while activity events are captured
   * for the plugin's organization, and a record is not guaranteed even then. The
   * files are served whether or not the download is recorded. Downloads of
   * organization-owned plugins are not recorded.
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
   * @throws {CMEKKeyDisabledError}
   * @throws {CMEKKeyNetworkBlockedError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const response =
   *   await client.beta.organization.plugins.versions.download(
   *     'version',
   *     { plugin_id: 'plugin_id' },
   *   );
   *
   * const content = await response.blob();
   * console.log(content);
   * ```
   */
  download(version: string, params: VersionDownloadParams, options?: RequestOptions): APIPromise<Response> {
    const { plugin_id, betas, ...query } = params;
    return this._client.get(path`/v1/organizations/plugins/${plugin_id}/versions/${version}/content`, {
      query,
      ...options,
      headers: buildHeaders([
        {
          Accept: 'application/binary',
          ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined),
        },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __binaryResponse: true,
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.versions.download', options, {
        route: '/v1/organizations/plugins/{plugin_id}/versions/{version}/content',
        queryParams: ['organization_id'],
        attributes: {
          'anthropic.organization.plugin.id': plugin_id,
          'anthropic.organization.plugin.version.id': version,
        },
      }),
    });
  }
}

export type BetaPluginVersionsPageCursor = PageCursor<BetaPluginVersion>;

export interface BetaPluginVersion {
  /**
   * The version's ID.
   */
  id: string;

  /**
   * What the version contains; null when not enumerated.
   */
  components: Array<PluginsAPI.BetaPluginComponent> | null;

  /**
   * This version's content scan; null when it has not been scanned.
   */
  content_scan: PluginsAPI.BetaPluginContentScan | null;

  /**
   * RFC 3339.
   */
  created_at: string;

  /**
   * Who uploaded this version; null when not recorded.
   */
  created_by: PluginsAPI.BetaPluginActor | null;

  /**
   * The manifest's description; null when it declares none. The value can be longer
   * than 500 characters, the limit on `description` in an uploaded manifest. A
   * description that the manifest takes from a `SKILL.md` is cut to its first 500
   * characters. So if the manifest's description is the first 500 characters of
   * exactly one distinct skill `description` in `components`, that skill
   * `description` is returned instead.
   */
  description: string | null;

  /**
   * The manifest's display name; null when it declares none.
   */
  display_name: string | null;

  /**
   * The manifest's `version`, normalized for display: one leading `v` or `V` is
   * dropped, and the result is returned only if it is 1 to 64 characters, starts
   * with a digit, and uses only ASCII letters, digits, `.`, `+`, and `-`; otherwise
   * `null`. For example, `"v1.4.0"` is returned as `"1.4.0"`, and `"latest"` as
   * `null`. For a synchronized plugin, the `version` of its `marketplace.json` entry
   * can take the place of the manifest's `version`. It is also `null` for a version
   * stored before claude.ai began recording this field (August 2026).
   */
  manifest_version: string | null;

  /**
   * The Plugin's ID.
   */
  plugin_id: string;

  /**
   * How far the version reaches: `remote`, `privileged`, `contained`, or `null`, as
   * defined on the Plugin's `reach`.
   */
  reach: PluginsAPI.BetaPluginReach | null;

  /**
   * As supplied with the upload; null when none were supplied.
   */
  release_notes: string | null;

  /**
   * Always `plugin_version`.
   */
  type: 'plugin_version';
}

export interface VersionCreateParams {
  /**
   * Body param: The version's files: one part per file, the part's filename being
   * the file's path within the Plugin (for example `skills/review-pr/SKILL.md`), or
   * a single `.zip` or `.plugin` archive holding them all. On the wire each part is
   * named `files[]`, and a part named plain `files` is not read; with cURL,
   * `-F 'files[]=@SKILL.md;filename=skills/review-pr/SKILL.md'`. The files must
   * include the manifest, `.claude-plugin/plugin.json`.
   */
  files: Array<Uploadable>;

  /**
   * Body param: Release notes stored with the version and shown in its version
   * history in claude.ai; up to 5,000 characters.
   */
  release_notes?: string;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface VersionRetrieveParams {
  /**
   * Path param: ID of the Plugin (prefixed `plugin_`).
   */
  plugin_id: string;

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

export interface VersionListParams extends PageCursorParams {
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

export interface VersionDownloadParams {
  /**
   * Path param: ID of the Plugin (prefixed `plugin_`).
   */
  plugin_id: string;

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

export declare namespace Versions {
  export {
    type BetaPluginVersion as BetaPluginVersion,
    type BetaPluginVersionsPageCursor as BetaPluginVersionsPageCursor,
    type VersionCreateParams as VersionCreateParams,
    type VersionRetrieveParams as VersionRetrieveParams,
    type VersionListParams as VersionListParams,
    type VersionDownloadParams as VersionDownloadParams,
  };
}

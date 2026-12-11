import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as InstallationSettingsAPI from './installation-settings';
import {
  BetaDeletedPluginInstallationSetting,
  BetaPluginInstallationSetting,
  BetaPluginInstallationSettingsPageCursor,
  InstallationSettingListParams,
  InstallationSettingRemoveParams,
  InstallationSettingSetParams,
  InstallationSettings,
} from './installation-settings';
import * as SharesAPI from './shares';
import { BetaPluginShare, BetaPluginSharesPageCursor, ShareListParams, Shares } from './shares';
import * as VersionsAPI from './versions';
import {
  BetaPluginVersion,
  BetaPluginVersionsPageCursor,
  VersionCreateParams,
  VersionDownloadParams,
  VersionListParams,
  VersionRetrieveParams,
  Versions,
} from './versions';
import { APIPromise } from '../../../../core/api-promise';
import { BadRequestError, ConflictError, ServiceUnavailableError } from '../../../../core/error';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { type Uploadable } from '../../../../core/uploads';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { multipartFormRequestOptions } from '../../../../internal/uploads';
import { path } from '../../../../internal/utils/path';

/**
 * The version in `plugin_version_id` did not pass its content scan, so it cannot
 * be served.
 */
export class BetaScanFailedError extends BadRequestError {
  declare readonly errorCode: 'scan_failed';
  declare readonly details: BetaScanFailedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaScanFailedError';
}

/**
 * The marketplace already holds this name. `plugin_id` is the Plugin that holds
 * it, and can be absent.
 */
export class BetaPluginNameTakenError extends ConflictError {
  declare readonly errorCode: 'plugin_name_taken';
  declare readonly details: BetaPluginNameTakenErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaPluginNameTakenError';
}

/**
 * The content scan of the version in `plugin_version_id` is still running. Retry
 * once the scan finishes.
 */
export class BetaScanPendingError extends ConflictError {
  declare readonly errorCode: 'scan_pending';
  declare readonly details: BetaScanPendingErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaScanPendingError';
}

/**
 * One of the Plugin's skills has the name of an organization skill that this API
 * does not list. `skill_name` is that name.
 */
export class BetaSkillNameTakenError extends ConflictError {
  declare readonly errorCode: 'skill_name_taken';
  declare readonly details: BetaSkillNameTakenErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaSkillNameTakenError';
}

/**
 * The Plugin version was stored but is not yet usable in claude.ai. `plugin_id`
 * and `plugin_version_id` identify what was stored.
 */
export class BetaRegistrationPendingError extends ServiceUnavailableError {
  declare readonly errorCode: 'registration_pending';
  declare readonly details: BetaRegistrationPendingErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRegistrationPendingError';
}

export class Plugins extends APIResource {
  versions: VersionsAPI.Versions = new VersionsAPI.Versions(this._client);
  installationSettings: InstallationSettingsAPI.InstallationSettings =
    new InstallationSettingsAPI.InstallationSettings(this._client);
  shares: SharesAPI.Shares = new SharesAPI.Shares(this._client);

  /**
   * Create an organization-owned Plugin and its first version by uploading the
   * version's files.
   *
   * The upload is `multipart/form-data`: the version's files (`files`, each part
   * sent as `files[]`), with an optional `marketplace_id` and `release_notes`. The
   * manifest's `name` becomes the Plugin's `name`, and `display_name`, `description`
   * and `manifest_version` come from the manifest too.
   *
   * `name` may contain lowercase letters (from any alphabet), digits, and hyphens,
   * up to 64 characters. Uppercase letters, spaces, underscores, and other
   * punctuation are rejected.
   *
   * The `name` must be unique within the marketplace: a name already taken returns a
   * 409 with `error_code` `plugin_name_taken` and, when a Plugin holds it, that
   * Plugin's ID in `details.plugin_id`. A Plugin going into the organization's
   * library marketplace is also refused with a 409 when one of its skills has the
   * name of an organization skill that this API does not list: `error_code`
   * `skill_name_taken`, with that name in `details.skill_name`; rename the skill, or
   * remove the organization skill in claude.ai. A 503 with `error_code`
   * `registration_pending` means the Plugin and its version were stored (their IDs
   * are in `details`) but are not yet usable in claude.ai: do not retry the create
   * (the retry would return `plugin_name_taken`); create a version on the stored
   * Plugin instead, which completes it.
   *
   * For a worked example, see
   * [Create a plugin](/docs/en/manage-claude/plugins-api#create-a-plugin) in the
   * Plugins API guide.
   *
   * **Accepted credentials:** an Admin API key with the `write:plugins` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-plugins-2026-09-01`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Plugins API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @throws {CMEKKeyDisabledError}
   * @throws {CMEKKeyNetworkBlockedError}
   * @throws {BetaUnsupportedCharsetError}
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaPluginNameTakenError}
   * @throws {BetaSkillNameTakenError}
   * @throws {BetaRegistrationPendingError}
   *
   * @example
   * ```ts
   * const betaPlugin =
   *   await client.beta.organization.plugins.create({
   *     files: [fs.createReadStream('path/to/file')],
   *   });
   * ```
   */
  create(params: PluginCreateParams, options?: RequestOptions): APIPromise<BetaPlugin> {
    const { betas, ...body } = params;
    return this._client.post(
      '/v1/organizations/plugins',
      multipartFormRequestOptions(
        {
          body,
          ...options,
          headers: buildHeaders([
            { 'anthropic-beta': [...(betas ?? []), 'ce-plugins-2026-09-01'].toString() },
            options?.headers,
          ]),
          __qualifiers: { beta: 'true' },
          __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.create', options, {
            route: '/v1/organizations/plugins',
            createdIDAttribute: 'anthropic.organization.plugin.id',
          }),
        },
        this._client,
      ),
    );
  }

  /**
   * Retrieve a Plugin by ID.
   *
   * **Accepted credentials:** an Admin API key with the `read:plugins` or
   * `read:org_audit` scope, or a Compliance Access Key with the
   * `read:compliance_org_data` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-plugins-2026-09-01`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Plugins API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @example
   * ```ts
   * const betaPlugin =
   *   await client.beta.organization.plugins.retrieve(
   *     'plugin_id',
   *   );
   * ```
   */
  retrieve(
    pluginID: string,
    params: PluginRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaPlugin> {
    const { betas, ...query } = params ?? {};
    return this._client.get(path`/v1/organizations/plugins/${pluginID}`, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-plugins-2026-09-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.retrieve', options, {
        route: '/v1/organizations/plugins/{plugin_id}',
        queryParams: ['organization_id'],
        attributes: { 'anthropic.organization.plugin.id': pluginID },
      }),
    });
  }

  /**
   * Change which stored version of an organization-owned Plugin is served to
   * members, for example to roll back to an earlier one. This pins the served
   * version: later uploads through this API are stored but no longer change what is
   * served, and pinning cannot currently be undone, here or in claude.ai.
   *
   * A version from claude.ai might still change what is served: see
   * [Versions and the served version](/docs/en/manage-claude/plugins-api#versions-and-the-served-version)
   * in the Plugins API guide.
   *
   * Pass the version as `served_version_id`: an earlier one to roll back, a later
   * one to start serving a version that was stored without being served, or the one
   * already served to pin it without changing what is served. No new version is
   * created.
   *
   * When the organization has content scanning enabled, a version whose
   * `content_scan.status` is `processing` is refused with a 409 (`error_code`
   * `scan_pending`; retry once the scan finishes). A version whose
   * `content_scan.status` is `errored`, or whose `content_scan.assessment` is `fail`
   * or `unknown`, is refused with a 400 (`error_code` `scan_failed`); a `warn` is
   * accepted. If the scan outcome cannot be read at that moment, the request fails
   * with a retryable 503 instead. When the Plugin is in the organization's library
   * marketplace, a version other than the one served is also refused with a 409 when
   * it would add a skill with the name of an organization skill that this API does
   * not list: `error_code` `skill_name_taken`, with that name in
   * `details.skill_name`. A member-owned Plugin cannot be updated here (403).
   *
   * This endpoint does not write installation settings; they are written at
   * `/v1/organizations/plugins/{plugin_id}/installation_settings/{target}`.
   *
   * **Accepted credentials:** an Admin API key with the `write:plugins` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-plugins-2026-09-01`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Plugins API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @throws {CMEKKeyDisabledError}
   * @throws {CMEKKeyNetworkBlockedError}
   * @throws {BetaScanFailedError}
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaScanPendingError}
   * @throws {BetaSkillNameTakenError}
   *
   * @example
   * ```ts
   * const betaPlugin =
   *   await client.beta.organization.plugins.update(
   *     'plugin_id',
   *     {
   *       served_version_id:
   *         'pluginver_01KaZmQpRsTuVwXyZ2b4c6d8',
   *     },
   *   );
   * ```
   */
  update(pluginID: string, params: PluginUpdateParams, options?: RequestOptions): APIPromise<BetaPlugin> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/plugins/${pluginID}`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-plugins-2026-09-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.update', options, {
        route: '/v1/organizations/plugins/{plugin_id}',
        attributes: { 'anthropic.organization.plugin.id': pluginID },
      }),
    });
  }

  /**
   * List the Plugins created under the organization, newest first: those in the
   * organization's own plugin marketplaces and those in members' personal plugin
   * marketplaces.
   *
   * Plugins in members' personal marketplaces are listed with the same detail as the
   * organization's own, and their files can be downloaded through the version
   * archive endpoint. Those downloads can be recorded on the Compliance API activity
   * feed; the version archive endpoint says when.
   *
   * **Accepted credentials:** an Admin API key with the `read:plugins` or
   * `read:org_audit` scope, or a Compliance Access Key with the
   * `read:compliance_org_data` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-plugins-2026-09-01`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Plugins API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaPlugin of client.beta.organization.plugins.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: PluginListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaPluginsPageCursor, BetaPlugin> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList('/v1/organizations/plugins', PageCursor<BetaPlugin>, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-plugins-2026-09-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.list', options, {
        route: '/v1/organizations/plugins',
        queryParams: [
          'created_at[gt]',
          'created_at[gte]',
          'created_at[lt]',
          'created_at[lte]',
          'limit',
          'marketplace_id',
          'organization_id',
          'owner_type',
          'owner_user_id',
          'page',
        ],
      }),
    });
  }

  /**
   * Permanently delete a Plugin and every version it holds, exactly as when an
   * administrator deletes it in claude.ai. The Plugin may belong to the organization
   * or to a member, including a member who has since left the organization. Do not
   * delete a Plugin only because your pipeline did not create it: a member or an
   * administrator might have added it in claude.ai.
   *
   * An organization-owned Plugin's installation settings go with it; a member-owned
   * Plugin's shares are withdrawn and its owner no longer has it.
   *
   * To take an organization-owned Plugin out of use reversibly, set its
   * organization-wide installation setting to `not_available` instead (and remove or
   * change any group settings, which override it for their members). Only a Plugin
   * in a `manual` marketplace can be deleted here; one synchronized from a
   * repository is removed by removing it from the repository (400).
   *
   * **Accepted credentials:** an Admin API key with the `write:plugins` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-plugins-2026-09-01`. A request without it returns `404`,
   * exactly as if the endpoint did not exist. The Plugins API is in beta and is
   * available to Claude Enterprise organizations only. It is not available to Claude
   * Platform (Claude Console) organizations, or to organizations with HIPAA
   * readiness enabled.
   *
   * @throws {CMEKKeyDisabledError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaDeletedPlugin =
   *   await client.beta.organization.plugins.delete(
   *     'plugin_id',
   *   );
   * ```
   */
  delete(
    pluginID: string,
    params: PluginDeleteParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaDeletedPlugin> {
    const { betas } = params ?? {};
    return this._client.delete(path`/v1/organizations/plugins/${pluginID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-plugins-2026-09-01'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.plugins.delete', options, {
        route: '/v1/organizations/plugins/{plugin_id}',
        attributes: { 'anthropic.organization.plugin.id': pluginID },
      }),
    });
  }
}

export type BetaPluginsPageCursor = PageCursor<BetaPlugin>;

export interface BetaDeletedPlugin {
  /**
   * @deprecated Use `plugin_id` instead; `id` always has the same value.
   */
  id: string;

  /**
   * The deleted Plugin's ID.
   */
  plugin_id: string;

  /**
   * Always `plugin_deleted`.
   */
  type: 'plugin_deleted';
}

export interface BetaPlugin {
  /**
   * The Plugin's ID.
   */
  id: string;

  /**
   * What the served version contains; null when not enumerated.
   */
  components: Array<BetaPluginComponent> | null;

  /**
   * The served version's content scan; null when it has not been scanned.
   */
  content_scan: BetaPluginContentScan | null;

  /**
   * RFC 3339.
   */
  created_at: string;

  /**
   * Who created the Plugin; null when no creator is recorded.
   */
  created_by: BetaPluginUserActor | BetaPluginAPIActor | null;

  /**
   * The served version's description.
   */
  description: string | null;

  /**
   * The served version's display name.
   */
  display_name: string | null;

  /**
   * The newest version.
   */
  latest_version_id: string;

  /**
   * The served version's manifest `version`, normalized for display, or `null` (the
   * Plugin Version's `manifest_version` says how and when).
   */
  manifest_version: string | null;

  /**
   * The ID of the plugin marketplace the Plugin lives in.
   */
  marketplace_id: string;

  /**
   * Lowercase identifier, unique within its plugin marketplace. Fixed for an
   * organization-owned Plugin's lifetime; a member-owned Plugin's changes when its
   * owner renames it in claude.ai, while its `id` stays the same.
   */
  name: string;

  /**
   * Organization-owned Plugin: the organization-wide installation setting every
   * member gets unless an RBAC Group they belong to holds its own — the Plugin's own
   * setting, or its plugin marketplace's default. Null for a member-owned Plugin,
   * which has shares instead. One of `required`, `auto_install`, `available`,
   * `not_available`; a value this API does not yet name is returned as stored.
   */
  organization_installation_preference: 'auto_install' | 'available' | 'not_available' | 'required' | null;

  /**
   * Organization-owned Plugin: true while it has no organization-wide setting of its
   * own and `organization_installation_preference` is its plugin marketplace's
   * default. Null for a member-owned Plugin.
   */
  organization_installation_preference_inherited: boolean | null;

  /**
   * Who owns the Plugin: the organization, or the member whose personal plugin
   * marketplace it lives in.
   */
  owner: BetaPluginOwnerOrganization | BetaPluginOwnerUser;

  /**
   * How far the served version reaches, or `null` if it is not classified.
   *
   * `remote` means it declares an MCP server or a CLI, or something that counts as
   * one. `privileged` means it is not `remote`, but declares a hook (of any type,
   * even one that posts to a URL), monitor, language server, Claude Code workflow
   * (any file in a `workflows/` folder at its root counts as one), or settings, or
   * has a skill, command, or other Markdown file whose frontmatter pre-approves
   * tools (`allowed-tools` with any value other than an empty one or one that names
   * only `AskUserQuestion`, `TodoWrite`, and `ToolSearch`). It is also `privileged`
   * if it is not `remote` and the text of any of its skills or commands contains a
   * shell command marked with `!`, because Claude Code can run such a command when
   * it loads that text. The same is true of text that could become such a command
   * when an argument or a plugin option is filled in. Text in other Markdown files
   * can count too, for example in any file named `SKILL.md`, or in every Markdown
   * file if the server cannot tell which ones Claude Code would load. Otherwise it
   * is `contained`.
   *
   * If the frontmatter or text of a skill, command, or other Markdown file that
   * could change the value could not be read, or was past a size limit, the version
   * is `null` or `privileged` (or `remote`, if something else it declares makes it
   * `remote`), not `contained`. The value is normally worked out when a version is
   * stored, under the rules of that time, so an older version can be `null`,
   * `contained` where the same files stored today would be `privileged`, `remote`,
   * or `null`, or `privileged` where they would be `contained` or `remote`.
   */
  reach: 'contained' | 'privileged' | 'remote' | null;

  /**
   * The version claude.ai serves to members.
   */
  served_version_id: string;

  /**
   * True once the served version has been pinned, through Update Plugin or in
   * claude.ai. While false, a new version normally becomes the served version when
   * it is stored. While the newest version is not the served version, as when a
   * version saved in claude.ai is waiting for its content scan, `served_version_id`
   * differs from `latest_version_id`.
   */
  served_version_pinned: boolean;

  /**
   * Always `plugin`.
   */
  type: 'plugin';

  /**
   * RFC 3339. Moves on a served-version change (including pinning an unpinned Plugin
   * to the version it already serves) and, normally, on a new version. A version
   * saved in claude.ai that waits for its content scan moves it when it becomes the
   * served version, and not necessarily when it is stored. A change to the Plugin's
   * installation settings or shares does not move it.
   */
  updated_at: string;
}

export interface BetaPluginAPIActor {
  /**
   * The key's ID.
   */
  api_key_id: string;

  /**
   * An Admin API key, in the same form the Compliance API activity feed uses for it.
   */
  type: 'api_actor';
}

export interface BetaPluginComponent {
  /**
   * What the component declares about itself; always null for MCP servers, hooks,
   * and CLIs.
   */
  description: string | null;

  /**
   * The component's name: a skill's, command's or agent's name, an MCP server's key
   * in the manifest, the event a hook runs on, or a CLI's executable.
   */
  name: string;

  /**
   * The kind of component.
   */
  type: 'agent' | 'cli' | 'command' | 'hook' | 'mcp_server' | 'skill';
}

export interface BetaPluginContentScan {
  /**
   * The scan's verdict; set only when `status` is `completed`. A `warn` can mean a
   * `fail` that was allowed in claude.ai.
   */
  assessment: 'fail' | 'pass' | 'unknown' | 'warn' | null;

  /**
   * The primary mechanism behind a `warn` or `fail`, such as `credential-exposure`
   * or `guardrail-tampering`; a mechanism this API does not yet name reads as
   * `other`. Read `status` first: on an `errored` scan it is not a finding but why
   * there is no verdict: `scan-invalid-archive`, the scan refused the version's
   * archive, or could not process it, before checking what its files say, and
   * running it again will not help, so change the files and store a new version;
   * `scan-did-not-finish`, the scan did not finish or its result is no longer
   * available, so retry the scan in claude.ai if it offers a retry;
   * `scan-unavailable`, the scan could not run or its result cannot be read right
   * now, so read the version again later, then retry the scan in claude.ai if it
   * offers a retry. If these steps do not help, contact support. Null on a `pass`,
   * while a scan runs, and when no mechanism is reported for the verdict. On an
   * errored scan, null means that a compliance configuration ruled out the scan.
   */
  reason: string | null;

  /**
   * `processing` while a scan runs, `completed` when it ran to completion, `errored`
   * when it could not run. Once a scan of the version has completed, `content_scan`
   * describes the newest completed scan, even while a later scan runs. While the
   * scan outcome cannot be read, `status` is `errored` instead.
   */
  status: 'completed' | 'errored' | 'processing';
}

/**
 * The marketplace already holds this name. `plugin_id` is the Plugin that holds
 * it, and can be absent.
 */
export interface BetaPluginNameTakenErrorDetails {
  error_code: 'plugin_name_taken';

  plugin_id?: string | null;
}

export interface BetaPluginOwnerOrganization {
  /**
   * The Plugin lives in a plugin marketplace the organization owns.
   */
  type: 'organization';
}

export interface BetaPluginOwnerUser {
  /**
   * The Plugin lives in one member's personal plugin marketplace.
   */
  type: 'user';

  /**
   * The member's User ID.
   */
  user_id: string;
}

export interface BetaPluginTargetOrganization {
  /**
   * Every member of the organization.
   */
  type: 'organization';
}

export interface BetaPluginTargetOrganizationMember {
  /**
   * One member of the organization.
   */
  type: 'organization_member';

  /**
   * The member's User ID.
   */
  user_id: string;
}

export interface BetaPluginTargetRBACGroup {
  /**
   * The RBAC Group's ID.
   */
  rbac_group_id: string;

  /**
   * An RBAC Group.
   */
  type: 'rbac_group';
}

export interface BetaPluginUserActor {
  /**
   * The member's email address; may be null, for example when they are no longer a
   * member of the organization.
   */
  email_address: string | null;

  /**
   * A member of the organization.
   */
  type: 'user_actor';

  /**
   * The member's User ID.
   */
  user_id: string;
}

/**
 * The Plugin version was stored but is not yet usable in claude.ai. `plugin_id`
 * and `plugin_version_id` identify what was stored.
 */
export interface BetaRegistrationPendingErrorDetails {
  error_code: 'registration_pending';

  plugin_id: string;

  plugin_version_id: string;
}

/**
 * The version in `plugin_version_id` did not pass its content scan, so it cannot
 * be served.
 */
export interface BetaScanFailedErrorDetails {
  error_code: 'scan_failed';

  plugin_version_id: string;
}

/**
 * The content scan of the version in `plugin_version_id` is still running. Retry
 * once the scan finishes.
 */
export interface BetaScanPendingErrorDetails {
  error_code: 'scan_pending';

  plugin_version_id: string;
}

/**
 * One of the Plugin's skills has the name of an organization skill that this API
 * does not list. `skill_name` is that name.
 */
export interface BetaSkillNameTakenErrorDetails {
  error_code: 'skill_name_taken';

  skill_name: string;
}

export interface PluginCreateParams {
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
   * Body param: ID of the organization-owned plugin marketplace to create the Plugin
   * in (prefixed `marketplace_`). It must be a `manual` marketplace, one whose
   * Plugins are uploaded rather than synchronized from a repository. When omitted,
   * the Plugin is created in the organization's library marketplace, an
   * organization-owned `manual` marketplace created on first use.
   */
  marketplace_id?: string;

  /**
   * Body param: Release notes stored with the version and shown in its version
   * history in claude.ai; up to 5,000 characters.
   */
  release_notes?: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-plugins-2026-09-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginRetrieveParams {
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
   * Header param: This endpoint is in beta: requests must send
   * `ce-plugins-2026-09-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginUpdateParams {
  /**
   * Body param: Serve this version of the Plugin (prefixed `pluginver_`) and pin the
   * served version to it; `latest` is not accepted.
   */
  served_version_id: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-plugins-2026-09-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginListParams extends PageCursorParams {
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
   * Query param: Only Plugins in this plugin marketplace (prefixed `marketplace_`).
   */
  marketplace_id?: string | null;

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
   * Query param: `organization` for Plugins in the organization's plugin
   * marketplaces, `user` for Plugins in members' personal plugin marketplaces.
   */
  owner_type?: 'organization' | 'user' | null;

  /**
   * Query param: Only Plugins in this member's personal plugin marketplaces
   * (prefixed `user_`); a removed member's ID is accepted.
   */
  owner_user_id?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-plugins-2026-09-01` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface PluginDeleteParams {
  /**
   * This endpoint is in beta: requests must send `ce-plugins-2026-09-01` in this
   * header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

Plugins.BetaScanFailedError = BetaScanFailedError;
Plugins.BetaPluginNameTakenError = BetaPluginNameTakenError;
Plugins.BetaScanPendingError = BetaScanPendingError;
Plugins.BetaSkillNameTakenError = BetaSkillNameTakenError;
Plugins.BetaRegistrationPendingError = BetaRegistrationPendingError;
Plugins.Versions = Versions;
Plugins.InstallationSettings = InstallationSettings;
Plugins.Shares = Shares;

export declare namespace Plugins {
  export {
    BetaScanFailedError as BetaScanFailedError,
    BetaPluginNameTakenError as BetaPluginNameTakenError,
    BetaScanPendingError as BetaScanPendingError,
    BetaSkillNameTakenError as BetaSkillNameTakenError,
    BetaRegistrationPendingError as BetaRegistrationPendingError,
    type BetaDeletedPlugin as BetaDeletedPlugin,
    type BetaPlugin as BetaPlugin,
    type BetaPluginAPIActor as BetaPluginAPIActor,
    type BetaPluginComponent as BetaPluginComponent,
    type BetaPluginContentScan as BetaPluginContentScan,
    type BetaPluginNameTakenErrorDetails as BetaPluginNameTakenErrorDetails,
    type BetaPluginOwnerOrganization as BetaPluginOwnerOrganization,
    type BetaPluginOwnerUser as BetaPluginOwnerUser,
    type BetaPluginTargetOrganization as BetaPluginTargetOrganization,
    type BetaPluginTargetOrganizationMember as BetaPluginTargetOrganizationMember,
    type BetaPluginTargetRBACGroup as BetaPluginTargetRBACGroup,
    type BetaPluginUserActor as BetaPluginUserActor,
    type BetaRegistrationPendingErrorDetails as BetaRegistrationPendingErrorDetails,
    type BetaScanFailedErrorDetails as BetaScanFailedErrorDetails,
    type BetaScanPendingErrorDetails as BetaScanPendingErrorDetails,
    type BetaSkillNameTakenErrorDetails as BetaSkillNameTakenErrorDetails,
    type BetaPluginsPageCursor as BetaPluginsPageCursor,
    type PluginCreateParams as PluginCreateParams,
    type PluginRetrieveParams as PluginRetrieveParams,
    type PluginUpdateParams as PluginUpdateParams,
    type PluginListParams as PluginListParams,
    type PluginDeleteParams as PluginDeleteParams,
  };

  export {
    Versions as Versions,
    type BetaPluginVersion as BetaPluginVersion,
    type BetaPluginVersionsPageCursor as BetaPluginVersionsPageCursor,
    type VersionCreateParams as VersionCreateParams,
    type VersionRetrieveParams as VersionRetrieveParams,
    type VersionListParams as VersionListParams,
    type VersionDownloadParams as VersionDownloadParams,
  };

  export {
    InstallationSettings as InstallationSettings,
    type BetaDeletedPluginInstallationSetting as BetaDeletedPluginInstallationSetting,
    type BetaPluginInstallationSetting as BetaPluginInstallationSetting,
    type BetaPluginInstallationSettingsPageCursor as BetaPluginInstallationSettingsPageCursor,
    type InstallationSettingListParams as InstallationSettingListParams,
    type InstallationSettingRemoveParams as InstallationSettingRemoveParams,
    type InstallationSettingSetParams as InstallationSettingSetParams,
  };

  export {
    Shares as Shares,
    type BetaPluginShare as BetaPluginShare,
    type BetaPluginSharesPageCursor as BetaPluginSharesPageCursor,
    type ShareListParams as ShareListParams,
  };
}

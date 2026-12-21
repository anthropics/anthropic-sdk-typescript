import { APIResource } from '../../../../core/resource';
import * as SlackChannelsAPI from './slack-channels';
import {
  BetaClaudeTagDeletedSlackChannel,
  BetaClaudeTagSlackChannel,
  BetaClaudeTagSlackChannelsPageCursor,
  SlackChannelCreateParams,
  SlackChannelDeleteParams,
  SlackChannelListParams,
  SlackChannelRetrieveParams,
  SlackChannelUpdateParams,
  SlackChannels,
} from './slack-channels';
import * as SlackWorkspacesAPI from './slack-workspaces';
import {
  BetaClaudeTagSlackWorkspace,
  BetaClaudeTagSlackWorkspacesPageCursor,
  SlackWorkspaceListParams,
  SlackWorkspaceRetrieveParams,
  SlackWorkspaceUpdateParams,
  SlackWorkspaces,
} from './slack-workspaces';
import * as BundlesAPI from './bundles/bundles';
import {
  BetaClaudeTagBundle,
  BetaClaudeTagBundlesPageCursor,
  BundleCreateParams,
  BundleListParams,
  BundleRetrieveParams,
  BundleUpdateParams,
  Bundles,
} from './bundles/bundles';
import { BadRequestError, ConflictError, NotFoundError, PermissionDeniedError } from '../../../../core/error';

/**
 * The Bundle has an attachment this API does not support editing, so the Bundle
 * can be changed only in claude.ai.
 */
export class BetaBundleAttachmentNotSupportedError extends BadRequestError {
  declare readonly errorCode: 'bundle_attachment_not_supported';
  declare readonly details: BetaBundleAttachmentNotSupportedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaBundleAttachmentNotSupportedError';
}

/**
 * The organization has reached the limit on Bundles.
 */
export class BetaBundleLimitExceededError extends BadRequestError {
  declare readonly errorCode: 'bundle_limit_exceeded';
  declare readonly details: BetaBundleLimitExceededErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaBundleLimitExceededError';
}

/**
 * This Bundle is managed in claude.ai and can't be changed through the API.
 */
export class BetaBundleOnCallError extends BadRequestError {
  declare readonly errorCode: 'bundle_on_call';
  declare readonly details: BetaBundleOnCallErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaBundleOnCallError';
}

/**
 * The Bundle holds as many Bundle Domains as it can. Only a create returns this.
 */
export class BetaDomainLimitExceededError extends BadRequestError {
  declare readonly errorCode: 'domain_limit_exceeded';
  declare readonly details: BetaDomainLimitExceededErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaDomainLimitExceededError';
}

/**
 * The Bundle Domain is read-only.
 */
export class BetaDomainReadOnlyError extends BadRequestError {
  declare readonly errorCode: 'domain_read_only';
  declare readonly details: BetaDomainReadOnlyErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaDomainReadOnlyError';
}

/**
 * The update adds an entry, and the list would hold more distinct entries than the
 * limit.
 */
export class BetaPluginLimitExceededError extends BadRequestError {
  declare readonly errorCode: 'plugin_limit_exceeded';
  declare readonly details: BetaPluginLimitExceededErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaPluginLimitExceededError';
}

/**
 * The update adds a Plugin that is not available to the organization.
 */
export class BetaPluginNotAvailableError extends BadRequestError {
  declare readonly errorCode: 'plugin_not_available';
  declare readonly details: BetaPluginNotAvailableErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaPluginNotAvailableError';
}

/**
 * The update adds an entry, and the request or the Bundle would hold more than the
 * limit.
 */
export class BetaRepositoryLimitExceededError extends BadRequestError {
  declare readonly errorCode: 'repository_limit_exceeded';
  declare readonly details: BetaRepositoryLimitExceededErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRepositoryLimitExceededError';
}

/**
 * An added entry names nothing available to the organization.
 */
export class BetaRepositoryNotAvailableError extends BadRequestError {
  declare readonly errorCode: 'repository_not_available';
  declare readonly details: BetaRepositoryNotAvailableErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRepositoryNotAvailableError';
}

/**
 * An added entry of `repositories` would raise read-only access that the Bundle
 * grants, and the request leaves `read_only_repositories` out.
 */
export class BetaRepositoryReadOnlyError extends BadRequestError {
  declare readonly errorCode: 'repository_read_only';
  declare readonly details: BetaRepositoryReadOnlyErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRepositoryReadOnlyError';
}

/**
 * An added entry is a former name of a repository that is available to the
 * organization.
 */
export class BetaRepositoryRenamedError extends BadRequestError {
  declare readonly errorCode: 'repository_renamed';
  declare readonly details: BetaRepositoryRenamedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRepositoryRenamedError';
}

/**
 * An added entry of `read_only_repositories` names a repository that the Bundle
 * grants write access to, and the request leaves `repositories` out.
 */
export class BetaRepositoryWritableError extends BadRequestError {
  declare readonly errorCode: 'repository_writable';
  declare readonly details: BetaRepositoryWritableErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRepositoryWritableError';
}

/**
 * The request set the channel up, and `settings` was then refused. The channel
 * stays set up with every setting unset.
 */
export class BetaSlackChannelSetUpSettingsRefusedError extends BadRequestError {
  declare readonly errorCode: 'slack_channel_set_up_settings_refused';
  declare readonly details: BetaSlackChannelSetUpSettingsRefusedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaSlackChannelSetUpSettingsRefusedError';
}

/**
 * The API key lacks the scope the request needs: `read:claude_tag` for a read,
 * `write:claude_tag` for a change.
 */
export class BetaAPIKeyScopeMissingError extends PermissionDeniedError {
  declare readonly errorCode: 'api_key_scope_missing';
  declare readonly details: BetaAPIKeyScopeMissingErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaAPIKeyScopeMissingError';
}

/**
 * Bundle Credentials are not enabled for the organization. An organization owner
 * can delete the credential in claude.ai.
 */
export class BetaClaudeTagCredentialsNotEnabledError extends PermissionDeniedError {
  declare readonly errorCode: 'claude_tag_credentials_not_enabled';
  declare readonly details: BetaClaudeTagCredentialsNotEnabledErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaClaudeTagCredentialsNotEnabledError';
}

/**
 * Changes through the Claude Tag API are not enabled for the organization.
 */
export class BetaClaudeTagWritesNotEnabledError extends PermissionDeniedError {
  declare readonly errorCode: 'claude_tag_writes_not_enabled';
  declare readonly details: BetaClaudeTagWritesNotEnabledErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaClaudeTagWritesNotEnabledError';
}

/**
 * The organization's compliance configuration does not let Claude Tag store
 * anything new.
 */
export class BetaComplianceConfigurationRestrictedError extends PermissionDeniedError {
  declare readonly errorCode: 'compliance_configuration_restricted';
  declare readonly details: BetaComplianceConfigurationRestrictedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaComplianceConfigurationRestrictedError';
}

/**
 * The credential is not a scoped API key that is bound at the organization level.
 */
export class BetaOrganizationLevelScopedAPIKeyRequiredError extends PermissionDeniedError {
  declare readonly errorCode: 'organization_level_scoped_api_key_required';
  declare readonly details: BetaOrganizationLevelScopedAPIKeyRequiredErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaOrganizationLevelScopedAPIKeyRequiredError';
}

/**
 * `settings.environment_id` names no Environment within the organization's reach,
 * and the request had set the channel up by then. The channel stays set up with
 * every setting unset.
 */
export class BetaSlackChannelSetUpEnvironmentNotFoundError extends NotFoundError {
  declare readonly errorCode: 'slack_channel_set_up_environment_not_found';
  declare readonly details: BetaSlackChannelSetUpEnvironmentNotFoundErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaSlackChannelSetUpEnvironmentNotFoundError';
}

/**
 * Another Bundle Domain of the Bundle has the same `match` and `action`.
 */
export class BetaDomainAlreadyExistsError extends ConflictError {
  declare readonly errorCode: 'domain_already_exists';
  declare readonly details: BetaDomainAlreadyExistsErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaDomainAlreadyExistsError';
}

/**
 * The request set the channel up, and something else then changed the channel or
 * removed it. Nothing of `settings` was stored.
 */
export class BetaSlackChannelSetUpSettingsConflictError extends ConflictError {
  declare readonly errorCode: 'slack_channel_set_up_settings_conflict';
  declare readonly details: BetaSlackChannelSetUpSettingsConflictErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaSlackChannelSetUpSettingsConflictError';
}

export class ClaudeTag extends APIResource {
  slackChannels: SlackChannelsAPI.SlackChannels = new SlackChannelsAPI.SlackChannels(this._client);
  slackWorkspaces: SlackWorkspacesAPI.SlackWorkspaces = new SlackWorkspacesAPI.SlackWorkspaces(this._client);
  bundles: BundlesAPI.Bundles = new BundlesAPI.Bundles(this._client);
}

/**
 * The API key lacks the scope the request needs: `read:claude_tag` for a read,
 * `write:claude_tag` for a change.
 */
export interface BetaAPIKeyScopeMissingErrorDetails {
  error_code: 'api_key_scope_missing';
}

/**
 * The Bundle has an attachment this API does not support editing, so the Bundle
 * can be changed only in claude.ai.
 */
export interface BetaBundleAttachmentNotSupportedErrorDetails {
  error_code: 'bundle_attachment_not_supported';
}

/**
 * The organization has reached the limit on Bundles.
 */
export interface BetaBundleLimitExceededErrorDetails {
  error_code: 'bundle_limit_exceeded';
}

/**
 * This Bundle is managed in claude.ai and can't be changed through the API.
 */
export interface BetaBundleOnCallErrorDetails {
  error_code: 'bundle_on_call';
}

/**
 * Bundle Credentials are not enabled for the organization. An organization owner
 * can delete the credential in claude.ai.
 */
export interface BetaClaudeTagCredentialsNotEnabledErrorDetails {
  error_code: 'claude_tag_credentials_not_enabled';
}

/**
 * No settings level sets a value, and the built-in default applies.
 */
export interface BetaClaudeTagDefaultSettingSource {
  type: 'default';
}

/**
 * What Claude does in a channel while a Slack guest is in it, for everyone in the
 * channel. It changes nothing in a channel without Slack guests. More types can be
 * added.
 */
export type BetaClaudeTagGuestPolicy =
  | BetaClaudeTagGuestPolicyAllow
  | BetaClaudeTagGuestPolicyRestrict
  | BetaClaudeTagGuestPolicyChannelOnly;

/**
 * Claude answers in the channel.
 */
export interface BetaClaudeTagGuestPolicyAllow {
  type: 'allow';
}

/**
 * Claude answers with only the Bundles attached to the channel itself.
 */
export interface BetaClaudeTagGuestPolicyChannelOnly {
  type: 'channel_only';
}

/**
 * Claude does not answer in the channel.
 */
export interface BetaClaudeTagGuestPolicyRestrict {
  type: 'restrict';
}

/**
 * How Claude takes part in a Slack channel. A channel alone stores one. More types
 * can be added.
 */
export type BetaClaudeTagReplyMode =
  | BetaClaudeTagReplyModeAutomatic
  | BetaClaudeTagReplyModeMentionOnly
  | BetaClaudeTagReplyModeAlwaysAwake
  | BetaClaudeTagReplyModeThread;

/**
 * Like `automatic`, but Claude never pauses on its own. Available where it is
 * enabled for the channel.
 */
export interface BetaClaudeTagReplyModeAlwaysAwake {
  type: 'always_awake';
}

/**
 * Claude reads along and joins in when it can help, and pauses on its own in quiet
 * or busy channels.
 */
export interface BetaClaudeTagReplyModeAutomatic {
  type: 'automatic';
}

/**
 * Claude replies only when it is @-mentioned.
 */
export interface BetaClaudeTagReplyModeMentionOnly {
  type: 'mention_only';
}

/**
 * Every new top-level message in the channel gets its own reply from Claude, in a
 * thread under it. Available where it is enabled for the channel, and only once
 * Claude has been used in the channel.
 */
export interface BetaClaudeTagReplyModeThread {
  type: 'thread';
}

/**
 * The settings level a value comes from. More types can be added.
 */
export type BetaClaudeTagSettingSource =
  | BetaClaudeTagSlackChannelSettingSource
  | BetaClaudeTagSlackWorkspaceSettingSource
  | BetaClaudeTagSlackParentChannelSettingSource
  | BetaClaudeTagSlackDefaultSettingSource
  | BetaClaudeTagDefaultSettingSource
  | BetaClaudeTagSlackGridChannelSettingSource;

/**
 * For each setting, the settings level its value in `settings` comes from. Without
 * `include_inherited`, a setting the channel or workspace stores has a source that
 * names the channel or workspace itself, and one it does not store has null, or an
 * empty list for `instructions`. With `include_inherited=true` no member is null:
 * a value that no settings level sets has the source `default`.
 */
export interface BetaClaudeTagSettingSources {
  /**
   * The settings level `enabled` comes from.
   */
  enabled: BetaClaudeTagSettingSource | null;

  /**
   * The settings level `environment_id` comes from.
   */
  environment_id: BetaClaudeTagSettingSource | null;

  /**
   * The settings level `guest_policy` comes from.
   */
  guest_policy: BetaClaudeTagSettingSource | null;

  /**
   * Every settings level that contributes text to `instructions`, broadest first, in
   * the order their text is joined. Empty when none does.
   */
  instructions: Array<BetaClaudeTagSettingSource>;

  /**
   * The settings level `model` comes from.
   */
  model: BetaClaudeTagSettingSource | null;

  /**
   * The settings level `reply_mode` comes from: the channel when it stores one. With
   * `include_inherited=true` and no stored mode it is `default`.
   */
  reply_mode: BetaClaudeTagSettingSource | null;
}

/**
 * Claude Tag settings. Without `include_inherited`, a setting that is null is not
 * set on the settings level and is inherited. With it, `enabled` and
 * `guest_policy` are never null, `instructions`, `model` and `environment_id` are
 * null when no settings level sets them, and `reply_mode` is null unless the
 * channel itself stores one.
 */
export interface BetaClaudeTagSettings {
  /**
   * Whether Claude is on. The nearest settings level that sets it decides.
   */
  enabled: boolean | null;

  /**
   * The environment Claude's sessions run in, starting with `env_`, or the
   * identifier of a self-hosted runner pool, starting with `ccpool_`. The nearest
   * settings level that sets it decides.
   */
  environment_id: string | null;

  /**
   * What Claude does in a channel while a Slack guest is in it. The nearest settings
   * level that sets it decides.
   */
  guest_policy: BetaClaudeTagGuestPolicy | null;

  /**
   * Instructions for Claude. Instructions add up: the text of every settings level
   * that sets it is joined, broadest first.
   */
  instructions: string | null;

  /**
   * The model Claude uses: a model identifier or the name of a model line. The
   * nearest settings level that sets it decides. When none does, Claude uses the
   * product's default model.
   */
  model: string | null;

  /**
   * How Claude takes part in the channel. Only a channel stores one, and no settings
   * level passes one on, so it is always null on a workspace. Null on a channel
   * means the channel stores none yet: Claude then follows the reply mode chosen in
   * Slack, if one was, else `automatic`. A stored reply mode can be changed but
   * never cleared.
   */
  reply_mode: BetaClaudeTagReplyMode | null;
}

/**
 * The settings in a request that sets a Slack channel up. A setting left out is
 * not set. A setting sent as null is cleared.
 */
export interface BetaClaudeTagSettingsCreate {
  /**
   * Whether Claude is on. `true` on a channel turns Claude on in it even when its
   * workspace stores `false`. Null clears it.
   */
  enabled?: boolean | null;

  /**
   * The environment Claude's sessions run in: the identifier of an active
   * environment of the organization, starting with `env_`, or of a self-hosted
   * runner pool of the organization that every member may use, starting with
   * `ccpool_`. Null clears it.
   */
  environment_id?: string | null;

  /**
   * What Claude does in a channel while a Slack guest is in it. Null clears it.
   */
  guest_policy?: BetaClaudeTagGuestPolicy | null;

  /**
   * Instructions for Claude, up to 8,192 characters after leading and trailing white
   * space is trimmed. Null or blank text clears them.
   */
  instructions?: string | null;

  /**
   * The model Claude uses: the identifier of a model, or the name of a model line,
   * that the organization is entitled to for Claude Tag. Null clears it.
   */
  model?: string | null;

  /**
   * How Claude takes part in the channel: `automatic`, `mention_only`,
   * `always_awake` or `thread`. Only a channel takes one: an update of a workspace
   * that sends a value is refused, and one that sends null changes nothing. Null
   * never clears it: sent to a channel that stores none it changes nothing, and sent
   * to a channel that stores one it is refused, because a stored reply mode can be
   * changed but never cleared; a caller that wants Claude's default behavior sends
   * `automatic`.
   */
  reply_mode?: BetaClaudeTagReplyMode | null;
}

/**
 * The settings to change. A setting left out is unchanged. A setting sent as null
 * is cleared, so it is inherited.
 */
export interface BetaClaudeTagSettingsUpdate {
  /**
   * Whether Claude is on. `true` on a channel turns Claude on in it even when its
   * workspace stores `false`. Null clears it.
   */
  enabled?: boolean | null;

  /**
   * The environment Claude's sessions run in: the identifier of an active
   * environment of the organization, starting with `env_`, or of a self-hosted
   * runner pool of the organization that every member may use, starting with
   * `ccpool_`. Null clears it.
   */
  environment_id?: string | null;

  /**
   * What Claude does in a channel while a Slack guest is in it. Null clears it.
   */
  guest_policy?: BetaClaudeTagGuestPolicy | null;

  /**
   * Instructions for Claude, up to 8,192 characters after leading and trailing white
   * space is trimmed. Null or blank text clears them.
   */
  instructions?: string | null;

  /**
   * The model Claude uses: the identifier of a model, or the name of a model line,
   * that the organization is entitled to for Claude Tag. Null clears it.
   */
  model?: string | null;

  /**
   * How Claude takes part in the channel: `automatic`, `mention_only`,
   * `always_awake` or `thread`. Only a channel takes one: an update of a workspace
   * that sends a value is refused, and one that sends null changes nothing. Null
   * never clears it: sent to a channel that stores none it changes nothing, and sent
   * to a channel that stores one it is refused, because a stored reply mode can be
   * changed but never cleared; a caller that wants Claude's default behavior sends
   * `automatic`.
   */
  reply_mode?: BetaClaudeTagReplyMode | null;
}

/**
 * The identifiers Slack shows for a channel. They are Slack's own, not identifiers
 * of this API.
 */
export interface BetaClaudeTagSlackChannelIdentifiers {
  /**
   * Slack's identifier for the channel, starting with `C` or `G`, such as
   * `C0456EFGH`.
   */
  channel_id: string;

  /**
   * Slack's identifier for the workspace the channel is in, starting with `T`, such
   * as `T0123ABCD`.
   */
  workspace_id: string;
}

/**
 * The value comes from the addressed Slack channel itself.
 */
export interface BetaClaudeTagSlackChannelSettingSource {
  /**
   * The channel's identifier, starting with `slch_`.
   */
  slack_channel_id: string;

  type: 'slack_channel';
}

/**
 * The value comes from the organization's Slack defaults, which have no
 * identifier.
 */
export interface BetaClaudeTagSlackDefaultSettingSource {
  type: 'slack_default';
}

/**
 * The value comes from the addressed channel as it is set up under another
 * workspace of its Enterprise Grid: a channel shared across the Grid keeps one
 * Slack channel identifier in every workspace that sees it.
 */
export interface BetaClaudeTagSlackGridChannelSettingSource {
  /**
   * Slack's own identifiers for the channel under that other workspace.
   */
  slack: BetaClaudeTagSlackChannelIdentifiers;

  type: 'slack_grid_channel';
}

/**
 * The value comes from the channel that a code channel was started from. A parent
 * channel contributes `instructions` and `environment_id` only.
 */
export interface BetaClaudeTagSlackParentChannelSettingSource {
  /**
   * The parent channel's identifier, starting with `slch_`.
   */
  slack_channel_id: string;

  type: 'slack_parent_channel';
}

/**
 * The identifier Slack shows for a workspace. It is Slack's own, not an identifier
 * of this API.
 */
export interface BetaClaudeTagSlackWorkspaceIdentifiers {
  /**
   * Slack's identifier for the workspace, starting with `T`, such as `T0123ABCD`.
   */
  workspace_id: string;
}

/**
 * The value comes from a Slack workspace of the organization.
 */
export interface BetaClaudeTagSlackWorkspaceSettingSource {
  /**
   * The workspace's identifier, starting with `slws_`.
   */
  slack_workspace_id: string;

  type: 'slack_workspace';
}

/**
 * Changes through the Claude Tag API are not enabled for the organization.
 */
export interface BetaClaudeTagWritesNotEnabledErrorDetails {
  error_code: 'claude_tag_writes_not_enabled';
}

/**
 * The organization's compliance configuration does not let Claude Tag store
 * anything new.
 */
export interface BetaComplianceConfigurationRestrictedErrorDetails {
  error_code: 'compliance_configuration_restricted';
}

/**
 * Another Bundle Domain of the Bundle has the same `match` and `action`.
 */
export interface BetaDomainAlreadyExistsErrorDetails {
  /**
   * That Bundle Domain's identifier, starting with `apr_`.
   */
  domain_id: string;

  error_code: 'domain_already_exists';
}

/**
 * The Bundle holds as many Bundle Domains as it can. Only a create returns this.
 */
export interface BetaDomainLimitExceededErrorDetails {
  error_code: 'domain_limit_exceeded';
}

/**
 * The Bundle Domain is read-only.
 */
export interface BetaDomainReadOnlyErrorDetails {
  error_code: 'domain_read_only';
}

/**
 * The credential is not a scoped API key that is bound at the organization level.
 */
export interface BetaOrganizationLevelScopedAPIKeyRequiredErrorDetails {
  error_code: 'organization_level_scoped_api_key_required';
}

/**
 * The update adds an entry, and the list would hold more distinct entries than the
 * limit.
 */
export interface BetaPluginLimitExceededErrorDetails {
  error_code: 'plugin_limit_exceeded';
}

/**
 * The update adds a Plugin that is not available to the organization.
 */
export interface BetaPluginNotAvailableErrorDetails {
  error_code: 'plugin_not_available';

  /**
   * Each identifier of the request that names no Plugin available to the
   * organization, in the order sent.
   */
  plugin_ids: Array<string>;
}

/**
 * The update adds an entry, and the request or the Bundle would hold more than the
 * limit.
 */
export interface BetaRepositoryLimitExceededErrorDetails {
  error_code: 'repository_limit_exceeded';
}

/**
 * An added entry names nothing available to the organization.
 */
export interface BetaRepositoryNotAvailableErrorDetails {
  error_code: 'repository_not_available';

  /**
   * Each such entry as sent, in the order sent.
   */
  repositories: Array<string>;
}

/**
 * An added entry of `repositories` would raise read-only access that the Bundle
 * grants, and the request leaves `read_only_repositories` out.
 */
export interface BetaRepositoryReadOnlyErrorDetails {
  error_code: 'repository_read_only';

  /**
   * Each such entry as sent, in the order sent.
   */
  repositories: Array<string>;
}

/**
 * An added entry is a former name of a repository that is available to the
 * organization.
 */
export interface BetaRepositoryRenamedErrorDetails {
  /**
   * Each such entry as sent, mapped to the repository's current entry.
   */
  current_names: { [key: string]: string };

  error_code: 'repository_renamed';
}

/**
 * An added entry of `read_only_repositories` names a repository that the Bundle
 * grants write access to, and the request leaves `repositories` out.
 */
export interface BetaRepositoryWritableErrorDetails {
  error_code: 'repository_writable';

  /**
   * Each such entry as sent, in the order sent.
   */
  repositories: Array<string>;
}

/**
 * `settings.environment_id` names no Environment within the organization's reach,
 * and the request had set the channel up by then. The channel stays set up with
 * every setting unset.
 */
export interface BetaSlackChannelSetUpEnvironmentNotFoundErrorDetails {
  error_code: 'slack_channel_set_up_environment_not_found';

  /**
   * The identifier of the channel the request set up, starting with `slch_`.
   */
  slack_channel_id: string;
}

/**
 * The request set the channel up, and something else then changed the channel or
 * removed it. Nothing of `settings` was stored.
 */
export interface BetaSlackChannelSetUpSettingsConflictErrorDetails {
  /**
   * A stable code that names the cause.
   */
  error_code: 'slack_channel_set_up_settings_conflict';

  /**
   * The identifier of the channel the request set up, starting with `slch_`.
   */
  slack_channel_id: string;
}

/**
 * The request set the channel up, and `settings` was then refused. The channel
 * stays set up with every setting unset.
 */
export interface BetaSlackChannelSetUpSettingsRefusedErrorDetails {
  /**
   * A stable code that names the cause.
   */
  error_code: 'slack_channel_set_up_settings_refused';

  /**
   * The identifier of the channel the request set up, starting with `slch_`.
   */
  slack_channel_id: string;
}

ClaudeTag.BetaBundleAttachmentNotSupportedError = BetaBundleAttachmentNotSupportedError;
ClaudeTag.BetaBundleLimitExceededError = BetaBundleLimitExceededError;
ClaudeTag.BetaBundleOnCallError = BetaBundleOnCallError;
ClaudeTag.BetaDomainLimitExceededError = BetaDomainLimitExceededError;
ClaudeTag.BetaDomainReadOnlyError = BetaDomainReadOnlyError;
ClaudeTag.BetaPluginLimitExceededError = BetaPluginLimitExceededError;
ClaudeTag.BetaPluginNotAvailableError = BetaPluginNotAvailableError;
ClaudeTag.BetaRepositoryLimitExceededError = BetaRepositoryLimitExceededError;
ClaudeTag.BetaRepositoryNotAvailableError = BetaRepositoryNotAvailableError;
ClaudeTag.BetaRepositoryReadOnlyError = BetaRepositoryReadOnlyError;
ClaudeTag.BetaRepositoryRenamedError = BetaRepositoryRenamedError;
ClaudeTag.BetaRepositoryWritableError = BetaRepositoryWritableError;
ClaudeTag.BetaSlackChannelSetUpSettingsRefusedError = BetaSlackChannelSetUpSettingsRefusedError;
ClaudeTag.BetaAPIKeyScopeMissingError = BetaAPIKeyScopeMissingError;
ClaudeTag.BetaClaudeTagCredentialsNotEnabledError = BetaClaudeTagCredentialsNotEnabledError;
ClaudeTag.BetaClaudeTagWritesNotEnabledError = BetaClaudeTagWritesNotEnabledError;
ClaudeTag.BetaComplianceConfigurationRestrictedError = BetaComplianceConfigurationRestrictedError;
ClaudeTag.BetaOrganizationLevelScopedAPIKeyRequiredError = BetaOrganizationLevelScopedAPIKeyRequiredError;
ClaudeTag.BetaSlackChannelSetUpEnvironmentNotFoundError = BetaSlackChannelSetUpEnvironmentNotFoundError;
ClaudeTag.BetaDomainAlreadyExistsError = BetaDomainAlreadyExistsError;
ClaudeTag.BetaSlackChannelSetUpSettingsConflictError = BetaSlackChannelSetUpSettingsConflictError;
ClaudeTag.SlackChannels = SlackChannels;
ClaudeTag.SlackWorkspaces = SlackWorkspaces;
ClaudeTag.Bundles = Bundles;

export declare namespace ClaudeTag {
  export {
    BetaBundleAttachmentNotSupportedError as BetaBundleAttachmentNotSupportedError,
    BetaBundleLimitExceededError as BetaBundleLimitExceededError,
    BetaBundleOnCallError as BetaBundleOnCallError,
    BetaDomainLimitExceededError as BetaDomainLimitExceededError,
    BetaDomainReadOnlyError as BetaDomainReadOnlyError,
    BetaPluginLimitExceededError as BetaPluginLimitExceededError,
    BetaPluginNotAvailableError as BetaPluginNotAvailableError,
    BetaRepositoryLimitExceededError as BetaRepositoryLimitExceededError,
    BetaRepositoryNotAvailableError as BetaRepositoryNotAvailableError,
    BetaRepositoryReadOnlyError as BetaRepositoryReadOnlyError,
    BetaRepositoryRenamedError as BetaRepositoryRenamedError,
    BetaRepositoryWritableError as BetaRepositoryWritableError,
    BetaSlackChannelSetUpSettingsRefusedError as BetaSlackChannelSetUpSettingsRefusedError,
    BetaAPIKeyScopeMissingError as BetaAPIKeyScopeMissingError,
    BetaClaudeTagCredentialsNotEnabledError as BetaClaudeTagCredentialsNotEnabledError,
    BetaClaudeTagWritesNotEnabledError as BetaClaudeTagWritesNotEnabledError,
    BetaComplianceConfigurationRestrictedError as BetaComplianceConfigurationRestrictedError,
    BetaOrganizationLevelScopedAPIKeyRequiredError as BetaOrganizationLevelScopedAPIKeyRequiredError,
    BetaSlackChannelSetUpEnvironmentNotFoundError as BetaSlackChannelSetUpEnvironmentNotFoundError,
    BetaDomainAlreadyExistsError as BetaDomainAlreadyExistsError,
    BetaSlackChannelSetUpSettingsConflictError as BetaSlackChannelSetUpSettingsConflictError,
    type BetaAPIKeyScopeMissingErrorDetails as BetaAPIKeyScopeMissingErrorDetails,
    type BetaBundleAttachmentNotSupportedErrorDetails as BetaBundleAttachmentNotSupportedErrorDetails,
    type BetaBundleLimitExceededErrorDetails as BetaBundleLimitExceededErrorDetails,
    type BetaBundleOnCallErrorDetails as BetaBundleOnCallErrorDetails,
    type BetaClaudeTagCredentialsNotEnabledErrorDetails as BetaClaudeTagCredentialsNotEnabledErrorDetails,
    type BetaClaudeTagDefaultSettingSource as BetaClaudeTagDefaultSettingSource,
    type BetaClaudeTagGuestPolicy as BetaClaudeTagGuestPolicy,
    type BetaClaudeTagGuestPolicyAllow as BetaClaudeTagGuestPolicyAllow,
    type BetaClaudeTagGuestPolicyChannelOnly as BetaClaudeTagGuestPolicyChannelOnly,
    type BetaClaudeTagGuestPolicyRestrict as BetaClaudeTagGuestPolicyRestrict,
    type BetaClaudeTagReplyMode as BetaClaudeTagReplyMode,
    type BetaClaudeTagReplyModeAlwaysAwake as BetaClaudeTagReplyModeAlwaysAwake,
    type BetaClaudeTagReplyModeAutomatic as BetaClaudeTagReplyModeAutomatic,
    type BetaClaudeTagReplyModeMentionOnly as BetaClaudeTagReplyModeMentionOnly,
    type BetaClaudeTagReplyModeThread as BetaClaudeTagReplyModeThread,
    type BetaClaudeTagSettingSource as BetaClaudeTagSettingSource,
    type BetaClaudeTagSettingSources as BetaClaudeTagSettingSources,
    type BetaClaudeTagSettings as BetaClaudeTagSettings,
    type BetaClaudeTagSettingsCreate as BetaClaudeTagSettingsCreate,
    type BetaClaudeTagSettingsUpdate as BetaClaudeTagSettingsUpdate,
    type BetaClaudeTagSlackChannelIdentifiers as BetaClaudeTagSlackChannelIdentifiers,
    type BetaClaudeTagSlackChannelSettingSource as BetaClaudeTagSlackChannelSettingSource,
    type BetaClaudeTagSlackDefaultSettingSource as BetaClaudeTagSlackDefaultSettingSource,
    type BetaClaudeTagSlackGridChannelSettingSource as BetaClaudeTagSlackGridChannelSettingSource,
    type BetaClaudeTagSlackParentChannelSettingSource as BetaClaudeTagSlackParentChannelSettingSource,
    type BetaClaudeTagSlackWorkspaceIdentifiers as BetaClaudeTagSlackWorkspaceIdentifiers,
    type BetaClaudeTagSlackWorkspaceSettingSource as BetaClaudeTagSlackWorkspaceSettingSource,
    type BetaClaudeTagWritesNotEnabledErrorDetails as BetaClaudeTagWritesNotEnabledErrorDetails,
    type BetaComplianceConfigurationRestrictedErrorDetails as BetaComplianceConfigurationRestrictedErrorDetails,
    type BetaDomainAlreadyExistsErrorDetails as BetaDomainAlreadyExistsErrorDetails,
    type BetaDomainLimitExceededErrorDetails as BetaDomainLimitExceededErrorDetails,
    type BetaDomainReadOnlyErrorDetails as BetaDomainReadOnlyErrorDetails,
    type BetaOrganizationLevelScopedAPIKeyRequiredErrorDetails as BetaOrganizationLevelScopedAPIKeyRequiredErrorDetails,
    type BetaPluginLimitExceededErrorDetails as BetaPluginLimitExceededErrorDetails,
    type BetaPluginNotAvailableErrorDetails as BetaPluginNotAvailableErrorDetails,
    type BetaRepositoryLimitExceededErrorDetails as BetaRepositoryLimitExceededErrorDetails,
    type BetaRepositoryNotAvailableErrorDetails as BetaRepositoryNotAvailableErrorDetails,
    type BetaRepositoryReadOnlyErrorDetails as BetaRepositoryReadOnlyErrorDetails,
    type BetaRepositoryRenamedErrorDetails as BetaRepositoryRenamedErrorDetails,
    type BetaRepositoryWritableErrorDetails as BetaRepositoryWritableErrorDetails,
    type BetaSlackChannelSetUpEnvironmentNotFoundErrorDetails as BetaSlackChannelSetUpEnvironmentNotFoundErrorDetails,
    type BetaSlackChannelSetUpSettingsConflictErrorDetails as BetaSlackChannelSetUpSettingsConflictErrorDetails,
    type BetaSlackChannelSetUpSettingsRefusedErrorDetails as BetaSlackChannelSetUpSettingsRefusedErrorDetails,
  };

  export {
    SlackChannels as SlackChannels,
    type BetaClaudeTagDeletedSlackChannel as BetaClaudeTagDeletedSlackChannel,
    type BetaClaudeTagSlackChannel as BetaClaudeTagSlackChannel,
    type BetaClaudeTagSlackChannelsPageCursor as BetaClaudeTagSlackChannelsPageCursor,
    type SlackChannelCreateParams as SlackChannelCreateParams,
    type SlackChannelRetrieveParams as SlackChannelRetrieveParams,
    type SlackChannelUpdateParams as SlackChannelUpdateParams,
    type SlackChannelListParams as SlackChannelListParams,
    type SlackChannelDeleteParams as SlackChannelDeleteParams,
  };

  export {
    SlackWorkspaces as SlackWorkspaces,
    type BetaClaudeTagSlackWorkspace as BetaClaudeTagSlackWorkspace,
    type BetaClaudeTagSlackWorkspacesPageCursor as BetaClaudeTagSlackWorkspacesPageCursor,
    type SlackWorkspaceRetrieveParams as SlackWorkspaceRetrieveParams,
    type SlackWorkspaceUpdateParams as SlackWorkspaceUpdateParams,
    type SlackWorkspaceListParams as SlackWorkspaceListParams,
  };

  export {
    Bundles as Bundles,
    type BetaClaudeTagBundle as BetaClaudeTagBundle,
    type BetaClaudeTagBundlesPageCursor as BetaClaudeTagBundlesPageCursor,
    type BundleCreateParams as BundleCreateParams,
    type BundleRetrieveParams as BundleRetrieveParams,
    type BundleUpdateParams as BundleUpdateParams,
    type BundleListParams as BundleListParams,
  };
}

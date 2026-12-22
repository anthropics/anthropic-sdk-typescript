import { APIResource } from '../../../core/resource';
import * as APIKeysAPI from './api-keys';
import {
  APIKeyListParams,
  APIKeyUpdateParams,
  APIKeys,
  BetaAPIKey,
  BetaAPIKeyCreatedBy,
  BetaAPIKeyOrganizationScope,
  BetaAPIKeyServiceAccountActor,
  BetaAPIKeyType,
  BetaAPIKeyUserActor,
  BetaAPIKeyWorkspaceScope,
  BetaAPIKeysPage,
} from './api-keys';
import * as ComplianceSettingsAPI from './compliance-settings';
import {
  BetaAccessTransparency,
  BetaComplianceSettings,
  BetaComplianceSettingsState,
  BetaComplianceSettingsStateDisabled,
  BetaComplianceSettingsStateDisabledParam,
  BetaComplianceSettingsStateEnabled,
  BetaComplianceSettingsStateEnabledParam,
  BetaComplianceSettingsStateParam,
  ComplianceSettingRetrieveParams,
  ComplianceSettingUpdateParams,
  ComplianceSettings,
} from './compliance-settings';
import * as ConnectorRequestBlocksAPI from './connector-request-blocks';
import {
  BetaBlockNotRecordedError,
  BetaBlockNotRecordedErrorDetails,
  BetaBlockNotRemovedError,
  BetaBlockNotRemovedErrorDetails,
  BetaConnectorRequestBlock,
  BetaConnectorRequestBlocksPageCursor,
  BetaDeletedConnectorRequestBlock,
  ConnectorRequestBlockDeleteParams,
  ConnectorRequestBlockListParams,
  ConnectorRequestBlockRetrieveParams,
  ConnectorRequestBlockSetParams,
  ConnectorRequestBlocks,
} from './connector-request-blocks';
import * as ExternalKeysAPI from './external-keys';
import {
  BetaAWSExternalKeyConfig,
  BetaAzureExternalKeyConfig,
  BetaAzureExternalKeyConfigParam,
  BetaExternalKey,
  BetaExternalKeyAttachedAttachment,
  BetaExternalKeyUnattachedAttachment,
  BetaExternalKeysPageCursor,
  BetaGCPExternalKeyConfig,
  ExternalKeyCreateParams,
  ExternalKeyDeleteResponse,
  ExternalKeyListParams,
  ExternalKeyUpdateParams,
  ExternalKeyValidateResponse,
  ExternalKeys,
} from './external-keys';
import * as ExternalStorageAPI from './external-storage';
import {
  BetaAWSExternalStorageConfig,
  BetaAWSExternalStorageConfigParam,
  BetaActiveExternalStorageStatus,
  BetaAvailableExternalStorageStatus,
  BetaDeletedExternalStorage,
  BetaDrainingExternalStorageStatus,
  BetaExternalStorage,
  BetaExternalStorageFailedCheck,
  BetaExternalStorageInUseError,
  BetaExternalStorageInUseErrorDetails,
  BetaExternalStorageInWorkspacePolicyError,
  BetaExternalStorageInWorkspacePolicyErrorDetails,
  BetaExternalStorageNotAvailableError,
  BetaExternalStorageNotAvailableErrorDetails,
  BetaExternalStoragesPageCursor,
  BetaGCPExternalStorageConfig,
  BetaGCPExternalStorageConfigParam,
  BetaGrantRequiredError,
  BetaGrantRequiredErrorDetails,
  BetaInvalidStorageARNError,
  BetaInvalidStorageARNErrorDetails,
  BetaPendingConfigurationExternalStorageStatus,
  BetaProviderNotAllowedError,
  BetaProviderNotAllowedErrorDetails,
  BetaStorageAlreadyRegisteredError,
  BetaStorageAlreadyRegisteredErrorDetails,
  BetaStorageAttachLimitReachedError,
  BetaStorageAttachLimitReachedErrorDetails,
  BetaStorageCapacityReachedError,
  BetaStorageCapacityReachedErrorDetails,
  BetaStorageChangedConcurrentlyError,
  BetaStorageChangedConcurrentlyErrorDetails,
  BetaStorageNotAttachableError,
  BetaStorageNotAttachableErrorDetails,
  BetaStorageProfileStillRequiredError,
  BetaStorageProfileStillRequiredErrorDetails,
  BetaStorageVerificationFailedError,
  BetaStorageVerificationFailedErrorDetails,
  BetaUnsupportedRegionError,
  BetaUnsupportedRegionErrorDetails,
  ExternalStorage,
  ExternalStorageActivateParams,
  ExternalStorageCreateParams,
  ExternalStorageDeleteParams,
  ExternalStorageListParams,
  ExternalStorageRetrieveParams,
  ExternalStorageUpdateParams,
} from './external-storage';
import * as InvitesAPI from './invites';
import {
  BetaOrganizationInvite,
  BetaOrganizationInvitesPage,
  InviteCreateParams,
  InviteDeleteResponse,
  InviteListParams,
  Invites,
} from './invites';
import * as IPAllowlistAPI from './ip-allowlist';
import {
  BetaIPAllowlist,
  BetaIPAllowlistAdminAccess,
  BetaIPAllowlistAdminAccessAnyAddress,
  BetaIPAllowlistAdminAccessListedAddressesOnly,
  BetaIPAllowlistBusyError,
  BetaIPAllowlistBusyErrorDetails,
  BetaIPAllowlistCannotRemoveLastRangeError,
  BetaIPAllowlistCannotRemoveLastRangeErrorDetails,
  BetaIPAllowlistChangesDisabledError,
  BetaIPAllowlistChangesDisabledErrorDetails,
  BetaIPAllowlistDuplicateRangeError,
  BetaIPAllowlistDuplicateRangeErrorDetails,
  BetaIPAllowlistEnforcement,
  BetaIPAllowlistEnforcementDisabled,
  BetaIPAllowlistEnforcementEnabled,
  BetaIPAllowlistRangeTooBroadError,
  BetaIPAllowlistRangeTooBroadErrorDetails,
  BetaIPAllowlistTooManyChangesError,
  BetaIPAllowlistTooManyChangesErrorDetails,
  BetaIPAllowlistTooManyRangesError,
  BetaIPAllowlistTooManyRangesErrorDetails,
  BetaIPAllowlistVersionMismatchError,
  BetaIPAllowlistVersionMismatchErrorDetails,
  BetaIPAllowlistWouldLockOutError,
  BetaIPAllowlistWouldLockOutErrorDetails,
  IPAllowlist,
  IPAllowlistRetrieveParams,
  IPAllowlistUpdateParams,
} from './ip-allowlist';
import * as PluginMarketplacesAPI from './plugin-marketplaces';
import {
  BetaPluginMarketplace,
  BetaPluginMarketplaceSource,
  BetaPluginMarketplaceValidationPluginError,
  BetaPluginMarketplaceValidationPluginErrorObject,
  BetaPluginMarketplaceValidationPluginWarning,
  BetaPluginMarketplaceValidationPluginWarnings,
  BetaPluginMarketplaceValidationReport,
  BetaPluginMarketplacesPageCursor,
  PluginMarketplaceListParams,
  PluginMarketplaceRetrieveParams,
  PluginMarketplaceUpdateParams,
  PluginMarketplaceValidateArchiveParams,
  PluginMarketplaceValidateRepositoryParams,
  PluginMarketplaces,
} from './plugin-marketplaces';
import * as RateLimitsAPI from './rate-limits';
import {
  BetaOrganizationRateLimit,
  BetaOrganizationRateLimitBatchGroup,
  BetaOrganizationRateLimitFilesGroup,
  BetaOrganizationRateLimitModelGroup,
  BetaOrganizationRateLimitSkillsGroup,
  BetaOrganizationRateLimitTokenCountGroup,
  BetaOrganizationRateLimitValue,
  BetaOrganizationRateLimitWebSearchGroup,
  BetaOrganizationRateLimitsPageCursor,
  RateLimitListParams,
  RateLimits,
} from './rate-limits';
import * as UsersAPI from './users';
import {
  BetaCannotSignOutManagedMemberError,
  BetaCannotSignOutManagedMemberErrorDetails,
  BetaCannotSignOutMembershipAdminError,
  BetaCannotSignOutMembershipAdminErrorDetails,
  BetaCannotSignOutOwnerError,
  BetaCannotSignOutOwnerErrorDetails,
  BetaCannotSignOutPrimaryOwnerError,
  BetaCannotSignOutPrimaryOwnerErrorDetails,
  BetaCannotSignOutPrivilegedMemberError,
  BetaCannotSignOutPrivilegedMemberErrorDetails,
  BetaCannotSignOutSelfError,
  BetaCannotSignOutSelfErrorDetails,
  BetaOrganizationUser,
  BetaOrganizationUsersPage,
  UserListParams,
  UserRemoveResponse,
  UserSignOutParams,
  UserUpdateParams,
  Users,
} from './users';
import * as WebhooksAPI from './webhooks';
import {
  BetaDeletedOrganizationWebhookEndpoint,
  BetaNewOrganizationWebhookEndpoint,
  BetaOrganizationWebhookEndpoint,
  BetaOrganizationWebhookEndpointSigningSecret,
  BetaOrganizationWebhookEndpointState,
  BetaOrganizationWebhookEndpointsPage,
  WebhookCreateParams,
  WebhookDeleteParams,
  WebhookListParams,
  WebhookRegenerateSigningSecretParams,
  WebhookRetrieveParams,
  WebhookUpdateParams,
  Webhooks,
} from './webhooks';
import * as AcademyAPI from './academy/academy';
import { Academy } from './academy/academy';
import * as AnalyticsAPI from './analytics/analytics';
import {
  Analytics,
  BetaAnalyticsAPIActor,
  BetaAnalyticsActor,
  BetaAnalyticsActorType,
  BetaAnalyticsArtifactActivity,
  BetaAnalyticsArtifactGroupBy,
  BetaAnalyticsChatCoworkUnifiedChatMetrics,
  BetaAnalyticsChatCoworkUnifiedMetrics,
  BetaAnalyticsChatCoworkUnifiedSessionsMetrics,
  BetaAnalyticsChatMetrics,
  BetaAnalyticsClaudeCodeMetrics,
  BetaAnalyticsClaudeTagCategory,
  BetaAnalyticsClaudeTagMetrics,
  BetaAnalyticsConnectorActivity,
  BetaAnalyticsConnectorChatCoworkUnifiedChatMetrics,
  BetaAnalyticsConnectorChatCoworkUnifiedMetrics,
  BetaAnalyticsConnectorChatCoworkUnifiedSessionsMetrics,
  BetaAnalyticsConnectorChatMetrics,
  BetaAnalyticsConnectorClaudeCodeMetrics,
  BetaAnalyticsConnectorCoworkMetrics,
  BetaAnalyticsConnectorGroupBy,
  BetaAnalyticsConnectorOfficeMetrics,
  BetaAnalyticsConnectorOfficeProductMetrics,
  BetaAnalyticsContextWindow,
  BetaAnalyticsCoreCodeMetrics,
  BetaAnalyticsCostBucketedResult,
  BetaAnalyticsCostReportTimeBucket,
  BetaAnalyticsCostType,
  BetaAnalyticsCostUsersItem,
  BetaAnalyticsCoworkMetrics,
  BetaAnalyticsDesignMetrics,
  BetaAnalyticsFederatedActor,
  BetaAnalyticsFederatedActorAWSProvider,
  BetaAnalyticsFederatedActorAzureProvider,
  BetaAnalyticsFederatedActorGCPProvider,
  BetaAnalyticsFederatedActorOIDCProvider,
  BetaAnalyticsFederatedActorProvider,
  BetaAnalyticsGroupedCostType,
  BetaAnalyticsInferenceGeoFilter,
  BetaAnalyticsLinesOfCode,
  BetaAnalyticsOfficeMetrics,
  BetaAnalyticsOfficeProductMetrics,
  BetaAnalyticsOrder,
  BetaAnalyticsPluginActivity,
  BetaAnalyticsPluginChatCoworkUnifiedMetrics,
  BetaAnalyticsPluginClaudeCodeMetrics,
  BetaAnalyticsPluginCoworkMetrics,
  BetaAnalyticsPluginGroupBy,
  BetaAnalyticsProductFilter,
  BetaAnalyticsProjectActivity,
  BetaAnalyticsProjectCreatorActor,
  BetaAnalyticsProjectGroupBy,
  BetaAnalyticsReportUserActor,
  BetaAnalyticsScienceMetrics,
  BetaAnalyticsServerToolUse,
  BetaAnalyticsServiceAccountActor,
  BetaAnalyticsServiceTier,
  BetaAnalyticsSessionProjectActivity,
  BetaAnalyticsSessionProjectGroupBy,
  BetaAnalyticsSessionProjectStatus,
  BetaAnalyticsSingleDayActivitySummary,
  BetaAnalyticsSkillActivity,
  BetaAnalyticsSkillChatCoworkUnifiedChatMetrics,
  BetaAnalyticsSkillChatCoworkUnifiedMetrics,
  BetaAnalyticsSkillChatCoworkUnifiedSessionsMetrics,
  BetaAnalyticsSkillChatMetrics,
  BetaAnalyticsSkillClaudeCodeMetrics,
  BetaAnalyticsSkillCoworkMetrics,
  BetaAnalyticsSkillGroupBy,
  BetaAnalyticsSkillOfficeMetrics,
  BetaAnalyticsSkillOfficeProductMetrics,
  BetaAnalyticsSpeed,
  BetaAnalyticsTimeBucketWidth,
  BetaAnalyticsTokenType,
  BetaAnalyticsToolActionCounts,
  BetaAnalyticsToolActions,
  BetaAnalyticsUsageBucketedResult,
  BetaAnalyticsUsageCostInferenceGeo,
  BetaAnalyticsUsageCostProductFilter,
  BetaAnalyticsUsageCostSortOrder,
  BetaAnalyticsUsageReportTimeBucket,
  BetaAnalyticsUsageUsersItem,
  BetaAnalyticsUser,
  BetaAnalyticsUserActivity,
  BetaAnalyticsUserActor,
  BetaAnalyticsUserGroupBy,
} from './analytics/analytics';
import * as AppsAPI from './apps/apps';
import { Apps } from './apps/apps';
import * as ClaudeCodeAPI from './claude-code/claude-code';
import { ClaudeCode } from './claude-code/claude-code';
import * as ClaudeTagAPI from './claude-tag/claude-tag';
import {
  BetaAPIKeyScopeMissingError,
  BetaAPIKeyScopeMissingErrorDetails,
  BetaBundleAttachmentNotSupportedError,
  BetaBundleAttachmentNotSupportedErrorDetails,
  BetaBundleLimitExceededError,
  BetaBundleLimitExceededErrorDetails,
  BetaBundleOnCallError,
  BetaBundleOnCallErrorDetails,
  BetaClaudeTagCredentialsNotEnabledError,
  BetaClaudeTagCredentialsNotEnabledErrorDetails,
  BetaClaudeTagDefaultSettingSource,
  BetaClaudeTagGuestPolicy,
  BetaClaudeTagGuestPolicyAllow,
  BetaClaudeTagGuestPolicyChannelOnly,
  BetaClaudeTagGuestPolicyRestrict,
  BetaClaudeTagReplyMode,
  BetaClaudeTagReplyModeAlwaysAwake,
  BetaClaudeTagReplyModeAutomatic,
  BetaClaudeTagReplyModeMentionOnly,
  BetaClaudeTagReplyModeThread,
  BetaClaudeTagSettingSource,
  BetaClaudeTagSettingSources,
  BetaClaudeTagSettings,
  BetaClaudeTagSettingsCreate,
  BetaClaudeTagSettingsUpdate,
  BetaClaudeTagSlackChannelIdentifiers,
  BetaClaudeTagSlackChannelSettingSource,
  BetaClaudeTagSlackDefaultSettingSource,
  BetaClaudeTagSlackGridChannelSettingSource,
  BetaClaudeTagSlackParentChannelSettingSource,
  BetaClaudeTagSlackWorkspaceIdentifiers,
  BetaClaudeTagSlackWorkspaceSettingSource,
  BetaClaudeTagWritesNotEnabledError,
  BetaClaudeTagWritesNotEnabledErrorDetails,
  BetaComplianceConfigurationRestrictedError,
  BetaComplianceConfigurationRestrictedErrorDetails,
  BetaDomainAlreadyExistsError,
  BetaDomainAlreadyExistsErrorDetails,
  BetaDomainLimitExceededError,
  BetaDomainLimitExceededErrorDetails,
  BetaDomainReadOnlyError,
  BetaDomainReadOnlyErrorDetails,
  BetaOrganizationLevelScopedAPIKeyRequiredError,
  BetaOrganizationLevelScopedAPIKeyRequiredErrorDetails,
  BetaPluginLimitExceededError,
  BetaPluginLimitExceededErrorDetails,
  BetaPluginNotAvailableError,
  BetaPluginNotAvailableErrorDetails,
  BetaRepositoryLimitExceededError,
  BetaRepositoryLimitExceededErrorDetails,
  BetaRepositoryNotAvailableError,
  BetaRepositoryNotAvailableErrorDetails,
  BetaRepositoryReadOnlyError,
  BetaRepositoryReadOnlyErrorDetails,
  BetaRepositoryRenamedError,
  BetaRepositoryRenamedErrorDetails,
  BetaRepositoryWritableError,
  BetaRepositoryWritableErrorDetails,
  BetaSlackChannelSetUpEnvironmentNotFoundError,
  BetaSlackChannelSetUpEnvironmentNotFoundErrorDetails,
  BetaSlackChannelSetUpSettingsConflictError,
  BetaSlackChannelSetUpSettingsConflictErrorDetails,
  BetaSlackChannelSetUpSettingsRefusedError,
  BetaSlackChannelSetUpSettingsRefusedErrorDetails,
  ClaudeTag,
} from './claude-tag/claude-tag';
import * as ConnectorRequestsAPI from './connector-requests/connector-requests';
import {
  BetaConnectorRequest,
  BetaConnectorRequestApprovedError,
  BetaConnectorRequestApprovedErrorDetails,
  BetaConnectorRequestDeniedError,
  BetaConnectorRequestDeniedErrorDetails,
  BetaConnectorRequestResolvedBy,
  BetaConnectorRequestStatus,
  BetaConnectorRequestsPageCursor,
  BetaTooManyConnectorRequestsError,
  BetaTooManyConnectorRequestsErrorDetails,
  ConnectorRequestApproveParams,
  ConnectorRequestDenyParams,
  ConnectorRequestListParams,
  ConnectorRequestRetrieveParams,
  ConnectorRequests,
} from './connector-requests/connector-requests';
import * as ConnectorsAPI from './connectors/connectors';
import {
  BetaConnector,
  BetaConnectorAPIActor,
  BetaConnectorPreviouslyRemovedError,
  BetaConnectorPreviouslyRemovedErrorDetails,
  BetaConnectorRequiresSetupError,
  BetaConnectorRequiresSetupErrorDetails,
  BetaConnectorSystemActor,
  BetaConnectorToolPolicy,
  BetaConnectorUnavailableError,
  BetaConnectorUnavailableErrorDetails,
  BetaConnectorUserActor,
  BetaConnectorsPageCursor,
  BetaDirectoryConnector,
  BetaTooManyConnectorsError,
  BetaTooManyConnectorsErrorDetails,
  ConnectorListParams,
  ConnectorRetrieveParams,
  Connectors,
} from './connectors/connectors';
import * as FederationAPI from './federation/federation';
import { Federation } from './federation/federation';
import * as PluginsAPI from './plugins/plugins';
import {
  BetaDeletedPlugin,
  BetaPlugin,
  BetaPluginAPIActor,
  BetaPluginActor,
  BetaPluginComponent,
  BetaPluginContentScan,
  BetaPluginInstallationPreference,
  BetaPluginInstallationTarget,
  BetaPluginOwner,
  BetaPluginOwnerOrganization,
  BetaPluginOwnerType,
  BetaPluginOwnerUser,
  BetaPluginReach,
  BetaPluginShareTarget,
  BetaPluginTargetOrganization,
  BetaPluginTargetOrganizationMember,
  BetaPluginTargetRBACGroup,
  BetaPluginUserActor,
  BetaPluginsPageCursor,
  PluginCreateParams,
  PluginDeleteParams,
  PluginListParams,
  PluginRetrieveParams,
  PluginUpdateParams,
  Plugins,
} from './plugins/plugins';
import * as ProvidersAPI from './providers/providers';
import { Providers } from './providers/providers';
import * as RBACGroupsAPI from './rbac-groups/rbac-groups';
import {
  BetaDeletedRBACGroup,
  BetaRBACGroup,
  BetaRBACGroupNotFoundError,
  BetaRBACGroupNotFoundErrorDetails,
  BetaRBACGroupsPageCursor,
  RBACGroupCreateParams,
  RBACGroupListParams,
  RBACGroupUpdateParams,
  RBACGroups,
} from './rbac-groups/rbac-groups';
import * as RBACRolesAPI from './rbac-roles/rbac-roles';
import {
  BetaRBACRole,
  BetaRBACRoleSource,
  BetaRBACRoleSourceBuiltIn,
  BetaRBACRoleSourceCustom,
  BetaRBACRolesPageCursor,
  RBACRoleListParams,
  RBACRoles,
} from './rbac-roles/rbac-roles';
import * as ServiceAccountsAPI from './service-accounts/service-accounts';
import {
  BetaServiceAccount,
  BetaServiceAccountWorkspaceMember,
  BetaServiceAccountsPageCursor,
  ServiceAccountArchiveParams,
  ServiceAccountCreateParams,
  ServiceAccountListParams,
  ServiceAccountRetrieveParams,
  ServiceAccountUpdateParams,
  ServiceAccounts,
} from './service-accounts/service-accounts';
import * as SpendLimitsAPI from './spend-limits/spend-limits';
import {
  BetaSpendLimit,
  BetaSpendLimitAutoRaise,
  BetaSpendLimitAutoRaiseRevertsTo,
  BetaSpendLimitAutoRaiseRevertsToAmount,
  BetaSpendLimitAutoRaiseRevertsToInherited,
  BetaSpendLimitOrganizationScope,
  BetaSpendLimitOrganizationServiceScope,
  BetaSpendLimitPeriod,
  BetaSpendLimitRBACGroupScope,
  BetaSpendLimitScopedAPIKeyActor,
  BetaSpendLimitSeatTierScope,
  BetaSpendLimitUsageTierScope,
  BetaSpendLimitUserActor,
  BetaSpendLimitUserScope,
  BetaSpendLimitWorkspaceScope,
  BetaSpendLimitsAdminAPIWritesNotEnabledError,
  BetaSpendLimitsAdminAPIWritesNotEnabledErrorDetails,
  BetaSpendLimitsPageCursor,
  BetaSpendSummary,
  SpendLimitDeleteResponse,
  SpendLimitListParams,
  SpendLimitSetParams,
  SpendLimits,
} from './spend-limits/spend-limits';
import * as TelemetryDestinationsAPI from './telemetry-destinations/telemetry-destinations';
import {
  BetaDeletedTelemetryDestination,
  BetaTelemetryDestination,
  BetaTelemetryDestinationContentMode,
  BetaTelemetryDestinationDeliveryHealth,
  BetaTelemetryDestinationDisabledReason,
  BetaTelemetryDestinationDisabledReasonCaller,
  BetaTelemetryDestinationDisabledReasonInvalidAddress,
  BetaTelemetryDestinationDisabledReasonRedirect,
  BetaTelemetryDestinationDisabledReasonSustainedFailure,
  BetaTelemetryDestinationSignalDeliveryHealth,
  BetaTelemetryDestinationState,
  BetaTelemetryDestinationStateDisabled,
  BetaTelemetryDestinationStateDisabledParams,
  BetaTelemetryDestinationStateEnabled,
  BetaTelemetryDestinationStateEnabledParams,
  BetaTelemetryDestinationStateParams,
  BetaTelemetryDestinationTestFailure,
  BetaTelemetryDestinationTestResponse,
  BetaTelemetryDestinationTestResult,
  BetaTelemetryDestinationTestSuccess,
  BetaTelemetryDestinationTraces,
  BetaTelemetryDestinationTracesParams,
  BetaTelemetryDestinationWorkspaces,
  BetaTelemetryDestinationWorkspacesAll,
  BetaTelemetryDestinationWorkspacesAllParams,
  BetaTelemetryDestinationWorkspacesExclude,
  BetaTelemetryDestinationWorkspacesExcludeParams,
  BetaTelemetryDestinationWorkspacesInclude,
  BetaTelemetryDestinationWorkspacesIncludeParams,
  BetaTelemetryDestinationWorkspacesParams,
  BetaTelemetryDestinationsPageCursor,
  TelemetryDestinationCreateParams,
  TelemetryDestinationDeleteParams,
  TelemetryDestinationListParams,
  TelemetryDestinationRetrieveParams,
  TelemetryDestinationTestParams,
  TelemetryDestinationUpdateParams,
  TelemetryDestinations,
} from './telemetry-destinations/telemetry-destinations';
import * as WorkspacesAPI from './workspaces/workspaces';
import {
  BetaAllowedInferenceGeo,
  BetaAnthropicHumanReview,
  BetaAnthropicHumanReviewParam,
  BetaDataResidency,
  BetaDataResidencyCreateConfig,
  BetaDataResidencyUpdateConfig,
  BetaExternalStorageMember,
  BetaExternalStorageMemberParam,
  BetaHumanReviewOnWithExternalStorageError,
  BetaHumanReviewOnWithExternalStorageErrorDetails,
  BetaInferenceDataPrivacy,
  BetaInferenceDataPrivacyCreateParam,
  BetaInferenceDataPrivacyUpdateParam,
  BetaInternalStorage,
  BetaInternalStorageParam,
  BetaNoBillingWorkspaceRole,
  BetaNoStorage,
  BetaNoStorageParam,
  BetaStorageMember,
  BetaStorageMemberParam,
  BetaTranscriptsStorageRequiredError,
  BetaTranscriptsStorageRequiredErrorDetails,
  BetaWorkspace,
  BetaWorkspaceChangedConcurrentlyError,
  BetaWorkspaceChangedConcurrentlyErrorDetails,
  BetaWorkspaceChangedConcurrentlyField,
  BetaWorkspaceMember,
  BetaWorkspaceRole,
  BetaWorkspacesPage,
  WorkspaceArchiveParams,
  WorkspaceCreateParams,
  WorkspaceListParams,
  WorkspaceRetrieveParams,
  WorkspaceUpdateParams,
  Workspaces,
} from './workspaces/workspaces';
import { APIPromise } from '../../../core/api-promise';
import { BadRequestError, ServiceUnavailableError } from '../../../core/error';
import { RequestOptions } from '../../../internal/request-options';
import { startAPICallSpan } from '../../../internal/tracing';

/**
 * Turning human review off needs Anthropic's approval for the organization, and
 * the organization doesn't have it. Contact Anthropic support to request approval.
 */
export class BetaApprovalRequiredError extends BadRequestError {
  declare readonly errorCode: 'approval_required';
  declare readonly details: BetaApprovalRequiredErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaApprovalRequiredError';
}

/**
 * Human review can't be set as requested on this Workspace, so the request changed
 * nothing. The error's `message` says what to do instead.
 */
export class BetaHumanReviewNotAvailableError extends BadRequestError {
  declare readonly errorCode: 'human_review_not_available';
  declare readonly details: BetaHumanReviewNotAvailableErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaHumanReviewNotAvailableError';
}

/**
 * A tag value is not a string of 1 to 256 characters with no leading or trailing
 * whitespace, no `anthropic:` prefix in any letter case, and no control,
 * line-break, invisible or blank-looking characters. A project's tags also take
 * `null`, which removes a key's value.
 */
export class BetaInvalidTagValueError extends BadRequestError {
  declare readonly errorCode: 'invalid_tag_value';
  declare readonly details: BetaInvalidTagValueErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaInvalidTagValueError';
}

/**
 * The organization must accept legal terms each time it enables a connector, which
 * only a signed-in owner can do, so the connector cannot be enabled through this
 * API. An owner who enables it in claude.ai approves the Connector Request.
 */
export class BetaLegalAttestationRequiredError extends BadRequestError {
  declare readonly errorCode: 'legal_attestation_required';
  declare readonly details: BetaLegalAttestationRequiredErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaLegalAttestationRequiredError';
}

/**
 * The feature isn't offered to this organization. The error's `message` names the
 * kind of organization or, when it names none, says to contact your Anthropic
 * account team.
 */
export class BetaOrganizationNotEligibleError extends BadRequestError {
  declare readonly errorCode: 'organization_not_eligible';
  declare readonly details: BetaOrganizationNotEligibleErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaOrganizationNotEligibleError';
}

/**
 * The requested page of the report has more usage than one page can hold. Send a
 * lower `limit` and page through the rest.
 */
export class BetaReportPageTooLargeError extends BadRequestError {
  declare readonly errorCode: 'report_page_too_large';
  declare readonly details: BetaReportPageTooLargeErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaReportPageTooLargeError';
}

/**
 * A day in the report has usage in more groups than the report can return. The
 * error message names the endpoint to use instead.
 */
export class BetaTooManyReportGroupsError extends BadRequestError {
  declare readonly errorCode: 'too_many_report_groups';
  declare readonly details: BetaTooManyReportGroupsErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTooManyReportGroupsError';
}

/**
 * One of the organization's approvals from Anthropic could not be read right now,
 * so nothing was done. Retry, after the `Retry-After` delay if the response gives
 * one.
 */
export class BetaAuthorizationCheckUnavailableError extends ServiceUnavailableError {
  declare readonly errorCode: 'authorization_check_unavailable';
  declare readonly details: BetaAuthorizationCheckUnavailableErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaAuthorizationCheckUnavailableError';
}

export class Organization extends APIResource {
  apiKeys: APIKeysAPI.APIKeys = new APIKeysAPI.APIKeys(this._client);
  externalKeys: ExternalKeysAPI.ExternalKeys = new ExternalKeysAPI.ExternalKeys(this._client);
  federation: FederationAPI.Federation = new FederationAPI.Federation(this._client);
  invites: InvitesAPI.Invites = new InvitesAPI.Invites(this._client);
  serviceAccounts: ServiceAccountsAPI.ServiceAccounts = new ServiceAccountsAPI.ServiceAccounts(this._client);
  externalStorage: ExternalStorageAPI.ExternalStorage = new ExternalStorageAPI.ExternalStorage(this._client);
  providers: ProvidersAPI.Providers = new ProvidersAPI.Providers(this._client);
  users: UsersAPI.Users = new UsersAPI.Users(this._client);
  workspaces: WorkspacesAPI.Workspaces = new WorkspacesAPI.Workspaces(this._client);
  rateLimits: RateLimitsAPI.RateLimits = new RateLimitsAPI.RateLimits(this._client);
  complianceSettings: ComplianceSettingsAPI.ComplianceSettings = new ComplianceSettingsAPI.ComplianceSettings(
    this._client,
  );
  ipAllowlist: IPAllowlistAPI.IPAllowlist = new IPAllowlistAPI.IPAllowlist(this._client);
  analytics: AnalyticsAPI.Analytics = new AnalyticsAPI.Analytics(this._client);
  spendLimits: SpendLimitsAPI.SpendLimits = new SpendLimitsAPI.SpendLimits(this._client);
  rbacGroups: RBACGroupsAPI.RBACGroups = new RBACGroupsAPI.RBACGroups(this._client);
  rbacRoles: RBACRolesAPI.RBACRoles = new RBACRolesAPI.RBACRoles(this._client);
  plugins: PluginsAPI.Plugins = new PluginsAPI.Plugins(this._client);
  pluginMarketplaces: PluginMarketplacesAPI.PluginMarketplaces = new PluginMarketplacesAPI.PluginMarketplaces(
    this._client,
  );
  academy: AcademyAPI.Academy = new AcademyAPI.Academy(this._client);
  connectors: ConnectorsAPI.Connectors = new ConnectorsAPI.Connectors(this._client);
  connectorRequests: ConnectorRequestsAPI.ConnectorRequests = new ConnectorRequestsAPI.ConnectorRequests(
    this._client,
  );
  connectorRequestBlocks: ConnectorRequestBlocksAPI.ConnectorRequestBlocks =
    new ConnectorRequestBlocksAPI.ConnectorRequestBlocks(this._client);
  telemetryDestinations: TelemetryDestinationsAPI.TelemetryDestinations =
    new TelemetryDestinationsAPI.TelemetryDestinations(this._client);
  webhooks: WebhooksAPI.Webhooks = new WebhooksAPI.Webhooks(this._client);
  apps: AppsAPI.Apps = new AppsAPI.Apps(this._client);
  claudeCode: ClaudeCodeAPI.ClaudeCode = new ClaudeCodeAPI.ClaudeCode(this._client);
  claudeTag: ClaudeTagAPI.ClaudeTag = new ClaudeTagAPI.ClaudeTag(this._client);

  /**
   * Retrieve information about the organization associated with the authenticated
   * API key.
   *
   * @example
   * ```ts
   * const betaOrganization =
   *   await client.beta.organization.retrieve();
   * ```
   */
  retrieve(options?: RequestOptions): APIPromise<BetaOrganization> {
    return this._client.get('/v1/organizations/me', {
      ...options,
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.retrieve', options, {
        route: '/v1/organizations/me',
      }),
    });
  }
}

/**
 * Turning human review off needs Anthropic's approval for the organization, and
 * the organization doesn't have it. Contact Anthropic support to request approval.
 */
export interface BetaApprovalRequiredErrorDetails {
  error_code: 'approval_required';

  /**
   * The request field that needs the approval.
   */
  field: string;
}

/**
 * One of the organization's approvals from Anthropic could not be read right now,
 * so nothing was done. Retry, after the `Retry-After` delay if the response gives
 * one.
 */
export interface BetaAuthorizationCheckUnavailableErrorDetails {
  error_code: 'authorization_check_unavailable';
}

/**
 * Human review can't be set as requested on this Workspace, so the request changed
 * nothing. The error's `message` says what to do instead.
 */
export interface BetaHumanReviewNotAvailableErrorDetails {
  error_code: 'human_review_not_available';
}

/**
 * A tag value is not a string of 1 to 256 characters with no leading or trailing
 * whitespace, no `anthropic:` prefix in any letter case, and no control,
 * line-break, invisible or blank-looking characters. A project's tags also take
 * `null`, which removes a key's value.
 */
export interface BetaInvalidTagValueErrorDetails {
  error_code: 'invalid_tag_value';
}

/**
 * The organization must accept legal terms each time it enables a connector, which
 * only a signed-in owner can do, so the connector cannot be enabled through this
 * API. An owner who enables it in claude.ai approves the Connector Request.
 */
export interface BetaLegalAttestationRequiredErrorDetails {
  error_code: 'legal_attestation_required';
}

export interface BetaOrganization {
  /**
   * ID of the Organization.
   */
  id: string;

  /**
   * Name of the Organization.
   */
  name: string;

  /**
   * Object type.
   *
   * For Organizations, this is always `"organization"`.
   */
  type: 'organization';
}

/**
 * The feature isn't offered to this organization. The error's `message` names the
 * kind of organization or, when it names none, says to contact your Anthropic
 * account team.
 */
export interface BetaOrganizationNotEligibleErrorDetails {
  error_code: 'organization_not_eligible';
}

export type BetaOrganizationRole =
  | 'admin'
  | 'billing'
  | 'claude_code_user'
  | 'developer'
  | 'managed'
  | 'membership_admin'
  | 'owner'
  | 'primary_owner'
  | 'user';

/**
 * The requested page of the report has more usage than one page can hold. Send a
 * lower `limit` and page through the rest.
 */
export interface BetaReportPageTooLargeErrorDetails {
  error_code: 'report_page_too_large';
}

/**
 * A day in the report has usage in more groups than the report can return. The
 * error message names the endpoint to use instead.
 */
export interface BetaTooManyReportGroupsErrorDetails {
  error_code: 'too_many_report_groups';
}

Organization.BetaApprovalRequiredError = BetaApprovalRequiredError;
Organization.BetaHumanReviewNotAvailableError = BetaHumanReviewNotAvailableError;
Organization.BetaInvalidTagValueError = BetaInvalidTagValueError;
Organization.BetaLegalAttestationRequiredError = BetaLegalAttestationRequiredError;
Organization.BetaOrganizationNotEligibleError = BetaOrganizationNotEligibleError;
Organization.BetaReportPageTooLargeError = BetaReportPageTooLargeError;
Organization.BetaTooManyReportGroupsError = BetaTooManyReportGroupsError;
Organization.BetaAuthorizationCheckUnavailableError = BetaAuthorizationCheckUnavailableError;
Organization.APIKeys = APIKeys;
Organization.ExternalKeys = ExternalKeys;
Organization.Federation = Federation;
Organization.Invites = Invites;
Organization.ServiceAccounts = ServiceAccounts;
Organization.ExternalStorage = ExternalStorage;
Organization.BetaExternalStorageInUseError = BetaExternalStorageInUseError;
Organization.BetaExternalStorageInWorkspacePolicyError = BetaExternalStorageInWorkspacePolicyError;
Organization.BetaExternalStorageNotAvailableError = BetaExternalStorageNotAvailableError;
Organization.BetaGrantRequiredError = BetaGrantRequiredError;
Organization.BetaInvalidStorageARNError = BetaInvalidStorageARNError;
Organization.BetaProviderNotAllowedError = BetaProviderNotAllowedError;
Organization.BetaStorageAttachLimitReachedError = BetaStorageAttachLimitReachedError;
Organization.BetaStorageCapacityReachedError = BetaStorageCapacityReachedError;
Organization.BetaStorageNotAttachableError = BetaStorageNotAttachableError;
Organization.BetaStorageProfileStillRequiredError = BetaStorageProfileStillRequiredError;
Organization.BetaStorageVerificationFailedError = BetaStorageVerificationFailedError;
Organization.BetaUnsupportedRegionError = BetaUnsupportedRegionError;
Organization.BetaStorageAlreadyRegisteredError = BetaStorageAlreadyRegisteredError;
Organization.BetaStorageChangedConcurrentlyError = BetaStorageChangedConcurrentlyError;
Organization.Providers = Providers;
Organization.Users = Users;
Organization.BetaCannotSignOutPrimaryOwnerError = BetaCannotSignOutPrimaryOwnerError;
Organization.BetaCannotSignOutSelfError = BetaCannotSignOutSelfError;
Organization.BetaCannotSignOutManagedMemberError = BetaCannotSignOutManagedMemberError;
Organization.BetaCannotSignOutMembershipAdminError = BetaCannotSignOutMembershipAdminError;
Organization.BetaCannotSignOutOwnerError = BetaCannotSignOutOwnerError;
Organization.BetaCannotSignOutPrivilegedMemberError = BetaCannotSignOutPrivilegedMemberError;
Organization.Workspaces = Workspaces;
Organization.BetaHumanReviewOnWithExternalStorageError = BetaHumanReviewOnWithExternalStorageError;
Organization.BetaTranscriptsStorageRequiredError = BetaTranscriptsStorageRequiredError;
Organization.BetaWorkspaceChangedConcurrentlyError = BetaWorkspaceChangedConcurrentlyError;
Organization.RateLimits = RateLimits;
Organization.ComplianceSettings = ComplianceSettings;
Organization.IPAllowlist = IPAllowlist;
Organization.BetaIPAllowlistCannotRemoveLastRangeError = BetaIPAllowlistCannotRemoveLastRangeError;
Organization.BetaIPAllowlistDuplicateRangeError = BetaIPAllowlistDuplicateRangeError;
Organization.BetaIPAllowlistRangeTooBroadError = BetaIPAllowlistRangeTooBroadError;
Organization.BetaIPAllowlistTooManyChangesError = BetaIPAllowlistTooManyChangesError;
Organization.BetaIPAllowlistTooManyRangesError = BetaIPAllowlistTooManyRangesError;
Organization.BetaIPAllowlistWouldLockOutError = BetaIPAllowlistWouldLockOutError;
Organization.BetaIPAllowlistChangesDisabledError = BetaIPAllowlistChangesDisabledError;
Organization.BetaIPAllowlistBusyError = BetaIPAllowlistBusyError;
Organization.BetaIPAllowlistVersionMismatchError = BetaIPAllowlistVersionMismatchError;
Organization.Analytics = Analytics;
Organization.SpendLimits = SpendLimits;
Organization.BetaSpendLimitsAdminAPIWritesNotEnabledError = BetaSpendLimitsAdminAPIWritesNotEnabledError;
Organization.RBACGroups = RBACGroups;
Organization.BetaRBACGroupNotFoundError = BetaRBACGroupNotFoundError;
Organization.RBACRoles = RBACRoles;
Organization.Plugins = Plugins;
Organization.PluginMarketplaces = PluginMarketplaces;
Organization.Academy = Academy;
Organization.Connectors = Connectors;
Organization.BetaConnectorPreviouslyRemovedError = BetaConnectorPreviouslyRemovedError;
Organization.BetaConnectorRequiresSetupError = BetaConnectorRequiresSetupError;
Organization.BetaConnectorUnavailableError = BetaConnectorUnavailableError;
Organization.BetaTooManyConnectorsError = BetaTooManyConnectorsError;
Organization.ConnectorRequests = ConnectorRequests;
Organization.BetaConnectorRequestApprovedError = BetaConnectorRequestApprovedError;
Organization.BetaConnectorRequestDeniedError = BetaConnectorRequestDeniedError;
Organization.BetaTooManyConnectorRequestsError = BetaTooManyConnectorRequestsError;
Organization.ConnectorRequestBlocks = ConnectorRequestBlocks;
Organization.BetaBlockNotRecordedError = BetaBlockNotRecordedError;
Organization.BetaBlockNotRemovedError = BetaBlockNotRemovedError;
Organization.TelemetryDestinations = TelemetryDestinations;
Organization.Webhooks = Webhooks;
Organization.Apps = Apps;
Organization.ClaudeCode = ClaudeCode;
Organization.ClaudeTag = ClaudeTag;
Organization.BetaBundleAttachmentNotSupportedError = BetaBundleAttachmentNotSupportedError;
Organization.BetaBundleLimitExceededError = BetaBundleLimitExceededError;
Organization.BetaBundleOnCallError = BetaBundleOnCallError;
Organization.BetaDomainLimitExceededError = BetaDomainLimitExceededError;
Organization.BetaDomainReadOnlyError = BetaDomainReadOnlyError;
Organization.BetaPluginLimitExceededError = BetaPluginLimitExceededError;
Organization.BetaPluginNotAvailableError = BetaPluginNotAvailableError;
Organization.BetaRepositoryLimitExceededError = BetaRepositoryLimitExceededError;
Organization.BetaRepositoryNotAvailableError = BetaRepositoryNotAvailableError;
Organization.BetaRepositoryReadOnlyError = BetaRepositoryReadOnlyError;
Organization.BetaRepositoryRenamedError = BetaRepositoryRenamedError;
Organization.BetaRepositoryWritableError = BetaRepositoryWritableError;
Organization.BetaSlackChannelSetUpSettingsRefusedError = BetaSlackChannelSetUpSettingsRefusedError;
Organization.BetaAPIKeyScopeMissingError = BetaAPIKeyScopeMissingError;
Organization.BetaClaudeTagCredentialsNotEnabledError = BetaClaudeTagCredentialsNotEnabledError;
Organization.BetaClaudeTagWritesNotEnabledError = BetaClaudeTagWritesNotEnabledError;
Organization.BetaComplianceConfigurationRestrictedError = BetaComplianceConfigurationRestrictedError;
Organization.BetaOrganizationLevelScopedAPIKeyRequiredError = BetaOrganizationLevelScopedAPIKeyRequiredError;
Organization.BetaSlackChannelSetUpEnvironmentNotFoundError = BetaSlackChannelSetUpEnvironmentNotFoundError;
Organization.BetaDomainAlreadyExistsError = BetaDomainAlreadyExistsError;
Organization.BetaSlackChannelSetUpSettingsConflictError = BetaSlackChannelSetUpSettingsConflictError;

export declare namespace Organization {
  export {
    BetaApprovalRequiredError as BetaApprovalRequiredError,
    BetaHumanReviewNotAvailableError as BetaHumanReviewNotAvailableError,
    BetaInvalidTagValueError as BetaInvalidTagValueError,
    BetaLegalAttestationRequiredError as BetaLegalAttestationRequiredError,
    BetaOrganizationNotEligibleError as BetaOrganizationNotEligibleError,
    BetaReportPageTooLargeError as BetaReportPageTooLargeError,
    BetaTooManyReportGroupsError as BetaTooManyReportGroupsError,
    BetaAuthorizationCheckUnavailableError as BetaAuthorizationCheckUnavailableError,
    type BetaApprovalRequiredErrorDetails as BetaApprovalRequiredErrorDetails,
    type BetaAuthorizationCheckUnavailableErrorDetails as BetaAuthorizationCheckUnavailableErrorDetails,
    type BetaHumanReviewNotAvailableErrorDetails as BetaHumanReviewNotAvailableErrorDetails,
    type BetaInvalidTagValueErrorDetails as BetaInvalidTagValueErrorDetails,
    type BetaLegalAttestationRequiredErrorDetails as BetaLegalAttestationRequiredErrorDetails,
    type BetaOrganization as BetaOrganization,
    type BetaOrganizationNotEligibleErrorDetails as BetaOrganizationNotEligibleErrorDetails,
    type BetaOrganizationRole as BetaOrganizationRole,
    type BetaReportPageTooLargeErrorDetails as BetaReportPageTooLargeErrorDetails,
    type BetaTooManyReportGroupsErrorDetails as BetaTooManyReportGroupsErrorDetails,
  };

  export {
    APIKeys as APIKeys,
    type BetaAPIKey as BetaAPIKey,
    type BetaAPIKeyCreatedBy as BetaAPIKeyCreatedBy,
    type BetaAPIKeyOrganizationScope as BetaAPIKeyOrganizationScope,
    type BetaAPIKeyServiceAccountActor as BetaAPIKeyServiceAccountActor,
    type BetaAPIKeyType as BetaAPIKeyType,
    type BetaAPIKeyUserActor as BetaAPIKeyUserActor,
    type BetaAPIKeyWorkspaceScope as BetaAPIKeyWorkspaceScope,
    type BetaAPIKeysPage as BetaAPIKeysPage,
    type APIKeyUpdateParams as APIKeyUpdateParams,
    type APIKeyListParams as APIKeyListParams,
  };

  export {
    ExternalKeys as ExternalKeys,
    type BetaAWSExternalKeyConfig as BetaAWSExternalKeyConfig,
    type BetaAzureExternalKeyConfig as BetaAzureExternalKeyConfig,
    type BetaAzureExternalKeyConfigParam as BetaAzureExternalKeyConfigParam,
    type BetaExternalKey as BetaExternalKey,
    type BetaExternalKeyAttachedAttachment as BetaExternalKeyAttachedAttachment,
    type BetaExternalKeyUnattachedAttachment as BetaExternalKeyUnattachedAttachment,
    type BetaGCPExternalKeyConfig as BetaGCPExternalKeyConfig,
    type ExternalKeyDeleteResponse as ExternalKeyDeleteResponse,
    type ExternalKeyValidateResponse as ExternalKeyValidateResponse,
    type BetaExternalKeysPageCursor as BetaExternalKeysPageCursor,
    type ExternalKeyCreateParams as ExternalKeyCreateParams,
    type ExternalKeyUpdateParams as ExternalKeyUpdateParams,
    type ExternalKeyListParams as ExternalKeyListParams,
  };

  export { Federation as Federation };

  export {
    Invites as Invites,
    type BetaOrganizationInvite as BetaOrganizationInvite,
    type InviteDeleteResponse as InviteDeleteResponse,
    type BetaOrganizationInvitesPage as BetaOrganizationInvitesPage,
    type InviteCreateParams as InviteCreateParams,
    type InviteListParams as InviteListParams,
  };

  export {
    ServiceAccounts as ServiceAccounts,
    type BetaServiceAccount as BetaServiceAccount,
    type BetaServiceAccountWorkspaceMember as BetaServiceAccountWorkspaceMember,
    type BetaServiceAccountsPageCursor as BetaServiceAccountsPageCursor,
    type ServiceAccountCreateParams as ServiceAccountCreateParams,
    type ServiceAccountRetrieveParams as ServiceAccountRetrieveParams,
    type ServiceAccountUpdateParams as ServiceAccountUpdateParams,
    type ServiceAccountListParams as ServiceAccountListParams,
    type ServiceAccountArchiveParams as ServiceAccountArchiveParams,
  };

  export {
    ExternalStorage as ExternalStorage,
    BetaExternalStorageInUseError as BetaExternalStorageInUseError,
    BetaExternalStorageInWorkspacePolicyError as BetaExternalStorageInWorkspacePolicyError,
    BetaExternalStorageNotAvailableError as BetaExternalStorageNotAvailableError,
    BetaGrantRequiredError as BetaGrantRequiredError,
    BetaInvalidStorageARNError as BetaInvalidStorageARNError,
    BetaProviderNotAllowedError as BetaProviderNotAllowedError,
    BetaStorageAttachLimitReachedError as BetaStorageAttachLimitReachedError,
    BetaStorageCapacityReachedError as BetaStorageCapacityReachedError,
    BetaStorageNotAttachableError as BetaStorageNotAttachableError,
    BetaStorageProfileStillRequiredError as BetaStorageProfileStillRequiredError,
    BetaStorageVerificationFailedError as BetaStorageVerificationFailedError,
    BetaUnsupportedRegionError as BetaUnsupportedRegionError,
    BetaStorageAlreadyRegisteredError as BetaStorageAlreadyRegisteredError,
    BetaStorageChangedConcurrentlyError as BetaStorageChangedConcurrentlyError,
    type BetaActiveExternalStorageStatus as BetaActiveExternalStorageStatus,
    type BetaAvailableExternalStorageStatus as BetaAvailableExternalStorageStatus,
    type BetaAWSExternalStorageConfig as BetaAWSExternalStorageConfig,
    type BetaAWSExternalStorageConfigParam as BetaAWSExternalStorageConfigParam,
    type BetaDeletedExternalStorage as BetaDeletedExternalStorage,
    type BetaDrainingExternalStorageStatus as BetaDrainingExternalStorageStatus,
    type BetaExternalStorage as BetaExternalStorage,
    type BetaExternalStorageFailedCheck as BetaExternalStorageFailedCheck,
    type BetaExternalStorageInUseErrorDetails as BetaExternalStorageInUseErrorDetails,
    type BetaExternalStorageInWorkspacePolicyErrorDetails as BetaExternalStorageInWorkspacePolicyErrorDetails,
    type BetaExternalStorageNotAvailableErrorDetails as BetaExternalStorageNotAvailableErrorDetails,
    type BetaGCPExternalStorageConfig as BetaGCPExternalStorageConfig,
    type BetaGCPExternalStorageConfigParam as BetaGCPExternalStorageConfigParam,
    type BetaGrantRequiredErrorDetails as BetaGrantRequiredErrorDetails,
    type BetaInvalidStorageARNErrorDetails as BetaInvalidStorageARNErrorDetails,
    type BetaPendingConfigurationExternalStorageStatus as BetaPendingConfigurationExternalStorageStatus,
    type BetaProviderNotAllowedErrorDetails as BetaProviderNotAllowedErrorDetails,
    type BetaStorageAlreadyRegisteredErrorDetails as BetaStorageAlreadyRegisteredErrorDetails,
    type BetaStorageAttachLimitReachedErrorDetails as BetaStorageAttachLimitReachedErrorDetails,
    type BetaStorageCapacityReachedErrorDetails as BetaStorageCapacityReachedErrorDetails,
    type BetaStorageChangedConcurrentlyErrorDetails as BetaStorageChangedConcurrentlyErrorDetails,
    type BetaStorageNotAttachableErrorDetails as BetaStorageNotAttachableErrorDetails,
    type BetaStorageProfileStillRequiredErrorDetails as BetaStorageProfileStillRequiredErrorDetails,
    type BetaStorageVerificationFailedErrorDetails as BetaStorageVerificationFailedErrorDetails,
    type BetaUnsupportedRegionErrorDetails as BetaUnsupportedRegionErrorDetails,
    type BetaExternalStoragesPageCursor as BetaExternalStoragesPageCursor,
    type ExternalStorageCreateParams as ExternalStorageCreateParams,
    type ExternalStorageRetrieveParams as ExternalStorageRetrieveParams,
    type ExternalStorageUpdateParams as ExternalStorageUpdateParams,
    type ExternalStorageListParams as ExternalStorageListParams,
    type ExternalStorageDeleteParams as ExternalStorageDeleteParams,
    type ExternalStorageActivateParams as ExternalStorageActivateParams,
  };

  export { Providers as Providers };

  export {
    Users as Users,
    BetaCannotSignOutPrimaryOwnerError as BetaCannotSignOutPrimaryOwnerError,
    BetaCannotSignOutSelfError as BetaCannotSignOutSelfError,
    BetaCannotSignOutManagedMemberError as BetaCannotSignOutManagedMemberError,
    BetaCannotSignOutMembershipAdminError as BetaCannotSignOutMembershipAdminError,
    BetaCannotSignOutOwnerError as BetaCannotSignOutOwnerError,
    BetaCannotSignOutPrivilegedMemberError as BetaCannotSignOutPrivilegedMemberError,
    type BetaCannotSignOutManagedMemberErrorDetails as BetaCannotSignOutManagedMemberErrorDetails,
    type BetaCannotSignOutMembershipAdminErrorDetails as BetaCannotSignOutMembershipAdminErrorDetails,
    type BetaCannotSignOutOwnerErrorDetails as BetaCannotSignOutOwnerErrorDetails,
    type BetaCannotSignOutPrimaryOwnerErrorDetails as BetaCannotSignOutPrimaryOwnerErrorDetails,
    type BetaCannotSignOutPrivilegedMemberErrorDetails as BetaCannotSignOutPrivilegedMemberErrorDetails,
    type BetaCannotSignOutSelfErrorDetails as BetaCannotSignOutSelfErrorDetails,
    type BetaOrganizationUser as BetaOrganizationUser,
    type UserRemoveResponse as UserRemoveResponse,
    type BetaOrganizationUsersPage as BetaOrganizationUsersPage,
    type UserUpdateParams as UserUpdateParams,
    type UserListParams as UserListParams,
    type UserSignOutParams as UserSignOutParams,
  };

  export {
    Workspaces as Workspaces,
    BetaHumanReviewOnWithExternalStorageError as BetaHumanReviewOnWithExternalStorageError,
    BetaTranscriptsStorageRequiredError as BetaTranscriptsStorageRequiredError,
    BetaWorkspaceChangedConcurrentlyError as BetaWorkspaceChangedConcurrentlyError,
    type BetaAllowedInferenceGeo as BetaAllowedInferenceGeo,
    type BetaAnthropicHumanReview as BetaAnthropicHumanReview,
    type BetaAnthropicHumanReviewParam as BetaAnthropicHumanReviewParam,
    type BetaDataResidency as BetaDataResidency,
    type BetaDataResidencyCreateConfig as BetaDataResidencyCreateConfig,
    type BetaDataResidencyUpdateConfig as BetaDataResidencyUpdateConfig,
    type BetaExternalStorageMember as BetaExternalStorageMember,
    type BetaExternalStorageMemberParam as BetaExternalStorageMemberParam,
    type BetaHumanReviewOnWithExternalStorageErrorDetails as BetaHumanReviewOnWithExternalStorageErrorDetails,
    type BetaInferenceDataPrivacy as BetaInferenceDataPrivacy,
    type BetaInferenceDataPrivacyCreateParam as BetaInferenceDataPrivacyCreateParam,
    type BetaInferenceDataPrivacyUpdateParam as BetaInferenceDataPrivacyUpdateParam,
    type BetaInternalStorage as BetaInternalStorage,
    type BetaInternalStorageParam as BetaInternalStorageParam,
    type BetaNoBillingWorkspaceRole as BetaNoBillingWorkspaceRole,
    type BetaNoStorage as BetaNoStorage,
    type BetaNoStorageParam as BetaNoStorageParam,
    type BetaStorageMember as BetaStorageMember,
    type BetaStorageMemberParam as BetaStorageMemberParam,
    type BetaTranscriptsStorageRequiredErrorDetails as BetaTranscriptsStorageRequiredErrorDetails,
    type BetaWorkspace as BetaWorkspace,
    type BetaWorkspaceChangedConcurrentlyErrorDetails as BetaWorkspaceChangedConcurrentlyErrorDetails,
    type BetaWorkspaceChangedConcurrentlyField as BetaWorkspaceChangedConcurrentlyField,
    type BetaWorkspaceMember as BetaWorkspaceMember,
    type BetaWorkspaceRole as BetaWorkspaceRole,
    type BetaWorkspacesPage as BetaWorkspacesPage,
    type WorkspaceCreateParams as WorkspaceCreateParams,
    type WorkspaceRetrieveParams as WorkspaceRetrieveParams,
    type WorkspaceUpdateParams as WorkspaceUpdateParams,
    type WorkspaceListParams as WorkspaceListParams,
    type WorkspaceArchiveParams as WorkspaceArchiveParams,
  };

  export {
    RateLimits as RateLimits,
    type BetaOrganizationRateLimit as BetaOrganizationRateLimit,
    type BetaOrganizationRateLimitBatchGroup as BetaOrganizationRateLimitBatchGroup,
    type BetaOrganizationRateLimitFilesGroup as BetaOrganizationRateLimitFilesGroup,
    type BetaOrganizationRateLimitModelGroup as BetaOrganizationRateLimitModelGroup,
    type BetaOrganizationRateLimitSkillsGroup as BetaOrganizationRateLimitSkillsGroup,
    type BetaOrganizationRateLimitTokenCountGroup as BetaOrganizationRateLimitTokenCountGroup,
    type BetaOrganizationRateLimitValue as BetaOrganizationRateLimitValue,
    type BetaOrganizationRateLimitWebSearchGroup as BetaOrganizationRateLimitWebSearchGroup,
    type BetaOrganizationRateLimitsPageCursor as BetaOrganizationRateLimitsPageCursor,
    type RateLimitListParams as RateLimitListParams,
  };

  export {
    ComplianceSettings as ComplianceSettings,
    type BetaAccessTransparency as BetaAccessTransparency,
    type BetaComplianceSettings as BetaComplianceSettings,
    type BetaComplianceSettingsState as BetaComplianceSettingsState,
    type BetaComplianceSettingsStateDisabled as BetaComplianceSettingsStateDisabled,
    type BetaComplianceSettingsStateDisabledParam as BetaComplianceSettingsStateDisabledParam,
    type BetaComplianceSettingsStateEnabled as BetaComplianceSettingsStateEnabled,
    type BetaComplianceSettingsStateEnabledParam as BetaComplianceSettingsStateEnabledParam,
    type BetaComplianceSettingsStateParam as BetaComplianceSettingsStateParam,
    type ComplianceSettingRetrieveParams as ComplianceSettingRetrieveParams,
    type ComplianceSettingUpdateParams as ComplianceSettingUpdateParams,
  };

  export {
    IPAllowlist as IPAllowlist,
    BetaIPAllowlistCannotRemoveLastRangeError as BetaIPAllowlistCannotRemoveLastRangeError,
    BetaIPAllowlistDuplicateRangeError as BetaIPAllowlistDuplicateRangeError,
    BetaIPAllowlistRangeTooBroadError as BetaIPAllowlistRangeTooBroadError,
    BetaIPAllowlistTooManyChangesError as BetaIPAllowlistTooManyChangesError,
    BetaIPAllowlistTooManyRangesError as BetaIPAllowlistTooManyRangesError,
    BetaIPAllowlistWouldLockOutError as BetaIPAllowlistWouldLockOutError,
    BetaIPAllowlistChangesDisabledError as BetaIPAllowlistChangesDisabledError,
    BetaIPAllowlistBusyError as BetaIPAllowlistBusyError,
    BetaIPAllowlistVersionMismatchError as BetaIPAllowlistVersionMismatchError,
    type BetaIPAllowlist as BetaIPAllowlist,
    type BetaIPAllowlistAdminAccess as BetaIPAllowlistAdminAccess,
    type BetaIPAllowlistAdminAccessAnyAddress as BetaIPAllowlistAdminAccessAnyAddress,
    type BetaIPAllowlistAdminAccessListedAddressesOnly as BetaIPAllowlistAdminAccessListedAddressesOnly,
    type BetaIPAllowlistBusyErrorDetails as BetaIPAllowlistBusyErrorDetails,
    type BetaIPAllowlistCannotRemoveLastRangeErrorDetails as BetaIPAllowlistCannotRemoveLastRangeErrorDetails,
    type BetaIPAllowlistChangesDisabledErrorDetails as BetaIPAllowlistChangesDisabledErrorDetails,
    type BetaIPAllowlistDuplicateRangeErrorDetails as BetaIPAllowlistDuplicateRangeErrorDetails,
    type BetaIPAllowlistEnforcement as BetaIPAllowlistEnforcement,
    type BetaIPAllowlistEnforcementDisabled as BetaIPAllowlistEnforcementDisabled,
    type BetaIPAllowlistEnforcementEnabled as BetaIPAllowlistEnforcementEnabled,
    type BetaIPAllowlistRangeTooBroadErrorDetails as BetaIPAllowlistRangeTooBroadErrorDetails,
    type BetaIPAllowlistTooManyChangesErrorDetails as BetaIPAllowlistTooManyChangesErrorDetails,
    type BetaIPAllowlistTooManyRangesErrorDetails as BetaIPAllowlistTooManyRangesErrorDetails,
    type BetaIPAllowlistVersionMismatchErrorDetails as BetaIPAllowlistVersionMismatchErrorDetails,
    type BetaIPAllowlistWouldLockOutErrorDetails as BetaIPAllowlistWouldLockOutErrorDetails,
    type IPAllowlistRetrieveParams as IPAllowlistRetrieveParams,
    type IPAllowlistUpdateParams as IPAllowlistUpdateParams,
  };

  export {
    Analytics as Analytics,
    type BetaAnalyticsActor as BetaAnalyticsActor,
    type BetaAnalyticsActorType as BetaAnalyticsActorType,
    type BetaAnalyticsAPIActor as BetaAnalyticsAPIActor,
    type BetaAnalyticsArtifactActivity as BetaAnalyticsArtifactActivity,
    type BetaAnalyticsArtifactGroupBy as BetaAnalyticsArtifactGroupBy,
    type BetaAnalyticsChatCoworkUnifiedChatMetrics as BetaAnalyticsChatCoworkUnifiedChatMetrics,
    type BetaAnalyticsChatCoworkUnifiedMetrics as BetaAnalyticsChatCoworkUnifiedMetrics,
    type BetaAnalyticsChatCoworkUnifiedSessionsMetrics as BetaAnalyticsChatCoworkUnifiedSessionsMetrics,
    type BetaAnalyticsChatMetrics as BetaAnalyticsChatMetrics,
    type BetaAnalyticsClaudeCodeMetrics as BetaAnalyticsClaudeCodeMetrics,
    type BetaAnalyticsClaudeTagCategory as BetaAnalyticsClaudeTagCategory,
    type BetaAnalyticsClaudeTagMetrics as BetaAnalyticsClaudeTagMetrics,
    type BetaAnalyticsConnectorActivity as BetaAnalyticsConnectorActivity,
    type BetaAnalyticsConnectorChatCoworkUnifiedChatMetrics as BetaAnalyticsConnectorChatCoworkUnifiedChatMetrics,
    type BetaAnalyticsConnectorChatCoworkUnifiedMetrics as BetaAnalyticsConnectorChatCoworkUnifiedMetrics,
    type BetaAnalyticsConnectorChatCoworkUnifiedSessionsMetrics as BetaAnalyticsConnectorChatCoworkUnifiedSessionsMetrics,
    type BetaAnalyticsConnectorChatMetrics as BetaAnalyticsConnectorChatMetrics,
    type BetaAnalyticsConnectorClaudeCodeMetrics as BetaAnalyticsConnectorClaudeCodeMetrics,
    type BetaAnalyticsConnectorCoworkMetrics as BetaAnalyticsConnectorCoworkMetrics,
    type BetaAnalyticsConnectorGroupBy as BetaAnalyticsConnectorGroupBy,
    type BetaAnalyticsConnectorOfficeMetrics as BetaAnalyticsConnectorOfficeMetrics,
    type BetaAnalyticsConnectorOfficeProductMetrics as BetaAnalyticsConnectorOfficeProductMetrics,
    type BetaAnalyticsContextWindow as BetaAnalyticsContextWindow,
    type BetaAnalyticsCoreCodeMetrics as BetaAnalyticsCoreCodeMetrics,
    type BetaAnalyticsCostBucketedResult as BetaAnalyticsCostBucketedResult,
    type BetaAnalyticsCostReportTimeBucket as BetaAnalyticsCostReportTimeBucket,
    type BetaAnalyticsCostType as BetaAnalyticsCostType,
    type BetaAnalyticsCostUsersItem as BetaAnalyticsCostUsersItem,
    type BetaAnalyticsCoworkMetrics as BetaAnalyticsCoworkMetrics,
    type BetaAnalyticsDesignMetrics as BetaAnalyticsDesignMetrics,
    type BetaAnalyticsFederatedActor as BetaAnalyticsFederatedActor,
    type BetaAnalyticsFederatedActorAWSProvider as BetaAnalyticsFederatedActorAWSProvider,
    type BetaAnalyticsFederatedActorAzureProvider as BetaAnalyticsFederatedActorAzureProvider,
    type BetaAnalyticsFederatedActorGCPProvider as BetaAnalyticsFederatedActorGCPProvider,
    type BetaAnalyticsFederatedActorOIDCProvider as BetaAnalyticsFederatedActorOIDCProvider,
    type BetaAnalyticsFederatedActorProvider as BetaAnalyticsFederatedActorProvider,
    type BetaAnalyticsGroupedCostType as BetaAnalyticsGroupedCostType,
    type BetaAnalyticsInferenceGeoFilter as BetaAnalyticsInferenceGeoFilter,
    type BetaAnalyticsLinesOfCode as BetaAnalyticsLinesOfCode,
    type BetaAnalyticsOfficeMetrics as BetaAnalyticsOfficeMetrics,
    type BetaAnalyticsOfficeProductMetrics as BetaAnalyticsOfficeProductMetrics,
    type BetaAnalyticsOrder as BetaAnalyticsOrder,
    type BetaAnalyticsPluginActivity as BetaAnalyticsPluginActivity,
    type BetaAnalyticsPluginChatCoworkUnifiedMetrics as BetaAnalyticsPluginChatCoworkUnifiedMetrics,
    type BetaAnalyticsPluginClaudeCodeMetrics as BetaAnalyticsPluginClaudeCodeMetrics,
    type BetaAnalyticsPluginCoworkMetrics as BetaAnalyticsPluginCoworkMetrics,
    type BetaAnalyticsPluginGroupBy as BetaAnalyticsPluginGroupBy,
    type BetaAnalyticsProductFilter as BetaAnalyticsProductFilter,
    type BetaAnalyticsProjectActivity as BetaAnalyticsProjectActivity,
    type BetaAnalyticsProjectCreatorActor as BetaAnalyticsProjectCreatorActor,
    type BetaAnalyticsProjectGroupBy as BetaAnalyticsProjectGroupBy,
    type BetaAnalyticsReportUserActor as BetaAnalyticsReportUserActor,
    type BetaAnalyticsScienceMetrics as BetaAnalyticsScienceMetrics,
    type BetaAnalyticsServerToolUse as BetaAnalyticsServerToolUse,
    type BetaAnalyticsServiceAccountActor as BetaAnalyticsServiceAccountActor,
    type BetaAnalyticsServiceTier as BetaAnalyticsServiceTier,
    type BetaAnalyticsSessionProjectActivity as BetaAnalyticsSessionProjectActivity,
    type BetaAnalyticsSessionProjectGroupBy as BetaAnalyticsSessionProjectGroupBy,
    type BetaAnalyticsSessionProjectStatus as BetaAnalyticsSessionProjectStatus,
    type BetaAnalyticsSingleDayActivitySummary as BetaAnalyticsSingleDayActivitySummary,
    type BetaAnalyticsSkillActivity as BetaAnalyticsSkillActivity,
    type BetaAnalyticsSkillChatCoworkUnifiedChatMetrics as BetaAnalyticsSkillChatCoworkUnifiedChatMetrics,
    type BetaAnalyticsSkillChatCoworkUnifiedMetrics as BetaAnalyticsSkillChatCoworkUnifiedMetrics,
    type BetaAnalyticsSkillChatCoworkUnifiedSessionsMetrics as BetaAnalyticsSkillChatCoworkUnifiedSessionsMetrics,
    type BetaAnalyticsSkillChatMetrics as BetaAnalyticsSkillChatMetrics,
    type BetaAnalyticsSkillClaudeCodeMetrics as BetaAnalyticsSkillClaudeCodeMetrics,
    type BetaAnalyticsSkillCoworkMetrics as BetaAnalyticsSkillCoworkMetrics,
    type BetaAnalyticsSkillGroupBy as BetaAnalyticsSkillGroupBy,
    type BetaAnalyticsSkillOfficeMetrics as BetaAnalyticsSkillOfficeMetrics,
    type BetaAnalyticsSkillOfficeProductMetrics as BetaAnalyticsSkillOfficeProductMetrics,
    type BetaAnalyticsSpeed as BetaAnalyticsSpeed,
    type BetaAnalyticsTimeBucketWidth as BetaAnalyticsTimeBucketWidth,
    type BetaAnalyticsTokenType as BetaAnalyticsTokenType,
    type BetaAnalyticsToolActionCounts as BetaAnalyticsToolActionCounts,
    type BetaAnalyticsToolActions as BetaAnalyticsToolActions,
    type BetaAnalyticsUsageBucketedResult as BetaAnalyticsUsageBucketedResult,
    type BetaAnalyticsUsageCostInferenceGeo as BetaAnalyticsUsageCostInferenceGeo,
    type BetaAnalyticsUsageCostProductFilter as BetaAnalyticsUsageCostProductFilter,
    type BetaAnalyticsUsageCostSortOrder as BetaAnalyticsUsageCostSortOrder,
    type BetaAnalyticsUsageReportTimeBucket as BetaAnalyticsUsageReportTimeBucket,
    type BetaAnalyticsUsageUsersItem as BetaAnalyticsUsageUsersItem,
    type BetaAnalyticsUser as BetaAnalyticsUser,
    type BetaAnalyticsUserActivity as BetaAnalyticsUserActivity,
    type BetaAnalyticsUserActor as BetaAnalyticsUserActor,
    type BetaAnalyticsUserGroupBy as BetaAnalyticsUserGroupBy,
  };

  export {
    SpendLimits as SpendLimits,
    BetaSpendLimitsAdminAPIWritesNotEnabledError as BetaSpendLimitsAdminAPIWritesNotEnabledError,
    type BetaSpendLimit as BetaSpendLimit,
    type BetaSpendLimitAutoRaise as BetaSpendLimitAutoRaise,
    type BetaSpendLimitAutoRaiseRevertsTo as BetaSpendLimitAutoRaiseRevertsTo,
    type BetaSpendLimitAutoRaiseRevertsToAmount as BetaSpendLimitAutoRaiseRevertsToAmount,
    type BetaSpendLimitAutoRaiseRevertsToInherited as BetaSpendLimitAutoRaiseRevertsToInherited,
    type BetaSpendLimitOrganizationScope as BetaSpendLimitOrganizationScope,
    type BetaSpendLimitOrganizationServiceScope as BetaSpendLimitOrganizationServiceScope,
    type BetaSpendLimitPeriod as BetaSpendLimitPeriod,
    type BetaSpendLimitRBACGroupScope as BetaSpendLimitRBACGroupScope,
    type BetaSpendLimitScopedAPIKeyActor as BetaSpendLimitScopedAPIKeyActor,
    type BetaSpendLimitSeatTierScope as BetaSpendLimitSeatTierScope,
    type BetaSpendLimitUsageTierScope as BetaSpendLimitUsageTierScope,
    type BetaSpendLimitUserActor as BetaSpendLimitUserActor,
    type BetaSpendLimitUserScope as BetaSpendLimitUserScope,
    type BetaSpendLimitWorkspaceScope as BetaSpendLimitWorkspaceScope,
    type BetaSpendLimitsAdminAPIWritesNotEnabledErrorDetails as BetaSpendLimitsAdminAPIWritesNotEnabledErrorDetails,
    type BetaSpendSummary as BetaSpendSummary,
    type SpendLimitDeleteResponse as SpendLimitDeleteResponse,
    type BetaSpendLimitsPageCursor as BetaSpendLimitsPageCursor,
    type SpendLimitListParams as SpendLimitListParams,
    type SpendLimitSetParams as SpendLimitSetParams,
  };

  export {
    RBACGroups as RBACGroups,
    BetaRBACGroupNotFoundError as BetaRBACGroupNotFoundError,
    type BetaDeletedRBACGroup as BetaDeletedRBACGroup,
    type BetaRBACGroup as BetaRBACGroup,
    type BetaRBACGroupNotFoundErrorDetails as BetaRBACGroupNotFoundErrorDetails,
    type BetaRBACGroupsPageCursor as BetaRBACGroupsPageCursor,
    type RBACGroupCreateParams as RBACGroupCreateParams,
    type RBACGroupUpdateParams as RBACGroupUpdateParams,
    type RBACGroupListParams as RBACGroupListParams,
  };

  export {
    RBACRoles as RBACRoles,
    type BetaRBACRole as BetaRBACRole,
    type BetaRBACRoleSource as BetaRBACRoleSource,
    type BetaRBACRoleSourceBuiltIn as BetaRBACRoleSourceBuiltIn,
    type BetaRBACRoleSourceCustom as BetaRBACRoleSourceCustom,
    type BetaRBACRolesPageCursor as BetaRBACRolesPageCursor,
    type RBACRoleListParams as RBACRoleListParams,
  };

  export {
    Plugins as Plugins,
    type BetaDeletedPlugin as BetaDeletedPlugin,
    type BetaPlugin as BetaPlugin,
    type BetaPluginActor as BetaPluginActor,
    type BetaPluginAPIActor as BetaPluginAPIActor,
    type BetaPluginComponent as BetaPluginComponent,
    type BetaPluginContentScan as BetaPluginContentScan,
    type BetaPluginInstallationPreference as BetaPluginInstallationPreference,
    type BetaPluginInstallationTarget as BetaPluginInstallationTarget,
    type BetaPluginOwner as BetaPluginOwner,
    type BetaPluginOwnerOrganization as BetaPluginOwnerOrganization,
    type BetaPluginOwnerType as BetaPluginOwnerType,
    type BetaPluginOwnerUser as BetaPluginOwnerUser,
    type BetaPluginReach as BetaPluginReach,
    type BetaPluginShareTarget as BetaPluginShareTarget,
    type BetaPluginTargetOrganization as BetaPluginTargetOrganization,
    type BetaPluginTargetOrganizationMember as BetaPluginTargetOrganizationMember,
    type BetaPluginTargetRBACGroup as BetaPluginTargetRBACGroup,
    type BetaPluginUserActor as BetaPluginUserActor,
    type BetaPluginsPageCursor as BetaPluginsPageCursor,
    type PluginCreateParams as PluginCreateParams,
    type PluginRetrieveParams as PluginRetrieveParams,
    type PluginUpdateParams as PluginUpdateParams,
    type PluginListParams as PluginListParams,
    type PluginDeleteParams as PluginDeleteParams,
  };

  export {
    PluginMarketplaces as PluginMarketplaces,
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

  export { Academy as Academy };

  export {
    Connectors as Connectors,
    BetaConnectorPreviouslyRemovedError as BetaConnectorPreviouslyRemovedError,
    BetaConnectorRequiresSetupError as BetaConnectorRequiresSetupError,
    BetaConnectorUnavailableError as BetaConnectorUnavailableError,
    BetaTooManyConnectorsError as BetaTooManyConnectorsError,
    type BetaConnector as BetaConnector,
    type BetaConnectorAPIActor as BetaConnectorAPIActor,
    type BetaConnectorPreviouslyRemovedErrorDetails as BetaConnectorPreviouslyRemovedErrorDetails,
    type BetaConnectorRequiresSetupErrorDetails as BetaConnectorRequiresSetupErrorDetails,
    type BetaConnectorSystemActor as BetaConnectorSystemActor,
    type BetaConnectorToolPolicy as BetaConnectorToolPolicy,
    type BetaConnectorUnavailableErrorDetails as BetaConnectorUnavailableErrorDetails,
    type BetaConnectorUserActor as BetaConnectorUserActor,
    type BetaDirectoryConnector as BetaDirectoryConnector,
    type BetaTooManyConnectorsErrorDetails as BetaTooManyConnectorsErrorDetails,
    type BetaConnectorsPageCursor as BetaConnectorsPageCursor,
    type ConnectorRetrieveParams as ConnectorRetrieveParams,
    type ConnectorListParams as ConnectorListParams,
  };

  export {
    ConnectorRequests as ConnectorRequests,
    BetaConnectorRequestApprovedError as BetaConnectorRequestApprovedError,
    BetaConnectorRequestDeniedError as BetaConnectorRequestDeniedError,
    BetaTooManyConnectorRequestsError as BetaTooManyConnectorRequestsError,
    type BetaConnectorRequest as BetaConnectorRequest,
    type BetaConnectorRequestApprovedErrorDetails as BetaConnectorRequestApprovedErrorDetails,
    type BetaConnectorRequestDeniedErrorDetails as BetaConnectorRequestDeniedErrorDetails,
    type BetaConnectorRequestResolvedBy as BetaConnectorRequestResolvedBy,
    type BetaConnectorRequestStatus as BetaConnectorRequestStatus,
    type BetaTooManyConnectorRequestsErrorDetails as BetaTooManyConnectorRequestsErrorDetails,
    type BetaConnectorRequestsPageCursor as BetaConnectorRequestsPageCursor,
    type ConnectorRequestRetrieveParams as ConnectorRequestRetrieveParams,
    type ConnectorRequestListParams as ConnectorRequestListParams,
    type ConnectorRequestApproveParams as ConnectorRequestApproveParams,
    type ConnectorRequestDenyParams as ConnectorRequestDenyParams,
  };

  export {
    ConnectorRequestBlocks as ConnectorRequestBlocks,
    BetaBlockNotRecordedError as BetaBlockNotRecordedError,
    BetaBlockNotRemovedError as BetaBlockNotRemovedError,
    type BetaBlockNotRecordedErrorDetails as BetaBlockNotRecordedErrorDetails,
    type BetaBlockNotRemovedErrorDetails as BetaBlockNotRemovedErrorDetails,
    type BetaConnectorRequestBlock as BetaConnectorRequestBlock,
    type BetaDeletedConnectorRequestBlock as BetaDeletedConnectorRequestBlock,
    type BetaConnectorRequestBlocksPageCursor as BetaConnectorRequestBlocksPageCursor,
    type ConnectorRequestBlockRetrieveParams as ConnectorRequestBlockRetrieveParams,
    type ConnectorRequestBlockListParams as ConnectorRequestBlockListParams,
    type ConnectorRequestBlockDeleteParams as ConnectorRequestBlockDeleteParams,
    type ConnectorRequestBlockSetParams as ConnectorRequestBlockSetParams,
  };

  export {
    TelemetryDestinations as TelemetryDestinations,
    type BetaDeletedTelemetryDestination as BetaDeletedTelemetryDestination,
    type BetaTelemetryDestination as BetaTelemetryDestination,
    type BetaTelemetryDestinationContentMode as BetaTelemetryDestinationContentMode,
    type BetaTelemetryDestinationDeliveryHealth as BetaTelemetryDestinationDeliveryHealth,
    type BetaTelemetryDestinationDisabledReason as BetaTelemetryDestinationDisabledReason,
    type BetaTelemetryDestinationDisabledReasonCaller as BetaTelemetryDestinationDisabledReasonCaller,
    type BetaTelemetryDestinationDisabledReasonInvalidAddress as BetaTelemetryDestinationDisabledReasonInvalidAddress,
    type BetaTelemetryDestinationDisabledReasonRedirect as BetaTelemetryDestinationDisabledReasonRedirect,
    type BetaTelemetryDestinationDisabledReasonSustainedFailure as BetaTelemetryDestinationDisabledReasonSustainedFailure,
    type BetaTelemetryDestinationSignalDeliveryHealth as BetaTelemetryDestinationSignalDeliveryHealth,
    type BetaTelemetryDestinationState as BetaTelemetryDestinationState,
    type BetaTelemetryDestinationStateDisabled as BetaTelemetryDestinationStateDisabled,
    type BetaTelemetryDestinationStateDisabledParams as BetaTelemetryDestinationStateDisabledParams,
    type BetaTelemetryDestinationStateEnabled as BetaTelemetryDestinationStateEnabled,
    type BetaTelemetryDestinationStateEnabledParams as BetaTelemetryDestinationStateEnabledParams,
    type BetaTelemetryDestinationStateParams as BetaTelemetryDestinationStateParams,
    type BetaTelemetryDestinationTestFailure as BetaTelemetryDestinationTestFailure,
    type BetaTelemetryDestinationTestResponse as BetaTelemetryDestinationTestResponse,
    type BetaTelemetryDestinationTestResult as BetaTelemetryDestinationTestResult,
    type BetaTelemetryDestinationTestSuccess as BetaTelemetryDestinationTestSuccess,
    type BetaTelemetryDestinationTraces as BetaTelemetryDestinationTraces,
    type BetaTelemetryDestinationTracesParams as BetaTelemetryDestinationTracesParams,
    type BetaTelemetryDestinationWorkspaces as BetaTelemetryDestinationWorkspaces,
    type BetaTelemetryDestinationWorkspacesAll as BetaTelemetryDestinationWorkspacesAll,
    type BetaTelemetryDestinationWorkspacesAllParams as BetaTelemetryDestinationWorkspacesAllParams,
    type BetaTelemetryDestinationWorkspacesExclude as BetaTelemetryDestinationWorkspacesExclude,
    type BetaTelemetryDestinationWorkspacesExcludeParams as BetaTelemetryDestinationWorkspacesExcludeParams,
    type BetaTelemetryDestinationWorkspacesInclude as BetaTelemetryDestinationWorkspacesInclude,
    type BetaTelemetryDestinationWorkspacesIncludeParams as BetaTelemetryDestinationWorkspacesIncludeParams,
    type BetaTelemetryDestinationWorkspacesParams as BetaTelemetryDestinationWorkspacesParams,
    type BetaTelemetryDestinationsPageCursor as BetaTelemetryDestinationsPageCursor,
    type TelemetryDestinationCreateParams as TelemetryDestinationCreateParams,
    type TelemetryDestinationRetrieveParams as TelemetryDestinationRetrieveParams,
    type TelemetryDestinationUpdateParams as TelemetryDestinationUpdateParams,
    type TelemetryDestinationListParams as TelemetryDestinationListParams,
    type TelemetryDestinationDeleteParams as TelemetryDestinationDeleteParams,
    type TelemetryDestinationTestParams as TelemetryDestinationTestParams,
  };

  export {
    Webhooks as Webhooks,
    type BetaDeletedOrganizationWebhookEndpoint as BetaDeletedOrganizationWebhookEndpoint,
    type BetaNewOrganizationWebhookEndpoint as BetaNewOrganizationWebhookEndpoint,
    type BetaOrganizationWebhookEndpoint as BetaOrganizationWebhookEndpoint,
    type BetaOrganizationWebhookEndpointSigningSecret as BetaOrganizationWebhookEndpointSigningSecret,
    type BetaOrganizationWebhookEndpointState as BetaOrganizationWebhookEndpointState,
    type BetaOrganizationWebhookEndpointsPage as BetaOrganizationWebhookEndpointsPage,
    type WebhookCreateParams as WebhookCreateParams,
    type WebhookRetrieveParams as WebhookRetrieveParams,
    type WebhookUpdateParams as WebhookUpdateParams,
    type WebhookListParams as WebhookListParams,
    type WebhookDeleteParams as WebhookDeleteParams,
    type WebhookRegenerateSigningSecretParams as WebhookRegenerateSigningSecretParams,
  };

  export { Apps as Apps };

  export { ClaudeCode as ClaudeCode };

  export {
    ClaudeTag as ClaudeTag,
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
}

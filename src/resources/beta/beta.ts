import { APIResource } from '../../core/resource';
import * as DeploymentRunsAPI from './deployment-runs';
import {
  BetaManagedAgentsAgentArchivedRunError,
  BetaManagedAgentsAgentArchivedRunErrorObject,
  BetaManagedAgentsDeploymentRun,
  BetaManagedAgentsDeploymentRunsPageCursor,
  BetaManagedAgentsEnvironmentArchivedRunError,
  BetaManagedAgentsEnvironmentArchivedRunErrorObject,
  BetaManagedAgentsEnvironmentNotFoundRunError,
  BetaManagedAgentsEnvironmentNotFoundRunErrorObject,
  BetaManagedAgentsFileNotFoundRunError,
  BetaManagedAgentsFileNotFoundRunErrorObject,
  BetaManagedAgentsMCPEgressBlockedRunError,
  BetaManagedAgentsMCPEgressBlockedRunErrorObject,
  BetaManagedAgentsManualTriggerContext,
  BetaManagedAgentsMemoryStoreArchivedRunError,
  BetaManagedAgentsMemoryStoreArchivedRunErrorObject,
  BetaManagedAgentsOrganizationDisabledRunError,
  BetaManagedAgentsOrganizationDisabledRunErrorObject,
  BetaManagedAgentsScheduleTriggerContext,
  BetaManagedAgentsSelfHostedResourcesUnsupportedRunError,
  BetaManagedAgentsSelfHostedResourcesUnsupportedRunErrorObject,
  BetaManagedAgentsSessionCreationRejectedRunError,
  BetaManagedAgentsSessionCreationRejectedRunErrorObject,
  BetaManagedAgentsSessionRateLimitedRunError,
  BetaManagedAgentsSessionRateLimitedRunErrorObject,
  BetaManagedAgentsSessionResourceNotFoundRunError,
  BetaManagedAgentsSessionResourceNotFoundRunErrorObject,
  BetaManagedAgentsSkillNotFoundRunError,
  BetaManagedAgentsSkillNotFoundRunErrorObject,
  BetaManagedAgentsTriggerContext,
  BetaManagedAgentsTriggerType,
  BetaManagedAgentsUnknownRunError,
  BetaManagedAgentsUnknownRunErrorObject,
  BetaManagedAgentsVaultArchivedRunError,
  BetaManagedAgentsVaultArchivedRunErrorObject,
  BetaManagedAgentsVaultNotFoundRunError,
  BetaManagedAgentsVaultNotFoundRunErrorObject,
  BetaManagedAgentsWorkspaceArchivedRunError,
  BetaManagedAgentsWorkspaceArchivedRunErrorObject,
  DeploymentRunListParams,
  DeploymentRunRetrieveParams,
  DeploymentRuns,
} from './deployment-runs';
import * as DeploymentsAPI from './deployments';
import {
  BetaManagedAgentsAgentArchivedDeploymentPausedReasonError,
  BetaManagedAgentsAgentArchivedDeploymentPausedReasonErrorObject,
  BetaManagedAgentsCronSchedule,
  BetaManagedAgentsCronScheduleParams,
  BetaManagedAgentsDeployment,
  BetaManagedAgentsDeploymentInitialEvent,
  BetaManagedAgentsDeploymentInitialEventParams,
  BetaManagedAgentsDeploymentPausedReason,
  BetaManagedAgentsDeploymentPausedReasonError,
  BetaManagedAgentsDeploymentPausedReasonErrorObject,
  BetaManagedAgentsDeploymentStatus,
  BetaManagedAgentsDeploymentSystemMessageEvent,
  BetaManagedAgentsDeploymentUserDefineOutcomeEvent,
  BetaManagedAgentsDeploymentUserMessageEvent,
  BetaManagedAgentsDeploymentsPageCursor,
  BetaManagedAgentsEnvironmentArchivedDeploymentPausedReasonError,
  BetaManagedAgentsEnvironmentArchivedDeploymentPausedReasonErrorObject,
  BetaManagedAgentsEnvironmentNotFoundDeploymentPausedReasonError,
  BetaManagedAgentsEnvironmentNotFoundDeploymentPausedReasonErrorObject,
  BetaManagedAgentsErrorDeploymentPausedReason,
  BetaManagedAgentsFileNotFoundDeploymentPausedReasonError,
  BetaManagedAgentsFileNotFoundDeploymentPausedReasonErrorObject,
  BetaManagedAgentsFileResourceConfig,
  BetaManagedAgentsGitHubRepositoryResourceConfig,
  BetaManagedAgentsMCPEgressBlockedDeploymentPausedReasonError,
  BetaManagedAgentsMCPEgressBlockedDeploymentPausedReasonErrorObject,
  BetaManagedAgentsManualDeploymentPausedReason,
  BetaManagedAgentsMemoryStoreArchivedDeploymentPausedReasonError,
  BetaManagedAgentsMemoryStoreArchivedDeploymentPausedReasonErrorObject,
  BetaManagedAgentsMemoryStoreResourceConfig,
  BetaManagedAgentsOrganizationDisabledDeploymentPausedReasonError,
  BetaManagedAgentsOrganizationDisabledDeploymentPausedReasonErrorObject,
  BetaManagedAgentsSchedule,
  BetaManagedAgentsScheduleParams,
  BetaManagedAgentsSelfHostedResourcesUnsupportedDeploymentPausedReasonError,
  BetaManagedAgentsSelfHostedResourcesUnsupportedDeploymentPausedReasonErrorObject,
  BetaManagedAgentsSessionResourceConfig,
  BetaManagedAgentsSessionResourceNotFoundDeploymentPausedReasonError,
  BetaManagedAgentsSessionResourceNotFoundDeploymentPausedReasonErrorObject,
  BetaManagedAgentsSkillNotFoundDeploymentPausedReasonError,
  BetaManagedAgentsSkillNotFoundDeploymentPausedReasonErrorObject,
  BetaManagedAgentsUnknownDeploymentPausedReasonError,
  BetaManagedAgentsUnknownDeploymentPausedReasonErrorObject,
  BetaManagedAgentsVaultArchivedDeploymentPausedReasonError,
  BetaManagedAgentsVaultArchivedDeploymentPausedReasonErrorObject,
  BetaManagedAgentsVaultNotFoundDeploymentPausedReasonError,
  BetaManagedAgentsVaultNotFoundDeploymentPausedReasonErrorObject,
  BetaManagedAgentsWorkspaceArchivedDeploymentPausedReasonError,
  BetaManagedAgentsWorkspaceArchivedDeploymentPausedReasonErrorObject,
  DeploymentArchiveParams,
  DeploymentCreateParams,
  DeploymentListParams,
  DeploymentPauseParams,
  DeploymentRetrieveParams,
  DeploymentRunParams,
  DeploymentUnpauseParams,
  DeploymentUpdateParams,
  Deployments,
} from './deployments';
import * as DreamsAPI from './dreams';
import {
  BetaDream,
  BetaDreamError,
  BetaDreamErrorObject,
  BetaDreamInput,
  BetaDreamMemoryStoreInput,
  BetaDreamMemoryStoreOutput,
  BetaDreamModelConfig,
  BetaDreamModelConfigParam,
  BetaDreamOutput,
  BetaDreamSessionsInput,
  BetaDreamStatus,
  BetaDreamUsage,
  BetaDreamingError,
  BetaDreamingErrorObject,
  BetaDreamsPageCursor,
  BetaOutputBehavior,
  BetaOutputBehaviorCreateNew,
  BetaOutputBehaviorUpdateExisting,
  BetaTargetStoreHeldError,
  BetaTargetStoreHeldErrorObject,
  DreamArchiveParams,
  DreamCancelParams,
  DreamCreateParams,
  DreamListParams,
  DreamRetrieveParams,
  Dreams,
} from './dreams';
import * as FilesAPI from './files';
import {
  BetaDeletedFile,
  BetaFileMetadata,
  BetaFileMetadataPageCursor,
  BetaFileScope,
  FileDeleteParams,
  FileDownloadParams,
  FileListParams,
  FileRetrieveMetadataParams,
  FileUploadParams,
  Files,
} from './files';
import * as ModelsAPI from './models';
import {
  BetaCapabilitySupport,
  BetaCompactionCapability,
  BetaContextManagementCapability,
  BetaEffortCapability,
  BetaModelCapabilities,
  BetaModelInfo,
  BetaModelInfosPage,
  BetaModelLine,
  BetaServerToolsCapability,
  BetaThinkingCapability,
  BetaThinkingTypes,
  ModelListParams,
  ModelRetrieveParams,
  Models,
} from './models';
import * as WebhooksAPI from './webhooks';
import {
  BetaWebhookAgentArchivedEventData,
  BetaWebhookAgentCreatedEventData,
  BetaWebhookAgentDeletedEventData,
  BetaWebhookAgentUpdatedEventData,
  BetaWebhookDeploymentArchivedEventData,
  BetaWebhookDeploymentCreatedEventData,
  BetaWebhookDeploymentDeletedEventData,
  BetaWebhookDeploymentPausedEventData,
  BetaWebhookDeploymentRunFailedEventData,
  BetaWebhookDeploymentRunStartedEventData,
  BetaWebhookDeploymentRunSucceededEventData,
  BetaWebhookDeploymentUnpausedEventData,
  BetaWebhookDeploymentUpdatedEventData,
  BetaWebhookEnvironmentArchivedEventData,
  BetaWebhookEnvironmentCreatedEventData,
  BetaWebhookEnvironmentDeletedEventData,
  BetaWebhookEnvironmentUpdatedEventData,
  BetaWebhookEvent,
  BetaWebhookEventData,
  BetaWebhookExternalKeyFailedEventData,
  BetaWebhookExternalKeyRecoveredEventData,
  BetaWebhookExternalStorageFailedEventData,
  BetaWebhookExternalStorageRecoveredEventData,
  BetaWebhookMemoryStoreArchivedEventData,
  BetaWebhookMemoryStoreCreatedEventData,
  BetaWebhookMemoryStoreDeletedEventData,
  BetaWebhookSessionArchivedEventData,
  BetaWebhookSessionBudgetReachedEventData,
  BetaWebhookSessionCreatedEventData,
  BetaWebhookSessionDeletedEventData,
  BetaWebhookSessionIdledEventData,
  BetaWebhookSessionOutcomeEvaluationEndedEventData,
  BetaWebhookSessionPendingEventData,
  BetaWebhookSessionRequiresActionEventData,
  BetaWebhookSessionRunningEventData,
  BetaWebhookSessionStatusIdledEventData,
  BetaWebhookSessionStatusRescheduledEventData,
  BetaWebhookSessionStatusRunStartedEventData,
  BetaWebhookSessionStatusTerminatedEventData,
  BetaWebhookSessionThreadCreatedEventData,
  BetaWebhookSessionThreadIdledEventData,
  BetaWebhookSessionThreadTerminatedEventData,
  BetaWebhookSessionUpdatedEventData,
  BetaWebhookUserProfileEnforcementActionOpenedEventData,
  BetaWebhookUserProfileEnforcementActionResolvedEventData,
  BetaWebhookUserProfileProgramStatusUpdatedEventData,
  BetaWebhookVaultArchivedEventData,
  BetaWebhookVaultCreatedEventData,
  BetaWebhookVaultCredentialArchivedEventData,
  BetaWebhookVaultCredentialCreatedEventData,
  BetaWebhookVaultCredentialDeletedEventData,
  BetaWebhookVaultCredentialRefreshFailedEventData,
  BetaWebhookVaultDeletedEventData,
  UnwrapWebhookEvent,
  Webhooks,
} from './webhooks';
import * as AgentsAPI from './agents/agents';
import {
  AgentArchiveParams,
  AgentCreateParams,
  AgentListParams,
  AgentRetrieveParams,
  AgentUpdateParams,
  Agents,
  BetaManagedAgentsAWSRoleExecutionIdentity,
  BetaManagedAgentsAWSRoleExecutionIdentityParams,
  BetaManagedAgentsAdvisor,
  BetaManagedAgentsAgent,
  BetaManagedAgentsAgentReference,
  BetaManagedAgentsAgentToolConfig,
  BetaManagedAgentsAgentToolConfigParams,
  BetaManagedAgentsAgentToolset20260401,
  BetaManagedAgentsAgentToolset20260401BashInput,
  BetaManagedAgentsAgentToolset20260401EditInput,
  BetaManagedAgentsAgentToolset20260401GlobInput,
  BetaManagedAgentsAgentToolset20260401GrepInput,
  BetaManagedAgentsAgentToolset20260401Params,
  BetaManagedAgentsAgentToolset20260401ReadInput,
  BetaManagedAgentsAgentToolset20260401WriteInput,
  BetaManagedAgentsAgentToolsetDefaultConfig,
  BetaManagedAgentsAgentToolsetDefaultConfigParams,
  BetaManagedAgentsAgentsPageCursor,
  BetaManagedAgentsAlwaysAllowPolicy,
  BetaManagedAgentsAlwaysAskPolicy,
  BetaManagedAgentsAnthropicSkill,
  BetaManagedAgentsAnthropicSkillParams,
  BetaManagedAgentsAutoPolicy,
  BetaManagedAgentsBashToolConfig,
  BetaManagedAgentsBashToolConfigParams,
  BetaManagedAgentsCustomSkill,
  BetaManagedAgentsCustomSkillParams,
  BetaManagedAgentsCustomTool,
  BetaManagedAgentsCustomToolInputSchema,
  BetaManagedAgentsCustomToolParams,
  BetaManagedAgentsEditToolConfig,
  BetaManagedAgentsEditToolConfigParams,
  BetaManagedAgentsEffortHigh,
  BetaManagedAgentsEffortLow,
  BetaManagedAgentsEffortMax,
  BetaManagedAgentsEffortMedium,
  BetaManagedAgentsEffortXhigh,
  BetaManagedAgentsExecutionIdentity,
  BetaManagedAgentsExecutionIdentityParams,
  BetaManagedAgentsGlobToolConfig,
  BetaManagedAgentsGlobToolConfigParams,
  BetaManagedAgentsGrepToolConfig,
  BetaManagedAgentsGrepToolConfigParams,
  BetaManagedAgentsMCPServerURLDefinition,
  BetaManagedAgentsMCPToolConfig,
  BetaManagedAgentsMCPToolConfigParams,
  BetaManagedAgentsMCPToolset,
  BetaManagedAgentsMCPToolsetDefaultConfig,
  BetaManagedAgentsMCPToolsetDefaultConfigParams,
  BetaManagedAgentsMCPToolsetParams,
  BetaManagedAgentsModel,
  BetaManagedAgentsModelConfig,
  BetaManagedAgentsModelConfigParams,
  BetaManagedAgentsMultiagent20261001,
  BetaManagedAgentsMultiagent20261001Params,
  BetaManagedAgentsMultiagentAdvisor,
  BetaManagedAgentsMultiagentAdvisorDisabled,
  BetaManagedAgentsMultiagentAdvisorDisabledParams,
  BetaManagedAgentsMultiagentAdvisorEnabled,
  BetaManagedAgentsMultiagentAdvisorEnabledParams,
  BetaManagedAgentsMultiagentAdvisorParams,
  BetaManagedAgentsMultiagentCoordinator,
  BetaManagedAgentsMultiagentCoordinatorParams,
  BetaManagedAgentsMultiagentInlineAgents,
  BetaManagedAgentsMultiagentInlineAgentsDisabled,
  BetaManagedAgentsMultiagentInlineAgentsDisabledParams,
  BetaManagedAgentsMultiagentInlineAgentsEnabled,
  BetaManagedAgentsMultiagentInlineAgentsEnabledParams,
  BetaManagedAgentsMultiagentInlineAgentsParams,
  BetaManagedAgentsMultiagentPredefinedAgentParams,
  BetaManagedAgentsMultiagentSelfParams,
  BetaManagedAgentsMultiagentSubagents,
  BetaManagedAgentsMultiagentSubagentsDisabled,
  BetaManagedAgentsMultiagentSubagentsDisabledParams,
  BetaManagedAgentsMultiagentSubagentsEnabled,
  BetaManagedAgentsMultiagentSubagentsEnabledParams,
  BetaManagedAgentsMultiagentSubagentsParams,
  BetaManagedAgentsMultiagentWorkflows,
  BetaManagedAgentsMultiagentWorkflowsDisabled,
  BetaManagedAgentsMultiagentWorkflowsDisabledParams,
  BetaManagedAgentsMultiagentWorkflowsEnabled,
  BetaManagedAgentsMultiagentWorkflowsEnabledParams,
  BetaManagedAgentsMultiagentWorkflowsParams,
  BetaManagedAgentsReadToolConfig,
  BetaManagedAgentsReadToolConfigParams,
  BetaManagedAgentsServiceAccountExecutionIdentity,
  BetaManagedAgentsServiceAccountExecutionIdentityParams,
  BetaManagedAgentsSessionThreadAgent,
  BetaManagedAgentsSkillParams,
  BetaManagedAgentsURLMCPServerParams,
  BetaManagedAgentsUserLocation,
  BetaManagedAgentsWebFetchToolConfig,
  BetaManagedAgentsWebFetchToolConfigParams,
  BetaManagedAgentsWebFetchURLSourceAll,
  BetaManagedAgentsWebFetchURLSourceExcept,
  BetaManagedAgentsWebFetchURLSourceNone,
  BetaManagedAgentsWebFetchURLSourceOnly,
  BetaManagedAgentsWebFetchURLSourceShorthand,
  BetaManagedAgentsWebFetchURLSourceToolFilter,
  BetaManagedAgentsWebFetchURLSourceToolFilterParams,
  BetaManagedAgentsWebFetchURLSourceToolReference,
  BetaManagedAgentsWebFetchURLSourceUserInput,
  BetaManagedAgentsWebFetchURLSourceUserInputParams,
  BetaManagedAgentsWebFetchURLSources,
  BetaManagedAgentsWebFetchURLSourcesParams,
  BetaManagedAgentsWebSearchToolConfig,
  BetaManagedAgentsWebSearchToolConfigParams,
  BetaManagedAgentsWriteToolConfig,
  BetaManagedAgentsWriteToolConfigParams,
} from './agents/agents';
import * as ComplianceAPI from './compliance/compliance';
import { Compliance } from './compliance/compliance';
import * as EnvironmentsAPI from './environments/environments';
import {
  BetaCloudConfig,
  BetaCloudConfigParams,
  BetaEnvironment,
  BetaEnvironmentArchivedError,
  BetaEnvironmentArchivedErrorDetails,
  BetaEnvironmentCreateDisabledError,
  BetaEnvironmentCreateDisabledErrorDetails,
  BetaEnvironmentDeleteResponse,
  BetaEnvironmentNotFoundError,
  BetaEnvironmentNotFoundErrorDetails,
  BetaEnvironmentUpdateDisabledError,
  BetaEnvironmentUpdateDisabledErrorDetails,
  BetaEnvironmentsPageCursor,
  BetaInvalidConfigTypeChangeError,
  BetaInvalidConfigTypeChangeErrorDetails,
  BetaInvalidMetadataError,
  BetaInvalidMetadataErrorDetails,
  BetaLimitedNetwork,
  BetaLimitedNetworkParams,
  BetaPackages,
  BetaPackagesParams,
  BetaSelfHostedConfig,
  BetaSelfHostedConfigParams,
  BetaUnrestrictedNetwork,
  EnvironmentArchiveParams,
  EnvironmentCreateParams,
  EnvironmentDeleteParams,
  EnvironmentListParams,
  EnvironmentRetrieveParams,
  EnvironmentUpdateParams,
  Environments,
} from './environments/environments';
import * as MemoryStoresAPI from './memory-stores/memory-stores';
import {
  BetaManagedAgentsDeletedMemoryStore,
  BetaManagedAgentsMemoryStore,
  BetaManagedAgentsMemoryStoresPageCursor,
  MemoryStoreArchiveParams,
  MemoryStoreCreateParams,
  MemoryStoreDeleteParams,
  MemoryStoreListParams,
  MemoryStoreRetrieveParams,
  MemoryStoreUpdateParams,
  MemoryStores,
} from './memory-stores/memory-stores';
import * as MessagesAPI from './messages/messages';
import {
  BetaAdvisorMessageIterationUsage,
  BetaAdvisorRedactedResultBlock,
  BetaAdvisorRedactedResultBlockParam,
  BetaAdvisorResultBlock,
  BetaAdvisorResultBlockParam,
  BetaAdvisorTool20260301,
  BetaAdvisorToolResultBlock,
  BetaAdvisorToolResultBlockParam,
  BetaAdvisorToolResultError,
  BetaAdvisorToolResultErrorObject,
  BetaAdvisorToolResultErrorParam,
  BetaAllThinkingTurns,
  BetaAssistantMessageParam,
  BetaBase64ImageSource,
  BetaBase64PDFBlock,
  BetaBase64PDFSource,
  BetaBashCodeExecutionOutputBlock,
  BetaBashCodeExecutionOutputBlockParam,
  BetaBashCodeExecutionResultBlock,
  BetaBashCodeExecutionResultBlockParam,
  BetaBashCodeExecutionToolResultBlock,
  BetaBashCodeExecutionToolResultBlockParam,
  BetaBashCodeExecutionToolResultError,
  BetaBashCodeExecutionToolResultErrorObject,
  BetaBashCodeExecutionToolResultErrorParam,
  BetaBillTo,
  BetaBillingPolicy,
  BetaBrowserClickTarget,
  BetaBrowserCloseTabConfig,
  BetaBrowserCloseTabInput,
  BetaBrowserCloseTabToolUseBlock,
  BetaBrowserCoordinateTarget,
  BetaBrowserDoubleClickConfig,
  BetaBrowserDoubleClickInput,
  BetaBrowserDoubleClickToolUseBlock,
  BetaBrowserFileUploadConfig,
  BetaBrowserFileUploadInput,
  BetaBrowserFileUploadToolUseBlock,
  BetaBrowserFindConfig,
  BetaBrowserFindInput,
  BetaBrowserFindToolUseBlock,
  BetaBrowserFormInputConfig,
  BetaBrowserFormInputInput,
  BetaBrowserFormInputToolUseBlock,
  BetaBrowserFormInputValue,
  BetaBrowserGetPageTextConfig,
  BetaBrowserGetPageTextInput,
  BetaBrowserGetPageTextToolUseBlock,
  BetaBrowserHoldKeyConfig,
  BetaBrowserHoldKeyInput,
  BetaBrowserHoldKeyToolUseBlock,
  BetaBrowserHoverConfig,
  BetaBrowserHoverInput,
  BetaBrowserHoverToolUseBlock,
  BetaBrowserJavascriptExecConfig,
  BetaBrowserJavascriptExecInput,
  BetaBrowserJavascriptExecToolUseBlock,
  BetaBrowserKeyConfig,
  BetaBrowserKeyInput,
  BetaBrowserKeyToolUseBlock,
  BetaBrowserLeftClickConfig,
  BetaBrowserLeftClickDragConfig,
  BetaBrowserLeftClickDragInput,
  BetaBrowserLeftClickDragToolUseBlock,
  BetaBrowserLeftClickInput,
  BetaBrowserLeftClickToolUseBlock,
  BetaBrowserLeftMouseDownConfig,
  BetaBrowserLeftMouseDownInput,
  BetaBrowserLeftMouseDownToolUseBlock,
  BetaBrowserLeftMouseUpConfig,
  BetaBrowserLeftMouseUpInput,
  BetaBrowserLeftMouseUpToolUseBlock,
  BetaBrowserListTabsConfig,
  BetaBrowserListTabsInput,
  BetaBrowserListTabsToolUseBlock,
  BetaBrowserMemberInput,
  BetaBrowserMemberName,
  BetaBrowserMiddleClickConfig,
  BetaBrowserMiddleClickInput,
  BetaBrowserMiddleClickToolUseBlock,
  BetaBrowserMouseMoveConfig,
  BetaBrowserMouseMoveInput,
  BetaBrowserMouseMoveToolUseBlock,
  BetaBrowserNavigateConfig,
  BetaBrowserNavigateInput,
  BetaBrowserNavigateToolUseBlock,
  BetaBrowserNewTabConfig,
  BetaBrowserNewTabInput,
  BetaBrowserNewTabToolUseBlock,
  BetaBrowserReadConsoleConfig,
  BetaBrowserReadConsoleInput,
  BetaBrowserReadConsoleToolUseBlock,
  BetaBrowserReadNetworkConfig,
  BetaBrowserReadNetworkInput,
  BetaBrowserReadNetworkToolUseBlock,
  BetaBrowserReadPageConfig,
  BetaBrowserReadPageFilter,
  BetaBrowserReadPageInput,
  BetaBrowserReadPageToolUseBlock,
  BetaBrowserRefTarget,
  BetaBrowserRightClickConfig,
  BetaBrowserRightClickInput,
  BetaBrowserRightClickToolUseBlock,
  BetaBrowserScreenshotConfig,
  BetaBrowserScreenshotInput,
  BetaBrowserScreenshotToolUseBlock,
  BetaBrowserScrollConfig,
  BetaBrowserScrollDirection,
  BetaBrowserScrollInput,
  BetaBrowserScrollToConfig,
  BetaBrowserScrollToInput,
  BetaBrowserScrollToToolUseBlock,
  BetaBrowserScrollToolUseBlock,
  BetaBrowserStateBlockParam,
  BetaBrowserStateChange,
  BetaBrowserStateChangeDownloadCompleted,
  BetaBrowserStateChangeDownloadFailed,
  BetaBrowserStateChangeDownloadStarted,
  BetaBrowserStateChangeTabOpened,
  BetaBrowserStateTabEntry,
  BetaBrowserSwitchTabConfig,
  BetaBrowserSwitchTabInput,
  BetaBrowserSwitchTabToolUseBlock,
  BetaBrowserToolUseBlock,
  BetaBrowserToolset20260801,
  BetaBrowserToolsetConfigs,
  BetaBrowserTripleClickConfig,
  BetaBrowserTripleClickInput,
  BetaBrowserTripleClickToolUseBlock,
  BetaBrowserTypeConfig,
  BetaBrowserTypeInput,
  BetaBrowserTypeToolUseBlock,
  BetaBrowserWaitConfig,
  BetaBrowserWaitInput,
  BetaBrowserWaitToolUseBlock,
  BetaBrowserZoomConfig,
  BetaBrowserZoomInput,
  BetaBrowserZoomToolUseBlock,
  BetaCacheControlEphemeral,
  BetaCacheCreation,
  BetaCacheMissMessagesChanged,
  BetaCacheMissModelChanged,
  BetaCacheMissPreviousMessageNotFound,
  BetaCacheMissReason,
  BetaCacheMissSystemChanged,
  BetaCacheMissToolsChanged,
  BetaCacheMissUnavailable,
  BetaCitationCharLocation,
  BetaCitationCharLocationParam,
  BetaCitationConfig,
  BetaCitationContentBlockLocation,
  BetaCitationContentBlockLocationParam,
  BetaCitationPageLocation,
  BetaCitationPageLocationParam,
  BetaCitationSearchResultLocation,
  BetaCitationSearchResultLocationParam,
  BetaCitationWebSearchResultLocationParam,
  BetaCitationsConfigParam,
  BetaCitationsDelta,
  BetaCitationsWebSearchResultLocation,
  BetaClearThinking20251015Edit,
  BetaClearThinking20251015EditResponse,
  BetaClearToolUses20250919Edit,
  BetaClearToolUses20250919EditResponse,
  BetaClientToolUnion,
  BetaCodeExecutionOutputBlock,
  BetaCodeExecutionOutputBlockParam,
  BetaCodeExecutionResultBlock,
  BetaCodeExecutionResultBlockParam,
  BetaCodeExecutionTool20250522,
  BetaCodeExecutionTool20250825,
  BetaCodeExecutionTool20260120,
  BetaCodeExecutionTool20260521,
  BetaCodeExecutionToolResultBlock,
  BetaCodeExecutionToolResultBlockContent,
  BetaCodeExecutionToolResultBlockParam,
  BetaCodeExecutionToolResultBlockParamContent,
  BetaCodeExecutionToolResultError,
  BetaCodeExecutionToolResultErrorCode,
  BetaCodeExecutionToolResultErrorObject,
  BetaCodeExecutionToolResultErrorParam,
  BetaCompact20260112Edit,
  BetaCompactionBlock,
  BetaCompactionBlockParam,
  BetaCompactionConfig,
  BetaCompactionContentBlockDelta,
  BetaCompactionIterationUsage,
  BetaCompactionStopDetails,
  BetaComputerCursorPositionConfig,
  BetaComputerCursorPositionInput,
  BetaComputerCursorPositionToolUseBlock,
  BetaComputerDoubleClickConfig,
  BetaComputerDoubleClickInput,
  BetaComputerDoubleClickToolUseBlock,
  BetaComputerHoldKeyConfig,
  BetaComputerHoldKeyInput,
  BetaComputerHoldKeyToolUseBlock,
  BetaComputerKeyConfig,
  BetaComputerKeyInput,
  BetaComputerKeyToolUseBlock,
  BetaComputerLeftClickConfig,
  BetaComputerLeftClickDragConfig,
  BetaComputerLeftClickDragInput,
  BetaComputerLeftClickDragToolUseBlock,
  BetaComputerLeftClickInput,
  BetaComputerLeftClickToolUseBlock,
  BetaComputerLeftMouseDownConfig,
  BetaComputerLeftMouseDownInput,
  BetaComputerLeftMouseDownToolUseBlock,
  BetaComputerLeftMouseUpConfig,
  BetaComputerLeftMouseUpInput,
  BetaComputerLeftMouseUpToolUseBlock,
  BetaComputerMemberInput,
  BetaComputerMemberName,
  BetaComputerMiddleClickConfig,
  BetaComputerMiddleClickInput,
  BetaComputerMiddleClickToolUseBlock,
  BetaComputerMouseMoveConfig,
  BetaComputerMouseMoveInput,
  BetaComputerMouseMoveToolUseBlock,
  BetaComputerRightClickConfig,
  BetaComputerRightClickInput,
  BetaComputerRightClickToolUseBlock,
  BetaComputerScreenshotConfig,
  BetaComputerScreenshotInput,
  BetaComputerScreenshotToolUseBlock,
  BetaComputerScrollConfig,
  BetaComputerScrollDirection,
  BetaComputerScrollInput,
  BetaComputerScrollToolUseBlock,
  BetaComputerToolUseBlock,
  BetaComputerToolset20260801,
  BetaComputerToolsetConfigs,
  BetaComputerTripleClickConfig,
  BetaComputerTripleClickInput,
  BetaComputerTripleClickToolUseBlock,
  BetaComputerTypeConfig,
  BetaComputerTypeInput,
  BetaComputerTypeToolUseBlock,
  BetaComputerWaitConfig,
  BetaComputerWaitInput,
  BetaComputerWaitToolUseBlock,
  BetaComputerZoomConfig,
  BetaComputerZoomInput,
  BetaComputerZoomToolUseBlock,
  BetaContainer,
  BetaContainerParams,
  BetaContainerSkill,
  BetaContainerUploadBlock,
  BetaContainerUploadBlockParam,
  BetaContentBlock,
  BetaContentBlockParam,
  BetaContentBlockSource,
  BetaContentBlockSourceContent,
  BetaContextManagementConfig,
  BetaContextManagementResponse,
  BetaCountTokensContextManagementResponse,
  BetaDiagnostics,
  BetaDiagnosticsParam,
  BetaDirectCaller,
  BetaDocumentBlock,
  BetaEncryptedCodeExecutionResultBlock,
  BetaEncryptedCodeExecutionResultBlockParam,
  BetaEndTurnStopDetails,
  BetaFallbackBlock,
  BetaFallbackBlockParam,
  BetaFallbackCreditNotApplied,
  BetaFallbackCreditRedeemed,
  BetaFallbackCreditTokenParam,
  BetaFallbackCreditUsage,
  BetaFallbackInfo,
  BetaFallbackInfoParam,
  BetaFallbackMessageIterationUsage,
  BetaFallbackParam,
  BetaFallbackRefusalTrigger,
  BetaFallbacksParam,
  BetaFileDocumentSource,
  BetaFileImageSource,
  BetaImageBlockParam,
  BetaImageTransformationsParam,
  BetaIncompleteContentBlock,
  BetaIncompleteMCPToolUseBlock,
  BetaIncompleteServerToolUseBlock,
  BetaIncompleteTextBlock,
  BetaIncompleteThinkingBlock,
  BetaIncompleteToolUseBlock,
  BetaInputJSONDelta,
  BetaJSONOutputFormat,
  BetaInputTokensClearAtLeast,
  BetaInputTokensTrigger,
  BetaInputTransformation,
  BetaIterationsUsage,
  BetaMCPTool,
  BetaMCPToolListingBlock,
  BetaMCPToolListingBlockParam,
  BetaMCPToolParam,
  BetaMCPToolResultBlock,
  BetaMCPToolResultContent,
  BetaMCPToolResultContentParam,
  BetaMCPToolResultImageBlock,
  BetaMCPToolResultImageBlockParam,
  BetaMCPToolUseBlock,
  BetaMCPToolUseBlockParam,
  BetaMCPToolset,
  BetaMaxTokensStopDetails,
  BetaMemoryTool20250818,
  BetaMemoryTool20250818Command,
  BetaMemoryTool20250818CreateCommand,
  BetaMemoryTool20250818DeleteCommand,
  BetaMemoryTool20250818InsertCommand,
  BetaMemoryTool20250818RenameCommand,
  BetaMemoryTool20250818StrReplaceCommand,
  BetaMemoryTool20250818ViewCommand,
  BetaMessage,
  BetaMessageContentParam,
  BetaMessageDeltaUsage,
  BetaMessageIterationUsage,
  BetaMessageParam,
  BetaMessageThreadParam,
  BetaMessageTokensCount,
  BetaMetadata,
  BetaModelContextWindowExceededStopDetails,
  BetaOutputConfig,
  BetaOutputTokensDetails,
  BetaPauseStopDetails,
  BetaPlainTextSource,
  BetaRawContentBlockDelta,
  BetaRawContentBlockDeltaEvent,
  BetaRawContentBlockStartEvent,
  BetaRawContentBlockStopEvent,
  BetaRawMessageDeltaEvent,
  BetaRawMessageStartEvent,
  BetaRawMessageStopEvent,
  BetaRawMessageStreamEvent,
  BetaRedactedThinkingBlock,
  BetaRedactedThinkingBlockParam,
  BetaRefusalStopDetails,
  BetaRefusalStopDetailsResumption,
  BetaRequestDocumentBlock,
  BetaRequestMCPServerToolConfiguration,
  BetaRequestMCPServerURLDefinition,
  BetaRequestMCPToolResultBlockParam,
  BetaRequestToolAdditionBlock,
  BetaRequestToolRemovalBlock,
  BetaResponseBrowserCloseTabToolUseBlock,
  BetaResponseBrowserDoubleClickToolUseBlock,
  BetaResponseBrowserFileUploadToolUseBlock,
  BetaResponseBrowserFindToolUseBlock,
  BetaResponseBrowserFormInputToolUseBlock,
  BetaResponseBrowserGetPageTextToolUseBlock,
  BetaResponseBrowserHoldKeyToolUseBlock,
  BetaResponseBrowserHoverToolUseBlock,
  BetaResponseBrowserJavascriptExecToolUseBlock,
  BetaResponseBrowserKeyToolUseBlock,
  BetaResponseBrowserLeftClickDragToolUseBlock,
  BetaResponseBrowserLeftClickToolUseBlock,
  BetaResponseBrowserLeftMouseDownToolUseBlock,
  BetaResponseBrowserLeftMouseUpToolUseBlock,
  BetaResponseBrowserListTabsToolUseBlock,
  BetaResponseBrowserMiddleClickToolUseBlock,
  BetaResponseBrowserMouseMoveToolUseBlock,
  BetaResponseBrowserNavigateToolUseBlock,
  BetaResponseBrowserNewTabToolUseBlock,
  BetaResponseBrowserReadConsoleToolUseBlock,
  BetaResponseBrowserReadNetworkToolUseBlock,
  BetaResponseBrowserReadPageToolUseBlock,
  BetaResponseBrowserRightClickToolUseBlock,
  BetaResponseBrowserScreenshotToolUseBlock,
  BetaResponseBrowserScrollToToolUseBlock,
  BetaResponseBrowserScrollToolUseBlock,
  BetaResponseBrowserSwitchTabToolUseBlock,
  BetaResponseBrowserToolUseBlock,
  BetaResponseBrowserTripleClickToolUseBlock,
  BetaResponseBrowserTypeToolUseBlock,
  BetaResponseBrowserWaitToolUseBlock,
  BetaResponseBrowserZoomToolUseBlock,
  BetaResponseComputerCursorPositionToolUseBlock,
  BetaResponseComputerDoubleClickToolUseBlock,
  BetaResponseComputerHoldKeyToolUseBlock,
  BetaResponseComputerKeyToolUseBlock,
  BetaResponseComputerLeftClickDragToolUseBlock,
  BetaResponseComputerLeftClickToolUseBlock,
  BetaResponseComputerLeftMouseDownToolUseBlock,
  BetaResponseComputerLeftMouseUpToolUseBlock,
  BetaResponseComputerMiddleClickToolUseBlock,
  BetaResponseComputerMouseMoveToolUseBlock,
  BetaResponseComputerRightClickToolUseBlock,
  BetaResponseComputerScreenshotToolUseBlock,
  BetaResponseComputerScrollToolUseBlock,
  BetaResponseComputerToolUseBlock,
  BetaResponseComputerTripleClickToolUseBlock,
  BetaResponseComputerTypeToolUseBlock,
  BetaResponseComputerWaitToolUseBlock,
  BetaResponseComputerZoomToolUseBlock,
  BetaResponseTool,
  BetaResponseToolAdditionBlock,
  BetaResponseToolChangeMCPToolReference,
  BetaResponseToolChangeMCPToolsetReference,
  BetaResponseToolChangeToolReference,
  BetaResponseToolInputSchema,
  BetaResponseToolRemovalBlock,
  BetaResponseToolUnion,
  BetaResponseToolUseBlockUnion,
  BetaResumptionAvailable,
  BetaResumptionAvailableOnOtherModel,
  BetaResumptionDisabled,
  BetaResumptionEnabled,
  BetaResumptionParam,
  BetaResumptionRequestChangedError,
  BetaResumptionRequestChangedErrorDetails,
  BetaResumptionTokenCheckUnavailableError,
  BetaResumptionTokenCheckUnavailableErrorDetails,
  BetaResumptionTokenInvalidError,
  BetaResumptionTokenInvalidErrorDetails,
  BetaResumptionTokenRequiredError,
  BetaResumptionTokenRequiredErrorDetails,
  BetaResumptionTokenUnusableError,
  BetaResumptionTokenUnusableErrorDetails,
  BetaResumptionUnavailable,
  BetaSchemaEnforcementFailedStopDetails,
  BetaSearchResultBlockParam,
  BetaServerTimeoutStopDetails,
  BetaServerToolCaller,
  BetaServerToolCaller20260120,
  BetaServerToolUsage,
  BetaServerToolUseBlock,
  BetaServerToolUseBlockParam,
  BetaSignatureDelta,
  BetaSkillParams,
  BetaStopDetails,
  BetaStopDetailsResumption,
  BetaStopReason,
  BetaStopSequenceStopDetails,
  BetaSummarizeCompaction,
  BetaSystemMessageOutputConfig,
  BetaSystemMessageParam,
  BetaTextBlock,
  BetaTextBlockParam,
  BetaTextCitation,
  BetaTextCitationParam,
  BetaTextDelta,
  BetaTextEditorCodeExecutionCreateResultBlock,
  BetaTextEditorCodeExecutionCreateResultBlockParam,
  BetaTextEditorCodeExecutionStrReplaceResultBlock,
  BetaTextEditorCodeExecutionStrReplaceResultBlockParam,
  BetaTextEditorCodeExecutionToolResultBlock,
  BetaTextEditorCodeExecutionToolResultBlockParam,
  BetaTextEditorCodeExecutionToolResultError,
  BetaTextEditorCodeExecutionToolResultErrorObject,
  BetaTextEditorCodeExecutionToolResultErrorParam,
  BetaTextEditorCodeExecutionViewResultBlock,
  BetaTextEditorCodeExecutionViewResultBlockParam,
  BetaThinkingBlock,
  BetaThinkingBlockBinding,
  BetaThinkingBlockParam,
  BetaThinkingConfigAdaptive,
  BetaThinkingConfigBetweenTools,
  BetaThinkingConfigDisabled,
  BetaThinkingConfigEnabled,
  BetaThinkingConfigParam,
  BetaThinkingDelta,
  BetaThinkingDroppedInputTransformation,
  BetaThinkingMismatchAllowedInputTransformation,
  BetaThinkingPrefixMismatchBehavior,
  BetaThinkingTurns,
  BetaThreadContinueParams,
  BetaThreadCreateParams,
  BetaTokenTaskBudget,
  BetaTool,
  BetaToolBash20241022,
  BetaToolBash20250124,
  BetaToolChangeMCPToolReference,
  BetaToolChangeMCPToolsetReference,
  BetaToolChangeToolDefinition,
  BetaToolChangeToolDefinitionParam,
  BetaToolChangeToolReference,
  BetaToolChoice,
  BetaToolChoiceAny,
  BetaToolChoiceAuto,
  BetaToolChoiceNone,
  BetaToolChoiceTool,
  BetaToolComputerUse20241022,
  BetaToolComputerUse20250124,
  BetaToolComputerUse20251124,
  BetaToolReferenceBlock,
  BetaToolReferenceBlockParam,
  BetaToolResultBlockParam,
  BetaToolSearchToolResultError,
  BetaToolSearchToolResultErrorObject,
  BetaToolTextEditor20241022,
  BetaToolTextEditor20250124,
  BetaToolTextEditor20250429,
  BetaToolTextEditor20250728,
  BetaToolUnion,
  BetaToolUseBlock,
  BetaToolUseBlockParam,
  BetaToolUseCaller,
  BetaToolUseStopDetails,
  BetaToolUsesKeep,
  BetaToolUsesTrigger,
  BetaToolsetToolUseBlock,
  BetaURLImageSource,
  BetaURLPDFSource,
  BetaUsage,
  BetaUserLocation,
  BetaUserMessageParam,
  BetaWaitTool20261101,
  BetaWebFetchBlock,
  BetaWebFetchBlockParam,
  BetaWebFetchTool20250910,
  BetaWebFetchTool20260209,
  BetaWebFetchTool20260309,
  BetaWebFetchTool20260318,
  BetaWebFetchToolResultBlock,
  BetaWebFetchToolResultBlockParam,
  BetaWebFetchToolResultErrorBlock,
  BetaWebFetchToolResultErrorBlockParam,
  BetaWebFetchToolResultErrorCode,
  BetaWebFetchURLSourceAll,
  BetaWebFetchURLSourceExcept,
  BetaWebFetchURLSourceNone,
  BetaWebFetchURLSourceOnly,
  BetaWebFetchURLSourceToolReference,
  BetaWebFetchURLSources,
  BetaWebSearchResultBlock,
  BetaWebSearchResultBlockParam,
  BetaWebSearchTool20250305,
  BetaWebSearchTool20260209,
  BetaWebSearchTool20260318,
  BetaWebSearchToolRequestError,
  BetaWebSearchToolRequestErrorObject,
  BetaWebSearchToolResultBlock,
  BetaWebSearchToolResultBlockContent,
  BetaWebSearchToolResultBlockParam,
  BetaWebSearchToolResultBlockParamContent,
  BetaWebSearchToolResultError,
  BetaWebSearchToolResultErrorCode,
  BetaWebSearchToolResultErrorObject,
  MessageCountTokensParams,
  MessageCreateParams,
  MessageCreateParamsNonStreaming,
  MessageCreateParamsStreaming,
  Messages,
  BetaMCPToolConfig,
  BetaMCPToolDefaultConfig,
} from './messages/messages';
import * as OrganizationAPI from './organization/organization';
import {
  BetaApprovalRequiredError,
  BetaApprovalRequiredErrorDetails,
  BetaAuthorizationCheckUnavailableError,
  BetaAuthorizationCheckUnavailableErrorDetails,
  BetaHumanReviewNotAvailableError,
  BetaHumanReviewNotAvailableErrorDetails,
  BetaInvalidTagValueError,
  BetaInvalidTagValueErrorDetails,
  BetaLegalAttestationRequiredError,
  BetaLegalAttestationRequiredErrorDetails,
  BetaOrganization,
  BetaOrganizationNotEligibleError,
  BetaOrganizationNotEligibleErrorDetails,
  BetaOrganizationRole,
  BetaReportPageTooLargeError,
  BetaReportPageTooLargeErrorDetails,
  BetaTooManyReportGroupsError,
  BetaTooManyReportGroupsErrorDetails,
  Organization,
} from './organization/organization';
import * as SessionsAPI from './sessions/sessions';
import {
  BetaManagedAgentsAdvisorParams,
  BetaManagedAgentsAgentMessagePreview,
  BetaManagedAgentsAgentParams,
  BetaManagedAgentsAgentThinkingPreview,
  BetaManagedAgentsAgentWithOverridesParams,
  BetaManagedAgentsBranchCheckout,
  BetaManagedAgentsBudgetLimit,
  BetaManagedAgentsCacheCreationUsage,
  BetaManagedAgentsCommitCheckout,
  BetaManagedAgentsDeletedSession,
  BetaManagedAgentsDeltaContent,
  BetaManagedAgentsDeltaEvent,
  BetaManagedAgentsDeltaType,
  BetaManagedAgentsFileResourceParams,
  BetaManagedAgentsGitHubRepositoryResourceParams,
  BetaManagedAgentsMemoryStoreResourceParam,
  BetaManagedAgentsMultiagent,
  BetaManagedAgentsMultiagentParams,
  BetaManagedAgentsMultiagentRosterEntryParams,
  BetaManagedAgentsOutcomeEvaluationResource,
  BetaManagedAgentsServerToolUsage,
  BetaManagedAgentsSession,
  BetaManagedAgentsSessionAgent,
  BetaManagedAgentsSessionAgentUpdate,
  BetaManagedAgentsSessionAsyncTools,
  BetaManagedAgentsSessionAsyncToolsDisabled,
  BetaManagedAgentsSessionAsyncToolsDisabledParams,
  BetaManagedAgentsSessionAsyncToolsEnabled,
  BetaManagedAgentsSessionAsyncToolsEnabledParams,
  BetaManagedAgentsSessionAsyncToolsParams,
  BetaManagedAgentsSessionMultiagent,
  BetaManagedAgentsSessionMultiagent20261001,
  BetaManagedAgentsSessionMultiagentCoordinator,
  BetaManagedAgentsSessionMultiagentSubagents,
  BetaManagedAgentsSessionMultiagentSubagentsEnabled,
  BetaManagedAgentsSessionMultiagentWorkflows,
  BetaManagedAgentsSessionMultiagentWorkflowsEnabled,
  BetaManagedAgentsSessionStats,
  BetaManagedAgentsSessionUpdatedEvent,
  BetaManagedAgentsSessionUsage,
  BetaManagedAgentsSessionUsageEvent,
  BetaManagedAgentsSessionsBidirectionalPageCursor,
  BetaManagedAgentsStartEvent,
  BetaManagedAgentsStartEventPreview,
  BetaManagedAgentsSystemContentBlock,
  BetaManagedAgentsSystemMessageEvent,
  BetaManagedAgentsUserToolResultEvent,
  SessionArchiveParams,
  SessionCreateParams,
  SessionDeleteParams,
  SessionListParams,
  SessionRetrieveParams,
  SessionUpdateParams,
  Sessions,
} from './sessions/sessions';
import * as SkillsAPI from './skills/skills';
import {
  BetaDeletedSkill,
  BetaSkill,
  BetaSkillSource,
  BetaSkillsPageCursor,
  SkillCreateParams,
  SkillDeleteParams,
  SkillListParams,
  SkillRetrieveParams,
  Skills,
} from './skills/skills';
import * as TunnelsAPI from './tunnels/tunnels';
import {
  BetaTunnel,
  BetaTunnelToken,
  BetaTunnelsPageCursor,
  TunnelArchiveParams,
  TunnelCreateParams,
  TunnelListParams,
  TunnelRetrieveParams,
  TunnelRevealTokenParams,
  TunnelRotateTokenParams,
  Tunnels,
} from './tunnels/tunnels';
import * as UserProfilesAPI from './user-profiles/user-profiles';
import {
  BetaDeletedUserProfile,
  BetaUserProfile,
  BetaUserProfileCyberProgram,
  BetaUserProfileCyberRequirements,
  BetaUserProfileCyberTier,
  BetaUserProfileEfsFeature,
  BetaUserProfileEfsProgram,
  BetaUserProfileEnforcementAction,
  BetaUserProfileEnforcementActionBan,
  BetaUserProfileEnforcementActionNextStep,
  BetaUserProfileEnforcementActionReason,
  BetaUserProfileEnforcementActionRestriction,
  BetaUserProfileEnforcementStatus,
  BetaUserProfileEnrollmentURL,
  BetaUserProfileExternalUserDetails,
  BetaUserProfileExternalUserDetailsParams,
  BetaUserProfilePolicyAttestation,
  BetaUserProfilePolicyAttestationDefinition,
  BetaUserProfilePolicyAttestationListMatch,
  BetaUserProfilePolicyAttestationParams,
  BetaUserProfilePolicyAttestationUnspecified,
  BetaUserProfileProgramStatus,
  BetaUserProfilePrograms,
  BetaUserProfilesPageCursor,
  UserProfileCreateEnrollmentURLParams,
  UserProfileCreateParams,
  UserProfileDeleteParams,
  UserProfileListParams,
  UserProfileRetrieveParams,
  UserProfileUpdateParams,
  UserProfiles,
} from './user-profiles/user-profiles';
import * as VaultsAPI from './vaults/vaults';
import {
  BetaManagedAgentsDeletedVault,
  BetaManagedAgentsVault,
  BetaManagedAgentsVaultsPageCursor,
  VaultArchiveParams,
  VaultCreateParams,
  VaultDeleteParams,
  VaultListParams,
  VaultRetrieveParams,
  VaultUpdateParams,
  Vaults,
} from './vaults/vaults';
import { BadRequestError, ConflictError, PermissionDeniedError } from '../../core/error';

/**
 * The request is not supported for an organization that may use customer-managed
 * encryption keys.
 */
export class BetaCMEKNotRuledOutError extends BadRequestError {
  declare readonly errorCode: 'cmek_not_ruled_out';
  declare readonly details: BetaCMEKNotRuledOutErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCMEKNotRuledOutError';
}

/**
 * The request is not supported for an organization that uses customer-managed
 * encryption keys.
 */
export class BetaCMEKOperationUnsupportedError extends BadRequestError {
  declare readonly errorCode: 'cmek_operation_unsupported';
  declare readonly details: BetaCMEKOperationUnsupportedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCMEKOperationUnsupportedError';
}

/**
 * The update lets the credential match a request that it did not match before, or
 * changes a setting in `auth`, and leaves the secret out.
 */
export class BetaCredentialAuthRequiredError extends BadRequestError {
  declare readonly errorCode: 'credential_auth_required';
  declare readonly details: BetaCredentialAuthRequiredErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCredentialAuthRequiredError';
}

/**
 * The request includes a host that no credential may reach.
 */
export class BetaCredentialHostNotAllowedError extends BadRequestError {
  declare readonly errorCode: 'credential_host_not_allowed';
  declare readonly details: BetaCredentialHostNotAllowedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCredentialHostNotAllowedError';
}

/**
 * The organization has a network rule that blocks requests to a host in the
 * request or requires approval for them.
 */
export class BetaCredentialHostRestrictedError extends BadRequestError {
  declare readonly errorCode: 'credential_host_restricted';
  declare readonly details: BetaCredentialHostRestrictedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCredentialHostRestrictedError';
}

/**
 * The Bundle holds as many credentials as it can. Only a create returns this.
 */
export class BetaCredentialLimitExceededError extends BadRequestError {
  declare readonly errorCode: 'credential_limit_exceeded';
  declare readonly details: BetaCredentialLimitExceededErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCredentialLimitExceededError';
}

/**
 * The credential is read-only: it is changed in claude.ai.
 */
export class BetaCredentialReadOnlyError extends BadRequestError {
  declare readonly errorCode: 'credential_read_only';
  declare readonly details: BetaCredentialReadOnlyErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCredentialReadOnlyError';
}

/**
 * The organization has no active External Key with this ID. The message names the
 * field.
 */
export class BetaExternalKeyNotFoundError extends BadRequestError {
  declare readonly errorCode: 'external_key_not_found';
  declare readonly details: BetaExternalKeyNotFoundErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaExternalKeyNotFoundError';
}

/**
 * The External Key is held by a key management service that this endpoint does not
 * take. The message names the field and the service it takes.
 */
export class BetaExternalKeyProviderMismatchError extends BadRequestError {
  declare readonly errorCode: 'external_key_provider_mismatch';
  declare readonly details: BetaExternalKeyProviderMismatchErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaExternalKeyProviderMismatchError';
}

/**
 * The organization has not proved that it owns the Google Cloud project that holds
 * the key or bucket. The message names the field.
 */
export class BetaGCPProjectNotVerifiedError extends BadRequestError {
  declare readonly errorCode: 'gcp_project_not_verified';
  declare readonly details: BetaGCPProjectNotVerifiedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaGCPProjectNotVerifiedError';
}

/**
 * The model does not accept the name of an MCP server that the request names, in
 * `mcp_servers` or in an `mcp_tool_use` block. Rename the server everywhere the
 * request names it, then retry.
 */
export class BetaMCPServerNameInvalidError extends BadRequestError {
  declare readonly errorCode: 'mcp_server_name_invalid';
  declare readonly details: BetaMCPServerNameInvalidErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaMCPServerNameInvalidError';
}

/**
 * The beta that the endpoint requires is not enabled for the organization. The
 * message names the beta value.
 */
export class BetaOrganizationNotEnrolledInBetaError extends BadRequestError {
  declare readonly errorCode: 'organization_not_enrolled_in_beta';
  declare readonly details: BetaOrganizationNotEnrolledInBetaErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaOrganizationNotEnrolledInBetaError';
}

/**
 * The request names a region code that the control does not take from this
 * organization. The message names the field.
 */
export class BetaRegionNotSupportedError extends BadRequestError {
  declare readonly errorCode: 'region_not_supported';
  declare readonly details: BetaRegionNotSupportedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRegionNotSupportedError';
}

/**
 * The request body did not finish arriving in time, so nothing was done. Send a
 * smaller body, or send it over a faster connection.
 */
export class BetaRequestBodyTimeoutError extends BadRequestError {
  declare readonly errorCode: 'request_body_timeout';
  declare readonly details: BetaRequestBodyTimeoutErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRequestBodyTimeoutError';
}

/**
 * Anthropic has not approved keeping data in a customer-owned storage bucket for
 * the organization, project or user profile this request applies to, or has paused
 * or withdrawn its approval. If you did not expect this, contact Anthropic.
 */
export class BetaStorageNotApprovedError extends BadRequestError {
  declare readonly errorCode: 'storage_not_approved';
  declare readonly details: BetaStorageNotApprovedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaStorageNotApprovedError';
}

/**
 * The organization's IP allowlist is enforced, and the request came from an
 * address outside it or from an unknown address.
 */
export class BetaIPNotInAllowedRangeError extends PermissionDeniedError {
  declare readonly errorCode: 'ip_not_in_allowed_range';
  declare readonly details: BetaIPNotInAllowedRangeErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPNotInAllowedRangeError';
}

/**
 * An admin of the organization has turned off MCP servers in the Console, so the
 * request cannot use `mcp_servers`.
 */
export class BetaOrganizationMCPServersDisabledError extends PermissionDeniedError {
  declare readonly errorCode: 'organization_mcp_servers_disabled';
  declare readonly details: BetaOrganizationMCPServersDisabledErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaOrganizationMCPServersDisabledError';
}

/**
 * Remote sessions are not enabled for the organization.
 */
export class BetaRemoteSessionsNotEnabledError extends PermissionDeniedError {
  declare readonly errorCode: 'remote_sessions_not_enabled';
  declare readonly details: BetaRemoteSessionsNotEnabledErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaRemoteSessionsNotEnabledError';
}

/**
 * Another credential of the Bundle has the same `allowed_hosts` and
 * `path_prefixes`.
 */
export class BetaCredentialAlreadyExistsError extends ConflictError {
  declare readonly errorCode: 'credential_already_exists';
  declare readonly details: BetaCredentialAlreadyExistsErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCredentialAlreadyExistsError';
}

/**
 * `allowed_hosts` covers a host that a read-only credential of the Bundle also
 * covers.
 */
export class BetaCredentialHostInUseError extends ConflictError {
  declare readonly errorCode: 'credential_host_in_use';
  declare readonly details: BetaCredentialHostInUseErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaCredentialHostInUseError';
}

/**
 * Another organization has data controls turned on for this Google Cloud project,
 * or turned them off recently. The message says how long to wait.
 */
export class BetaGCPProjectControlledByAnotherOrganizationError extends ConflictError {
  declare readonly errorCode: 'gcp_project_controlled_by_another_organization';
  declare readonly details: BetaGCPProjectControlledByAnotherOrganizationErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaGCPProjectControlledByAnotherOrganizationError';
}

/**
 * The bucket is already in use, or was in use recently. Name a different bucket.
 */
export class BetaStorageInUseError extends ConflictError {
  declare readonly errorCode: 'storage_in_use';
  declare readonly details: BetaStorageInUseErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaStorageInUseError';
}

export class Beta extends APIResource {
  models: ModelsAPI.Models = new ModelsAPI.Models(this._client);
  messages: MessagesAPI.Messages = new MessagesAPI.Messages(this._client);
  agents: AgentsAPI.Agents = new AgentsAPI.Agents(this._client);
  environments: EnvironmentsAPI.Environments = new EnvironmentsAPI.Environments(this._client);
  sessions: SessionsAPI.Sessions = new SessionsAPI.Sessions(this._client);
  deployments: DeploymentsAPI.Deployments = new DeploymentsAPI.Deployments(this._client);
  deploymentRuns: DeploymentRunsAPI.DeploymentRuns = new DeploymentRunsAPI.DeploymentRuns(this._client);
  vaults: VaultsAPI.Vaults = new VaultsAPI.Vaults(this._client);
  memoryStores: MemoryStoresAPI.MemoryStores = new MemoryStoresAPI.MemoryStores(this._client);
  files: FilesAPI.Files = new FilesAPI.Files(this._client);
  skills: SkillsAPI.Skills = new SkillsAPI.Skills(this._client);
  webhooks: WebhooksAPI.Webhooks = new WebhooksAPI.Webhooks(this._client);
  userProfiles: UserProfilesAPI.UserProfiles = new UserProfilesAPI.UserProfiles(this._client);
  dreams: DreamsAPI.Dreams = new DreamsAPI.Dreams(this._client);
  tunnels: TunnelsAPI.Tunnels = new TunnelsAPI.Tunnels(this._client);
  compliance: ComplianceAPI.Compliance = new ComplianceAPI.Compliance(this._client);
  organization: OrganizationAPI.Organization = new OrganizationAPI.Organization(this._client);
}

/**
 * Beta names you can send in the `anthropic-beta` header.
 *
 * See [Beta headers](https://platform.claude.com/docs/en/api/beta-headers) for how
 * to send them and where to find the name a feature needs.
 */
export type AnthropicBeta =
  | (string & {})
  | 'computer-use-2024-10-22'
  | 'computer-use-2025-01-24'
  | 'output-128k-2025-02-19'
  | 'mcp-client-2025-04-04'
  | 'mcp-client-2025-11-20'
  | 'dev-full-thinking-2025-05-14'
  | 'interleaved-thinking-2025-05-14'
  | 'code-execution-2025-05-22'
  | 'context-1m-2025-08-07'
  | 'context-management-2025-06-27'
  | 'model-context-window-exceeded-2025-08-26'
  | 'fast-mode-2026-02-01'
  | 'output-300k-2026-03-24'
  | 'user-profiles-2026-03-24'
  | 'user-profiles-2026-08-18'
  | 'user-profiles-2026-09-04'
  | 'advisor-tool-2026-03-01'
  | 'managed-agents-2026-04-01'
  | 'dreaming-2026-04-21'
  | 'thinking-token-count-2026-05-13'
  | 'server-side-fallback-2026-06-01'
  | 'server-side-fallback-2026-07-01'
  | 'fallback-credit-2026-06-01'
  | 'fallback-credit-2026-07-01'
  | 'agent-memory-2026-07-22'
  | 'mid-conversation-tool-changes-2026-07-01'
  | 'compact-2026-01-12'
  | 'computer-use-2025-11-24'
  | 'mcp-tunnels-2026-06-22'
  | 'structured-outputs-2025-11-13'
  | 'task-budgets-2026-03-13'
  | 'thinking-display-updates-2026-08-18'
  | 'mid-conversation-output-config-2026-07-01'
  | 'thinking-binding-controls-2026-08-01'
  | 'mid-conversation-system-clear-at-2026-08-21'
  | 'compact-2026-09-04'
  | 'inline-tools-2026-09-15'
  | 'mcp-client-2026-09-15'
  | 'ce-plugins-2026-09-01'
  | 'spend-limit-reads-2026-09-26'
  | 'telemetry-destinations-2026-08-11'
  | 'webhooks-2026-10-07'
  | 'admin-user-sign-out-2026-10-08'
  | 'message-threads-2026-08-12'
  | 'analytics-usage-cost-2026-08-24'
  | 'experimental-claude-tag-2026-10-21'
  | 'admin-ip-allowlist-2026-10-22'
  | 'ce-claude-code-managed-settings-2026-10-06'
  | 'ce-connectors-2026-09-16'
  | 'ce-project-tags-2026-10-09'
  | 'efs-2026-10-01'
  | 'google-managed-data-controls-2026-09-01'
  | 'mcp-client-2026-11-21'
  | 'platform-efs-attestation-2026-11-05'
  | 'resumption-2026-10-08'
  | 'thinking-display-titles-2026-12-01'
  | 'user-profiles-billing-2026-10-01';

export interface BetaAPIErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'api_error';
}

export interface BetaAuthenticationErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'authentication_error';
}

export interface BetaBillingErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'billing_error';
}

/**
 * The request is not supported for an organization that may use customer-managed
 * encryption keys.
 */
export interface BetaCMEKNotRuledOutErrorDetails {
  error_code: 'cmek_not_ruled_out';
}

/**
 * The request is not supported for an organization that uses customer-managed
 * encryption keys.
 */
export interface BetaCMEKOperationUnsupportedErrorDetails {
  error_code: 'cmek_operation_unsupported';
}

/**
 * Another credential of the Bundle has the same `allowed_hosts` and
 * `path_prefixes`.
 */
export interface BetaCredentialAlreadyExistsErrorDetails {
  /**
   * That credential's identifier, starting with `apc_`.
   */
  credential_id: string;

  error_code: 'credential_already_exists';
}

/**
 * The update lets the credential match a request that it did not match before, or
 * changes a setting in `auth`, and leaves the secret out.
 */
export interface BetaCredentialAuthRequiredErrorDetails {
  error_code: 'credential_auth_required';
}

/**
 * `allowed_hosts` covers a host that a read-only credential of the Bundle also
 * covers.
 */
export interface BetaCredentialHostInUseErrorDetails {
  /**
   * That credential's identifier, starting with `apc_`.
   */
  credential_id: string;

  error_code: 'credential_host_in_use';
}

/**
 * The request includes a host that no credential may reach.
 */
export interface BetaCredentialHostNotAllowedErrorDetails {
  error_code: 'credential_host_not_allowed';
}

/**
 * The organization has a network rule that blocks requests to a host in the
 * request or requires approval for them.
 */
export interface BetaCredentialHostRestrictedErrorDetails {
  error_code: 'credential_host_restricted';
}

/**
 * The Bundle holds as many credentials as it can. Only a create returns this.
 */
export interface BetaCredentialLimitExceededErrorDetails {
  error_code: 'credential_limit_exceeded';
}

/**
 * The credential is read-only: it is changed in claude.ai.
 */
export interface BetaCredentialReadOnlyErrorDetails {
  error_code: 'credential_read_only';
}

export type BetaCurrency = 'USD';

export type BetaErrorObject =
  | BetaInvalidRequestErrorObject
  | BetaAuthenticationErrorObject
  | BetaBillingErrorObject
  | BetaPermissionErrorObject
  | BetaNotFoundErrorObject
  | BetaRateLimitErrorObject
  | BetaGatewayTimeoutErrorObject
  | BetaAPIErrorObject
  | BetaOverloadedErrorObject;

export interface BetaErrorResponse {
  error: BetaErrorObject;

  request_id: string | null;

  type: 'error';
}

/**
 * The organization has no active External Key with this ID. The message names the
 * field.
 */
export interface BetaExternalKeyNotFoundErrorDetails {
  error_code: 'external_key_not_found';
}

/**
 * The External Key is held by a key management service that this endpoint does not
 * take. The message names the field and the service it takes.
 */
export interface BetaExternalKeyProviderMismatchErrorDetails {
  error_code: 'external_key_provider_mismatch';
}

export interface BetaGatewayTimeoutErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'timeout_error';
}

/**
 * Another organization has data controls turned on for this Google Cloud project,
 * or turned them off recently. The message says how long to wait.
 */
export interface BetaGCPProjectControlledByAnotherOrganizationErrorDetails {
  error_code: 'gcp_project_controlled_by_another_organization';
}

/**
 * The organization has not proved that it owns the Google Cloud project that holds
 * the key or bucket. The message names the field.
 */
export interface BetaGCPProjectNotVerifiedErrorDetails {
  error_code: 'gcp_project_not_verified';
}

export interface BetaInvalidRequestErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'invalid_request_error';
}

/**
 * The organization's IP allowlist is enforced, and the request came from an
 * address outside it or from an unknown address.
 */
export interface BetaIPNotInAllowedRangeErrorDetails {
  error_code: 'ip_not_in_allowed_range';
}

/**
 * The model does not accept the name of an MCP server that the request names, in
 * `mcp_servers` or in an `mcp_tool_use` block. Rename the server everywhere the
 * request names it, then retry.
 */
export interface BetaMCPServerNameInvalidErrorDetails {
  error_code: 'mcp_server_name_invalid';
}

/**
 * A monetary amount in a specific currency.
 */
export interface BetaMonetaryAmount {
  /**
   * Amount in minor units of the currency, as an integer decimal string with no
   * leading zeros: "2500" is $25.00 and "50" is fifty cents. A string rather than a
   * number so no float rounding is ever applied.
   */
  amount: string;

  /**
   * Uppercase ISO-4217 currency code. `USD` is the only currency currently
   * supported; the accepted set is closed and grows only when a new currency is
   * priced.
   */
  currency: BetaCurrency;
}

export interface BetaNotFoundErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'not_found_error';
}

/**
 * An admin of the organization has turned off MCP servers in the Console, so the
 * request cannot use `mcp_servers`.
 */
export interface BetaOrganizationMCPServersDisabledErrorDetails {
  error_code: 'organization_mcp_servers_disabled';
}

/**
 * The beta that the endpoint requires is not enabled for the organization. The
 * message names the beta value.
 */
export interface BetaOrganizationNotEnrolledInBetaErrorDetails {
  error_code: 'organization_not_enrolled_in_beta';
}

export interface BetaOverloadedErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'overloaded_error';
}

export interface BetaPermissionErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'permission_error';
}

export interface BetaRateLimitErrorObject {
  /**
   * A human-readable explanation of the error. Its wording can change, so don't
   * match on it.
   */
  message: string;

  /**
   * The broad category of the error.
   */
  type: 'rate_limit_error';
}

/**
 * The request names a region code that the control does not take from this
 * organization. The message names the field.
 */
export interface BetaRegionNotSupportedErrorDetails {
  error_code: 'region_not_supported';
}

/**
 * Remote sessions are not enabled for the organization.
 */
export interface BetaRemoteSessionsNotEnabledErrorDetails {
  error_code: 'remote_sessions_not_enabled';
}

/**
 * The request body did not finish arriving in time, so nothing was done. Send a
 * smaller body, or send it over a faster connection.
 */
export interface BetaRequestBodyTimeoutErrorDetails {
  error_code: 'request_body_timeout';
}

/**
 * The bucket is already in use, or was in use recently. Name a different bucket.
 */
export interface BetaStorageInUseErrorDetails {
  error_code: 'storage_in_use';
}

/**
 * Anthropic has not approved keeping data in a customer-owned storage bucket for
 * the organization, project or user profile this request applies to, or has paused
 * or withdrawn its approval. If you did not expect this, contact Anthropic.
 */
export interface BetaStorageNotApprovedErrorDetails {
  error_code: 'storage_not_approved';
}

/**
 * @deprecated BetaError has been renamed to BetaErrorObject
 */
export type BetaError = BetaErrorObject;

/**
 * @deprecated BetaAPIError has been renamed to BetaAPIErrorObject
 */
export type BetaAPIError = BetaAPIErrorObject;

/**
 * @deprecated BetaAuthenticationError has been renamed to BetaAuthenticationErrorObject
 */
export type BetaAuthenticationError = BetaAuthenticationErrorObject;

/**
 * @deprecated BetaInvalidRequestError has been renamed to BetaInvalidRequestErrorObject
 */
export type BetaInvalidRequestError = BetaInvalidRequestErrorObject;

/**
 * @deprecated BetaBillingError has been renamed to BetaBillingErrorObject
 */
export type BetaBillingError = BetaBillingErrorObject;

/**
 * @deprecated BetaGatewayTimeoutError has been renamed to BetaGatewayTimeoutErrorObject
 */
export type BetaGatewayTimeoutError = BetaGatewayTimeoutErrorObject;

/**
 * @deprecated BetaNotFoundError has been renamed to BetaNotFoundErrorObject
 */
export type BetaNotFoundError = BetaNotFoundErrorObject;

/**
 * @deprecated BetaOverloadedError has been renamed to BetaOverloadedErrorObject
 */
export type BetaOverloadedError = BetaOverloadedErrorObject;

/**
 * @deprecated BetaPermissionError has been renamed to BetaPermissionErrorObject
 */
export type BetaPermissionError = BetaPermissionErrorObject;

/**
 * @deprecated BetaRateLimitError has been renamed to BetaRateLimitErrorObject
 */
export type BetaRateLimitError = BetaRateLimitErrorObject;

Beta.BetaCMEKNotRuledOutError = BetaCMEKNotRuledOutError;
Beta.BetaCMEKOperationUnsupportedError = BetaCMEKOperationUnsupportedError;
Beta.BetaCredentialAuthRequiredError = BetaCredentialAuthRequiredError;
Beta.BetaCredentialHostNotAllowedError = BetaCredentialHostNotAllowedError;
Beta.BetaCredentialHostRestrictedError = BetaCredentialHostRestrictedError;
Beta.BetaCredentialLimitExceededError = BetaCredentialLimitExceededError;
Beta.BetaCredentialReadOnlyError = BetaCredentialReadOnlyError;
Beta.BetaExternalKeyNotFoundError = BetaExternalKeyNotFoundError;
Beta.BetaExternalKeyProviderMismatchError = BetaExternalKeyProviderMismatchError;
Beta.BetaGCPProjectNotVerifiedError = BetaGCPProjectNotVerifiedError;
Beta.BetaMCPServerNameInvalidError = BetaMCPServerNameInvalidError;
Beta.BetaOrganizationNotEnrolledInBetaError = BetaOrganizationNotEnrolledInBetaError;
Beta.BetaRegionNotSupportedError = BetaRegionNotSupportedError;
Beta.BetaRequestBodyTimeoutError = BetaRequestBodyTimeoutError;
Beta.BetaStorageNotApprovedError = BetaStorageNotApprovedError;
Beta.BetaIPNotInAllowedRangeError = BetaIPNotInAllowedRangeError;
Beta.BetaOrganizationMCPServersDisabledError = BetaOrganizationMCPServersDisabledError;
Beta.BetaRemoteSessionsNotEnabledError = BetaRemoteSessionsNotEnabledError;
Beta.BetaCredentialAlreadyExistsError = BetaCredentialAlreadyExistsError;
Beta.BetaCredentialHostInUseError = BetaCredentialHostInUseError;
Beta.BetaGCPProjectControlledByAnotherOrganizationError = BetaGCPProjectControlledByAnotherOrganizationError;
Beta.BetaStorageInUseError = BetaStorageInUseError;
Beta.Models = Models;
Beta.Messages = Messages;
Beta.BetaResumptionRequestChangedError = BetaResumptionRequestChangedError;
Beta.BetaResumptionTokenInvalidError = BetaResumptionTokenInvalidError;
Beta.BetaResumptionTokenRequiredError = BetaResumptionTokenRequiredError;
Beta.BetaResumptionTokenUnusableError = BetaResumptionTokenUnusableError;
Beta.BetaResumptionTokenCheckUnavailableError = BetaResumptionTokenCheckUnavailableError;
Beta.Agents = Agents;
Beta.Environments = Environments;
Beta.BetaEnvironmentArchivedError = BetaEnvironmentArchivedError;
Beta.BetaInvalidConfigTypeChangeError = BetaInvalidConfigTypeChangeError;
Beta.BetaInvalidMetadataError = BetaInvalidMetadataError;
Beta.BetaEnvironmentCreateDisabledError = BetaEnvironmentCreateDisabledError;
Beta.BetaEnvironmentUpdateDisabledError = BetaEnvironmentUpdateDisabledError;
Beta.BetaEnvironmentNotFoundError = BetaEnvironmentNotFoundError;
Beta.Sessions = Sessions;
Beta.Deployments = Deployments;
Beta.DeploymentRuns = DeploymentRuns;
Beta.Vaults = Vaults;
Beta.MemoryStores = MemoryStores;
Beta.Files = Files;
Beta.Skills = Skills;
Beta.Webhooks = Webhooks;
Beta.UserProfiles = UserProfiles;
Beta.Dreams = Dreams;
Beta.Tunnels = Tunnels;
Beta.Compliance = Compliance;
Beta.Organization = Organization;
Beta.BetaApprovalRequiredError = BetaApprovalRequiredError;
Beta.BetaHumanReviewNotAvailableError = BetaHumanReviewNotAvailableError;
Beta.BetaInvalidTagValueError = BetaInvalidTagValueError;
Beta.BetaLegalAttestationRequiredError = BetaLegalAttestationRequiredError;
Beta.BetaOrganizationNotEligibleError = BetaOrganizationNotEligibleError;
Beta.BetaReportPageTooLargeError = BetaReportPageTooLargeError;
Beta.BetaTooManyReportGroupsError = BetaTooManyReportGroupsError;
Beta.BetaAuthorizationCheckUnavailableError = BetaAuthorizationCheckUnavailableError;

export declare namespace Beta {
  export {
    BetaCMEKNotRuledOutError as BetaCMEKNotRuledOutError,
    BetaCMEKOperationUnsupportedError as BetaCMEKOperationUnsupportedError,
    BetaCredentialAuthRequiredError as BetaCredentialAuthRequiredError,
    BetaCredentialHostNotAllowedError as BetaCredentialHostNotAllowedError,
    BetaCredentialHostRestrictedError as BetaCredentialHostRestrictedError,
    BetaCredentialLimitExceededError as BetaCredentialLimitExceededError,
    BetaCredentialReadOnlyError as BetaCredentialReadOnlyError,
    BetaExternalKeyNotFoundError as BetaExternalKeyNotFoundError,
    BetaExternalKeyProviderMismatchError as BetaExternalKeyProviderMismatchError,
    BetaGCPProjectNotVerifiedError as BetaGCPProjectNotVerifiedError,
    BetaMCPServerNameInvalidError as BetaMCPServerNameInvalidError,
    BetaOrganizationNotEnrolledInBetaError as BetaOrganizationNotEnrolledInBetaError,
    BetaRegionNotSupportedError as BetaRegionNotSupportedError,
    BetaRequestBodyTimeoutError as BetaRequestBodyTimeoutError,
    BetaStorageNotApprovedError as BetaStorageNotApprovedError,
    BetaIPNotInAllowedRangeError as BetaIPNotInAllowedRangeError,
    BetaOrganizationMCPServersDisabledError as BetaOrganizationMCPServersDisabledError,
    BetaRemoteSessionsNotEnabledError as BetaRemoteSessionsNotEnabledError,
    BetaCredentialAlreadyExistsError as BetaCredentialAlreadyExistsError,
    BetaCredentialHostInUseError as BetaCredentialHostInUseError,
    BetaGCPProjectControlledByAnotherOrganizationError as BetaGCPProjectControlledByAnotherOrganizationError,
    BetaStorageInUseError as BetaStorageInUseError,
    type AnthropicBeta as AnthropicBeta,
    type BetaAPIErrorObject as BetaAPIErrorObject,
    type BetaAuthenticationErrorObject as BetaAuthenticationErrorObject,
    type BetaBillingErrorObject as BetaBillingErrorObject,
    type BetaCMEKNotRuledOutErrorDetails as BetaCMEKNotRuledOutErrorDetails,
    type BetaCMEKOperationUnsupportedErrorDetails as BetaCMEKOperationUnsupportedErrorDetails,
    type BetaCredentialAlreadyExistsErrorDetails as BetaCredentialAlreadyExistsErrorDetails,
    type BetaCredentialAuthRequiredErrorDetails as BetaCredentialAuthRequiredErrorDetails,
    type BetaCredentialHostInUseErrorDetails as BetaCredentialHostInUseErrorDetails,
    type BetaCredentialHostNotAllowedErrorDetails as BetaCredentialHostNotAllowedErrorDetails,
    type BetaCredentialHostRestrictedErrorDetails as BetaCredentialHostRestrictedErrorDetails,
    type BetaCredentialLimitExceededErrorDetails as BetaCredentialLimitExceededErrorDetails,
    type BetaCredentialReadOnlyErrorDetails as BetaCredentialReadOnlyErrorDetails,
    type BetaCurrency as BetaCurrency,
    type BetaErrorObject as BetaErrorObject,
    type BetaErrorResponse as BetaErrorResponse,
    type BetaExternalKeyNotFoundErrorDetails as BetaExternalKeyNotFoundErrorDetails,
    type BetaExternalKeyProviderMismatchErrorDetails as BetaExternalKeyProviderMismatchErrorDetails,
    type BetaGatewayTimeoutErrorObject as BetaGatewayTimeoutErrorObject,
    type BetaGCPProjectControlledByAnotherOrganizationErrorDetails as BetaGCPProjectControlledByAnotherOrganizationErrorDetails,
    type BetaGCPProjectNotVerifiedErrorDetails as BetaGCPProjectNotVerifiedErrorDetails,
    type BetaInvalidRequestErrorObject as BetaInvalidRequestErrorObject,
    type BetaIPNotInAllowedRangeErrorDetails as BetaIPNotInAllowedRangeErrorDetails,
    type BetaMCPServerNameInvalidErrorDetails as BetaMCPServerNameInvalidErrorDetails,
    type BetaMonetaryAmount as BetaMonetaryAmount,
    type BetaNotFoundErrorObject as BetaNotFoundErrorObject,
    type BetaOrganizationMCPServersDisabledErrorDetails as BetaOrganizationMCPServersDisabledErrorDetails,
    type BetaOrganizationNotEnrolledInBetaErrorDetails as BetaOrganizationNotEnrolledInBetaErrorDetails,
    type BetaOverloadedErrorObject as BetaOverloadedErrorObject,
    type BetaPermissionErrorObject as BetaPermissionErrorObject,
    type BetaRateLimitErrorObject as BetaRateLimitErrorObject,
    type BetaRegionNotSupportedErrorDetails as BetaRegionNotSupportedErrorDetails,
    type BetaRemoteSessionsNotEnabledErrorDetails as BetaRemoteSessionsNotEnabledErrorDetails,
    type BetaRequestBodyTimeoutErrorDetails as BetaRequestBodyTimeoutErrorDetails,
    type BetaStorageInUseErrorDetails as BetaStorageInUseErrorDetails,
    type BetaStorageNotApprovedErrorDetails as BetaStorageNotApprovedErrorDetails,
    type BetaError as BetaError,
    type BetaAPIError as BetaAPIError,
    type BetaAuthenticationError as BetaAuthenticationError,
    type BetaInvalidRequestError as BetaInvalidRequestError,
    type BetaBillingError as BetaBillingError,
    type BetaGatewayTimeoutError as BetaGatewayTimeoutError,
    type BetaNotFoundError as BetaNotFoundError,
    type BetaOverloadedError as BetaOverloadedError,
    type BetaPermissionError as BetaPermissionError,
    type BetaRateLimitError as BetaRateLimitError,
  };

  export {
    Models as Models,
    type BetaCapabilitySupport as BetaCapabilitySupport,
    type BetaCompactionCapability as BetaCompactionCapability,
    type BetaContextManagementCapability as BetaContextManagementCapability,
    type BetaEffortCapability as BetaEffortCapability,
    type BetaModelCapabilities as BetaModelCapabilities,
    type BetaModelInfo as BetaModelInfo,
    type BetaModelLine as BetaModelLine,
    type BetaServerToolsCapability as BetaServerToolsCapability,
    type BetaThinkingCapability as BetaThinkingCapability,
    type BetaThinkingTypes as BetaThinkingTypes,
    type BetaModelInfosPage as BetaModelInfosPage,
    type ModelRetrieveParams as ModelRetrieveParams,
    type ModelListParams as ModelListParams,
  };

  export {
    Messages as Messages,
    BetaResumptionRequestChangedError as BetaResumptionRequestChangedError,
    BetaResumptionTokenInvalidError as BetaResumptionTokenInvalidError,
    BetaResumptionTokenRequiredError as BetaResumptionTokenRequiredError,
    BetaResumptionTokenUnusableError as BetaResumptionTokenUnusableError,
    BetaResumptionTokenCheckUnavailableError as BetaResumptionTokenCheckUnavailableError,
    type BetaAdvisorMessageIterationUsage as BetaAdvisorMessageIterationUsage,
    type BetaAdvisorRedactedResultBlock as BetaAdvisorRedactedResultBlock,
    type BetaAdvisorRedactedResultBlockParam as BetaAdvisorRedactedResultBlockParam,
    type BetaAdvisorResultBlock as BetaAdvisorResultBlock,
    type BetaAdvisorResultBlockParam as BetaAdvisorResultBlockParam,
    type BetaAdvisorTool20260301 as BetaAdvisorTool20260301,
    type BetaAdvisorToolResultBlock as BetaAdvisorToolResultBlock,
    type BetaAdvisorToolResultBlockParam as BetaAdvisorToolResultBlockParam,
    type BetaAdvisorToolResultErrorObject as BetaAdvisorToolResultErrorObject,
    type BetaAdvisorToolResultErrorParam as BetaAdvisorToolResultErrorParam,
    type BetaAllThinkingTurns as BetaAllThinkingTurns,
    type BetaAssistantMessageParam as BetaAssistantMessageParam,
    type BetaBase64ImageSource as BetaBase64ImageSource,
    type BetaBase64PDFSource as BetaBase64PDFSource,
    type BetaBashCodeExecutionOutputBlock as BetaBashCodeExecutionOutputBlock,
    type BetaBashCodeExecutionOutputBlockParam as BetaBashCodeExecutionOutputBlockParam,
    type BetaBashCodeExecutionResultBlock as BetaBashCodeExecutionResultBlock,
    type BetaBashCodeExecutionResultBlockParam as BetaBashCodeExecutionResultBlockParam,
    type BetaBashCodeExecutionToolResultBlock as BetaBashCodeExecutionToolResultBlock,
    type BetaBashCodeExecutionToolResultBlockParam as BetaBashCodeExecutionToolResultBlockParam,
    type BetaBashCodeExecutionToolResultErrorObject as BetaBashCodeExecutionToolResultErrorObject,
    type BetaBashCodeExecutionToolResultErrorParam as BetaBashCodeExecutionToolResultErrorParam,
    type BetaBillTo as BetaBillTo,
    type BetaBillingPolicy as BetaBillingPolicy,
    type BetaBrowserClickTarget as BetaBrowserClickTarget,
    type BetaBrowserCloseTabConfig as BetaBrowserCloseTabConfig,
    type BetaBrowserCloseTabInput as BetaBrowserCloseTabInput,
    type BetaBrowserCloseTabToolUseBlock as BetaBrowserCloseTabToolUseBlock,
    type BetaBrowserCoordinateTarget as BetaBrowserCoordinateTarget,
    type BetaBrowserDoubleClickConfig as BetaBrowserDoubleClickConfig,
    type BetaBrowserDoubleClickInput as BetaBrowserDoubleClickInput,
    type BetaBrowserDoubleClickToolUseBlock as BetaBrowserDoubleClickToolUseBlock,
    type BetaBrowserFileUploadConfig as BetaBrowserFileUploadConfig,
    type BetaBrowserFileUploadInput as BetaBrowserFileUploadInput,
    type BetaBrowserFileUploadToolUseBlock as BetaBrowserFileUploadToolUseBlock,
    type BetaBrowserFindConfig as BetaBrowserFindConfig,
    type BetaBrowserFindInput as BetaBrowserFindInput,
    type BetaBrowserFindToolUseBlock as BetaBrowserFindToolUseBlock,
    type BetaBrowserFormInputConfig as BetaBrowserFormInputConfig,
    type BetaBrowserFormInputInput as BetaBrowserFormInputInput,
    type BetaBrowserFormInputToolUseBlock as BetaBrowserFormInputToolUseBlock,
    type BetaBrowserFormInputValue as BetaBrowserFormInputValue,
    type BetaBrowserGetPageTextConfig as BetaBrowserGetPageTextConfig,
    type BetaBrowserGetPageTextInput as BetaBrowserGetPageTextInput,
    type BetaBrowserGetPageTextToolUseBlock as BetaBrowserGetPageTextToolUseBlock,
    type BetaBrowserHoldKeyConfig as BetaBrowserHoldKeyConfig,
    type BetaBrowserHoldKeyInput as BetaBrowserHoldKeyInput,
    type BetaBrowserHoldKeyToolUseBlock as BetaBrowserHoldKeyToolUseBlock,
    type BetaBrowserHoverConfig as BetaBrowserHoverConfig,
    type BetaBrowserHoverInput as BetaBrowserHoverInput,
    type BetaBrowserHoverToolUseBlock as BetaBrowserHoverToolUseBlock,
    type BetaBrowserJavascriptExecConfig as BetaBrowserJavascriptExecConfig,
    type BetaBrowserJavascriptExecInput as BetaBrowserJavascriptExecInput,
    type BetaBrowserJavascriptExecToolUseBlock as BetaBrowserJavascriptExecToolUseBlock,
    type BetaBrowserKeyConfig as BetaBrowserKeyConfig,
    type BetaBrowserKeyInput as BetaBrowserKeyInput,
    type BetaBrowserKeyToolUseBlock as BetaBrowserKeyToolUseBlock,
    type BetaBrowserLeftClickConfig as BetaBrowserLeftClickConfig,
    type BetaBrowserLeftClickDragConfig as BetaBrowserLeftClickDragConfig,
    type BetaBrowserLeftClickDragInput as BetaBrowserLeftClickDragInput,
    type BetaBrowserLeftClickDragToolUseBlock as BetaBrowserLeftClickDragToolUseBlock,
    type BetaBrowserLeftClickInput as BetaBrowserLeftClickInput,
    type BetaBrowserLeftClickToolUseBlock as BetaBrowserLeftClickToolUseBlock,
    type BetaBrowserLeftMouseDownConfig as BetaBrowserLeftMouseDownConfig,
    type BetaBrowserLeftMouseDownInput as BetaBrowserLeftMouseDownInput,
    type BetaBrowserLeftMouseDownToolUseBlock as BetaBrowserLeftMouseDownToolUseBlock,
    type BetaBrowserLeftMouseUpConfig as BetaBrowserLeftMouseUpConfig,
    type BetaBrowserLeftMouseUpInput as BetaBrowserLeftMouseUpInput,
    type BetaBrowserLeftMouseUpToolUseBlock as BetaBrowserLeftMouseUpToolUseBlock,
    type BetaBrowserListTabsConfig as BetaBrowserListTabsConfig,
    type BetaBrowserListTabsInput as BetaBrowserListTabsInput,
    type BetaBrowserListTabsToolUseBlock as BetaBrowserListTabsToolUseBlock,
    type BetaBrowserMemberInput as BetaBrowserMemberInput,
    type BetaBrowserMemberName as BetaBrowserMemberName,
    type BetaBrowserMiddleClickConfig as BetaBrowserMiddleClickConfig,
    type BetaBrowserMiddleClickInput as BetaBrowserMiddleClickInput,
    type BetaBrowserMiddleClickToolUseBlock as BetaBrowserMiddleClickToolUseBlock,
    type BetaBrowserMouseMoveConfig as BetaBrowserMouseMoveConfig,
    type BetaBrowserMouseMoveInput as BetaBrowserMouseMoveInput,
    type BetaBrowserMouseMoveToolUseBlock as BetaBrowserMouseMoveToolUseBlock,
    type BetaBrowserNavigateConfig as BetaBrowserNavigateConfig,
    type BetaBrowserNavigateInput as BetaBrowserNavigateInput,
    type BetaBrowserNavigateToolUseBlock as BetaBrowserNavigateToolUseBlock,
    type BetaBrowserNewTabConfig as BetaBrowserNewTabConfig,
    type BetaBrowserNewTabInput as BetaBrowserNewTabInput,
    type BetaBrowserNewTabToolUseBlock as BetaBrowserNewTabToolUseBlock,
    type BetaBrowserReadConsoleConfig as BetaBrowserReadConsoleConfig,
    type BetaBrowserReadConsoleInput as BetaBrowserReadConsoleInput,
    type BetaBrowserReadConsoleToolUseBlock as BetaBrowserReadConsoleToolUseBlock,
    type BetaBrowserReadNetworkConfig as BetaBrowserReadNetworkConfig,
    type BetaBrowserReadNetworkInput as BetaBrowserReadNetworkInput,
    type BetaBrowserReadNetworkToolUseBlock as BetaBrowserReadNetworkToolUseBlock,
    type BetaBrowserReadPageConfig as BetaBrowserReadPageConfig,
    type BetaBrowserReadPageFilter as BetaBrowserReadPageFilter,
    type BetaBrowserReadPageInput as BetaBrowserReadPageInput,
    type BetaBrowserReadPageToolUseBlock as BetaBrowserReadPageToolUseBlock,
    type BetaBrowserRefTarget as BetaBrowserRefTarget,
    type BetaBrowserRightClickConfig as BetaBrowserRightClickConfig,
    type BetaBrowserRightClickInput as BetaBrowserRightClickInput,
    type BetaBrowserRightClickToolUseBlock as BetaBrowserRightClickToolUseBlock,
    type BetaBrowserScreenshotConfig as BetaBrowserScreenshotConfig,
    type BetaBrowserScreenshotInput as BetaBrowserScreenshotInput,
    type BetaBrowserScreenshotToolUseBlock as BetaBrowserScreenshotToolUseBlock,
    type BetaBrowserScrollConfig as BetaBrowserScrollConfig,
    type BetaBrowserScrollDirection as BetaBrowserScrollDirection,
    type BetaBrowserScrollInput as BetaBrowserScrollInput,
    type BetaBrowserScrollToConfig as BetaBrowserScrollToConfig,
    type BetaBrowserScrollToInput as BetaBrowserScrollToInput,
    type BetaBrowserScrollToToolUseBlock as BetaBrowserScrollToToolUseBlock,
    type BetaBrowserScrollToolUseBlock as BetaBrowserScrollToolUseBlock,
    type BetaBrowserStateBlockParam as BetaBrowserStateBlockParam,
    type BetaBrowserStateChange as BetaBrowserStateChange,
    type BetaBrowserStateChangeDownloadCompleted as BetaBrowserStateChangeDownloadCompleted,
    type BetaBrowserStateChangeDownloadFailed as BetaBrowserStateChangeDownloadFailed,
    type BetaBrowserStateChangeDownloadStarted as BetaBrowserStateChangeDownloadStarted,
    type BetaBrowserStateChangeTabOpened as BetaBrowserStateChangeTabOpened,
    type BetaBrowserStateTabEntry as BetaBrowserStateTabEntry,
    type BetaBrowserSwitchTabConfig as BetaBrowserSwitchTabConfig,
    type BetaBrowserSwitchTabInput as BetaBrowserSwitchTabInput,
    type BetaBrowserSwitchTabToolUseBlock as BetaBrowserSwitchTabToolUseBlock,
    type BetaBrowserToolUseBlock as BetaBrowserToolUseBlock,
    type BetaBrowserToolset20260801 as BetaBrowserToolset20260801,
    type BetaBrowserToolsetConfigs as BetaBrowserToolsetConfigs,
    type BetaBrowserTripleClickConfig as BetaBrowserTripleClickConfig,
    type BetaBrowserTripleClickInput as BetaBrowserTripleClickInput,
    type BetaBrowserTripleClickToolUseBlock as BetaBrowserTripleClickToolUseBlock,
    type BetaBrowserTypeConfig as BetaBrowserTypeConfig,
    type BetaBrowserTypeInput as BetaBrowserTypeInput,
    type BetaBrowserTypeToolUseBlock as BetaBrowserTypeToolUseBlock,
    type BetaBrowserWaitConfig as BetaBrowserWaitConfig,
    type BetaBrowserWaitInput as BetaBrowserWaitInput,
    type BetaBrowserWaitToolUseBlock as BetaBrowserWaitToolUseBlock,
    type BetaBrowserZoomConfig as BetaBrowserZoomConfig,
    type BetaBrowserZoomInput as BetaBrowserZoomInput,
    type BetaBrowserZoomToolUseBlock as BetaBrowserZoomToolUseBlock,
    type BetaCacheControlEphemeral as BetaCacheControlEphemeral,
    type BetaCacheCreation as BetaCacheCreation,
    type BetaCacheMissMessagesChanged as BetaCacheMissMessagesChanged,
    type BetaCacheMissModelChanged as BetaCacheMissModelChanged,
    type BetaCacheMissPreviousMessageNotFound as BetaCacheMissPreviousMessageNotFound,
    type BetaCacheMissReason as BetaCacheMissReason,
    type BetaCacheMissSystemChanged as BetaCacheMissSystemChanged,
    type BetaCacheMissToolsChanged as BetaCacheMissToolsChanged,
    type BetaCacheMissUnavailable as BetaCacheMissUnavailable,
    type BetaCitationCharLocation as BetaCitationCharLocation,
    type BetaCitationCharLocationParam as BetaCitationCharLocationParam,
    type BetaCitationConfig as BetaCitationConfig,
    type BetaCitationContentBlockLocation as BetaCitationContentBlockLocation,
    type BetaCitationContentBlockLocationParam as BetaCitationContentBlockLocationParam,
    type BetaCitationPageLocation as BetaCitationPageLocation,
    type BetaCitationPageLocationParam as BetaCitationPageLocationParam,
    type BetaCitationSearchResultLocation as BetaCitationSearchResultLocation,
    type BetaCitationSearchResultLocationParam as BetaCitationSearchResultLocationParam,
    type BetaCitationWebSearchResultLocationParam as BetaCitationWebSearchResultLocationParam,
    type BetaCitationsConfigParam as BetaCitationsConfigParam,
    type BetaCitationsDelta as BetaCitationsDelta,
    type BetaCitationsWebSearchResultLocation as BetaCitationsWebSearchResultLocation,
    type BetaClearThinking20251015Edit as BetaClearThinking20251015Edit,
    type BetaClearThinking20251015EditResponse as BetaClearThinking20251015EditResponse,
    type BetaClearToolUses20250919Edit as BetaClearToolUses20250919Edit,
    type BetaClearToolUses20250919EditResponse as BetaClearToolUses20250919EditResponse,
    type BetaClientToolUnion as BetaClientToolUnion,
    type BetaCodeExecutionOutputBlock as BetaCodeExecutionOutputBlock,
    type BetaCodeExecutionOutputBlockParam as BetaCodeExecutionOutputBlockParam,
    type BetaCodeExecutionResultBlock as BetaCodeExecutionResultBlock,
    type BetaCodeExecutionResultBlockParam as BetaCodeExecutionResultBlockParam,
    type BetaCodeExecutionTool20250522 as BetaCodeExecutionTool20250522,
    type BetaCodeExecutionTool20250825 as BetaCodeExecutionTool20250825,
    type BetaCodeExecutionTool20260120 as BetaCodeExecutionTool20260120,
    type BetaCodeExecutionTool20260521 as BetaCodeExecutionTool20260521,
    type BetaCodeExecutionToolResultBlock as BetaCodeExecutionToolResultBlock,
    type BetaCodeExecutionToolResultBlockContent as BetaCodeExecutionToolResultBlockContent,
    type BetaCodeExecutionToolResultBlockParam as BetaCodeExecutionToolResultBlockParam,
    type BetaCodeExecutionToolResultBlockParamContent as BetaCodeExecutionToolResultBlockParamContent,
    type BetaCodeExecutionToolResultErrorCode as BetaCodeExecutionToolResultErrorCode,
    type BetaCodeExecutionToolResultErrorObject as BetaCodeExecutionToolResultErrorObject,
    type BetaCodeExecutionToolResultErrorParam as BetaCodeExecutionToolResultErrorParam,
    type BetaCompact20260112Edit as BetaCompact20260112Edit,
    type BetaCompactionBlock as BetaCompactionBlock,
    type BetaCompactionBlockParam as BetaCompactionBlockParam,
    type BetaCompactionConfig as BetaCompactionConfig,
    type BetaCompactionContentBlockDelta as BetaCompactionContentBlockDelta,
    type BetaCompactionIterationUsage as BetaCompactionIterationUsage,
    type BetaCompactionStopDetails as BetaCompactionStopDetails,
    type BetaComputerCursorPositionConfig as BetaComputerCursorPositionConfig,
    type BetaComputerCursorPositionInput as BetaComputerCursorPositionInput,
    type BetaComputerCursorPositionToolUseBlock as BetaComputerCursorPositionToolUseBlock,
    type BetaComputerDoubleClickConfig as BetaComputerDoubleClickConfig,
    type BetaComputerDoubleClickInput as BetaComputerDoubleClickInput,
    type BetaComputerDoubleClickToolUseBlock as BetaComputerDoubleClickToolUseBlock,
    type BetaComputerHoldKeyConfig as BetaComputerHoldKeyConfig,
    type BetaComputerHoldKeyInput as BetaComputerHoldKeyInput,
    type BetaComputerHoldKeyToolUseBlock as BetaComputerHoldKeyToolUseBlock,
    type BetaComputerKeyConfig as BetaComputerKeyConfig,
    type BetaComputerKeyInput as BetaComputerKeyInput,
    type BetaComputerKeyToolUseBlock as BetaComputerKeyToolUseBlock,
    type BetaComputerLeftClickConfig as BetaComputerLeftClickConfig,
    type BetaComputerLeftClickDragConfig as BetaComputerLeftClickDragConfig,
    type BetaComputerLeftClickDragInput as BetaComputerLeftClickDragInput,
    type BetaComputerLeftClickDragToolUseBlock as BetaComputerLeftClickDragToolUseBlock,
    type BetaComputerLeftClickInput as BetaComputerLeftClickInput,
    type BetaComputerLeftClickToolUseBlock as BetaComputerLeftClickToolUseBlock,
    type BetaComputerLeftMouseDownConfig as BetaComputerLeftMouseDownConfig,
    type BetaComputerLeftMouseDownInput as BetaComputerLeftMouseDownInput,
    type BetaComputerLeftMouseDownToolUseBlock as BetaComputerLeftMouseDownToolUseBlock,
    type BetaComputerLeftMouseUpConfig as BetaComputerLeftMouseUpConfig,
    type BetaComputerLeftMouseUpInput as BetaComputerLeftMouseUpInput,
    type BetaComputerLeftMouseUpToolUseBlock as BetaComputerLeftMouseUpToolUseBlock,
    type BetaComputerMemberInput as BetaComputerMemberInput,
    type BetaComputerMemberName as BetaComputerMemberName,
    type BetaComputerMiddleClickConfig as BetaComputerMiddleClickConfig,
    type BetaComputerMiddleClickInput as BetaComputerMiddleClickInput,
    type BetaComputerMiddleClickToolUseBlock as BetaComputerMiddleClickToolUseBlock,
    type BetaComputerMouseMoveConfig as BetaComputerMouseMoveConfig,
    type BetaComputerMouseMoveInput as BetaComputerMouseMoveInput,
    type BetaComputerMouseMoveToolUseBlock as BetaComputerMouseMoveToolUseBlock,
    type BetaComputerRightClickConfig as BetaComputerRightClickConfig,
    type BetaComputerRightClickInput as BetaComputerRightClickInput,
    type BetaComputerRightClickToolUseBlock as BetaComputerRightClickToolUseBlock,
    type BetaComputerScreenshotConfig as BetaComputerScreenshotConfig,
    type BetaComputerScreenshotInput as BetaComputerScreenshotInput,
    type BetaComputerScreenshotToolUseBlock as BetaComputerScreenshotToolUseBlock,
    type BetaComputerScrollConfig as BetaComputerScrollConfig,
    type BetaComputerScrollDirection as BetaComputerScrollDirection,
    type BetaComputerScrollInput as BetaComputerScrollInput,
    type BetaComputerScrollToolUseBlock as BetaComputerScrollToolUseBlock,
    type BetaComputerToolUseBlock as BetaComputerToolUseBlock,
    type BetaComputerToolset20260801 as BetaComputerToolset20260801,
    type BetaComputerToolsetConfigs as BetaComputerToolsetConfigs,
    type BetaComputerTripleClickConfig as BetaComputerTripleClickConfig,
    type BetaComputerTripleClickInput as BetaComputerTripleClickInput,
    type BetaComputerTripleClickToolUseBlock as BetaComputerTripleClickToolUseBlock,
    type BetaComputerTypeConfig as BetaComputerTypeConfig,
    type BetaComputerTypeInput as BetaComputerTypeInput,
    type BetaComputerTypeToolUseBlock as BetaComputerTypeToolUseBlock,
    type BetaComputerWaitConfig as BetaComputerWaitConfig,
    type BetaComputerWaitInput as BetaComputerWaitInput,
    type BetaComputerWaitToolUseBlock as BetaComputerWaitToolUseBlock,
    type BetaComputerZoomConfig as BetaComputerZoomConfig,
    type BetaComputerZoomInput as BetaComputerZoomInput,
    type BetaComputerZoomToolUseBlock as BetaComputerZoomToolUseBlock,
    type BetaContainer as BetaContainer,
    type BetaContainerParams as BetaContainerParams,
    type BetaContainerSkill as BetaContainerSkill,
    type BetaContainerUploadBlock as BetaContainerUploadBlock,
    type BetaContainerUploadBlockParam as BetaContainerUploadBlockParam,
    type BetaContentBlock as BetaContentBlock,
    type BetaContentBlockParam as BetaContentBlockParam,
    type BetaContentBlockSource as BetaContentBlockSource,
    type BetaContentBlockSourceContent as BetaContentBlockSourceContent,
    type BetaContextManagementConfig as BetaContextManagementConfig,
    type BetaContextManagementResponse as BetaContextManagementResponse,
    type BetaCountTokensContextManagementResponse as BetaCountTokensContextManagementResponse,
    type BetaDiagnostics as BetaDiagnostics,
    type BetaDiagnosticsParam as BetaDiagnosticsParam,
    type BetaDirectCaller as BetaDirectCaller,
    type BetaDocumentBlock as BetaDocumentBlock,
    type BetaEncryptedCodeExecutionResultBlock as BetaEncryptedCodeExecutionResultBlock,
    type BetaEncryptedCodeExecutionResultBlockParam as BetaEncryptedCodeExecutionResultBlockParam,
    type BetaEndTurnStopDetails as BetaEndTurnStopDetails,
    type BetaFallbackBlock as BetaFallbackBlock,
    type BetaFallbackBlockParam as BetaFallbackBlockParam,
    type BetaFallbackCreditNotApplied as BetaFallbackCreditNotApplied,
    type BetaFallbackCreditRedeemed as BetaFallbackCreditRedeemed,
    type BetaFallbackCreditTokenParam as BetaFallbackCreditTokenParam,
    type BetaFallbackCreditUsage as BetaFallbackCreditUsage,
    type BetaFallbackInfo as BetaFallbackInfo,
    type BetaFallbackInfoParam as BetaFallbackInfoParam,
    type BetaFallbackMessageIterationUsage as BetaFallbackMessageIterationUsage,
    type BetaFallbackParam as BetaFallbackParam,
    type BetaFallbackRefusalTrigger as BetaFallbackRefusalTrigger,
    type BetaFallbacksParam as BetaFallbacksParam,
    type BetaFileDocumentSource as BetaFileDocumentSource,
    type BetaFileImageSource as BetaFileImageSource,
    type BetaImageBlockParam as BetaImageBlockParam,
    type BetaImageTransformationsParam as BetaImageTransformationsParam,
    type BetaIncompleteContentBlock as BetaIncompleteContentBlock,
    type BetaIncompleteMCPToolUseBlock as BetaIncompleteMCPToolUseBlock,
    type BetaIncompleteServerToolUseBlock as BetaIncompleteServerToolUseBlock,
    type BetaIncompleteTextBlock as BetaIncompleteTextBlock,
    type BetaIncompleteThinkingBlock as BetaIncompleteThinkingBlock,
    type BetaIncompleteToolUseBlock as BetaIncompleteToolUseBlock,
    type BetaInputJSONDelta as BetaInputJSONDelta,
    type BetaJSONOutputFormat as BetaJSONOutputFormat,
    type BetaInputTokensClearAtLeast as BetaInputTokensClearAtLeast,
    type BetaInputTokensTrigger as BetaInputTokensTrigger,
    type BetaInputTransformation as BetaInputTransformation,
    type BetaIterationsUsage as BetaIterationsUsage,
    type BetaMaxTokensStopDetails as BetaMaxTokensStopDetails,
    type BetaMCPTool as BetaMCPTool,
    type BetaMCPToolConfig as BetaMCPToolConfig,
    type BetaMCPToolDefaultConfig as BetaMCPToolDefaultConfig,
    type BetaMCPToolListingBlock as BetaMCPToolListingBlock,
    type BetaMCPToolListingBlockParam as BetaMCPToolListingBlockParam,
    type BetaMCPToolParam as BetaMCPToolParam,
    type BetaMCPToolResultBlock as BetaMCPToolResultBlock,
    type BetaMCPToolResultContent as BetaMCPToolResultContent,
    type BetaMCPToolResultContentParam as BetaMCPToolResultContentParam,
    type BetaMCPToolResultImageBlock as BetaMCPToolResultImageBlock,
    type BetaMCPToolResultImageBlockParam as BetaMCPToolResultImageBlockParam,
    type BetaMCPToolUseBlock as BetaMCPToolUseBlock,
    type BetaMCPToolUseBlockParam as BetaMCPToolUseBlockParam,
    type BetaMCPToolset as BetaMCPToolset,
    type BetaMemoryTool20250818 as BetaMemoryTool20250818,
    type BetaMemoryTool20250818Command as BetaMemoryTool20250818Command,
    type BetaMemoryTool20250818CreateCommand as BetaMemoryTool20250818CreateCommand,
    type BetaMemoryTool20250818DeleteCommand as BetaMemoryTool20250818DeleteCommand,
    type BetaMemoryTool20250818InsertCommand as BetaMemoryTool20250818InsertCommand,
    type BetaMemoryTool20250818RenameCommand as BetaMemoryTool20250818RenameCommand,
    type BetaMemoryTool20250818StrReplaceCommand as BetaMemoryTool20250818StrReplaceCommand,
    type BetaMemoryTool20250818ViewCommand as BetaMemoryTool20250818ViewCommand,
    type BetaMessage as BetaMessage,
    type BetaMessageContentParam as BetaMessageContentParam,
    type BetaMessageDeltaUsage as BetaMessageDeltaUsage,
    type BetaMessageIterationUsage as BetaMessageIterationUsage,
    type BetaMessageParam as BetaMessageParam,
    type BetaMessageThreadParam as BetaMessageThreadParam,
    type BetaMessageTokensCount as BetaMessageTokensCount,
    type BetaMetadata as BetaMetadata,
    type BetaModelContextWindowExceededStopDetails as BetaModelContextWindowExceededStopDetails,
    type BetaOutputConfig as BetaOutputConfig,
    type BetaOutputTokensDetails as BetaOutputTokensDetails,
    type BetaPauseStopDetails as BetaPauseStopDetails,
    type BetaPlainTextSource as BetaPlainTextSource,
    type BetaRawContentBlockDelta as BetaRawContentBlockDelta,
    type BetaRawContentBlockDeltaEvent as BetaRawContentBlockDeltaEvent,
    type BetaRawContentBlockStartEvent as BetaRawContentBlockStartEvent,
    type BetaRawContentBlockStopEvent as BetaRawContentBlockStopEvent,
    type BetaRawMessageDeltaEvent as BetaRawMessageDeltaEvent,
    type BetaRawMessageStartEvent as BetaRawMessageStartEvent,
    type BetaRawMessageStopEvent as BetaRawMessageStopEvent,
    type BetaRawMessageStreamEvent as BetaRawMessageStreamEvent,
    type BetaRedactedThinkingBlock as BetaRedactedThinkingBlock,
    type BetaRedactedThinkingBlockParam as BetaRedactedThinkingBlockParam,
    type BetaRefusalStopDetails as BetaRefusalStopDetails,
    type BetaRefusalStopDetailsResumption as BetaRefusalStopDetailsResumption,
    type BetaRequestDocumentBlock as BetaRequestDocumentBlock,
    type BetaRequestMCPServerToolConfiguration as BetaRequestMCPServerToolConfiguration,
    type BetaRequestMCPServerURLDefinition as BetaRequestMCPServerURLDefinition,
    type BetaRequestMCPToolResultBlockParam as BetaRequestMCPToolResultBlockParam,
    type BetaRequestToolAdditionBlock as BetaRequestToolAdditionBlock,
    type BetaRequestToolRemovalBlock as BetaRequestToolRemovalBlock,
    type BetaResponseTool as BetaResponseTool,
    type BetaResponseToolAdditionBlock as BetaResponseToolAdditionBlock,
    type BetaResponseToolChangeMCPToolReference as BetaResponseToolChangeMCPToolReference,
    type BetaResponseToolChangeMCPToolsetReference as BetaResponseToolChangeMCPToolsetReference,
    type BetaResponseToolChangeToolReference as BetaResponseToolChangeToolReference,
    type BetaResponseToolInputSchema as BetaResponseToolInputSchema,
    type BetaResponseToolRemovalBlock as BetaResponseToolRemovalBlock,
    type BetaResponseToolUnion as BetaResponseToolUnion,
    type BetaResumptionAvailable as BetaResumptionAvailable,
    type BetaResumptionAvailableOnOtherModel as BetaResumptionAvailableOnOtherModel,
    type BetaResumptionDisabled as BetaResumptionDisabled,
    type BetaResumptionEnabled as BetaResumptionEnabled,
    type BetaResumptionParam as BetaResumptionParam,
    type BetaResumptionRequestChangedErrorDetails as BetaResumptionRequestChangedErrorDetails,
    type BetaResumptionTokenCheckUnavailableErrorDetails as BetaResumptionTokenCheckUnavailableErrorDetails,
    type BetaResumptionTokenInvalidErrorDetails as BetaResumptionTokenInvalidErrorDetails,
    type BetaResumptionTokenRequiredErrorDetails as BetaResumptionTokenRequiredErrorDetails,
    type BetaResumptionTokenUnusableErrorDetails as BetaResumptionTokenUnusableErrorDetails,
    type BetaResumptionUnavailable as BetaResumptionUnavailable,
    type BetaSchemaEnforcementFailedStopDetails as BetaSchemaEnforcementFailedStopDetails,
    type BetaSearchResultBlockParam as BetaSearchResultBlockParam,
    type BetaServerTimeoutStopDetails as BetaServerTimeoutStopDetails,
    type BetaServerToolCaller as BetaServerToolCaller,
    type BetaServerToolCaller20260120 as BetaServerToolCaller20260120,
    type BetaServerToolUsage as BetaServerToolUsage,
    type BetaServerToolUseBlock as BetaServerToolUseBlock,
    type BetaServerToolUseBlockParam as BetaServerToolUseBlockParam,
    type BetaSignatureDelta as BetaSignatureDelta,
    type BetaSkillParams as BetaSkillParams,
    type BetaStopDetails as BetaStopDetails,
    type BetaStopDetailsResumption as BetaStopDetailsResumption,
    type BetaStopReason as BetaStopReason,
    type BetaStopSequenceStopDetails as BetaStopSequenceStopDetails,
    type BetaSummarizeCompaction as BetaSummarizeCompaction,
    type BetaSystemMessageOutputConfig as BetaSystemMessageOutputConfig,
    type BetaSystemMessageParam as BetaSystemMessageParam,
    type BetaTextBlock as BetaTextBlock,
    type BetaTextBlockParam as BetaTextBlockParam,
    type BetaTextCitation as BetaTextCitation,
    type BetaTextCitationParam as BetaTextCitationParam,
    type BetaTextDelta as BetaTextDelta,
    type BetaTextEditorCodeExecutionCreateResultBlock as BetaTextEditorCodeExecutionCreateResultBlock,
    type BetaTextEditorCodeExecutionCreateResultBlockParam as BetaTextEditorCodeExecutionCreateResultBlockParam,
    type BetaTextEditorCodeExecutionStrReplaceResultBlock as BetaTextEditorCodeExecutionStrReplaceResultBlock,
    type BetaTextEditorCodeExecutionStrReplaceResultBlockParam as BetaTextEditorCodeExecutionStrReplaceResultBlockParam,
    type BetaTextEditorCodeExecutionToolResultBlock as BetaTextEditorCodeExecutionToolResultBlock,
    type BetaTextEditorCodeExecutionToolResultBlockParam as BetaTextEditorCodeExecutionToolResultBlockParam,
    type BetaTextEditorCodeExecutionToolResultErrorObject as BetaTextEditorCodeExecutionToolResultErrorObject,
    type BetaTextEditorCodeExecutionToolResultErrorParam as BetaTextEditorCodeExecutionToolResultErrorParam,
    type BetaTextEditorCodeExecutionViewResultBlock as BetaTextEditorCodeExecutionViewResultBlock,
    type BetaTextEditorCodeExecutionViewResultBlockParam as BetaTextEditorCodeExecutionViewResultBlockParam,
    type BetaThinkingBlock as BetaThinkingBlock,
    type BetaThinkingBlockBinding as BetaThinkingBlockBinding,
    type BetaThinkingBlockParam as BetaThinkingBlockParam,
    type BetaThinkingConfigAdaptive as BetaThinkingConfigAdaptive,
    type BetaThinkingConfigBetweenTools as BetaThinkingConfigBetweenTools,
    type BetaThinkingConfigDisabled as BetaThinkingConfigDisabled,
    type BetaThinkingConfigEnabled as BetaThinkingConfigEnabled,
    type BetaThinkingConfigParam as BetaThinkingConfigParam,
    type BetaThinkingDelta as BetaThinkingDelta,
    type BetaThinkingDroppedInputTransformation as BetaThinkingDroppedInputTransformation,
    type BetaThinkingMismatchAllowedInputTransformation as BetaThinkingMismatchAllowedInputTransformation,
    type BetaThinkingPrefixMismatchBehavior as BetaThinkingPrefixMismatchBehavior,
    type BetaThinkingTurns as BetaThinkingTurns,
    type BetaThreadContinueParams as BetaThreadContinueParams,
    type BetaThreadCreateParams as BetaThreadCreateParams,
    type BetaTokenTaskBudget as BetaTokenTaskBudget,
    type BetaTool as BetaTool,
    type BetaToolBash20241022 as BetaToolBash20241022,
    type BetaToolBash20250124 as BetaToolBash20250124,
    type BetaToolChangeMCPToolReference as BetaToolChangeMCPToolReference,
    type BetaToolChangeMCPToolsetReference as BetaToolChangeMCPToolsetReference,
    type BetaToolChangeToolDefinition as BetaToolChangeToolDefinition,
    type BetaToolChangeToolDefinitionParam as BetaToolChangeToolDefinitionParam,
    type BetaToolChangeToolReference as BetaToolChangeToolReference,
    type BetaToolChoice as BetaToolChoice,
    type BetaToolChoiceAny as BetaToolChoiceAny,
    type BetaToolChoiceAuto as BetaToolChoiceAuto,
    type BetaToolChoiceNone as BetaToolChoiceNone,
    type BetaToolChoiceTool as BetaToolChoiceTool,
    type BetaToolComputerUse20241022 as BetaToolComputerUse20241022,
    type BetaToolComputerUse20250124 as BetaToolComputerUse20250124,
    type BetaToolComputerUse20251124 as BetaToolComputerUse20251124,
    type BetaToolReferenceBlock as BetaToolReferenceBlock,
    type BetaToolReferenceBlockParam as BetaToolReferenceBlockParam,
    type BetaToolResultBlockParam as BetaToolResultBlockParam,
    type BetaToolSearchToolResultErrorObject as BetaToolSearchToolResultErrorObject,
    type BetaToolTextEditor20241022 as BetaToolTextEditor20241022,
    type BetaToolTextEditor20250124 as BetaToolTextEditor20250124,
    type BetaToolTextEditor20250429 as BetaToolTextEditor20250429,
    type BetaToolTextEditor20250728 as BetaToolTextEditor20250728,
    type BetaToolUnion as BetaToolUnion,
    type BetaToolUseBlock as BetaToolUseBlock,
    type BetaToolUseBlockParam as BetaToolUseBlockParam,
    type BetaToolUseCaller as BetaToolUseCaller,
    type BetaToolUseStopDetails as BetaToolUseStopDetails,
    type BetaToolUsesKeep as BetaToolUsesKeep,
    type BetaToolUsesTrigger as BetaToolUsesTrigger,
    type BetaToolsetToolUseBlock as BetaToolsetToolUseBlock,
    type BetaURLImageSource as BetaURLImageSource,
    type BetaURLPDFSource as BetaURLPDFSource,
    type BetaUsage as BetaUsage,
    type BetaUserLocation as BetaUserLocation,
    type BetaUserMessageParam as BetaUserMessageParam,
    type BetaWaitTool20261101 as BetaWaitTool20261101,
    type BetaWebFetchBlock as BetaWebFetchBlock,
    type BetaWebFetchBlockParam as BetaWebFetchBlockParam,
    type BetaWebFetchTool20250910 as BetaWebFetchTool20250910,
    type BetaWebFetchTool20260209 as BetaWebFetchTool20260209,
    type BetaWebFetchTool20260309 as BetaWebFetchTool20260309,
    type BetaWebFetchTool20260318 as BetaWebFetchTool20260318,
    type BetaWebFetchToolResultBlock as BetaWebFetchToolResultBlock,
    type BetaWebFetchToolResultBlockParam as BetaWebFetchToolResultBlockParam,
    type BetaWebFetchToolResultErrorBlock as BetaWebFetchToolResultErrorBlock,
    type BetaWebFetchToolResultErrorBlockParam as BetaWebFetchToolResultErrorBlockParam,
    type BetaWebFetchToolResultErrorCode as BetaWebFetchToolResultErrorCode,
    type BetaWebFetchURLSourceAll as BetaWebFetchURLSourceAll,
    type BetaWebFetchURLSourceExcept as BetaWebFetchURLSourceExcept,
    type BetaWebFetchURLSourceNone as BetaWebFetchURLSourceNone,
    type BetaWebFetchURLSourceOnly as BetaWebFetchURLSourceOnly,
    type BetaWebFetchURLSourceToolReference as BetaWebFetchURLSourceToolReference,
    type BetaWebFetchURLSources as BetaWebFetchURLSources,
    type BetaWebSearchResultBlock as BetaWebSearchResultBlock,
    type BetaWebSearchResultBlockParam as BetaWebSearchResultBlockParam,
    type BetaWebSearchTool20250305 as BetaWebSearchTool20250305,
    type BetaWebSearchTool20260209 as BetaWebSearchTool20260209,
    type BetaWebSearchTool20260318 as BetaWebSearchTool20260318,
    type BetaWebSearchToolRequestErrorObject as BetaWebSearchToolRequestErrorObject,
    type BetaWebSearchToolResultBlock as BetaWebSearchToolResultBlock,
    type BetaWebSearchToolResultBlockContent as BetaWebSearchToolResultBlockContent,
    type BetaWebSearchToolResultBlockParam as BetaWebSearchToolResultBlockParam,
    type BetaWebSearchToolResultBlockParamContent as BetaWebSearchToolResultBlockParamContent,
    type BetaWebSearchToolResultErrorCode as BetaWebSearchToolResultErrorCode,
    type BetaWebSearchToolResultErrorObject as BetaWebSearchToolResultErrorObject,
    type BetaBase64PDFBlock as BetaBase64PDFBlock,
    type BetaWebSearchToolResultError as BetaWebSearchToolResultError,
    type BetaWebSearchToolRequestError as BetaWebSearchToolRequestError,
    type BetaCodeExecutionToolResultError as BetaCodeExecutionToolResultError,
    type BetaBashCodeExecutionToolResultError as BetaBashCodeExecutionToolResultError,
    type BetaTextEditorCodeExecutionToolResultError as BetaTextEditorCodeExecutionToolResultError,
    type BetaToolSearchToolResultError as BetaToolSearchToolResultError,
    type BetaAdvisorToolResultError as BetaAdvisorToolResultError,
    type BetaResponseToolUseBlockUnion as BetaResponseToolUseBlockUnion,
    type BetaResponseBrowserToolUseBlock as BetaResponseBrowserToolUseBlock,
    type BetaResponseBrowserCloseTabToolUseBlock as BetaResponseBrowserCloseTabToolUseBlock,
    type BetaResponseBrowserDoubleClickToolUseBlock as BetaResponseBrowserDoubleClickToolUseBlock,
    type BetaResponseBrowserFileUploadToolUseBlock as BetaResponseBrowserFileUploadToolUseBlock,
    type BetaResponseBrowserFindToolUseBlock as BetaResponseBrowserFindToolUseBlock,
    type BetaResponseBrowserFormInputToolUseBlock as BetaResponseBrowserFormInputToolUseBlock,
    type BetaResponseBrowserGetPageTextToolUseBlock as BetaResponseBrowserGetPageTextToolUseBlock,
    type BetaResponseBrowserHoldKeyToolUseBlock as BetaResponseBrowserHoldKeyToolUseBlock,
    type BetaResponseBrowserHoverToolUseBlock as BetaResponseBrowserHoverToolUseBlock,
    type BetaResponseBrowserJavascriptExecToolUseBlock as BetaResponseBrowserJavascriptExecToolUseBlock,
    type BetaResponseBrowserKeyToolUseBlock as BetaResponseBrowserKeyToolUseBlock,
    type BetaResponseBrowserLeftClickDragToolUseBlock as BetaResponseBrowserLeftClickDragToolUseBlock,
    type BetaResponseBrowserLeftClickToolUseBlock as BetaResponseBrowserLeftClickToolUseBlock,
    type BetaResponseBrowserLeftMouseDownToolUseBlock as BetaResponseBrowserLeftMouseDownToolUseBlock,
    type BetaResponseBrowserLeftMouseUpToolUseBlock as BetaResponseBrowserLeftMouseUpToolUseBlock,
    type BetaResponseBrowserListTabsToolUseBlock as BetaResponseBrowserListTabsToolUseBlock,
    type BetaResponseBrowserMiddleClickToolUseBlock as BetaResponseBrowserMiddleClickToolUseBlock,
    type BetaResponseBrowserMouseMoveToolUseBlock as BetaResponseBrowserMouseMoveToolUseBlock,
    type BetaResponseBrowserNavigateToolUseBlock as BetaResponseBrowserNavigateToolUseBlock,
    type BetaResponseBrowserNewTabToolUseBlock as BetaResponseBrowserNewTabToolUseBlock,
    type BetaResponseBrowserReadConsoleToolUseBlock as BetaResponseBrowserReadConsoleToolUseBlock,
    type BetaResponseBrowserReadNetworkToolUseBlock as BetaResponseBrowserReadNetworkToolUseBlock,
    type BetaResponseBrowserReadPageToolUseBlock as BetaResponseBrowserReadPageToolUseBlock,
    type BetaResponseBrowserRightClickToolUseBlock as BetaResponseBrowserRightClickToolUseBlock,
    type BetaResponseBrowserScreenshotToolUseBlock as BetaResponseBrowserScreenshotToolUseBlock,
    type BetaResponseBrowserScrollToToolUseBlock as BetaResponseBrowserScrollToToolUseBlock,
    type BetaResponseBrowserScrollToolUseBlock as BetaResponseBrowserScrollToolUseBlock,
    type BetaResponseBrowserSwitchTabToolUseBlock as BetaResponseBrowserSwitchTabToolUseBlock,
    type BetaResponseBrowserTripleClickToolUseBlock as BetaResponseBrowserTripleClickToolUseBlock,
    type BetaResponseBrowserTypeToolUseBlock as BetaResponseBrowserTypeToolUseBlock,
    type BetaResponseBrowserWaitToolUseBlock as BetaResponseBrowserWaitToolUseBlock,
    type BetaResponseBrowserZoomToolUseBlock as BetaResponseBrowserZoomToolUseBlock,
    type BetaResponseComputerToolUseBlock as BetaResponseComputerToolUseBlock,
    type BetaResponseComputerCursorPositionToolUseBlock as BetaResponseComputerCursorPositionToolUseBlock,
    type BetaResponseComputerDoubleClickToolUseBlock as BetaResponseComputerDoubleClickToolUseBlock,
    type BetaResponseComputerHoldKeyToolUseBlock as BetaResponseComputerHoldKeyToolUseBlock,
    type BetaResponseComputerKeyToolUseBlock as BetaResponseComputerKeyToolUseBlock,
    type BetaResponseComputerLeftClickDragToolUseBlock as BetaResponseComputerLeftClickDragToolUseBlock,
    type BetaResponseComputerLeftClickToolUseBlock as BetaResponseComputerLeftClickToolUseBlock,
    type BetaResponseComputerLeftMouseDownToolUseBlock as BetaResponseComputerLeftMouseDownToolUseBlock,
    type BetaResponseComputerLeftMouseUpToolUseBlock as BetaResponseComputerLeftMouseUpToolUseBlock,
    type BetaResponseComputerMiddleClickToolUseBlock as BetaResponseComputerMiddleClickToolUseBlock,
    type BetaResponseComputerMouseMoveToolUseBlock as BetaResponseComputerMouseMoveToolUseBlock,
    type BetaResponseComputerRightClickToolUseBlock as BetaResponseComputerRightClickToolUseBlock,
    type BetaResponseComputerScreenshotToolUseBlock as BetaResponseComputerScreenshotToolUseBlock,
    type BetaResponseComputerScrollToolUseBlock as BetaResponseComputerScrollToolUseBlock,
    type BetaResponseComputerTripleClickToolUseBlock as BetaResponseComputerTripleClickToolUseBlock,
    type BetaResponseComputerTypeToolUseBlock as BetaResponseComputerTypeToolUseBlock,
    type BetaResponseComputerWaitToolUseBlock as BetaResponseComputerWaitToolUseBlock,
    type BetaResponseComputerZoomToolUseBlock as BetaResponseComputerZoomToolUseBlock,
    type MessageCreateParams as MessageCreateParams,
    type MessageCreateParamsNonStreaming as MessageCreateParamsNonStreaming,
    type MessageCreateParamsStreaming as MessageCreateParamsStreaming,
    type MessageCountTokensParams as MessageCountTokensParams,
  };

  export {
    Agents as Agents,
    type BetaManagedAgentsAdvisor as BetaManagedAgentsAdvisor,
    type BetaManagedAgentsAgent as BetaManagedAgentsAgent,
    type BetaManagedAgentsAgentReference as BetaManagedAgentsAgentReference,
    type BetaManagedAgentsAgentToolConfig as BetaManagedAgentsAgentToolConfig,
    type BetaManagedAgentsAgentToolConfigParams as BetaManagedAgentsAgentToolConfigParams,
    type BetaManagedAgentsAgentToolsetDefaultConfig as BetaManagedAgentsAgentToolsetDefaultConfig,
    type BetaManagedAgentsAgentToolsetDefaultConfigParams as BetaManagedAgentsAgentToolsetDefaultConfigParams,
    type BetaManagedAgentsAgentToolset20260401 as BetaManagedAgentsAgentToolset20260401,
    type BetaManagedAgentsAgentToolset20260401BashInput as BetaManagedAgentsAgentToolset20260401BashInput,
    type BetaManagedAgentsAgentToolset20260401EditInput as BetaManagedAgentsAgentToolset20260401EditInput,
    type BetaManagedAgentsAgentToolset20260401GlobInput as BetaManagedAgentsAgentToolset20260401GlobInput,
    type BetaManagedAgentsAgentToolset20260401GrepInput as BetaManagedAgentsAgentToolset20260401GrepInput,
    type BetaManagedAgentsAgentToolset20260401Params as BetaManagedAgentsAgentToolset20260401Params,
    type BetaManagedAgentsAgentToolset20260401ReadInput as BetaManagedAgentsAgentToolset20260401ReadInput,
    type BetaManagedAgentsAgentToolset20260401WriteInput as BetaManagedAgentsAgentToolset20260401WriteInput,
    type BetaManagedAgentsAlwaysAllowPolicy as BetaManagedAgentsAlwaysAllowPolicy,
    type BetaManagedAgentsAlwaysAskPolicy as BetaManagedAgentsAlwaysAskPolicy,
    type BetaManagedAgentsAnthropicSkill as BetaManagedAgentsAnthropicSkill,
    type BetaManagedAgentsAnthropicSkillParams as BetaManagedAgentsAnthropicSkillParams,
    type BetaManagedAgentsAutoPolicy as BetaManagedAgentsAutoPolicy,
    type BetaManagedAgentsAWSRoleExecutionIdentity as BetaManagedAgentsAWSRoleExecutionIdentity,
    type BetaManagedAgentsAWSRoleExecutionIdentityParams as BetaManagedAgentsAWSRoleExecutionIdentityParams,
    type BetaManagedAgentsBashToolConfig as BetaManagedAgentsBashToolConfig,
    type BetaManagedAgentsBashToolConfigParams as BetaManagedAgentsBashToolConfigParams,
    type BetaManagedAgentsCustomSkill as BetaManagedAgentsCustomSkill,
    type BetaManagedAgentsCustomSkillParams as BetaManagedAgentsCustomSkillParams,
    type BetaManagedAgentsCustomTool as BetaManagedAgentsCustomTool,
    type BetaManagedAgentsCustomToolInputSchema as BetaManagedAgentsCustomToolInputSchema,
    type BetaManagedAgentsCustomToolParams as BetaManagedAgentsCustomToolParams,
    type BetaManagedAgentsEditToolConfig as BetaManagedAgentsEditToolConfig,
    type BetaManagedAgentsEditToolConfigParams as BetaManagedAgentsEditToolConfigParams,
    type BetaManagedAgentsEffortHigh as BetaManagedAgentsEffortHigh,
    type BetaManagedAgentsEffortLow as BetaManagedAgentsEffortLow,
    type BetaManagedAgentsEffortMax as BetaManagedAgentsEffortMax,
    type BetaManagedAgentsEffortMedium as BetaManagedAgentsEffortMedium,
    type BetaManagedAgentsEffortXhigh as BetaManagedAgentsEffortXhigh,
    type BetaManagedAgentsExecutionIdentity as BetaManagedAgentsExecutionIdentity,
    type BetaManagedAgentsExecutionIdentityParams as BetaManagedAgentsExecutionIdentityParams,
    type BetaManagedAgentsGlobToolConfig as BetaManagedAgentsGlobToolConfig,
    type BetaManagedAgentsGlobToolConfigParams as BetaManagedAgentsGlobToolConfigParams,
    type BetaManagedAgentsGrepToolConfig as BetaManagedAgentsGrepToolConfig,
    type BetaManagedAgentsGrepToolConfigParams as BetaManagedAgentsGrepToolConfigParams,
    type BetaManagedAgentsMCPServerURLDefinition as BetaManagedAgentsMCPServerURLDefinition,
    type BetaManagedAgentsMCPToolConfig as BetaManagedAgentsMCPToolConfig,
    type BetaManagedAgentsMCPToolConfigParams as BetaManagedAgentsMCPToolConfigParams,
    type BetaManagedAgentsMCPToolset as BetaManagedAgentsMCPToolset,
    type BetaManagedAgentsMCPToolsetDefaultConfig as BetaManagedAgentsMCPToolsetDefaultConfig,
    type BetaManagedAgentsMCPToolsetDefaultConfigParams as BetaManagedAgentsMCPToolsetDefaultConfigParams,
    type BetaManagedAgentsMCPToolsetParams as BetaManagedAgentsMCPToolsetParams,
    type BetaManagedAgentsModel as BetaManagedAgentsModel,
    type BetaManagedAgentsModelConfig as BetaManagedAgentsModelConfig,
    type BetaManagedAgentsModelConfigParams as BetaManagedAgentsModelConfigParams,
    type BetaManagedAgentsMultiagentAdvisor as BetaManagedAgentsMultiagentAdvisor,
    type BetaManagedAgentsMultiagentAdvisorDisabled as BetaManagedAgentsMultiagentAdvisorDisabled,
    type BetaManagedAgentsMultiagentAdvisorDisabledParams as BetaManagedAgentsMultiagentAdvisorDisabledParams,
    type BetaManagedAgentsMultiagentAdvisorEnabled as BetaManagedAgentsMultiagentAdvisorEnabled,
    type BetaManagedAgentsMultiagentAdvisorEnabledParams as BetaManagedAgentsMultiagentAdvisorEnabledParams,
    type BetaManagedAgentsMultiagentAdvisorParams as BetaManagedAgentsMultiagentAdvisorParams,
    type BetaManagedAgentsMultiagentCoordinator as BetaManagedAgentsMultiagentCoordinator,
    type BetaManagedAgentsMultiagentCoordinatorParams as BetaManagedAgentsMultiagentCoordinatorParams,
    type BetaManagedAgentsMultiagentInlineAgents as BetaManagedAgentsMultiagentInlineAgents,
    type BetaManagedAgentsMultiagentInlineAgentsDisabled as BetaManagedAgentsMultiagentInlineAgentsDisabled,
    type BetaManagedAgentsMultiagentInlineAgentsDisabledParams as BetaManagedAgentsMultiagentInlineAgentsDisabledParams,
    type BetaManagedAgentsMultiagentInlineAgentsEnabled as BetaManagedAgentsMultiagentInlineAgentsEnabled,
    type BetaManagedAgentsMultiagentInlineAgentsEnabledParams as BetaManagedAgentsMultiagentInlineAgentsEnabledParams,
    type BetaManagedAgentsMultiagentInlineAgentsParams as BetaManagedAgentsMultiagentInlineAgentsParams,
    type BetaManagedAgentsMultiagentPredefinedAgentParams as BetaManagedAgentsMultiagentPredefinedAgentParams,
    type BetaManagedAgentsMultiagentSelfParams as BetaManagedAgentsMultiagentSelfParams,
    type BetaManagedAgentsMultiagentSubagents as BetaManagedAgentsMultiagentSubagents,
    type BetaManagedAgentsMultiagentSubagentsDisabled as BetaManagedAgentsMultiagentSubagentsDisabled,
    type BetaManagedAgentsMultiagentSubagentsDisabledParams as BetaManagedAgentsMultiagentSubagentsDisabledParams,
    type BetaManagedAgentsMultiagentSubagentsEnabled as BetaManagedAgentsMultiagentSubagentsEnabled,
    type BetaManagedAgentsMultiagentSubagentsEnabledParams as BetaManagedAgentsMultiagentSubagentsEnabledParams,
    type BetaManagedAgentsMultiagentSubagentsParams as BetaManagedAgentsMultiagentSubagentsParams,
    type BetaManagedAgentsMultiagentWorkflows as BetaManagedAgentsMultiagentWorkflows,
    type BetaManagedAgentsMultiagentWorkflowsDisabled as BetaManagedAgentsMultiagentWorkflowsDisabled,
    type BetaManagedAgentsMultiagentWorkflowsDisabledParams as BetaManagedAgentsMultiagentWorkflowsDisabledParams,
    type BetaManagedAgentsMultiagentWorkflowsEnabled as BetaManagedAgentsMultiagentWorkflowsEnabled,
    type BetaManagedAgentsMultiagentWorkflowsEnabledParams as BetaManagedAgentsMultiagentWorkflowsEnabledParams,
    type BetaManagedAgentsMultiagentWorkflowsParams as BetaManagedAgentsMultiagentWorkflowsParams,
    type BetaManagedAgentsMultiagent20261001 as BetaManagedAgentsMultiagent20261001,
    type BetaManagedAgentsMultiagent20261001Params as BetaManagedAgentsMultiagent20261001Params,
    type BetaManagedAgentsReadToolConfig as BetaManagedAgentsReadToolConfig,
    type BetaManagedAgentsReadToolConfigParams as BetaManagedAgentsReadToolConfigParams,
    type BetaManagedAgentsServiceAccountExecutionIdentity as BetaManagedAgentsServiceAccountExecutionIdentity,
    type BetaManagedAgentsServiceAccountExecutionIdentityParams as BetaManagedAgentsServiceAccountExecutionIdentityParams,
    type BetaManagedAgentsSessionThreadAgent as BetaManagedAgentsSessionThreadAgent,
    type BetaManagedAgentsSkillParams as BetaManagedAgentsSkillParams,
    type BetaManagedAgentsURLMCPServerParams as BetaManagedAgentsURLMCPServerParams,
    type BetaManagedAgentsUserLocation as BetaManagedAgentsUserLocation,
    type BetaManagedAgentsWebFetchToolConfig as BetaManagedAgentsWebFetchToolConfig,
    type BetaManagedAgentsWebFetchToolConfigParams as BetaManagedAgentsWebFetchToolConfigParams,
    type BetaManagedAgentsWebFetchURLSourceAll as BetaManagedAgentsWebFetchURLSourceAll,
    type BetaManagedAgentsWebFetchURLSourceExcept as BetaManagedAgentsWebFetchURLSourceExcept,
    type BetaManagedAgentsWebFetchURLSourceNone as BetaManagedAgentsWebFetchURLSourceNone,
    type BetaManagedAgentsWebFetchURLSourceOnly as BetaManagedAgentsWebFetchURLSourceOnly,
    type BetaManagedAgentsWebFetchURLSourceShorthand as BetaManagedAgentsWebFetchURLSourceShorthand,
    type BetaManagedAgentsWebFetchURLSourceToolFilter as BetaManagedAgentsWebFetchURLSourceToolFilter,
    type BetaManagedAgentsWebFetchURLSourceToolFilterParams as BetaManagedAgentsWebFetchURLSourceToolFilterParams,
    type BetaManagedAgentsWebFetchURLSourceToolReference as BetaManagedAgentsWebFetchURLSourceToolReference,
    type BetaManagedAgentsWebFetchURLSourceUserInput as BetaManagedAgentsWebFetchURLSourceUserInput,
    type BetaManagedAgentsWebFetchURLSourceUserInputParams as BetaManagedAgentsWebFetchURLSourceUserInputParams,
    type BetaManagedAgentsWebFetchURLSources as BetaManagedAgentsWebFetchURLSources,
    type BetaManagedAgentsWebFetchURLSourcesParams as BetaManagedAgentsWebFetchURLSourcesParams,
    type BetaManagedAgentsWebSearchToolConfig as BetaManagedAgentsWebSearchToolConfig,
    type BetaManagedAgentsWebSearchToolConfigParams as BetaManagedAgentsWebSearchToolConfigParams,
    type BetaManagedAgentsWriteToolConfig as BetaManagedAgentsWriteToolConfig,
    type BetaManagedAgentsWriteToolConfigParams as BetaManagedAgentsWriteToolConfigParams,
    type BetaManagedAgentsAgentsPageCursor as BetaManagedAgentsAgentsPageCursor,
    type AgentCreateParams as AgentCreateParams,
    type AgentRetrieveParams as AgentRetrieveParams,
    type AgentUpdateParams as AgentUpdateParams,
    type AgentListParams as AgentListParams,
    type AgentArchiveParams as AgentArchiveParams,
  };

  export {
    Environments as Environments,
    BetaEnvironmentArchivedError as BetaEnvironmentArchivedError,
    BetaInvalidConfigTypeChangeError as BetaInvalidConfigTypeChangeError,
    BetaInvalidMetadataError as BetaInvalidMetadataError,
    BetaEnvironmentCreateDisabledError as BetaEnvironmentCreateDisabledError,
    BetaEnvironmentUpdateDisabledError as BetaEnvironmentUpdateDisabledError,
    BetaEnvironmentNotFoundError as BetaEnvironmentNotFoundError,
    type BetaCloudConfig as BetaCloudConfig,
    type BetaCloudConfigParams as BetaCloudConfigParams,
    type BetaEnvironment as BetaEnvironment,
    type BetaEnvironmentArchivedErrorDetails as BetaEnvironmentArchivedErrorDetails,
    type BetaEnvironmentCreateDisabledErrorDetails as BetaEnvironmentCreateDisabledErrorDetails,
    type BetaEnvironmentDeleteResponse as BetaEnvironmentDeleteResponse,
    type BetaEnvironmentNotFoundErrorDetails as BetaEnvironmentNotFoundErrorDetails,
    type BetaEnvironmentUpdateDisabledErrorDetails as BetaEnvironmentUpdateDisabledErrorDetails,
    type BetaInvalidConfigTypeChangeErrorDetails as BetaInvalidConfigTypeChangeErrorDetails,
    type BetaInvalidMetadataErrorDetails as BetaInvalidMetadataErrorDetails,
    type BetaLimitedNetwork as BetaLimitedNetwork,
    type BetaLimitedNetworkParams as BetaLimitedNetworkParams,
    type BetaPackages as BetaPackages,
    type BetaPackagesParams as BetaPackagesParams,
    type BetaSelfHostedConfig as BetaSelfHostedConfig,
    type BetaSelfHostedConfigParams as BetaSelfHostedConfigParams,
    type BetaUnrestrictedNetwork as BetaUnrestrictedNetwork,
    type BetaEnvironmentsPageCursor as BetaEnvironmentsPageCursor,
    type EnvironmentCreateParams as EnvironmentCreateParams,
    type EnvironmentRetrieveParams as EnvironmentRetrieveParams,
    type EnvironmentUpdateParams as EnvironmentUpdateParams,
    type EnvironmentListParams as EnvironmentListParams,
    type EnvironmentDeleteParams as EnvironmentDeleteParams,
    type EnvironmentArchiveParams as EnvironmentArchiveParams,
  };

  export {
    Sessions as Sessions,
    type BetaManagedAgentsAdvisorParams as BetaManagedAgentsAdvisorParams,
    type BetaManagedAgentsAgentMessagePreview as BetaManagedAgentsAgentMessagePreview,
    type BetaManagedAgentsAgentParams as BetaManagedAgentsAgentParams,
    type BetaManagedAgentsAgentThinkingPreview as BetaManagedAgentsAgentThinkingPreview,
    type BetaManagedAgentsAgentWithOverridesParams as BetaManagedAgentsAgentWithOverridesParams,
    type BetaManagedAgentsBranchCheckout as BetaManagedAgentsBranchCheckout,
    type BetaManagedAgentsBudgetLimit as BetaManagedAgentsBudgetLimit,
    type BetaManagedAgentsCacheCreationUsage as BetaManagedAgentsCacheCreationUsage,
    type BetaManagedAgentsCommitCheckout as BetaManagedAgentsCommitCheckout,
    type BetaManagedAgentsDeletedSession as BetaManagedAgentsDeletedSession,
    type BetaManagedAgentsDeltaContent as BetaManagedAgentsDeltaContent,
    type BetaManagedAgentsDeltaEvent as BetaManagedAgentsDeltaEvent,
    type BetaManagedAgentsDeltaType as BetaManagedAgentsDeltaType,
    type BetaManagedAgentsFileResourceParams as BetaManagedAgentsFileResourceParams,
    type BetaManagedAgentsGitHubRepositoryResourceParams as BetaManagedAgentsGitHubRepositoryResourceParams,
    type BetaManagedAgentsMemoryStoreResourceParam as BetaManagedAgentsMemoryStoreResourceParam,
    type BetaManagedAgentsMultiagent as BetaManagedAgentsMultiagent,
    type BetaManagedAgentsMultiagentParams as BetaManagedAgentsMultiagentParams,
    type BetaManagedAgentsMultiagentRosterEntryParams as BetaManagedAgentsMultiagentRosterEntryParams,
    type BetaManagedAgentsOutcomeEvaluationResource as BetaManagedAgentsOutcomeEvaluationResource,
    type BetaManagedAgentsServerToolUsage as BetaManagedAgentsServerToolUsage,
    type BetaManagedAgentsSession as BetaManagedAgentsSession,
    type BetaManagedAgentsSessionAgent as BetaManagedAgentsSessionAgent,
    type BetaManagedAgentsSessionAgentUpdate as BetaManagedAgentsSessionAgentUpdate,
    type BetaManagedAgentsSessionAsyncTools as BetaManagedAgentsSessionAsyncTools,
    type BetaManagedAgentsSessionAsyncToolsDisabled as BetaManagedAgentsSessionAsyncToolsDisabled,
    type BetaManagedAgentsSessionAsyncToolsDisabledParams as BetaManagedAgentsSessionAsyncToolsDisabledParams,
    type BetaManagedAgentsSessionAsyncToolsEnabled as BetaManagedAgentsSessionAsyncToolsEnabled,
    type BetaManagedAgentsSessionAsyncToolsEnabledParams as BetaManagedAgentsSessionAsyncToolsEnabledParams,
    type BetaManagedAgentsSessionAsyncToolsParams as BetaManagedAgentsSessionAsyncToolsParams,
    type BetaManagedAgentsSessionMultiagent as BetaManagedAgentsSessionMultiagent,
    type BetaManagedAgentsSessionMultiagentCoordinator as BetaManagedAgentsSessionMultiagentCoordinator,
    type BetaManagedAgentsSessionMultiagentSubagents as BetaManagedAgentsSessionMultiagentSubagents,
    type BetaManagedAgentsSessionMultiagentSubagentsEnabled as BetaManagedAgentsSessionMultiagentSubagentsEnabled,
    type BetaManagedAgentsSessionMultiagentWorkflows as BetaManagedAgentsSessionMultiagentWorkflows,
    type BetaManagedAgentsSessionMultiagentWorkflowsEnabled as BetaManagedAgentsSessionMultiagentWorkflowsEnabled,
    type BetaManagedAgentsSessionMultiagent20261001 as BetaManagedAgentsSessionMultiagent20261001,
    type BetaManagedAgentsSessionStats as BetaManagedAgentsSessionStats,
    type BetaManagedAgentsSessionUpdatedEvent as BetaManagedAgentsSessionUpdatedEvent,
    type BetaManagedAgentsSessionUsage as BetaManagedAgentsSessionUsage,
    type BetaManagedAgentsSessionUsageEvent as BetaManagedAgentsSessionUsageEvent,
    type BetaManagedAgentsStartEvent as BetaManagedAgentsStartEvent,
    type BetaManagedAgentsStartEventPreview as BetaManagedAgentsStartEventPreview,
    type BetaManagedAgentsSystemContentBlock as BetaManagedAgentsSystemContentBlock,
    type BetaManagedAgentsSystemMessageEvent as BetaManagedAgentsSystemMessageEvent,
    type BetaManagedAgentsUserToolResultEvent as BetaManagedAgentsUserToolResultEvent,
    type BetaManagedAgentsSessionsBidirectionalPageCursor as BetaManagedAgentsSessionsBidirectionalPageCursor,
    type SessionCreateParams as SessionCreateParams,
    type SessionRetrieveParams as SessionRetrieveParams,
    type SessionUpdateParams as SessionUpdateParams,
    type SessionListParams as SessionListParams,
    type SessionDeleteParams as SessionDeleteParams,
    type SessionArchiveParams as SessionArchiveParams,
  };

  export {
    Deployments as Deployments,
    type BetaManagedAgentsAgentArchivedDeploymentPausedReasonErrorObject as BetaManagedAgentsAgentArchivedDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsCronSchedule as BetaManagedAgentsCronSchedule,
    type BetaManagedAgentsCronScheduleParams as BetaManagedAgentsCronScheduleParams,
    type BetaManagedAgentsDeployment as BetaManagedAgentsDeployment,
    type BetaManagedAgentsDeploymentInitialEvent as BetaManagedAgentsDeploymentInitialEvent,
    type BetaManagedAgentsDeploymentInitialEventParams as BetaManagedAgentsDeploymentInitialEventParams,
    type BetaManagedAgentsDeploymentPausedReason as BetaManagedAgentsDeploymentPausedReason,
    type BetaManagedAgentsDeploymentPausedReasonErrorObject as BetaManagedAgentsDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsDeploymentStatus as BetaManagedAgentsDeploymentStatus,
    type BetaManagedAgentsDeploymentSystemMessageEvent as BetaManagedAgentsDeploymentSystemMessageEvent,
    type BetaManagedAgentsDeploymentUserDefineOutcomeEvent as BetaManagedAgentsDeploymentUserDefineOutcomeEvent,
    type BetaManagedAgentsDeploymentUserMessageEvent as BetaManagedAgentsDeploymentUserMessageEvent,
    type BetaManagedAgentsEnvironmentArchivedDeploymentPausedReasonErrorObject as BetaManagedAgentsEnvironmentArchivedDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsEnvironmentNotFoundDeploymentPausedReasonErrorObject as BetaManagedAgentsEnvironmentNotFoundDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsErrorDeploymentPausedReason as BetaManagedAgentsErrorDeploymentPausedReason,
    type BetaManagedAgentsFileNotFoundDeploymentPausedReasonErrorObject as BetaManagedAgentsFileNotFoundDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsFileResourceConfig as BetaManagedAgentsFileResourceConfig,
    type BetaManagedAgentsGitHubRepositoryResourceConfig as BetaManagedAgentsGitHubRepositoryResourceConfig,
    type BetaManagedAgentsManualDeploymentPausedReason as BetaManagedAgentsManualDeploymentPausedReason,
    type BetaManagedAgentsMCPEgressBlockedDeploymentPausedReasonErrorObject as BetaManagedAgentsMCPEgressBlockedDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsMemoryStoreArchivedDeploymentPausedReasonErrorObject as BetaManagedAgentsMemoryStoreArchivedDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsMemoryStoreResourceConfig as BetaManagedAgentsMemoryStoreResourceConfig,
    type BetaManagedAgentsOrganizationDisabledDeploymentPausedReasonErrorObject as BetaManagedAgentsOrganizationDisabledDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsSchedule as BetaManagedAgentsSchedule,
    type BetaManagedAgentsScheduleParams as BetaManagedAgentsScheduleParams,
    type BetaManagedAgentsSelfHostedResourcesUnsupportedDeploymentPausedReasonErrorObject as BetaManagedAgentsSelfHostedResourcesUnsupportedDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsSessionResourceConfig as BetaManagedAgentsSessionResourceConfig,
    type BetaManagedAgentsSessionResourceNotFoundDeploymentPausedReasonErrorObject as BetaManagedAgentsSessionResourceNotFoundDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsSkillNotFoundDeploymentPausedReasonErrorObject as BetaManagedAgentsSkillNotFoundDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsUnknownDeploymentPausedReasonErrorObject as BetaManagedAgentsUnknownDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsVaultArchivedDeploymentPausedReasonErrorObject as BetaManagedAgentsVaultArchivedDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsVaultNotFoundDeploymentPausedReasonErrorObject as BetaManagedAgentsVaultNotFoundDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsWorkspaceArchivedDeploymentPausedReasonErrorObject as BetaManagedAgentsWorkspaceArchivedDeploymentPausedReasonErrorObject,
    type BetaManagedAgentsEnvironmentArchivedDeploymentPausedReasonError as BetaManagedAgentsEnvironmentArchivedDeploymentPausedReasonError,
    type BetaManagedAgentsAgentArchivedDeploymentPausedReasonError as BetaManagedAgentsAgentArchivedDeploymentPausedReasonError,
    type BetaManagedAgentsEnvironmentNotFoundDeploymentPausedReasonError as BetaManagedAgentsEnvironmentNotFoundDeploymentPausedReasonError,
    type BetaManagedAgentsSelfHostedResourcesUnsupportedDeploymentPausedReasonError as BetaManagedAgentsSelfHostedResourcesUnsupportedDeploymentPausedReasonError,
    type BetaManagedAgentsMCPEgressBlockedDeploymentPausedReasonError as BetaManagedAgentsMCPEgressBlockedDeploymentPausedReasonError,
    type BetaManagedAgentsVaultNotFoundDeploymentPausedReasonError as BetaManagedAgentsVaultNotFoundDeploymentPausedReasonError,
    type BetaManagedAgentsFileNotFoundDeploymentPausedReasonError as BetaManagedAgentsFileNotFoundDeploymentPausedReasonError,
    type BetaManagedAgentsSessionResourceNotFoundDeploymentPausedReasonError as BetaManagedAgentsSessionResourceNotFoundDeploymentPausedReasonError,
    type BetaManagedAgentsWorkspaceArchivedDeploymentPausedReasonError as BetaManagedAgentsWorkspaceArchivedDeploymentPausedReasonError,
    type BetaManagedAgentsOrganizationDisabledDeploymentPausedReasonError as BetaManagedAgentsOrganizationDisabledDeploymentPausedReasonError,
    type BetaManagedAgentsMemoryStoreArchivedDeploymentPausedReasonError as BetaManagedAgentsMemoryStoreArchivedDeploymentPausedReasonError,
    type BetaManagedAgentsSkillNotFoundDeploymentPausedReasonError as BetaManagedAgentsSkillNotFoundDeploymentPausedReasonError,
    type BetaManagedAgentsVaultArchivedDeploymentPausedReasonError as BetaManagedAgentsVaultArchivedDeploymentPausedReasonError,
    type BetaManagedAgentsUnknownDeploymentPausedReasonError as BetaManagedAgentsUnknownDeploymentPausedReasonError,
    type BetaManagedAgentsDeploymentPausedReasonError as BetaManagedAgentsDeploymentPausedReasonError,
    type BetaManagedAgentsDeploymentsPageCursor as BetaManagedAgentsDeploymentsPageCursor,
    type DeploymentCreateParams as DeploymentCreateParams,
    type DeploymentRetrieveParams as DeploymentRetrieveParams,
    type DeploymentUpdateParams as DeploymentUpdateParams,
    type DeploymentListParams as DeploymentListParams,
    type DeploymentArchiveParams as DeploymentArchiveParams,
    type DeploymentPauseParams as DeploymentPauseParams,
    type DeploymentRunParams as DeploymentRunParams,
    type DeploymentUnpauseParams as DeploymentUnpauseParams,
  };

  export {
    DeploymentRuns as DeploymentRuns,
    type BetaManagedAgentsAgentArchivedRunErrorObject as BetaManagedAgentsAgentArchivedRunErrorObject,
    type BetaManagedAgentsDeploymentRun as BetaManagedAgentsDeploymentRun,
    type BetaManagedAgentsEnvironmentArchivedRunErrorObject as BetaManagedAgentsEnvironmentArchivedRunErrorObject,
    type BetaManagedAgentsEnvironmentNotFoundRunErrorObject as BetaManagedAgentsEnvironmentNotFoundRunErrorObject,
    type BetaManagedAgentsFileNotFoundRunErrorObject as BetaManagedAgentsFileNotFoundRunErrorObject,
    type BetaManagedAgentsManualTriggerContext as BetaManagedAgentsManualTriggerContext,
    type BetaManagedAgentsMCPEgressBlockedRunErrorObject as BetaManagedAgentsMCPEgressBlockedRunErrorObject,
    type BetaManagedAgentsMemoryStoreArchivedRunErrorObject as BetaManagedAgentsMemoryStoreArchivedRunErrorObject,
    type BetaManagedAgentsOrganizationDisabledRunErrorObject as BetaManagedAgentsOrganizationDisabledRunErrorObject,
    type BetaManagedAgentsScheduleTriggerContext as BetaManagedAgentsScheduleTriggerContext,
    type BetaManagedAgentsSelfHostedResourcesUnsupportedRunErrorObject as BetaManagedAgentsSelfHostedResourcesUnsupportedRunErrorObject,
    type BetaManagedAgentsSessionCreationRejectedRunErrorObject as BetaManagedAgentsSessionCreationRejectedRunErrorObject,
    type BetaManagedAgentsSessionRateLimitedRunErrorObject as BetaManagedAgentsSessionRateLimitedRunErrorObject,
    type BetaManagedAgentsSessionResourceNotFoundRunErrorObject as BetaManagedAgentsSessionResourceNotFoundRunErrorObject,
    type BetaManagedAgentsSkillNotFoundRunErrorObject as BetaManagedAgentsSkillNotFoundRunErrorObject,
    type BetaManagedAgentsTriggerContext as BetaManagedAgentsTriggerContext,
    type BetaManagedAgentsTriggerType as BetaManagedAgentsTriggerType,
    type BetaManagedAgentsUnknownRunErrorObject as BetaManagedAgentsUnknownRunErrorObject,
    type BetaManagedAgentsVaultArchivedRunErrorObject as BetaManagedAgentsVaultArchivedRunErrorObject,
    type BetaManagedAgentsVaultNotFoundRunErrorObject as BetaManagedAgentsVaultNotFoundRunErrorObject,
    type BetaManagedAgentsWorkspaceArchivedRunErrorObject as BetaManagedAgentsWorkspaceArchivedRunErrorObject,
    type BetaManagedAgentsEnvironmentArchivedRunError as BetaManagedAgentsEnvironmentArchivedRunError,
    type BetaManagedAgentsAgentArchivedRunError as BetaManagedAgentsAgentArchivedRunError,
    type BetaManagedAgentsEnvironmentNotFoundRunError as BetaManagedAgentsEnvironmentNotFoundRunError,
    type BetaManagedAgentsVaultNotFoundRunError as BetaManagedAgentsVaultNotFoundRunError,
    type BetaManagedAgentsVaultArchivedRunError as BetaManagedAgentsVaultArchivedRunError,
    type BetaManagedAgentsFileNotFoundRunError as BetaManagedAgentsFileNotFoundRunError,
    type BetaManagedAgentsMemoryStoreArchivedRunError as BetaManagedAgentsMemoryStoreArchivedRunError,
    type BetaManagedAgentsSkillNotFoundRunError as BetaManagedAgentsSkillNotFoundRunError,
    type BetaManagedAgentsSessionResourceNotFoundRunError as BetaManagedAgentsSessionResourceNotFoundRunError,
    type BetaManagedAgentsWorkspaceArchivedRunError as BetaManagedAgentsWorkspaceArchivedRunError,
    type BetaManagedAgentsOrganizationDisabledRunError as BetaManagedAgentsOrganizationDisabledRunError,
    type BetaManagedAgentsSessionRateLimitedRunError as BetaManagedAgentsSessionRateLimitedRunError,
    type BetaManagedAgentsSessionCreationRejectedRunError as BetaManagedAgentsSessionCreationRejectedRunError,
    type BetaManagedAgentsUnknownRunError as BetaManagedAgentsUnknownRunError,
    type BetaManagedAgentsSelfHostedResourcesUnsupportedRunError as BetaManagedAgentsSelfHostedResourcesUnsupportedRunError,
    type BetaManagedAgentsMCPEgressBlockedRunError as BetaManagedAgentsMCPEgressBlockedRunError,
    type BetaManagedAgentsDeploymentRunsPageCursor as BetaManagedAgentsDeploymentRunsPageCursor,
    type DeploymentRunRetrieveParams as DeploymentRunRetrieveParams,
    type DeploymentRunListParams as DeploymentRunListParams,
  };

  export {
    Vaults as Vaults,
    type BetaManagedAgentsDeletedVault as BetaManagedAgentsDeletedVault,
    type BetaManagedAgentsVault as BetaManagedAgentsVault,
    type BetaManagedAgentsVaultsPageCursor as BetaManagedAgentsVaultsPageCursor,
    type VaultCreateParams as VaultCreateParams,
    type VaultRetrieveParams as VaultRetrieveParams,
    type VaultUpdateParams as VaultUpdateParams,
    type VaultListParams as VaultListParams,
    type VaultDeleteParams as VaultDeleteParams,
    type VaultArchiveParams as VaultArchiveParams,
  };

  export {
    MemoryStores as MemoryStores,
    type BetaManagedAgentsDeletedMemoryStore as BetaManagedAgentsDeletedMemoryStore,
    type BetaManagedAgentsMemoryStore as BetaManagedAgentsMemoryStore,
    type BetaManagedAgentsMemoryStoresPageCursor as BetaManagedAgentsMemoryStoresPageCursor,
    type MemoryStoreCreateParams as MemoryStoreCreateParams,
    type MemoryStoreRetrieveParams as MemoryStoreRetrieveParams,
    type MemoryStoreUpdateParams as MemoryStoreUpdateParams,
    type MemoryStoreListParams as MemoryStoreListParams,
    type MemoryStoreDeleteParams as MemoryStoreDeleteParams,
    type MemoryStoreArchiveParams as MemoryStoreArchiveParams,
  };

  export {
    Files as Files,
    type BetaDeletedFile as BetaDeletedFile,
    type BetaFileMetadata as BetaFileMetadata,
    type BetaFileScope as BetaFileScope,
    type BetaFileMetadataPageCursor as BetaFileMetadataPageCursor,
    type FileListParams as FileListParams,
    type FileDeleteParams as FileDeleteParams,
    type FileDownloadParams as FileDownloadParams,
    type FileRetrieveMetadataParams as FileRetrieveMetadataParams,
    type FileUploadParams as FileUploadParams,
  };

  export {
    Skills as Skills,
    type BetaDeletedSkill as BetaDeletedSkill,
    type BetaSkill as BetaSkill,
    type BetaSkillSource as BetaSkillSource,
    type BetaSkillsPageCursor as BetaSkillsPageCursor,
    type SkillCreateParams as SkillCreateParams,
    type SkillRetrieveParams as SkillRetrieveParams,
    type SkillListParams as SkillListParams,
    type SkillDeleteParams as SkillDeleteParams,
  };

  export {
    Webhooks as Webhooks,
    type BetaWebhookAgentArchivedEventData as BetaWebhookAgentArchivedEventData,
    type BetaWebhookAgentCreatedEventData as BetaWebhookAgentCreatedEventData,
    type BetaWebhookAgentDeletedEventData as BetaWebhookAgentDeletedEventData,
    type BetaWebhookAgentUpdatedEventData as BetaWebhookAgentUpdatedEventData,
    type BetaWebhookDeploymentArchivedEventData as BetaWebhookDeploymentArchivedEventData,
    type BetaWebhookDeploymentCreatedEventData as BetaWebhookDeploymentCreatedEventData,
    type BetaWebhookDeploymentDeletedEventData as BetaWebhookDeploymentDeletedEventData,
    type BetaWebhookDeploymentPausedEventData as BetaWebhookDeploymentPausedEventData,
    type BetaWebhookDeploymentRunFailedEventData as BetaWebhookDeploymentRunFailedEventData,
    type BetaWebhookDeploymentRunStartedEventData as BetaWebhookDeploymentRunStartedEventData,
    type BetaWebhookDeploymentRunSucceededEventData as BetaWebhookDeploymentRunSucceededEventData,
    type BetaWebhookDeploymentUnpausedEventData as BetaWebhookDeploymentUnpausedEventData,
    type BetaWebhookDeploymentUpdatedEventData as BetaWebhookDeploymentUpdatedEventData,
    type BetaWebhookEnvironmentArchivedEventData as BetaWebhookEnvironmentArchivedEventData,
    type BetaWebhookEnvironmentCreatedEventData as BetaWebhookEnvironmentCreatedEventData,
    type BetaWebhookEnvironmentDeletedEventData as BetaWebhookEnvironmentDeletedEventData,
    type BetaWebhookEnvironmentUpdatedEventData as BetaWebhookEnvironmentUpdatedEventData,
    type BetaWebhookEvent as BetaWebhookEvent,
    type BetaWebhookEventData as BetaWebhookEventData,
    type BetaWebhookExternalKeyFailedEventData as BetaWebhookExternalKeyFailedEventData,
    type BetaWebhookExternalKeyRecoveredEventData as BetaWebhookExternalKeyRecoveredEventData,
    type BetaWebhookExternalStorageFailedEventData as BetaWebhookExternalStorageFailedEventData,
    type BetaWebhookExternalStorageRecoveredEventData as BetaWebhookExternalStorageRecoveredEventData,
    type BetaWebhookMemoryStoreArchivedEventData as BetaWebhookMemoryStoreArchivedEventData,
    type BetaWebhookMemoryStoreCreatedEventData as BetaWebhookMemoryStoreCreatedEventData,
    type BetaWebhookMemoryStoreDeletedEventData as BetaWebhookMemoryStoreDeletedEventData,
    type BetaWebhookSessionArchivedEventData as BetaWebhookSessionArchivedEventData,
    type BetaWebhookSessionBudgetReachedEventData as BetaWebhookSessionBudgetReachedEventData,
    type BetaWebhookSessionCreatedEventData as BetaWebhookSessionCreatedEventData,
    type BetaWebhookSessionDeletedEventData as BetaWebhookSessionDeletedEventData,
    type BetaWebhookSessionIdledEventData as BetaWebhookSessionIdledEventData,
    type BetaWebhookSessionOutcomeEvaluationEndedEventData as BetaWebhookSessionOutcomeEvaluationEndedEventData,
    type BetaWebhookSessionPendingEventData as BetaWebhookSessionPendingEventData,
    type BetaWebhookSessionRequiresActionEventData as BetaWebhookSessionRequiresActionEventData,
    type BetaWebhookSessionRunningEventData as BetaWebhookSessionRunningEventData,
    type BetaWebhookSessionStatusIdledEventData as BetaWebhookSessionStatusIdledEventData,
    type BetaWebhookSessionStatusRescheduledEventData as BetaWebhookSessionStatusRescheduledEventData,
    type BetaWebhookSessionStatusRunStartedEventData as BetaWebhookSessionStatusRunStartedEventData,
    type BetaWebhookSessionStatusTerminatedEventData as BetaWebhookSessionStatusTerminatedEventData,
    type BetaWebhookSessionThreadCreatedEventData as BetaWebhookSessionThreadCreatedEventData,
    type BetaWebhookSessionThreadIdledEventData as BetaWebhookSessionThreadIdledEventData,
    type BetaWebhookSessionThreadTerminatedEventData as BetaWebhookSessionThreadTerminatedEventData,
    type BetaWebhookSessionUpdatedEventData as BetaWebhookSessionUpdatedEventData,
    type BetaWebhookUserProfileEnforcementActionOpenedEventData as BetaWebhookUserProfileEnforcementActionOpenedEventData,
    type BetaWebhookUserProfileEnforcementActionResolvedEventData as BetaWebhookUserProfileEnforcementActionResolvedEventData,
    type BetaWebhookUserProfileProgramStatusUpdatedEventData as BetaWebhookUserProfileProgramStatusUpdatedEventData,
    type BetaWebhookVaultArchivedEventData as BetaWebhookVaultArchivedEventData,
    type BetaWebhookVaultCreatedEventData as BetaWebhookVaultCreatedEventData,
    type BetaWebhookVaultCredentialArchivedEventData as BetaWebhookVaultCredentialArchivedEventData,
    type BetaWebhookVaultCredentialCreatedEventData as BetaWebhookVaultCredentialCreatedEventData,
    type BetaWebhookVaultCredentialDeletedEventData as BetaWebhookVaultCredentialDeletedEventData,
    type BetaWebhookVaultCredentialRefreshFailedEventData as BetaWebhookVaultCredentialRefreshFailedEventData,
    type BetaWebhookVaultDeletedEventData as BetaWebhookVaultDeletedEventData,
    type UnwrapWebhookEvent as UnwrapWebhookEvent,
  };

  export {
    UserProfiles as UserProfiles,
    type BetaDeletedUserProfile as BetaDeletedUserProfile,
    type BetaUserProfile as BetaUserProfile,
    type BetaUserProfileCyberProgram as BetaUserProfileCyberProgram,
    type BetaUserProfileCyberRequirements as BetaUserProfileCyberRequirements,
    type BetaUserProfileCyberTier as BetaUserProfileCyberTier,
    type BetaUserProfileEfsFeature as BetaUserProfileEfsFeature,
    type BetaUserProfileEfsProgram as BetaUserProfileEfsProgram,
    type BetaUserProfileEnforcementAction as BetaUserProfileEnforcementAction,
    type BetaUserProfileEnforcementActionBan as BetaUserProfileEnforcementActionBan,
    type BetaUserProfileEnforcementActionNextStep as BetaUserProfileEnforcementActionNextStep,
    type BetaUserProfileEnforcementActionReason as BetaUserProfileEnforcementActionReason,
    type BetaUserProfileEnforcementActionRestriction as BetaUserProfileEnforcementActionRestriction,
    type BetaUserProfileEnforcementStatus as BetaUserProfileEnforcementStatus,
    type BetaUserProfileEnrollmentURL as BetaUserProfileEnrollmentURL,
    type BetaUserProfileExternalUserDetails as BetaUserProfileExternalUserDetails,
    type BetaUserProfileExternalUserDetailsParams as BetaUserProfileExternalUserDetailsParams,
    type BetaUserProfilePolicyAttestation as BetaUserProfilePolicyAttestation,
    type BetaUserProfilePolicyAttestationDefinition as BetaUserProfilePolicyAttestationDefinition,
    type BetaUserProfilePolicyAttestationListMatch as BetaUserProfilePolicyAttestationListMatch,
    type BetaUserProfilePolicyAttestationParams as BetaUserProfilePolicyAttestationParams,
    type BetaUserProfilePolicyAttestationUnspecified as BetaUserProfilePolicyAttestationUnspecified,
    type BetaUserProfileProgramStatus as BetaUserProfileProgramStatus,
    type BetaUserProfilePrograms as BetaUserProfilePrograms,
    type BetaUserProfilesPageCursor as BetaUserProfilesPageCursor,
    type UserProfileCreateParams as UserProfileCreateParams,
    type UserProfileRetrieveParams as UserProfileRetrieveParams,
    type UserProfileUpdateParams as UserProfileUpdateParams,
    type UserProfileListParams as UserProfileListParams,
    type UserProfileDeleteParams as UserProfileDeleteParams,
    type UserProfileCreateEnrollmentURLParams as UserProfileCreateEnrollmentURLParams,
  };

  export {
    Dreams as Dreams,
    type BetaDream as BetaDream,
    type BetaDreamErrorObject as BetaDreamErrorObject,
    type BetaDreamInput as BetaDreamInput,
    type BetaDreamMemoryStoreInput as BetaDreamMemoryStoreInput,
    type BetaDreamMemoryStoreOutput as BetaDreamMemoryStoreOutput,
    type BetaDreamModelConfig as BetaDreamModelConfig,
    type BetaDreamModelConfigParam as BetaDreamModelConfigParam,
    type BetaDreamOutput as BetaDreamOutput,
    type BetaDreamSessionsInput as BetaDreamSessionsInput,
    type BetaDreamStatus as BetaDreamStatus,
    type BetaDreamUsage as BetaDreamUsage,
    type BetaDreamingErrorObject as BetaDreamingErrorObject,
    type BetaOutputBehavior as BetaOutputBehavior,
    type BetaOutputBehaviorCreateNew as BetaOutputBehaviorCreateNew,
    type BetaOutputBehaviorUpdateExisting as BetaOutputBehaviorUpdateExisting,
    type BetaTargetStoreHeldErrorObject as BetaTargetStoreHeldErrorObject,
    type BetaDreamError as BetaDreamError,
    type BetaTargetStoreHeldError as BetaTargetStoreHeldError,
    type BetaDreamingError as BetaDreamingError,
    type BetaDreamsPageCursor as BetaDreamsPageCursor,
    type DreamCreateParams as DreamCreateParams,
    type DreamRetrieveParams as DreamRetrieveParams,
    type DreamListParams as DreamListParams,
    type DreamArchiveParams as DreamArchiveParams,
    type DreamCancelParams as DreamCancelParams,
  };

  export {
    Tunnels as Tunnels,
    type BetaTunnel as BetaTunnel,
    type BetaTunnelToken as BetaTunnelToken,
    type BetaTunnelsPageCursor as BetaTunnelsPageCursor,
    type TunnelCreateParams as TunnelCreateParams,
    type TunnelRetrieveParams as TunnelRetrieveParams,
    type TunnelListParams as TunnelListParams,
    type TunnelArchiveParams as TunnelArchiveParams,
    type TunnelRevealTokenParams as TunnelRevealTokenParams,
    type TunnelRotateTokenParams as TunnelRotateTokenParams,
  };

  export { Compliance as Compliance };

  export {
    Organization as Organization,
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
}

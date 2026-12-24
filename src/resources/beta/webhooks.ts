import { APIResource } from '../../core/resource';
import { Webhook } from 'standardwebhooks';

export class Webhooks extends APIResource {
  /**
   * Parses a webhook payload into an event without verifying its signature. Prefer
   * `unwrap()` unless you have already verified the signature yourself.
   */
  parseUnverified(body: string): BetaWebhookEvent {
    return JSON.parse(body) as BetaWebhookEvent;
  }

  /**
   * Verifies the webhook signature from the `webhook-id`, `webhook-timestamp` and
   * `webhook-signature` headers using your webhook signing key, then parses the
   * payload into an event. Fails if the signature is missing or invalid.
   */
  unwrap(body: string, options: { headers: Record<string, string>; key?: string }): BetaWebhookEvent {
    const headers = options?.headers;
    if (headers == null) throw new Error('Webhook headers are required in order to verify the signature');
    const keyStr: string | null = options.key === undefined ? this._client.webhookKey : options.key;
    if (!keyStr) throw new Error('Webhook key must not be null or empty in order to unwrap');
    const wh = new Webhook(keyStr);
    wh.verify(body, headers);
    return JSON.parse(body) as BetaWebhookEvent;
  }
}

export interface BetaWebhookAgentArchivedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the agent that triggered the event.
   */
  agent_id: string;

  organization_id: string;

  type: 'agent.archived';

  workspace_id: string;
}

export interface BetaWebhookAgentCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the agent that triggered the event.
   */
  agent_id: string;

  organization_id: string;

  type: 'agent.created';

  workspace_id: string;
}

export interface BetaWebhookAgentDeletedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the agent that triggered the event.
   */
  agent_id: string;

  organization_id: string;

  type: 'agent.deleted';

  workspace_id: string;
}

export interface BetaWebhookAgentUpdatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the agent that triggered the event.
   */
  agent_id: string;

  organization_id: string;

  type: 'agent.updated';

  workspace_id: string;
}

export interface BetaWebhookDeploymentArchivedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment that triggered the event.
   */
  deployment_id: string;

  organization_id: string;

  type: 'deployment.archived';

  workspace_id: string;
}

export interface BetaWebhookDeploymentCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment that triggered the event.
   */
  deployment_id: string;

  organization_id: string;

  type: 'deployment.created';

  workspace_id: string;
}

export interface BetaWebhookDeploymentDeletedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment that triggered the event.
   */
  deployment_id: string;

  organization_id: string;

  type: 'deployment.deleted';

  workspace_id: string;
}

export interface BetaWebhookDeploymentPausedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment that triggered the event.
   */
  deployment_id: string;

  organization_id: string;

  type: 'deployment.paused';

  workspace_id: string;
}

export interface BetaWebhookDeploymentRunFailedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment run that triggered the event.
   */
  deployment_run_id: string;

  organization_id: string;

  type: 'deployment_run.failed';

  workspace_id: string;
}

export interface BetaWebhookDeploymentRunStartedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment run that triggered the event.
   */
  deployment_run_id: string;

  organization_id: string;

  type: 'deployment_run.started';

  workspace_id: string;
}

export interface BetaWebhookDeploymentRunSucceededEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment run that triggered the event.
   */
  deployment_run_id: string;

  organization_id: string;

  type: 'deployment_run.succeeded';

  workspace_id: string;
}

export interface BetaWebhookDeploymentUnpausedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment that triggered the event.
   */
  deployment_id: string;

  organization_id: string;

  type: 'deployment.unpaused';

  workspace_id: string;
}

export interface BetaWebhookDeploymentUpdatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the deployment that triggered the event.
   */
  deployment_id: string;

  organization_id: string;

  type: 'deployment.updated';

  workspace_id: string;
}

export interface BetaWebhookEnvironmentArchivedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the environment that triggered the event.
   */
  environment_id: string;

  organization_id: string;

  type: 'environment.archived';

  workspace_id: string;
}

export interface BetaWebhookEnvironmentCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the environment that triggered the event.
   */
  environment_id: string;

  organization_id: string;

  type: 'environment.created';

  workspace_id: string;
}

export interface BetaWebhookEnvironmentDeletedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the environment that triggered the event.
   */
  environment_id: string;

  organization_id: string;

  type: 'environment.deleted';

  workspace_id: string;
}

export interface BetaWebhookEnvironmentUpdatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the environment that triggered the event.
   */
  environment_id: string;

  organization_id: string;

  type: 'environment.updated';

  workspace_id: string;
}

export interface BetaWebhookEvent {
  /**
   * Unique event identifier for idempotency.
   */
  id: string;

  /**
   * RFC 3339 timestamp when the event occurred.
   */
  created_at: string;

  data: BetaWebhookEventData;

  /**
   * Object type. Always `event` for webhook payloads.
   */
  type: 'event';
}

export type BetaWebhookEventData =
  | BetaWebhookSessionCreatedEventData
  | BetaWebhookSessionPendingEventData
  | BetaWebhookSessionRunningEventData
  | BetaWebhookSessionIdledEventData
  | BetaWebhookSessionRequiresActionEventData
  | BetaWebhookSessionArchivedEventData
  | BetaWebhookSessionDeletedEventData
  | BetaWebhookSessionStatusRescheduledEventData
  | BetaWebhookSessionStatusRunStartedEventData
  | BetaWebhookSessionStatusIdledEventData
  | BetaWebhookSessionStatusTerminatedEventData
  | BetaWebhookSessionThreadCreatedEventData
  | BetaWebhookSessionThreadIdledEventData
  | BetaWebhookSessionThreadTerminatedEventData
  | BetaWebhookSessionOutcomeEvaluationEndedEventData
  | BetaWebhookVaultCreatedEventData
  | BetaWebhookVaultArchivedEventData
  | BetaWebhookVaultDeletedEventData
  | BetaWebhookVaultCredentialCreatedEventData
  | BetaWebhookVaultCredentialArchivedEventData
  | BetaWebhookVaultCredentialDeletedEventData
  | BetaWebhookVaultCredentialRefreshFailedEventData
  | BetaWebhookSessionUpdatedEventData
  | BetaWebhookAgentCreatedEventData
  | BetaWebhookAgentArchivedEventData
  | BetaWebhookAgentDeletedEventData
  | BetaWebhookDeploymentPausedEventData
  | BetaWebhookDeploymentRunFailedEventData
  | BetaWebhookDeploymentCreatedEventData
  | BetaWebhookDeploymentUpdatedEventData
  | BetaWebhookDeploymentUnpausedEventData
  | BetaWebhookAgentUpdatedEventData
  | BetaWebhookDeploymentArchivedEventData
  | BetaWebhookDeploymentRunStartedEventData
  | BetaWebhookDeploymentDeletedEventData
  | BetaWebhookDeploymentRunSucceededEventData
  | BetaWebhookEnvironmentCreatedEventData
  | BetaWebhookEnvironmentUpdatedEventData
  | BetaWebhookEnvironmentArchivedEventData
  | BetaWebhookEnvironmentDeletedEventData
  | BetaWebhookMemoryStoreCreatedEventData
  | BetaWebhookMemoryStoreArchivedEventData
  | BetaWebhookMemoryStoreDeletedEventData
  | BetaWebhookSessionBudgetReachedEventData
  | BetaWebhookUserProfileEnforcementActionOpenedEventData
  | BetaWebhookUserProfileEnforcementActionResolvedEventData
  | BetaWebhookUserProfileProgramStatusUpdatedEventData
  | BetaWebhookExternalKeyFailedEventData
  | BetaWebhookExternalKeyRecoveredEventData
  | BetaWebhookExternalStorageFailedEventData
  | BetaWebhookExternalStorageRecoveredEventData;

export interface BetaWebhookExternalKeyFailedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID (`ekey_...`) of the external key that stopped working or works again.
   */
  external_key_id: string;

  organization_id: string;

  type: 'external_key.failed';
}

export interface BetaWebhookExternalKeyRecoveredEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID (`ekey_...`) of the external key that stopped working or works again.
   */
  external_key_id: string;

  organization_id: string;

  type: 'external_key.recovered';
}

export interface BetaWebhookExternalStorageFailedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID (`estrg_...`) of the External Storage whose bucket failed Anthropic's check
   * or passes it again.
   */
  external_storage_id: string;

  organization_id: string;

  type: 'external_storage.failed';
}

export interface BetaWebhookExternalStorageRecoveredEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID (`estrg_...`) of the External Storage whose bucket failed Anthropic's check
   * or passes it again.
   */
  external_storage_id: string;

  organization_id: string;

  type: 'external_storage.recovered';
}

export interface BetaWebhookMemoryStoreArchivedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the memory store that triggered the event.
   */
  memory_store_id: string;

  organization_id: string;

  type: 'memory_store.archived';

  workspace_id: string;
}

export interface BetaWebhookMemoryStoreCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the memory store that triggered the event.
   */
  memory_store_id: string;

  organization_id: string;

  type: 'memory_store.created';

  workspace_id: string;
}

export interface BetaWebhookMemoryStoreDeletedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID of the memory store that triggered the event.
   */
  memory_store_id: string;

  organization_id: string;

  type: 'memory_store.deleted';

  workspace_id: string;
}

/**
 * @deprecated This event is never sent. Use `session.status_terminated` instead.
 */
export interface BetaWebhookSessionArchivedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.archived';

  workspace_id: string;
}

export interface BetaWebhookSessionBudgetReachedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.budget_reached';

  workspace_id: string;
}

/**
 * @deprecated This event is never sent, and nothing replaces it.
 */
export interface BetaWebhookSessionCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.created';

  workspace_id: string;
}

export interface BetaWebhookSessionDeletedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.deleted';

  workspace_id: string;
}

/**
 * @deprecated This event is never sent. Use `session.status_idled` instead.
 */
export interface BetaWebhookSessionIdledEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.idled';

  workspace_id: string;
}

export interface BetaWebhookSessionOutcomeEvaluationEndedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.outcome_evaluation_ended';

  workspace_id: string;
}

/**
 * @deprecated This event is never sent, and nothing replaces it.
 */
export interface BetaWebhookSessionPendingEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.pending';

  workspace_id: string;
}

export interface BetaWebhookSessionRequiresActionEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.requires_action';

  workspace_id: string;
}

/**
 * @deprecated This event is never sent. Use `session.status_run_started` instead.
 */
export interface BetaWebhookSessionRunningEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.running';

  workspace_id: string;
}

export interface BetaWebhookSessionStatusIdledEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.status_idled';

  workspace_id: string;
}

export interface BetaWebhookSessionStatusRescheduledEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.status_rescheduled';

  workspace_id: string;
}

export interface BetaWebhookSessionStatusRunStartedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.status_run_started';

  workspace_id: string;
}

export interface BetaWebhookSessionStatusTerminatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.status_terminated';

  workspace_id: string;
}

export interface BetaWebhookSessionThreadCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  /**
   * ID of the session thread this event refers to.
   */
  session_thread_id: string;

  type: 'session.thread_created';

  workspace_id: string;
}

export interface BetaWebhookSessionThreadIdledEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  /**
   * ID of the session thread this event refers to.
   */
  session_thread_id: string;

  type: 'session.thread_idled';

  workspace_id: string;
}

export interface BetaWebhookSessionThreadTerminatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  /**
   * ID of the session thread this event refers to.
   */
  session_thread_id: string;

  type: 'session.thread_terminated';

  workspace_id: string;
}

export interface BetaWebhookSessionUpdatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  /**
   * ID of the session that triggered the event.
   */
  session_id: string;

  type: 'session.updated';

  workspace_id: string;
}

export interface BetaWebhookUserProfileEnforcementActionOpenedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID (`enac_...`) of the enforcement action that was opened or resolved.
   */
  enforcement_action_id: string;

  organization_id: string;

  type: 'user_profile.enforcement_action_opened';

  /**
   * ID of the user profile the enforcement action is on.
   */
  user_profile_id: string;
}

export interface BetaWebhookUserProfileEnforcementActionResolvedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  /**
   * ID (`enac_...`) of the enforcement action that was opened or resolved.
   */
  enforcement_action_id: string;

  organization_id: string;

  type: 'user_profile.enforcement_action_resolved';

  /**
   * ID of the user profile the enforcement action is on.
   */
  user_profile_id: string;
}

export interface BetaWebhookUserProfileProgramStatusUpdatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'user_profile.program_status_updated';

  /**
   * ID of the user profile that triggered the event.
   */
  user_profile_id: string;
}

export interface BetaWebhookVaultArchivedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'vault.archived';

  /**
   * ID of the vault that triggered the event.
   */
  vault_id: string;

  workspace_id: string;
}

export interface BetaWebhookVaultCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'vault.created';

  /**
   * ID of the vault that triggered the event.
   */
  vault_id: string;

  workspace_id: string;
}

export interface BetaWebhookVaultCredentialArchivedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'vault_credential.archived';

  /**
   * ID of the vault credential that triggered the event.
   */
  vault_credential_id: string;

  /**
   * ID of the vault that owns this credential.
   */
  vault_id: string;

  workspace_id: string;
}

export interface BetaWebhookVaultCredentialCreatedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'vault_credential.created';

  /**
   * ID of the vault credential that triggered the event.
   */
  vault_credential_id: string;

  /**
   * ID of the vault that owns this credential.
   */
  vault_id: string;

  workspace_id: string;
}

export interface BetaWebhookVaultCredentialDeletedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'vault_credential.deleted';

  /**
   * ID of the vault credential that triggered the event.
   */
  vault_credential_id: string;

  /**
   * ID of the vault that owns this credential.
   */
  vault_id: string;

  workspace_id: string;
}

export interface BetaWebhookVaultCredentialRefreshFailedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'vault_credential.refresh_failed';

  /**
   * ID of the vault credential that triggered the event.
   */
  vault_credential_id: string;

  /**
   * ID of the vault that owns this credential.
   */
  vault_id: string;

  workspace_id: string;
}

export interface BetaWebhookVaultDeletedEventData {
  /**
   * @deprecated Use the field named for the event's resource instead, such as
   * `session_id` on a session event.
   */
  id: string;

  organization_id: string;

  type: 'vault.deleted';

  /**
   * ID of the vault that triggered the event.
   */
  vault_id: string;

  workspace_id: string;
}

/**
 * @deprecated UnwrapWebhookEvent has been renamed to BetaWebhookEvent
 */
export type UnwrapWebhookEvent = BetaWebhookEvent;

export declare namespace Webhooks {
  export {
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
}

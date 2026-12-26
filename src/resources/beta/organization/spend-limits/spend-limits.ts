import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as EffectiveAPI from './effective';
import { Effective, EffectiveListParams } from './effective';
import * as IncreaseRequestsAPI from './increase-requests';
import {
  BetaSpendLimitIncreaseRequest,
  BetaSpendLimitIncreaseRequestActor,
  BetaSpendLimitIncreaseRequestAutoApprovalResolution,
  BetaSpendLimitIncreaseRequestDecisionResolution,
  BetaSpendLimitIncreaseRequestResolution,
  BetaSpendLimitIncreaseRequestResolvedBy,
  BetaSpendLimitIncreaseRequestStatus,
  BetaSpendLimitIncreaseRequestsPageCursor,
  IncreaseRequestApproveParams,
  IncreaseRequestApproveResponse,
  IncreaseRequestDenyParams,
  IncreaseRequestListParams,
  IncreaseRequests,
} from './increase-requests';
import { APIPromise } from '../../../../core/api-promise';
import { PermissionDeniedError } from '../../../../core/error';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

/**
 * The organization cannot retrieve, set or delete spend limits with an Admin API
 * credential.
 */
export class BetaSpendLimitsAdminAPIWritesNotEnabledError extends PermissionDeniedError {
  declare readonly errorCode: 'spend_limits_admin_api_writes_not_enabled';
  declare readonly details: BetaSpendLimitsAdminAPIWritesNotEnabledErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaSpendLimitsAdminAPIWritesNotEnabledError';
}

export class SpendLimits extends APIResource {
  effective: EffectiveAPI.Effective = new EffectiveAPI.Effective(this._client);
  increaseRequests: IncreaseRequestsAPI.IncreaseRequests = new IncreaseRequestsAPI.IncreaseRequests(
    this._client,
  );

  /**
   * Retrieve a spend limit by ID.
   *
   * @throws {BetaSpendLimitsAdminAPIWritesNotEnabledError}
   *
   * @example
   * ```ts
   * const betaSpendLimit =
   *   await client.beta.organization.spendLimits.retrieve(
   *     'spend_limit_id',
   *   );
   * ```
   */
  retrieve(spendLimitID: string, options?: RequestOptions): APIPromise<BetaSpendLimit> {
    return this._client.get(path`/v1/organizations/spend_limits/${spendLimitID}`, {
      ...options,
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.spend_limits.retrieve', options, {
        route: '/v1/organizations/spend_limits/{spend_limit_id}',
        attributes: { 'anthropic.organization.spend_limit.id': spendLimitID },
      }),
    });
  }

  /**
   * List the organization's spend limits.
   *
   * A Claude Console organization's limits, including any read-only `usage_tier`
   * limit, come newest first. Listing them is in an early access preview. To request
   * access, contact your Anthropic account team. A Claude Enterprise organization's
   * limits are grouped by scope type, in the order `organization`, `seat_tier`,
   * `rbac_group`, `organization_service`, `user`; within a type they come in a fixed
   * order that is not creation order.
   *
   * @throws {OrganizationTypeNotSupportedError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaSpendLimit of client.beta.organization.spendLimits.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: SpendLimitListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaSpendLimitsPageCursor, BetaSpendLimit> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList('/v1/organizations/spend_limits', PageCursor<BetaSpendLimit>, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'spend-limit-reads-2026-09-26'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.spend_limits.list', options, {
        route: '/v1/organizations/spend_limits',
        queryParams: ['limit', 'page', 'scope_type', 'workspace_id'],
      }),
    });
  }

  /**
   * Delete a spend limit.
   *
   * For a Claude Enterprise organization, this deletes a per-user override, and the
   * member falls back to any inherited spend limit at that period. Its seat-tier,
   * group, and organization-level rows cannot be deleted via this endpoint. A Claude
   * Console organization deletes its organization and workspace limits, but not its
   * `usage_tier` limit. Deleting organization and workspace limits through the API
   * is in an early access preview.
   *
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaSpendLimitsAdminAPIWritesNotEnabledError}
   *
   * @example
   * ```ts
   * const spendLimit =
   *   await client.beta.organization.spendLimits.delete(
   *     'spend_limit_id',
   *   );
   * ```
   */
  delete(spendLimitID: string, options?: RequestOptions): APIPromise<SpendLimitDeleteResponse> {
    return this._client.delete(path`/v1/organizations/spend_limits/${spendLimitID}`, {
      ...options,
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.spend_limits.delete', options, {
        route: '/v1/organizations/spend_limits/{spend_limit_id}',
        attributes: { 'anthropic.organization.spend_limit.id': spendLimitID },
      }),
    });
  }

  /**
   * Set a spend limit.
   *
   * Upsert keyed on (scope, period): setting a limit that already exists overwrites
   * it in place. A Claude Enterprise organization sets `user` limits. Its seat-tier,
   * group, and organization-level defaults are configured in claude.ai. A Claude
   * Console organization sets `organization` and `workspace` limits, which are
   * monthly and always carry an amount. Setting those limits is in an early access
   * preview. To request access, contact your Anthropic account team.
   *
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaSpendLimitsAdminAPIWritesNotEnabledError}
   *
   * @example
   * ```ts
   * const betaSpendLimit =
   *   await client.beta.organization.spendLimits.set({
   *     amount: '50000',
   *     scope: {
   *       type: 'user',
   *       user_id: 'user_01WxYzAbCdEfGhJkMnPqRsTu',
   *     },
   *   });
   * ```
   */
  set(params: SpendLimitSetParams, options?: RequestOptions): APIPromise<BetaSpendLimit> {
    const { betas, ...body } = params;
    return this._client.post('/v1/organizations/spend_limits', {
      body,
      ...options,
      headers: buildHeaders([
        { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.spend_limits.set', options, {
        route: '/v1/organizations/spend_limits',
        createdIDAttribute: 'anthropic.organization.spend_limit.id',
      }),
    });
  }
}

export type BetaSpendLimitsPageCursor = PageCursor<BetaSpendLimit>;

export type BetaSpendSummariesPageCursor = PageCursor<BetaSpendSummary>;

/**
 * A configured spend limit: a cap on metered spend for one scope and period.
 */
export interface BetaSpendLimit {
  /**
   * Unique tagged ID of the spend limit (`spl_...`).
   */
  id: string;

  /**
   * Limit amount as a non-negative integer decimal string in the minor unit of
   * `currency` (cents for USD): "50000" is $500.00. `null` means no numeric cap is
   * configured at this scope — see the effective report for whether a limit applies.
   */
  amount: string | null;

  /**
   * Read-only. The automatic raise on this limit, or `null` if it has none. Only a
   * Claude Enterprise member's per-user limit can have one. The raise is set when
   * the member's spend-limit increase request is approved automatically, and
   * Anthropic reverts the limit some time after the raise's `expires_at`. Setting
   * the limit to a different amount before the revert, through this API or in
   * claude.ai, ends the raise for good: this field becomes `null` and the limit is
   * not reverted, even if a later write sets the raised amount again. Setting the
   * same amount leaves the raise in place, and the limit still reverts. A later
   * period's automatic approval can start a new raise on the same limit.
   */
  auto_raise: BetaSpendLimitAutoRaise | null;

  /**
   * RFC 3339 datetime at which the spend limit was created.
   */
  created_at: string;

  /**
   * ISO 4217 code of the organization's billing currency; the unit for `amount`.
   */
  currency: string;

  /**
   * Read-only. `false` when extra usage is switched off for this organization
   * (`organization` limit); `amount` is kept and applies again when it's switched
   * back on. Always `true` for other limits.
   */
  is_enabled: boolean;

  /**
   * Length of the window the limit resets over. `amount` caps spend within each
   * period.
   */
  period: BetaSpendLimitPeriod;

  /**
   * What the limit applies to. A tagged union on `type`; each variant carries the
   * identifier for its scope.
   */
  scope:
    | BetaSpendLimitUserScope
    | BetaSpendLimitSeatTierScope
    | BetaSpendLimitRBACGroupScope
    | BetaSpendLimitOrganizationServiceScope
    | BetaSpendLimitOrganizationScope
    | BetaSpendLimitWorkspaceScope
    | BetaSpendLimitUsageTierScope;

  /**
   * Object type. Always `spend_limit`.
   */
  type: 'spend_limit';

  /**
   * RFC 3339 datetime at which the spend limit was last modified.
   */
  updated_at: string;
}

/**
 * An automatic raise on a per-user limit, set when a member's spend-limit increase
 * request was approved automatically. Anthropic reverts the limit some time after
 * `expires_at`, unless it is set to a different amount first.
 */
export interface BetaSpendLimitAutoRaise {
  /**
   * RFC 3339 datetime at which the raise expires: the start of the limit's next
   * period. The limit keeps the raised amount until Anthropic reverts it some time
   * later, so this can be in the past.
   */
  expires_at: string;

  /**
   * What the revert does: restore the member's earlier per-user amount, or remove
   * this limit so an inherited one applies again.
   */
  reverts_to: BetaSpendLimitAutoRaiseRevertsTo;

  /**
   * Tagged ID (`slir_...`) of the spend-limit increase request whose automatic
   * approval set this limit.
   */
  spend_limit_increase_request_id: string;
}

/**
 * What the revert does: restore the member's earlier per-user amount, or remove
 * this limit so an inherited one applies again.
 */
export type BetaSpendLimitAutoRaiseRevertsTo =
  | BetaSpendLimitAutoRaiseRevertsToAmount
  | BetaSpendLimitAutoRaiseRevertsToInherited;

/**
 * The member had a per-user limit before the raise. The revert restores this
 * amount.
 */
export interface BetaSpendLimitAutoRaiseRevertsToAmount {
  /**
   * The per-user limit the member had before the raise, as a non-negative integer
   * decimal string in the minor unit of the limit's `currency`.
   */
  amount: string;

  /**
   * Always `amount` for this variant.
   */
  type: 'amount';
}

/**
 * The member had no per-user limit for this period before the raise. The revert
 * removes this limit, and any inherited limit applies again.
 */
export interface BetaSpendLimitAutoRaiseRevertsToInherited {
  /**
   * Always `inherited` for this variant.
   */
  type: 'inherited';
}

export interface BetaSpendLimitOrganizationScope {
  type: 'organization';
}

export interface BetaSpendLimitOrganizationServiceScope {
  service: string;

  type: 'organization_service';
}

export type BetaSpendLimitPeriod = 'daily' | 'monthly' | 'weekly';

export interface BetaSpendLimitRBACGroupScope {
  rbac_group_id: string;

  type: 'rbac_group';
}

/**
 * A scoped Admin API key acting on behalf of the organization.
 */
export interface BetaSpendLimitScopedAPIKeyActor {
  scoped_api_key_id: string;

  type: 'scoped_api_key_actor';
}

export interface BetaSpendLimitSeatTierScope {
  seat_tier: string;

  type: 'seat_tier';
}

/**
 * Scope of the monthly spend cap Anthropic sets for a Claude Console organization
 * from its usage tier, or a higher cap Anthropic granted the organization.
 * Read-only; its `created_at` and `updated_at` are the organization's creation
 * time, so `amount` can change while `updated_at` stays the same.
 */
export interface BetaSpendLimitUsageTierScope {
  /**
   * Scope type. Always `usage_tier` for this scope.
   */
  type: 'usage_tier';
}

/**
 * A user within the organization. `name` and `email_address` are null when the
 * underlying account is unavailable or has been deleted; `deleted` is true only
 * for deleted accounts.
 */
export interface BetaSpendLimitUserActor {
  /**
   * True only when the underlying account has been deleted.
   */
  deleted: boolean;

  /**
   * The user's email address. Null when the account is unavailable or has been
   * deleted.
   */
  email_address: string | null;

  /**
   * The user's current display name. Null when the account is unavailable, has been
   * deleted, or has no name set.
   */
  name: string | null;

  /**
   * Actor type. Always `user_actor`.
   */
  type: 'user_actor';

  /**
   * Tagged ID of the user.
   */
  user_id: string;
}

/**
 * Scope selecting a single member of the organization.
 */
export interface BetaSpendLimitUserScope {
  /**
   * Scope type. Always `user` for this scope.
   */
  type: 'user';

  /**
   * Tagged ID of the member the spend limit applies to.
   */
  user_id: string;
}

/**
 * Scope selecting one workspace of a Claude Console organization.
 */
export interface BetaSpendLimitWorkspaceScope {
  /**
   * Scope type. Always `workspace` for this scope.
   */
  type: 'workspace';

  /**
   * Tagged ID of the workspace the spend limit applies to.
   */
  workspace_id: string;
}

/**
 * The organization cannot retrieve, set or delete spend limits with an Admin API
 * credential.
 */
export interface BetaSpendLimitsAdminAPIWritesNotEnabledErrorDetails {
  error_code: 'spend_limits_admin_api_writes_not_enabled';
}

/**
 * Per-member effective-limit report row (`GET /spend_limits/effective`).
 */
export interface BetaSpendSummary {
  actor: BetaSpendLimitUserActor | BetaSpendLimitScopedAPIKeyActor;

  /**
   * Effective limit amount as a non-negative integer decimal string in the minor
   * unit of `currency` (cents for USD). `null` means no limit applies for this row's
   * `period` — each period resolves independently, so another period may still cap
   * this member.
   */
  amount: string | null;

  /**
   * The `auto_raise` of the limit that `spend_limit_id` identifies: `null` unless
   * `source` is the member's own per-user limit (type `user`) and that limit has an
   * automatic raise.
   */
  auto_raise: BetaSpendLimitAutoRaise | null;

  /**
   * ISO 4217 code of the organization's billing currency; the unit for `amount` and
   * `period_to_date_spend`.
   */
  currency: string;

  /**
   * Period this row's effective limit and spend are reported for.
   */
  period: BetaSpendLimitPeriod;

  /**
   * The member's spend so far in the current period, as a non-negative decimal
   * string in the minor unit of `currency` (cents for USD). May carry fractional
   * minor units up to three decimal places (e.g. `"12050.5"`) — metered usage is not
   * rounded to whole cents. Reads as `"0"` when the spend reading is temporarily
   * unavailable.
   */
  period_to_date_spend: string;

  scope:
    | BetaSpendLimitUserScope
    | BetaSpendLimitSeatTierScope
    | BetaSpendLimitRBACGroupScope
    | BetaSpendLimitOrganizationServiceScope
    | BetaSpendLimitOrganizationScope
    | BetaSpendLimitWorkspaceScope
    | BetaSpendLimitUsageTierScope;

  source:
    | BetaSpendLimitUserScope
    | BetaSpendLimitSeatTierScope
    | BetaSpendLimitRBACGroupScope
    | BetaSpendLimitOrganizationServiceScope
    | BetaSpendLimitOrganizationScope
    | BetaSpendLimitWorkspaceScope
    | BetaSpendLimitUsageTierScope;

  spend_limit_id: string;
}

export interface SpendLimitDeleteResponse {
  /**
   * @deprecated Use `spend_limit_id` instead; `id` always has the same value.
   */
  id: string;

  /**
   * ID of the deleted spend limit.
   */
  spend_limit_id: string;

  type: 'spend_limit_deleted';
}

export interface SpendLimitListParams extends PageCursorParams {
  /**
   * Query param: Return only limits with these scope types. Omit for all. A scope
   * type that doesn't apply to the organization gets a 400 error.
   */
  scope_type?: Array<
    'organization' | 'organization_service' | 'rbac_group' | 'seat_tier' | 'usage_tier' | 'user' | 'workspace'
  > | null;

  /**
   * Query param: Return only the limits whose `scope.workspace_id` is this workspace
   * (`wrkspc_...`). Claude Console organizations only; other organizations get a 400
   * error.
   */
  workspace_id?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `spend-limit-reads-2026-09-26` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface SpendLimitSetParams {
  /**
   * Body param: Limit amount as a non-negative integer decimal string in the minor
   * unit of the organization's billing currency (cents for USD): "50000" is $500.00.
   * `null` sets an explicit no-limit override for this scope and `period` only —
   * each period resolves independently, so caps for other periods still apply.
   */
  amount: string | null;

  /**
   * Body param: What the limit applies to. Claude Enterprise organizations set
   * `user` limits. Claude Console organizations set `organization` and `workspace`
   * limits. Any other combination returns 400. Setting `organization` and
   * `workspace` limits through the API is in an early access preview. To request
   * access, contact your Anthropic account team.
   */
  scope: BetaSpendLimitUserScope | BetaSpendLimitOrganizationScope | BetaSpendLimitWorkspaceScope;

  /**
   * Body param
   */
  period?: BetaSpendLimitPeriod;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

SpendLimits.BetaSpendLimitsAdminAPIWritesNotEnabledError = BetaSpendLimitsAdminAPIWritesNotEnabledError;
SpendLimits.Effective = Effective;
SpendLimits.IncreaseRequests = IncreaseRequests;

export declare namespace SpendLimits {
  export {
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

  export { Effective as Effective, type EffectiveListParams as EffectiveListParams };

  export {
    IncreaseRequests as IncreaseRequests,
    type BetaSpendLimitIncreaseRequest as BetaSpendLimitIncreaseRequest,
    type BetaSpendLimitIncreaseRequestActor as BetaSpendLimitIncreaseRequestActor,
    type BetaSpendLimitIncreaseRequestAutoApprovalResolution as BetaSpendLimitIncreaseRequestAutoApprovalResolution,
    type BetaSpendLimitIncreaseRequestDecisionResolution as BetaSpendLimitIncreaseRequestDecisionResolution,
    type BetaSpendLimitIncreaseRequestResolution as BetaSpendLimitIncreaseRequestResolution,
    type BetaSpendLimitIncreaseRequestResolvedBy as BetaSpendLimitIncreaseRequestResolvedBy,
    type BetaSpendLimitIncreaseRequestStatus as BetaSpendLimitIncreaseRequestStatus,
    type IncreaseRequestApproveResponse as IncreaseRequestApproveResponse,
    type BetaSpendLimitIncreaseRequestsPageCursor as BetaSpendLimitIncreaseRequestsPageCursor,
    type IncreaseRequestListParams as IncreaseRequestListParams,
    type IncreaseRequestApproveParams as IncreaseRequestApproveParams,
    type IncreaseRequestDenyParams as IncreaseRequestDenyParams,
  };
}

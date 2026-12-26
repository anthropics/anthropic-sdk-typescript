import { APIResource } from '../../../../core/resource';
import * as SpendLimitsAPI from './spend-limits';
import { APIPromise } from '../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';
import { path } from '../../../../internal/utils/path';

export class IncreaseRequests extends APIResource {
  /**
   * Retrieve a spend limit increase request.
   *
   * While `pending`, the response includes a live `spend_summary` for the requester
   * at the request's period.
   *
   * @example
   * ```ts
   * const betaSpendLimitIncreaseRequest =
   *   await client.beta.organization.spendLimits.increaseRequests.retrieve(
   *     'spend_limit_increase_request_id',
   *   );
   * ```
   */
  retrieve(
    spendLimitIncreaseRequestID: string,
    options?: RequestOptions,
  ): APIPromise<BetaSpendLimitIncreaseRequest> {
    return this._client.get(
      path`/v1/organizations/spend_limit_increase_requests/${spendLimitIncreaseRequestID}`,
      {
        ...options,
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.spend_limits.increase_requests.retrieve',
          options,
          {
            route: '/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}',
            attributes: {
              'anthropic.organization.spend_limit_increase_request.id': spendLimitIncreaseRequestID,
            },
          },
        ),
      },
    );
  }

  /**
   * List spend limit increase requests, most recent first.
   *
   * Pending requests include a live `spend_summary` for the requester. Requests
   * whose requester is no longer a member are excluded.
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaSpendLimitIncreaseRequest of client.beta.organization.spendLimits.increaseRequests.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    query: IncreaseRequestListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaSpendLimitIncreaseRequestsPageCursor, BetaSpendLimitIncreaseRequest> {
    return this._client.getAPIList(
      '/v1/organizations/spend_limit_increase_requests',
      PageCursor<BetaSpendLimitIncreaseRequest>,
      {
        query,
        ...options,
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.spend_limits.increase_requests.list',
          options,
          {
            route: '/v1/organizations/spend_limit_increase_requests',
            queryParams: ['actor_ids', 'limit', 'page', 'status'],
          },
        ),
      },
    );
  }

  /**
   * Approve a pending spend limit increase request.
   *
   * Writes a per-user spend limit at `amount` for the requester and transitions the
   * request to `approved`. `period` defaults to the period the member was blocked
   * on. Anthropic emails the requester unless `suppress_notification` is set.
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const response =
   *   await client.beta.organization.spendLimits.increaseRequests.approve(
   *     'spend_limit_increase_request_id',
   *     { amount: '50000' },
   *   );
   * ```
   */
  approve(
    spendLimitIncreaseRequestID: string,
    body: IncreaseRequestApproveParams,
    options?: RequestOptions,
  ): APIPromise<IncreaseRequestApproveResponse> {
    return this._client.post(
      path`/v1/organizations/spend_limit_increase_requests/${spendLimitIncreaseRequestID}/approve`,
      {
        body,
        ...options,
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.spend_limits.increase_requests.approve',
          options,
          {
            route:
              '/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}/approve',
            attributes: {
              'anthropic.organization.spend_limit_increase_request.id': spendLimitIncreaseRequestID,
            },
          },
        ),
      },
    );
  }

  /**
   * Deny a pending spend limit increase request.
   *
   * Idempotent on `denied`; denying an already-`approved` request returns 400.
   * Anthropic emails the requester unless `suppress_notification` is set.
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaSpendLimitIncreaseRequest =
   *   await client.beta.organization.spendLimits.increaseRequests.deny(
   *     'spend_limit_increase_request_id',
   *     {},
   *   );
   * ```
   */
  deny(
    spendLimitIncreaseRequestID: string,
    body: IncreaseRequestDenyParams,
    options?: RequestOptions,
  ): APIPromise<BetaSpendLimitIncreaseRequest> {
    return this._client.post(
      path`/v1/organizations/spend_limit_increase_requests/${spendLimitIncreaseRequestID}/deny`,
      {
        body,
        ...options,
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(
          this._client,
          'anthropic.organization.spend_limits.increase_requests.deny',
          options,
          {
            route: '/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}/deny',
            attributes: {
              'anthropic.organization.spend_limit_increase_request.id': spendLimitIncreaseRequestID,
            },
          },
        ),
      },
    );
  }
}

export type BetaSpendLimitIncreaseRequestsPageCursor = PageCursor<BetaSpendLimitIncreaseRequest>;

export interface BetaSpendLimitIncreaseRequest {
  id: string;

  /**
   * Who submitted the increase request.
   */
  actor: BetaSpendLimitIncreaseRequestActor;

  created_at: string;

  period: SpendLimitsAPI.BetaSpendLimitPeriod;

  /**
   * How the request was resolved, or `null` while it is pending.
   */
  resolution: BetaSpendLimitIncreaseRequestResolution | null;

  resolved_at: string | null;

  /**
   * Who approved or denied the increase request.
   */
  resolved_by: BetaSpendLimitIncreaseRequestResolvedBy | null;

  /**
   * Per-member effective-limit report row (`GET /spend_limits/effective`).
   */
  spend_summary: SpendLimitsAPI.BetaSpendSummary | null;

  status: BetaSpendLimitIncreaseRequestStatus;

  type: 'spend_limit_increase_request';
}

/**
 * Who submitted the increase request.
 */
export type BetaSpendLimitIncreaseRequestActor =
  | SpendLimitsAPI.BetaSpendLimitUserActor
  | SpendLimitsAPI.BetaSpendLimitScopedAPIKeyActor;

/**
 * The request was approved automatically under the organization's auto-approval
 * setting. The member's per-user limit for the request's `period` was raised by a
 * fixed amount for the rest of that period. While the raise is in place, that
 * limit's `auto_raise` field says when it expires.
 */
export interface BetaSpendLimitIncreaseRequestAutoApprovalResolution {
  /**
   * The per-user limit the approval set, as a non-negative integer decimal string in
   * the minor unit of `currency`.
   */
  amount: string;

  /**
   * ISO 4217 code of the currency of `amount` and `increase_amount`.
   */
  currency: string;

  /**
   * What the approval added to the limit that stopped the member, as a non-negative
   * integer decimal string in the minor unit of `currency`.
   */
  increase_amount: string;

  /**
   * Always `auto_approval` for this variant.
   */
  type: 'auto_approval';
}

/**
 * The request was resolved in some way other than automatic approval: an approve
 * or deny call to this API, an admin's action in claude.ai, or an action by
 * Anthropic.
 */
export interface BetaSpendLimitIncreaseRequestDecisionResolution {
  /**
   * Always `decision` for this variant.
   */
  type: 'decision';
}

/**
 * How the request was resolved: `auto_approval` when it was approved automatically
 * under the organization's auto-approval setting, and `decision` for every other
 * resolution (an approve or deny call to this API, an admin's action in claude.ai,
 * or an action by Anthropic).
 */
export type BetaSpendLimitIncreaseRequestResolution =
  | BetaSpendLimitIncreaseRequestDecisionResolution
  | BetaSpendLimitIncreaseRequestAutoApprovalResolution;

/**
 * Who approved or denied the increase request.
 */
export type BetaSpendLimitIncreaseRequestResolvedBy =
  | SpendLimitsAPI.BetaSpendLimitUserActor
  | SpendLimitsAPI.BetaSpendLimitScopedAPIKeyActor;

export type BetaSpendLimitIncreaseRequestStatus = 'approved' | 'denied' | 'pending';

export interface IncreaseRequestApproveResponse {
  id: string;

  /**
   * Who submitted the increase request.
   */
  actor: BetaSpendLimitIncreaseRequestActor;

  created_at: string;

  period: SpendLimitsAPI.BetaSpendLimitPeriod;

  /**
   * How the request was resolved, or `null` while it is pending.
   */
  resolution: BetaSpendLimitIncreaseRequestResolution | null;

  resolved_at: string | null;

  /**
   * Who approved or denied the increase request.
   */
  resolved_by: BetaSpendLimitIncreaseRequestResolvedBy | null;

  /**
   * A configured spend limit: a cap on metered spend for one scope and period.
   */
  spend_limit: SpendLimitsAPI.BetaSpendLimit | null;

  /**
   * Per-member effective-limit report row (`GET /spend_limits/effective`).
   */
  spend_summary: SpendLimitsAPI.BetaSpendSummary | null;

  status: BetaSpendLimitIncreaseRequestStatus;

  type: 'spend_limit_increase_request';
}

export interface IncreaseRequestListParams extends PageCursorParams {
  /**
   * Filter by requester, as `user_...` tagged IDs.
   */
  actor_ids?: Array<string> | null;

  /**
   * Filter by status. Omit to return all.
   */
  status?: Array<BetaSpendLimitIncreaseRequestStatus> | null;
}

export interface IncreaseRequestApproveParams {
  /**
   * New per-user spend limit as a non-negative integer decimal string (minor units).
   */
  amount: string;

  period?: SpendLimitsAPI.BetaSpendLimitPeriod | null;

  suppress_notification?: boolean;
}

export interface IncreaseRequestDenyParams {
  suppress_notification?: boolean;
}

export declare namespace IncreaseRequests {
  export {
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

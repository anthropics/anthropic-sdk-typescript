import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';

export class Enrollments extends APIResource {
  /**
   * List the Academy Enrollments of the organization's members. Each one shows a
   * member's progress in one Claude Academy course.
   *
   * The list includes only current members' enrollments that count toward the
   * organization. An enrollment usually counts toward the organization that the
   * member was signed in to when they enrolled. An enrollment can leave the list
   * without notice, such as when a member leaves the organization or deletes their
   * Claude Academy data.
   *
   * **Accepted credentials:** an Admin API key with the `read:academy` scope.
   *
   * This endpoint is available to Claude Enterprise organizations only. It is not
   * available to Claude Platform (Claude Console) organizations, or to organizations
   * with HIPAA readiness enabled.
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaAcademyEnrollment of client.beta.organization.academy.enrollments.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: EnrollmentListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaAcademyEnrollmentsPageCursor, BetaAcademyEnrollment> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      '/v1/organizations/academy/enrollments',
      PageCursor<BetaAcademyEnrollment>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { ...(betas?.toString() != null ? { 'anthropic-beta': betas?.toString() } : undefined) },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.organization.academy.enrollments.list', options, {
          route: '/v1/organizations/academy/enrollments',
          queryParams: [
            'limit',
            'order',
            'order_by',
            'page',
            'updated_at[gt]',
            'updated_at[gte]',
            'updated_at[lt]',
            'updated_at[lte]',
          ],
        }),
      },
    );
  }
}

export type BetaAcademyEnrollmentsPageCursor = PageCursor<BetaAcademyEnrollment>;

/**
 * One member's record in one Claude Academy course.
 */
export interface BetaAcademyEnrollment {
  /**
   * Tagged ID of the enrollment (`acen_` prefix).
   */
  id: string;

  /**
   * The member whose enrollment this is. Check `type` before reading the other
   * fields, because other types can be added.
   */
  actor: BetaAcademyEnrollmentUserActor;

  /**
   * RFC 3339 timestamp of when the member's badge for the course was issued; null
   * while the member has no badge.
   */
  badge_issued_at: string | null;

  /**
   * ID of the course (`acco_` prefix).
   */
  course_id: string;

  /**
   * The course's current title, in English; null when the course is no longer
   * offered to the organization.
   */
  course_title: string | null;

  /**
   * RFC 3339 timestamp of when the member first enrolled.
   */
  created_at: string;

  /**
   * How far the member got. Treat a `type` that you do not recognize as not
   * completed.
   */
  status: BetaAcademyEnrollmentStatus;

  type: 'academy_enrollment';

  /**
   * RFC 3339 timestamp of the latest of: when Claude Academy recorded the
   * enrollment, the last change to `status` or `badge_issued_at`, and when the
   * member moved the enrollment to this organization.
   */
  updated_at: string;
}

/**
 * The member has completed the course.
 */
export interface BetaAcademyEnrollmentCompletedStatus {
  /**
   * RFC 3339 timestamp of when the member completed the course; null when the date
   * is not known.
   */
  completed_at: string | null;

  type: 'completed';
}

/**
 * The member has enrolled.
 */
export interface BetaAcademyEnrollmentEnrolledStatus {
  type: 'enrolled';
}

/**
 * The member has started a lesson.
 */
export interface BetaAcademyEnrollmentInProgressStatus {
  type: 'in_progress';
}

export type BetaAcademyEnrollmentStatus =
  | BetaAcademyEnrollmentEnrolledStatus
  | BetaAcademyEnrollmentInProgressStatus
  | BetaAcademyEnrollmentCompletedStatus
  | BetaAcademyEnrollmentWithdrawnStatus;

/**
 * The member whose enrollment this is.
 */
export interface BetaAcademyEnrollmentUserActor {
  /**
   * The member's email address; null if they have no verified one.
   */
  email_address: string | null;

  type: 'user_actor';

  /**
   * Tagged ID of the user (`user_` prefix).
   */
  user_id: string;
}

/**
 * The member has withdrawn from the course.
 */
export interface BetaAcademyEnrollmentWithdrawnStatus {
  type: 'withdrawn';
}

export interface EnrollmentListParams extends PageCursorParams {
  /**
   * Query param: Sort direction. Defaults to `desc`, newest first.
   */
  order?: 'asc' | 'desc';

  /**
   * Query param: Timestamp field to sort by. Defaults to `created_at`. Enrollments
   * with the same timestamp are sorted by `id`.
   */
  order_by?: 'created_at' | 'updated_at';

  /**
   * Query param: Filter by `updated_at`, as an RFC 3339 timestamp. Set
   * `order_by=updated_at` too. You can combine [gte], [gt], [lte] and [lt]. [gte]
   * and [gt] also return enrollments updated slightly before the timestamp.
   */
  'updated_at[gt]'?: string | null;

  /**
   * Query param: Filter by `updated_at`, as an RFC 3339 timestamp. Set
   * `order_by=updated_at` too. You can combine [gte], [gt], [lte] and [lt]. [gte]
   * and [gt] also return enrollments updated slightly before the timestamp.
   */
  'updated_at[gte]'?: string | null;

  /**
   * Query param: Filter by `updated_at`, as an RFC 3339 timestamp. Set
   * `order_by=updated_at` too. You can combine [gte], [gt], [lte] and [lt]. [gte]
   * and [gt] also return enrollments updated slightly before the timestamp.
   */
  'updated_at[lt]'?: string | null;

  /**
   * Query param: Filter by `updated_at`, as an RFC 3339 timestamp. Set
   * `order_by=updated_at` too. You can combine [gte], [gt], [lte] and [lt]. [gte]
   * and [gt] also return enrollments updated slightly before the timestamp.
   */
  'updated_at[lte]'?: string | null;

  /**
   * Header param: Optional header to specify the beta version(s) you want to use.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace Enrollments {
  export {
    type BetaAcademyEnrollment as BetaAcademyEnrollment,
    type BetaAcademyEnrollmentCompletedStatus as BetaAcademyEnrollmentCompletedStatus,
    type BetaAcademyEnrollmentEnrolledStatus as BetaAcademyEnrollmentEnrolledStatus,
    type BetaAcademyEnrollmentInProgressStatus as BetaAcademyEnrollmentInProgressStatus,
    type BetaAcademyEnrollmentStatus as BetaAcademyEnrollmentStatus,
    type BetaAcademyEnrollmentUserActor as BetaAcademyEnrollmentUserActor,
    type BetaAcademyEnrollmentWithdrawnStatus as BetaAcademyEnrollmentWithdrawnStatus,
    type BetaAcademyEnrollmentsPageCursor as BetaAcademyEnrollmentsPageCursor,
    type EnrollmentListParams as EnrollmentListParams,
  };
}

import { APIResource } from '../../../../core/resource';
import * as EnrollmentsAPI from './enrollments';
import {
  BetaAcademyEnrollment,
  BetaAcademyEnrollmentCompletedStatus,
  BetaAcademyEnrollmentEnrolledStatus,
  BetaAcademyEnrollmentInProgressStatus,
  BetaAcademyEnrollmentStatus,
  BetaAcademyEnrollmentUserActor,
  BetaAcademyEnrollmentWithdrawnStatus,
  BetaAcademyEnrollmentsPageCursor,
  EnrollmentListParams,
  Enrollments,
} from './enrollments';

export class Academy extends APIResource {
  enrollments: EnrollmentsAPI.Enrollments = new EnrollmentsAPI.Enrollments(this._client);
}

Academy.Enrollments = Enrollments;

export declare namespace Academy {
  export {
    Enrollments as Enrollments,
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

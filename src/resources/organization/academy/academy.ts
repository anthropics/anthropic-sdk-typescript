import { APIResource } from '../../../core/resource';
import * as EnrollmentsAPI from './enrollments';
import {
  AcademyEnrollment,
  AcademyEnrollmentCompletedStatus,
  AcademyEnrollmentEnrolledStatus,
  AcademyEnrollmentInProgressStatus,
  AcademyEnrollmentStatus,
  AcademyEnrollmentUserActor,
  AcademyEnrollmentWithdrawnStatus,
  AcademyEnrollmentsPageCursor,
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
    type AcademyEnrollment as AcademyEnrollment,
    type AcademyEnrollmentCompletedStatus as AcademyEnrollmentCompletedStatus,
    type AcademyEnrollmentEnrolledStatus as AcademyEnrollmentEnrolledStatus,
    type AcademyEnrollmentInProgressStatus as AcademyEnrollmentInProgressStatus,
    type AcademyEnrollmentStatus as AcademyEnrollmentStatus,
    type AcademyEnrollmentUserActor as AcademyEnrollmentUserActor,
    type AcademyEnrollmentWithdrawnStatus as AcademyEnrollmentWithdrawnStatus,
    type AcademyEnrollmentsPageCursor as AcademyEnrollmentsPageCursor,
    type EnrollmentListParams as EnrollmentListParams,
  };
}

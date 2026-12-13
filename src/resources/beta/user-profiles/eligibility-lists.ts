import { APIResource } from '../../../core/resource';
import * as BetaAPI from '../beta';
import { APIPromise } from '../../../core/api-promise';
import { NotFoundError } from '../../../core/error';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../core/pagination';
import { buildHeaders } from '../../../internal/headers';
import { RequestOptions } from '../../../internal/request-options';
import { startApiCallSpan } from '../../../internal/tracing';
import { path } from '../../../internal/utils/path';

/**
 * The version's file has been retired. List the versions again and download the
 * newest.
 */
export class BetaEligibilityListFileRetiredError extends NotFoundError {
  declare readonly errorCode: 'eligibility_list_file_retired';
  declare readonly details: BetaEligibilityListFileRetiredErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaEligibilityListFileRetiredError';
}

/**
 * No version of an eligibility list that the organization can read has this ID.
 */
export class BetaEligibilityListNotFoundError extends NotFoundError {
  declare readonly errorCode: 'eligibility_list_not_found';
  declare readonly details: BetaEligibilityListNotFoundErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaEligibilityListNotFoundError';
}

export class EligibilityLists extends APIResource {
  /**
   * Read one version of an eligibility list. Only platforms that Anthropic has
   * approved for this can call it.
   *
   * @throws {BetaEligibilityListNotFoundError}
   * @throws {BetaAuthorizationCheckUnavailableError}
   *
   * @example
   * ```ts
   * const betaEligibilityList =
   *   await client.beta.userProfiles.eligibilityLists.retrieve(
   *     'elst_011CZkZEw1jJdr7oATSiWoB2',
   *   );
   * ```
   */
  retrieve(
    eligibilityListID: string,
    params: EligibilityListRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaEligibilityList> {
    const { betas, workspace_id } = params ?? {};
    return this._client.get(path`/v1/user_profiles/eligibility_lists/${eligibilityListID}`, {
      ...options,
      headers: buildHeaders([
        {
          'anthropic-beta': [...(betas ?? []), 'platform-efs-attestation-2026-11-05'].toString(),
          ...(workspace_id != null ? { 'anthropic-workspace-id': workspace_id } : undefined),
        },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.user_profiles.eligibility_lists.retrieve', options, {
        route: '/v1/user_profiles/eligibility_lists/{eligibility_list_id}',
        attributes: { 'anthropic.user_profile.eligibility_list.id': eligibilityListID },
      }),
    });
  }

  /**
   * List the versions of the eligibility list that `policy` names, newest first. To
   * learn whether the newest version has changed from the one you hold, send
   * `limit=1` and compare the `id`. Only platforms that Anthropic has approved for
   * this can call it.
   *
   * @throws {BetaAuthorizationCheckUnavailableError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaEligibilityList of client.beta.userProfiles.eligibilityLists.list(
   *   { policy: 'policy' },
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    params: EligibilityListListParams,
    options?: RequestOptions,
  ): PagePromise<BetaEligibilityListsPageCursor, BetaEligibilityList> {
    const { betas, workspace_id, ...query } = params;
    return this._client.getAPIList('/v1/user_profiles/eligibility_lists', PageCursor<BetaEligibilityList>, {
      query,
      ...options,
      headers: buildHeaders([
        {
          'anthropic-beta': [...(betas ?? []), 'platform-efs-attestation-2026-11-05'].toString(),
          ...(workspace_id != null ? { 'anthropic-workspace-id': workspace_id } : undefined),
        },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.user_profiles.eligibility_lists.list', options, {
        route: '/v1/user_profiles/eligibility_lists',
        queryParams: ['limit', 'page', 'policy'],
      }),
    });
  }

  /**
   * Download the file of one version of an eligibility list. Compare the copy's
   * length and SHA-256 with the version's `file.size_bytes` and `file.sha256`, and
   * download again if either differs. Only platforms that Anthropic has approved for
   * this can call it.
   *
   * @throws {BetaEligibilityListFileRetiredError}
   * @throws {BetaEligibilityListNotFoundError}
   * @throws {BetaAuthorizationCheckUnavailableError}
   *
   * @example
   * ```ts
   * const response =
   *   await client.beta.userProfiles.eligibilityLists.download(
   *     'elst_011CZkZEw1jJdr7oATSiWoB2',
   *   );
   *
   * const content = await response.blob();
   * console.log(content);
   * ```
   */
  download(
    eligibilityListID: string,
    params: EligibilityListDownloadParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<Response> {
    const { betas, workspace_id } = params ?? {};
    return this._client.get(path`/v1/user_profiles/eligibility_lists/${eligibilityListID}/content`, {
      ...options,
      headers: buildHeaders([
        {
          'anthropic-beta': [...(betas ?? []), 'platform-efs-attestation-2026-11-05'].toString(),
          Accept: 'application/binary',
          ...(workspace_id != null ? { 'anthropic-workspace-id': workspace_id } : undefined),
        },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __binaryResponse: true,
      __span: startApiCallSpan(this._client, 'anthropic.user_profiles.eligibility_lists.download', options, {
        route: '/v1/user_profiles/eligibility_lists/{eligibility_list_id}/content',
        attributes: { 'anthropic.user_profile.eligibility_list.id': eligibilityListID },
      }),
    });
  }
}

export type BetaEligibilityListsPageCursor = PageCursor<BetaEligibilityList>;

/**
 * One version of an eligibility list: the organizations that Anthropic has
 * determined meet the definition in one of its policies. Each version is complete,
 * is one file, and never changes.
 */
export interface BetaEligibilityList {
  /**
   * Unique identifier for this version, prefixed `elst_`. Each version of a list has
   * a new one.
   */
  id: string;

  /**
   * When Anthropic published this version, in RFC 3339 format.
   */
  created_at: string;

  /**
   * The length and hash of this version's file, for checking a downloaded copy.
   */
  file: BetaEligibilityListFile;

  /**
   * The policy attestation key that names this version's list.
   */
  policy: string;

  /**
   * Object type. Always `eligibility_list`.
   */
  type: 'eligibility_list';
}

/**
 * The length and hash of a version's file: of the file itself, not of a compressed
 * transfer.
 */
export interface BetaEligibilityListFile {
  /**
   * The SHA-256 of the file's bytes, as 64 lowercase hexadecimal characters.
   */
  sha256: string;

  /**
   * The file's length in bytes.
   */
  size_bytes: number;
}

/**
 * The version's file has been retired. List the versions again and download the
 * newest.
 */
export interface BetaEligibilityListFileRetiredErrorDetails {
  error_code: 'eligibility_list_file_retired';
}

/**
 * No version of an eligibility list that the organization can read has this ID.
 */
export interface BetaEligibilityListNotFoundErrorDetails {
  error_code: 'eligibility_list_not_found';
}

export interface EligibilityListRetrieveParams {
  /**
   * This endpoint is in beta: requests must send
   * `platform-efs-attestation-2026-11-05` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;

  /**
   * Optional header to select the Workspace for this request. The value is a
   * Workspace ID (for example, `wrkspc_011CZkZaBF1tNoB5wlCeusgy`).
   *
   * Only needed for credentials that can act on more than one Workspace. A
   * credential that belongs to a specific Workspace may omit it; if sent, it must
   * match that Workspace.
   */
  workspace_id?: string;
}

export interface EligibilityListListParams extends PageCursorParams {
  /**
   * Query param: The policy attestation key that names the list. A value that names
   * no list returns no versions.
   */
  policy: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `platform-efs-attestation-2026-11-05` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;

  /**
   * Header param: Optional header to select the Workspace for this request. The
   * value is a Workspace ID (for example, `wrkspc_011CZkZaBF1tNoB5wlCeusgy`).
   *
   * Only needed for credentials that can act on more than one Workspace. A
   * credential that belongs to a specific Workspace may omit it; if sent, it must
   * match that Workspace.
   */
  workspace_id?: string;
}

export interface EligibilityListDownloadParams {
  /**
   * This endpoint is in beta: requests must send
   * `platform-efs-attestation-2026-11-05` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;

  /**
   * Optional header to select the Workspace for this request. The value is a
   * Workspace ID (for example, `wrkspc_011CZkZaBF1tNoB5wlCeusgy`).
   *
   * Only needed for credentials that can act on more than one Workspace. A
   * credential that belongs to a specific Workspace may omit it; if sent, it must
   * match that Workspace.
   */
  workspace_id?: string;
}

EligibilityLists.BetaEligibilityListFileRetiredError = BetaEligibilityListFileRetiredError;
EligibilityLists.BetaEligibilityListNotFoundError = BetaEligibilityListNotFoundError;

export declare namespace EligibilityLists {
  export {
    BetaEligibilityListFileRetiredError as BetaEligibilityListFileRetiredError,
    BetaEligibilityListNotFoundError as BetaEligibilityListNotFoundError,
    type BetaEligibilityList as BetaEligibilityList,
    type BetaEligibilityListFile as BetaEligibilityListFile,
    type BetaEligibilityListFileRetiredErrorDetails as BetaEligibilityListFileRetiredErrorDetails,
    type BetaEligibilityListNotFoundErrorDetails as BetaEligibilityListNotFoundErrorDetails,
    type BetaEligibilityListsPageCursor as BetaEligibilityListsPageCursor,
    type EligibilityListRetrieveParams as EligibilityListRetrieveParams,
    type EligibilityListListParams as EligibilityListListParams,
    type EligibilityListDownloadParams as EligibilityListDownloadParams,
  };
}

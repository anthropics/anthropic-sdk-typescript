import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import * as ValuesAPI from './values';
import {
  BetaProjectTagValue,
  BetaProjectTagValuesPageCursor,
  ValueCreateParams,
  ValueListParams,
  Values,
} from './values';
import { APIPromise } from '../../../../../core/api-promise';
import { BadRequestError } from '../../../../../core/error';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../../core/pagination';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startAPICallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

/**
 * The tag key is archived. Values cannot be added to it, and a project's value for
 * it can only be removed or sent back unchanged.
 */
export class BetaTagKeyArchivedError extends BadRequestError {
  declare readonly errorCode: 'tag_key_archived';
  declare readonly details: BetaTagKeyArchivedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTagKeyArchivedError';
}

/**
 * The tag key accepts any value, so this API does not list its values or add
 * values to it. An owner can switch it to a list in claude.ai's settings.
 */
export class BetaTagKeyNotListError extends BadRequestError {
  declare readonly errorCode: 'tag_key_not_list';
  declare readonly details: BetaTagKeyNotListErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTagKeyNotListError';
}

/**
 * The tag key accepts any value except the archived values on its list, and this
 * is one of them, so only a project that already has it can keep it. Use another
 * value.
 */
export class BetaTagValueArchivedError extends BadRequestError {
  declare readonly errorCode: 'tag_value_archived';
  declare readonly details: BetaTagValueArchivedErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTagValueArchivedError';
}

/**
 * The tag key accepts only its active listed values, or the value the project
 * already has. Add the value to the list first; an archived value must be made
 * active again in claude.ai's settings.
 */
export class BetaTagValueNotOnListError extends BadRequestError {
  declare readonly errorCode: 'tag_value_not_on_list';
  declare readonly details: BetaTagValueNotOnListErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTagValueNotOnListError';
}

/**
 * The tag key already has the maximum number of active values on its list. Archive
 * values in claude.ai's settings first.
 */
export class BetaTooManyListedTagValuesError extends BadRequestError {
  declare readonly errorCode: 'too_many_listed_tag_values';
  declare readonly details: BetaTooManyListedTagValuesErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTooManyListedTagValuesError';
}

/**
 * The tag key accepts any value and has reached its limit of different values that
 * are not on its list. Use a value it has had before, use another tag key, or have
 * an owner switch it to a list in claude.ai's settings and add the value to the
 * list.
 */
export class BetaTooManyUnlistedTagValuesError extends BadRequestError {
  declare readonly errorCode: 'too_many_unlisted_tag_values';
  declare readonly details: BetaTooManyUnlistedTagValuesErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaTooManyUnlistedTagValuesError';
}

/**
 * A key in `tags` does not exactly match the name of one of the organization's tag
 * keys (case-sensitive).
 */
export class BetaUnknownTagKeyError extends BadRequestError {
  declare readonly errorCode: 'unknown_tag_key';
  declare readonly details: BetaUnknownTagKeyErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaUnknownTagKeyError';
}

export class ProjectTagKeys extends APIResource {
  values: ValuesAPI.Values = new ValuesAPI.Values(this._client);

  /**
   * Retrieve a tag key, archived or not.
   *
   * **Accepted credentials:** an organization-level Admin API key with the
   * `read:project_tags` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-project-tags-2026-10-09`. The SDKs and the `ant` CLI send it
   * for you. A request without it, or from an organization that doesn't have access
   * to project tags, returns `404`. The Admin API for project tags is in beta for
   * eligible Claude Enterprise organizations. See
   * [Before you begin](/docs/en/manage-claude/project-tags#before-you-begin).
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaProjectTagKey =
   *   await client.beta.organization.apps.projectTagKeys.retrieve(
   *     'project_tag_key_id',
   *   );
   * ```
   */
  retrieve(
    projectTagKeyID: string,
    params: ProjectTagKeyRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaProjectTagKey> {
    const { betas } = params ?? {};
    return this._client.get(path`/v1/organizations/apps/project_tag_keys/${projectTagKeyID}`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-project-tags-2026-10-09'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(
        this._client,
        'anthropic.organization.apps.project_tag_keys.retrieve',
        options,
        {
          route: '/v1/organizations/apps/project_tag_keys/{project_tag_key_id}',
          attributes: { 'anthropic.organization.app.project_tag_key.id': projectTagKeyID },
        },
      ),
    });
  }

  /**
   * List the organization's tag keys, newest first.
   *
   * **Accepted credentials:** an organization-level Admin API key with the
   * `read:project_tags` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-project-tags-2026-10-09`. The SDKs and the `ant` CLI send it
   * for you. A request without it, or from an organization that doesn't have access
   * to project tags, returns `404`. The Admin API for project tags is in beta for
   * eligible Claude Enterprise organizations. See
   * [Before you begin](/docs/en/manage-claude/project-tags#before-you-begin).
   *
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaProjectTagKey of client.beta.organization.apps.projectTagKeys.list()) {
   *   // ...
   * }
   * ```
   */
  list(
    params: ProjectTagKeyListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaProjectTagKeysPageCursor, BetaProjectTagKey> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList('/v1/organizations/apps/project_tag_keys', PageCursor<BetaProjectTagKey>, {
      query,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-project-tags-2026-10-09'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startAPICallSpan(this._client, 'anthropic.organization.apps.project_tag_keys.list', options, {
        route: '/v1/organizations/apps/project_tag_keys',
        queryParams: ['include_archived', 'limit', 'page'],
      }),
    });
  }
}

export type BetaProjectTagKeysPageCursor = PageCursor<BetaProjectTagKey>;

/**
 * One tag key the organization defined in claude.ai.
 */
export interface BetaProjectTagKey {
  /**
   * ID of the tag key (prefixed `tkey_`).
   */
  id: string;

  /**
   * Whether a project can be given a value that is not on the key's list. If `true`,
   * it can be given any valid value except the key's archived listed values. If
   * `false`, it can be given only the key's active listed values.
   */
  allow_any_value: boolean;

  /**
   * Whether the tag key is also allowed on chats and sessions. Always `false` while
   * the key is archived.
   */
  allow_on_chats_and_sessions: boolean;

  /**
   * RFC 3339 datetime at which the tag key was archived, or `null` while it is
   * active.
   */
  archived_at: string | null;

  /**
   * RFC 3339 datetime at which the tag key was created.
   */
  created_at: string;

  /**
   * The key's name, as it appears in a project's `tags`.
   */
  key: string;

  /**
   * Object type. Always `project_tag_key`.
   */
  type: 'project_tag_key';
}

/**
 * The tag key is archived. Values cannot be added to it, and a project's value for
 * it can only be removed or sent back unchanged.
 */
export interface BetaTagKeyArchivedErrorDetails {
  error_code: 'tag_key_archived';
}

/**
 * The tag key accepts any value, so this API does not list its values or add
 * values to it. An owner can switch it to a list in claude.ai's settings.
 */
export interface BetaTagKeyNotListErrorDetails {
  error_code: 'tag_key_not_list';
}

/**
 * The tag key accepts any value except the archived values on its list, and this
 * is one of them, so only a project that already has it can keep it. Use another
 * value.
 */
export interface BetaTagValueArchivedErrorDetails {
  error_code: 'tag_value_archived';
}

/**
 * The tag key accepts only its active listed values, or the value the project
 * already has. Add the value to the list first; an archived value must be made
 * active again in claude.ai's settings.
 */
export interface BetaTagValueNotOnListErrorDetails {
  error_code: 'tag_value_not_on_list';
}

/**
 * The tag key already has the maximum number of active values on its list. Archive
 * values in claude.ai's settings first.
 */
export interface BetaTooManyListedTagValuesErrorDetails {
  error_code: 'too_many_listed_tag_values';
}

/**
 * The tag key accepts any value and has reached its limit of different values that
 * are not on its list. Use a value it has had before, use another tag key, or have
 * an owner switch it to a list in claude.ai's settings and add the value to the
 * list.
 */
export interface BetaTooManyUnlistedTagValuesErrorDetails {
  error_code: 'too_many_unlisted_tag_values';
}

/**
 * A key in `tags` does not exactly match the name of one of the organization's tag
 * keys (case-sensitive).
 */
export interface BetaUnknownTagKeyErrorDetails {
  error_code: 'unknown_tag_key';
}

export interface ProjectTagKeyRetrieveParams {
  /**
   * This endpoint is in beta: requests must send `ce-project-tags-2026-10-09` in
   * this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface ProjectTagKeyListParams extends PageCursorParams {
  /**
   * Query param: Whether to include archived tag keys. Defaults to `false`.
   */
  include_archived?: boolean;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-project-tags-2026-10-09` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

ProjectTagKeys.BetaTagKeyArchivedError = BetaTagKeyArchivedError;
ProjectTagKeys.BetaTagKeyNotListError = BetaTagKeyNotListError;
ProjectTagKeys.BetaTagValueArchivedError = BetaTagValueArchivedError;
ProjectTagKeys.BetaTagValueNotOnListError = BetaTagValueNotOnListError;
ProjectTagKeys.BetaTooManyListedTagValuesError = BetaTooManyListedTagValuesError;
ProjectTagKeys.BetaTooManyUnlistedTagValuesError = BetaTooManyUnlistedTagValuesError;
ProjectTagKeys.BetaUnknownTagKeyError = BetaUnknownTagKeyError;
ProjectTagKeys.Values = Values;

export declare namespace ProjectTagKeys {
  export {
    BetaTagKeyArchivedError as BetaTagKeyArchivedError,
    BetaTagKeyNotListError as BetaTagKeyNotListError,
    BetaTagValueArchivedError as BetaTagValueArchivedError,
    BetaTagValueNotOnListError as BetaTagValueNotOnListError,
    BetaTooManyListedTagValuesError as BetaTooManyListedTagValuesError,
    BetaTooManyUnlistedTagValuesError as BetaTooManyUnlistedTagValuesError,
    BetaUnknownTagKeyError as BetaUnknownTagKeyError,
    type BetaProjectTagKey as BetaProjectTagKey,
    type BetaTagKeyArchivedErrorDetails as BetaTagKeyArchivedErrorDetails,
    type BetaTagKeyNotListErrorDetails as BetaTagKeyNotListErrorDetails,
    type BetaTagValueArchivedErrorDetails as BetaTagValueArchivedErrorDetails,
    type BetaTagValueNotOnListErrorDetails as BetaTagValueNotOnListErrorDetails,
    type BetaTooManyListedTagValuesErrorDetails as BetaTooManyListedTagValuesErrorDetails,
    type BetaTooManyUnlistedTagValuesErrorDetails as BetaTooManyUnlistedTagValuesErrorDetails,
    type BetaUnknownTagKeyErrorDetails as BetaUnknownTagKeyErrorDetails,
    type BetaProjectTagKeysPageCursor as BetaProjectTagKeysPageCursor,
    type ProjectTagKeyRetrieveParams as ProjectTagKeyRetrieveParams,
    type ProjectTagKeyListParams as ProjectTagKeyListParams,
  };

  export {
    Values as Values,
    type BetaProjectTagValue as BetaProjectTagValue,
    type BetaProjectTagValuesPageCursor as BetaProjectTagValuesPageCursor,
    type ValueCreateParams as ValueCreateParams,
    type ValueListParams as ValueListParams,
  };
}

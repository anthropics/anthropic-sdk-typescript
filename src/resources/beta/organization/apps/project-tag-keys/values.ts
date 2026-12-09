import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import { APIPromise } from '../../../../../core/api-promise';
import { PageCursor, type PageCursorParams, PagePromise } from '../../../../../core/pagination';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startApiCallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class Values extends APIResource {
  /**
   * Add a value to a tag key's list. A value that's already on the list is returned
   * unchanged. If it's archived, it stays archived, so check `archived_at` in the
   * response.
   *
   * If the key's `allow_any_value` is `true`, the request returns a `400` with error
   * code `tag_key_not_list`. If the key is archived, it returns a `400` with error
   * code `tag_key_archived`.
   *
   * **Accepted credentials:** an organization-level Admin API key with the
   * `write:project_tags` scope.
   *
   * Every request must include the beta header
   * `anthropic-beta: ce-project-tags-2026-10-09`. The SDKs and the `ant` CLI send it
   * for you. A request without it, or from an organization that doesn't have access
   * to project tags, returns `404`. The Admin API for project tags is in beta for
   * eligible Claude Enterprise organizations. See
   * [Before you begin](/docs/en/manage-claude/project-tags#before-you-begin).
   *
   * A write that returns `503` may have applied. Retrying it is safe.
   *
   * @throws {BetaInvalidTagValueError}
   * @throws {BetaTagKeyArchivedError}
   * @throws {BetaTagKeyNotListError}
   * @throws {BetaTooManyListedTagValuesError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaProjectTagValue =
   *   await client.beta.organization.apps.projectTagKeys.values.create(
   *     'project_tag_key_id',
   *     { value: 'x' },
   *   );
   * ```
   */
  create(
    projectTagKeyID: string,
    params: ValueCreateParams,
    options?: RequestOptions,
  ): APIPromise<BetaProjectTagValue> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/apps/project_tag_keys/${projectTagKeyID}/values`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-project-tags-2026-10-09'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(
        this._client,
        'anthropic.organization.apps.project_tag_keys.values.create',
        options,
        {
          route: '/v1/organizations/apps/project_tag_keys/{project_tag_key_id}/values',
          attributes: { 'anthropic.organization.app.project_tag_key.id': projectTagKeyID },
        },
      ),
    });
  }

  /**
   * List the values on a tag key's list, ordered by their lower-case form.
   *
   * If the key's `allow_any_value` is `true`, the request returns a `400` with error
   * code `tag_key_not_list`, even if the key still has a list from before it was
   * switched to allow any value.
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
   * @throws {BetaTagKeyNotListError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaProjectTagValue of client.beta.organization.apps.projectTagKeys.values.list(
   *   'project_tag_key_id',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    projectTagKeyID: string,
    params: ValueListParams | null | undefined = {},
    options?: RequestOptions,
  ): PagePromise<BetaProjectTagValuesPageCursor, BetaProjectTagValue> {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(
      path`/v1/organizations/apps/project_tag_keys/${projectTagKeyID}/values`,
      PageCursor<BetaProjectTagValue>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'ce-project-tags-2026-10-09'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startApiCallSpan(
          this._client,
          'anthropic.organization.apps.project_tag_keys.values.list',
          options,
          {
            route: '/v1/organizations/apps/project_tag_keys/{project_tag_key_id}/values',
            queryParams: ['include_archived', 'limit', 'page', 'prefix'],
            attributes: { 'anthropic.organization.app.project_tag_key.id': projectTagKeyID },
          },
        ),
      },
    );
  }
}

export type BetaProjectTagValuesPageCursor = PageCursor<BetaProjectTagValue>;

/**
 * One of a tag key's listed values.
 */
export interface BetaProjectTagValue {
  /**
   * RFC 3339 datetime at which the value was archived, or `null` while it is active.
   */
  archived_at: string | null;

  /**
   * RFC 3339 datetime at which the tag key first had this value, whether it was
   * added to the list or set on a project.
   */
  created_at: string;

  /**
   * ID of the tag key the value belongs to (prefixed `tkey_`).
   */
  project_tag_key_id: string;

  /**
   * Object type. Always `project_tag_value`.
   */
  type: 'project_tag_value';

  /**
   * The value's text. Unique within its tag key and matched exactly, including
   * letter case.
   */
  value: string;
}

export interface ValueCreateParams {
  /**
   * Body param: The value to add, 1 to 256 characters. A value that's already on the
   * list, compared exactly and case-sensitively, is returned unchanged. If it's
   * archived, it stays archived, so check `archived_at` in the response.
   */
  value: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-project-tags-2026-10-09` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface ValueListParams extends PageCursorParams {
  /**
   * Query param: Whether to include archived values. Defaults to `false`.
   */
  include_archived?: boolean;

  /**
   * Query param: Only return values that begin with this text, ignoring letter case.
   * Must be 1 to 256 characters.
   */
  prefix?: string | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-project-tags-2026-10-09` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace Values {
  export {
    type BetaProjectTagValue as BetaProjectTagValue,
    type BetaProjectTagValuesPageCursor as BetaProjectTagValuesPageCursor,
    type ValueCreateParams as ValueCreateParams,
    type ValueListParams as ValueListParams,
  };
}

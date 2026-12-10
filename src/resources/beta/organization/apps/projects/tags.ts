import { APIResource } from '../../../../../core/resource';
import * as BetaAPI from '../../../beta';
import { APIPromise } from '../../../../../core/api-promise';
import { buildHeaders } from '../../../../../internal/headers';
import { RequestOptions } from '../../../../../internal/request-options';
import { startApiCallSpan } from '../../../../../internal/tracing';
import { path } from '../../../../../internal/utils/path';

export class Tags extends APIResource {
  /**
   * Retrieve a project's tags.
   *
   * Not every project can have tags. See
   * [Which projects can have tags](/docs/en/manage-claude/project-tags#which-projects-can-have-tags).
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
   * const betaProjectTags =
   *   await client.beta.organization.apps.projects.tags.retrieve(
   *     'claude_project_id',
   *   );
   * ```
   */
  retrieve(
    claudeProjectID: string,
    params: TagRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaProjectTags> {
    const { betas } = params ?? {};
    return this._client.get(path`/v1/organizations/apps/projects/${claudeProjectID}/tags`, {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-project-tags-2026-10-09'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.organization.apps.projects.tags.retrieve', options, {
        route: '/v1/organizations/apps/projects/{claude_project_id}/tags',
        attributes: { 'anthropic.organization.app.project.id': claudeProjectID },
      }),
    });
  }

  /**
   * Set or remove a project's tags, merging the changes into the tags it has. Values
   * for keys you don't name are kept.
   *
   * Not every project can have tags. See
   * [Which projects can have tags](/docs/en/manage-claude/project-tags#which-projects-can-have-tags).
   *
   * A tag set with an upgraded project's classic ID stays on the classic project and
   * doesn't reach the upgraded project.
   *
   * On the project that the request names, all of the changes apply, or none do. A
   * project can have values for at most 16 tag keys, archived keys included. The
   * limit applies to the result, so one request can remove a tag and add another.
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
   * @throws {BetaTagValueArchivedError}
   * @throws {BetaTagValueNotOnListError}
   * @throws {BetaTooManyUnlistedTagValuesError}
   * @throws {BetaUnknownTagKeyError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaProjectTags =
   *   await client.beta.organization.apps.projects.tags.update(
   *     'claude_project_id',
   *     { tags: { foo: 'x' } },
   *   );
   * ```
   */
  update(
    claudeProjectID: string,
    params: TagUpdateParams,
    options?: RequestOptions,
  ): APIPromise<BetaProjectTags> {
    const { betas, ...body } = params;
    return this._client.post(path`/v1/organizations/apps/projects/${claudeProjectID}/tags`, {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'ce-project-tags-2026-10-09'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.organization.apps.projects.tags.update', options, {
        route: '/v1/organizations/apps/projects/{claude_project_id}/tags',
        attributes: { 'anthropic.organization.app.project.id': claudeProjectID },
      }),
    });
  }
}

/**
 * A project's tags.
 */
export interface BetaProjectTags {
  /**
   * The project's ID. Treat it as an opaque string.
   */
  claude_project_id: string;

  /**
   * The project's tags. Each name is a tag key's `key`, and each value is the
   * project's value for that key. Archived keys are included. A key with no value is
   * absent, and the object is empty when the project has no tags.
   */
  tags: { [key: string]: string };

  /**
   * Object type. Always `project_tags`.
   */
  type: 'project_tags';
}

export interface TagRetrieveParams {
  /**
   * This endpoint is in beta: requests must send `ce-project-tags-2026-10-09` in
   * this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface TagUpdateParams {
  /**
   * Body param: Changes to merge into the project's tags, at most 64 tag keys. Each
   * name must match a tag key's `key` exactly, including letter case. A string of 1
   * to 256 characters sets or replaces the tag key's value, and `null` removes it.
   * Tag keys that you don't name keep their values, and `{}` changes nothing.
   */
  tags: { [key: string]: string | null };

  /**
   * Header param: This endpoint is in beta: requests must send
   * `ce-project-tags-2026-10-09` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export declare namespace Tags {
  export {
    type BetaProjectTags as BetaProjectTags,
    type TagRetrieveParams as TagRetrieveParams,
    type TagUpdateParams as TagUpdateParams,
  };
}

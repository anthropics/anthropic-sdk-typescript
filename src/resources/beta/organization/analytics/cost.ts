import { APIResource } from '../../../../core/resource';
import * as BetaAPI from '../../beta';
import * as AnalyticsAPI from './analytics';
import { PagePromise, ReportPageCursor, type ReportPageCursorParams } from '../../../../core/pagination';
import { buildHeaders } from '../../../../internal/headers';
import { RequestOptions } from '../../../../internal/request-options';
import { startAPICallSpan } from '../../../../internal/tracing';

export class Cost extends APIResource {
  /**
   * Get cost in USD across a date range, broken out by dimension.
   *
   * Returns one row per combination of the requested `group_by[]` dimensions (and
   * time bucket, when `time_bucket_width` is set) that has cost in the range, ranked
   * by spend or ordered by time bucket; every combination is returned across pages.
   * With no `group_by[]` and no `time_bucket_width`, a single row aggregates the
   * whole range. Includes all cost, whether or not it is attributable to a seat
   * user. Requires an API key with the `read:analytics` scope, or an Admin API key.
   * This endpoint is in beta and is not available to organizations with HIPAA
   * readiness enabled: their API requests return a 400 error. A parent
   * organization's report across its child organizations leaves out the child
   * organizations that have HIPAA readiness enabled. If the parent has child
   * organizations and all of them have HIPAA readiness enabled, the request returns
   * a 400 error.
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaAnalyticsCostItem of client.beta.organization.analytics.cost.list(
   *   { starting_at: '2026-09-01T00:00:00Z' },
   * )) {
   *   // ...
   * }
   * ```
   */
  list(
    params: CostListParams,
    options?: RequestOptions,
  ): PagePromise<BetaAnalyticsCostItemsReportPageCursor, BetaAnalyticsCostItem> {
    const { betas, ...query } = params;
    return this._client.getAPIList(
      '/v1/organizations/analytics/cost',
      ReportPageCursor<BetaAnalyticsCostItem>,
      {
        query,
        ...options,
        headers: buildHeaders([
          { 'anthropic-beta': [...(betas ?? []), 'analytics-usage-cost-2026-08-24'].toString() },
          options?.headers,
        ]),
        __qualifiers: { beta: 'true' },
        __span: startAPICallSpan(this._client, 'anthropic.organization.analytics.cost.list', options, {
          route: '/v1/organizations/analytics/cost',
          queryParams: [
            'actor_ids',
            'actor_types',
            'agent_ids',
            'api_key_ids',
            'claude_project_ids',
            'claude_tag_categories',
            'claude_tag_user_ids',
            'context_windows',
            'deployment_ids',
            'ending_at',
            'environment_ids',
            'exclude_deleted_users',
            'group_by',
            'inference_geos',
            'limit',
            'models',
            'order',
            'order_by',
            'organization_ids',
            'page',
            'products',
            'rbac_group_ids',
            'service_tiers',
            'session_ids',
            'slack_channel_ids',
            'speeds',
            'starting_at',
            'tags',
            'time_bucket_width',
            'user_profile_ids',
            'workspace_ids',
          ],
        }),
      },
    );
  }
}

export type BetaAnalyticsCostItemsReportPageCursor = ReportPageCursor<BetaAnalyticsCostItem>;

/**
 * The dimension values one cost row is broken out by, including `cost_type` and
 * `token_type`.
 */
export interface BetaAnalyticsCostGroup {
  /**
   * The identity the usage is attributed to: the user if one is attributed, else the
   * service account, else the federated (cloud-platform) identity, else the API key.
   * Populated only when `actor` is in `group_by[]`; null for usage with no
   * attributable identity, and for users' and federated identities' usage when the
   * reader is a member who can see only some workspaces. Distinct identities the
   * server cannot render also read null, each as its own row.
   */
  actor: AnalyticsAPI.BetaAnalyticsActor | null;

  /**
   * Kind of identity the usage is attributed to; matches `actor.type` when `actor`
   * is set. Populated only when `actor_type` is in `group_by[]`.
   */
  actor_type: AnalyticsAPI.BetaAnalyticsActorType | null;

  /**
   * Claude Managed Agents agent whose session incurred the usage. Populated only
   * when `agent_id` is in `group_by[]`; null for usage outside a managed session.
   */
  agent_id: string | null;

  /**
   * API key that authenticated the requests, as a tagged API key ID, whichever
   * identity `actor` resolves to. Populated only when `api_key_id` is in
   * `group_by[]`; null for usage not authenticated by an API key.
   */
  api_key_id: string | null;

  /**
   * claude.ai Project the usage ran in, as its Project ID (for example
   * `claude_proj_...` or `chan_...`), never the Project name. Claude Enterprise
   * organizations only: where the organization can't use this dimension, a request
   * that groups or filters by it gets a 400. Null unless `claude_project_id` is in
   * `group_by[]`; also null for usage outside a Project, for products that do not
   * record a Project, for most usage from before Project IDs were captured, and for
   * some usage that had no Project assigned when it ran. Grouping by it cannot be
   * combined with `group_by[]=rbac_group_id` or the `rbac_group_ids[]` filter.
   * Grouped only by it, by Project tags, or by both (on `/cost`, `cost_type` and
   * `token_type` don't count as other dimensions), the date range may span at most 3
   * days with `time_bucket_width` "1h" and at most 6 hours with "1m"; a parent
   * organization's API key can group by it only with daily buckets or none, and
   * can't group by a Project tag. Grouping by it or a Project tag with any other
   * dimension needs daily buckets or none, an `ending_at`, and a date range of at
   * most 3 days; a parent organization's API key can't group that way.
   */
  claude_project_id: string | null;

  /**
   * Claude Tag (Claude in Slack) spend category: `engaged` (a person addressed
   * Claude in a channel or thread), `proactive` (Claude responded without being
   * addressed), `scheduled` (a scheduled routine ran), `monitoring` (Claude watching
   * a channel it was asked to monitor), or `dm` (direct messages with Claude).
   * Populated only when `claude_tag_category` is in `group_by[]`; null for usage
   * that is not Claude Tag. New categories may be added over time.
   */
  claude_tag_category: AnalyticsAPI.BetaAnalyticsClaudeTagCategory | null;

  /**
   * Slack user ID (for example `U0123ABCDEF`) of the member the Claude Tag (Claude
   * in Slack) usage is attributed to, not a claude.ai user ID. Populated only when
   * `claude_tag_user_id` is in `group_by[]`; null for usage that is not Claude Tag
   * and for Claude Tag usage that is not attributed to a single user (for example
   * `monitoring`, and `proactive` usage Claude initiated), so per-user rows can sum
   * to less than the Claude Tag total. Cannot be combined with
   * `group_by[]=rbac_group_id` or the `rbac_group_ids[]` filter.
   */
  claude_tag_user_id: string | null;

  /**
   * Context-window pricing tier of the usage or cost. Null unless `context_window`
   * is in `group_by[]`; it can also be null on grouped rows with no context-window
   * tier, such as code execution.
   */
  context_window: AnalyticsAPI.BetaAnalyticsContextWindow | null;

  /**
   * Cost component breakdown; null when returning the combined total.
   */
  cost_type: AnalyticsAPI.BetaAnalyticsGroupedCostType | null;

  /**
   * Deployment that started the Claude Managed Agents session. Populated only when
   * `deployment_id` is in `group_by[]`; null for usage outside a managed session and
   * for sessions no deployment started.
   */
  deployment_id: string | null;

  /**
   * Claude Managed Agents environment the session ran in. Populated only when
   * `environment_id` is in `group_by[]`; null for usage outside a managed session.
   */
  environment_id: string | null;

  /**
   * Inference region of the usage or cost. Null unless `inference_geo` is in
   * `group_by[]`; it can also be null on grouped rows where the region is not set
   * (the rows that `inference_geos[]=not_available` matches).
   */
  inference_geo: AnalyticsAPI.BetaAnalyticsUsageCostInferenceGeo | null;

  /**
   * Model that produced the usage or cost, as a model name in the form the
   * `models[]` filter accepts (for example, `claude-opus-5-5`). Null unless `model`
   * is in `group_by[]`; it can also be null on grouped rows whose usage or cost is
   * not attributed to a specific model, such as code execution or some flat fees.
   */
  model: string | null;

  /**
   * UUID of the child organization the usage belongs to, on a parent organization's
   * report across its children. Null unless `organization_id` is in `group_by[]`.
   */
  organization_id: string | null;

  /**
   * Product surface that produced the usage or cost. Null unless product is in
   * `group_by[]`; it can also be null on grouped rows whose usage cannot be
   * attributed to a known surface. Values include `chat`, `claude_code`, `cowork`,
   * `office_agent`, `claude_in_chrome`, `claude_design`, `claude_tag`,
   * `chat_cowork_unified`, `claude_meetings`, and `science`. `claude_tag` is Claude
   * Tag, the Claude product in Slack. `chat_cowork_unified` is Chat and Cowork
   * unified, Cowork's features inside claude.ai chat: chat and Cowork usage by a
   * member who has it turned on is reported under this value instead of `chat` or
   * `cowork`. It is accepted as a filter only where Chat and Cowork unified is
   * available. `claude_meetings` is work that Claude Meetings runs for the
   * organization rather than for a user account. Some of that work is reported under
   * `claude_code` instead, including work from before the organization's reports
   * began to show `claude_meetings`. Other Claude Meetings usage, such as Claude
   * using a member's connectors in a meeting, is reported as a member's own usage
   * and not under `claude_meetings`. `science` is Claude Science. Use of the Claude
   * Science plugin in chat and Cowork can be reported under `chat`, `cowork`, or
   * `chat_cowork_unified` instead. `cc_security_autopatch` is work that Claude
   * Security runs for the organization. Some unattributed usage is reported as
   * "other".
   */
  product: string | null;

  /**
   * RBAC group (team) the usage is attributed to, in the public tagged
   * `rbac_group_...` spelling — the same spelling the activity resources use for
   * this key, so the same team has one id across resources and it round-trips as an
   * `rbac_group_ids[]` filter value. Populated only when `rbac_group_id` is in
   * `group_by[]`. Any-membership semantics: a user in several groups contributes
   * their full usage to each of those groups' rows, so the named-group rows overlap
   * and their sum can exceed the org total. A null value is the single unassigned
   * row: users in no group on that (UTC) day. For the true org total, run the same
   * query without `group_by[]`.
   */
  rbac_group_id: string | null;

  /**
   * Service tier the usage was served at. Populated only when `service_tier` is in
   * `group_by[]`; null for usage with no service tier (for example, code execution).
   */
  service_tier: AnalyticsAPI.BetaAnalyticsServiceTier | null;

  /**
   * Claude Managed Agents session that incurred the usage. Populated only when
   * `session_id` is in `group_by[]`; null for usage outside a managed session.
   */
  session_id: string | null;

  /**
   * Slack channel the usage originated from. Populated only when `slack_channel_id`
   * is in `group_by[]`; null for usage outside Slack, for some Claude Tag usage that
   * has no channel recorded, and for usage recorded before channel attribution was
   * enabled.
   */
  slack_channel_id: string | null;

  /**
   * Inference speed mode of the usage or cost: `fast` or `standard`. Null unless
   * `speed` is in `group_by[]`.
   */
  speed: AnalyticsAPI.BetaAnalyticsSpeed | null;

  /**
   * The row's value for each tag in `group_by[]`, under its namespace, as in
   * `{"claude_project": {"cost_code": "CC4410"}}`. A value is null for usage with no
   * value for that key. Keys match ignoring case, so a row's key can differ in case
   * from the key you sent. Under `claude_apps`, a value that isn't one of the key's
   * values shows as `anthropic:unknown:<id>`, where `<id>` is the value's ID, or as
   * `anthropic:unknown` if it has no ID. You can filter on these labels. Null unless
   * a tag is in `group_by[]`.
   */
  tags: { [key: string]: { [key: string]: string | null } } | null;

  /**
   * Token type when `cost_type` is `tokens`; null otherwise.
   */
  token_type: AnalyticsAPI.BetaAnalyticsTokenType | null;

  /**
   * User profile the usage was attributed to, as a tagged `uprof_` ID. Populated
   * only when `user_profile_id` is in `group_by[]`; null for usage that named no
   * profile.
   */
  user_profile_id: string | null;

  /**
   * Workspace the usage occurred in, as a tagged workspace ID, including a Claude
   * Platform organization's default workspace. Populated only when `workspace_id` is
   * in `group_by[]`; null for usage in a Claude Enterprise organization's default
   * workspace, which is its only workspace.
   */
  workspace_id: string | null;
}

export type BetaAnalyticsCostGroupBy =
  | 'actor'
  | 'actor_type'
  | 'agent_id'
  | 'api_key_id'
  | 'claude_project_id'
  | 'claude_tag_category'
  | 'claude_tag_user_id'
  | 'context_window'
  | 'cost_type'
  | 'deployment_id'
  | 'environment_id'
  | 'inference_geo'
  | 'model'
  | 'organization_id'
  | 'product'
  | 'rbac_group_id'
  | 'service_tier'
  | 'session_id'
  | 'slack_channel_id'
  | 'speed'
  | 'token_type'
  | 'user_profile_id'
  | 'workspace_id';

export interface BetaAnalyticsCostItem {
  /**
   * Cost for this row.
   */
  cost: BetaAnalyticsCostMetrics;

  /**
   * End of the period this row covers (exclusive), as an RFC 3339 UTC timestamp: the
   * end of the row's time bucket when a time-bucket width is set; otherwise the
   * requested `ending_at` (or, when omitted, the earlier of now and `starting_at`
   * plus 31 days) rounded down to the hour, because without a time bucket the report
   * covers whole hours.
   */
  ending_at: string;

  /**
   * The dimension values this row's cost is broken out by.
   */
  group: BetaAnalyticsCostGroup;

  /**
   * Start of the period this row covers (inclusive), as an RFC 3339 UTC timestamp:
   * the start of the row's time bucket when a time-bucket width is set, otherwise
   * the requested `starting_at` rounded down to the hour.
   */
  starting_at: string;
}

/**
 * The cost of one row.
 */
export interface BetaAnalyticsCostMetrics {
  /**
   * Amount (post-discount, pre-credit) in fractional cents (minor units).
   */
  amount: string;

  /**
   * Currency code for the cost amount. Currently always `"USD"`.
   */
  currency: string;

  /**
   * List-price amount (pre-discount) in fractional cents.
   */
  list_amount: string;

  /**
   * Number of API requests in this row's scope. Null when `group_by` includes
   * `cost_type` or `token_type` (the count has no per-component attribution; read it
   * from the ungrouped response). For sandbox / code-execution events, this counts
   * execution spans rather than HTTP requests (these rows surface with
   * `product: null`).
   */
  requests: number | null;
}

export type BetaAnalyticsCostOrderBy = 'amount' | 'list_amount' | 'time';

export interface CostListParams extends ReportPageCursorParams {
  /**
   * Query param: Start of range, inclusive. RFC 3339 tz-aware. Must be no earlier
   * than 2026-01-01T00:00:00Z and, on the first page, on a UTC day no more than 456
   * days before the current UTC day.
   */
  starting_at: string;

  /**
   * Query param: Filter to usage attributed to specific identities, by tagged ID: a
   * `user_...`, `svac_...` (service account), or `apikey_...` ID. An `apikey_` entry
   * matches only usage attributed to the key itself, not usage on that key
   * attributed to a user or service account (use `api_key_ids[]` for every request a
   * key authenticated). Federated identities have no tagged ID; select them with
   * `actor_types[]`. Use `group_by[]=actor` to break out per-identity values.
   */
  actor_ids?: Array<string> | null;

  /**
   * Query param: Filter to usage attributed to specific kinds of identity. Use
   * `group_by[]=actor_type` to break out per-kind values.
   */
  actor_types?: Array<AnalyticsAPI.BetaAnalyticsActorType> | null;

  /**
   * Query param: Filter to usage incurred by sessions of specific Claude Managed
   * Agents agents. Use `group_by[]=agent_id` to break out per-agent values.
   */
  agent_ids?: Array<string> | null;

  /**
   * Query param: Filter to usage authenticated by specific API keys, by tagged API
   * key ID (`apikey_...`), whichever identity the usage is attributed to. Include an
   * empty entry (`api_key_ids[]=`) to also match usage that no API key
   * authenticated. Use `group_by[]=api_key_id` to break out per-key values; usage
   * without a key has a null `api_key_id`.
   */
  api_key_ids?: Array<string> | null;

  /**
   * Query param: Filter to usage in specific claude.ai Projects, by Project ID (for
   * example `claude_proj_...` or `chan_...`), matched exactly. Usage outside a
   * Project never matches. Use `group_by[]=claude_project_id` to break out
   * per-Project values.
   */
  claude_project_ids?: Array<string> | null;

  /**
   * Query param: Filter to Claude Tag (Claude in Slack) usage in specific spend
   * categories. Usage with no category never matches. Use
   * `group_by[]=claude_tag_category` to break out per-category values.
   */
  claude_tag_categories?: Array<AnalyticsAPI.BetaAnalyticsClaudeTagCategory> | null;

  /**
   * Query param: Filter to Claude Tag (Claude in Slack) usage attributed to specific
   * Slack users, by Slack user ID (for example `U0123ABCDEF`), not claude.ai user
   * ID. Usage that is not Claude Tag, and Claude Tag usage not attributed to a
   * single user, never matches. Use `group_by[]=claude_tag_user_id` to break out
   * per-user values.
   */
  claude_tag_user_ids?: Array<string> | null;

  /**
   * Query param: Filter to specific context-window pricing tiers. Use
   * `group_by[]=context_window` to break out per-tier values.
   */
  context_windows?: Array<AnalyticsAPI.BetaAnalyticsContextWindow> | null;

  /**
   * Query param: Filter to usage incurred by Claude Managed Agents sessions that
   * specific deployments started. Use `group_by[]=deployment_id` to break out
   * per-deployment values.
   */
  deployment_ids?: Array<string> | null;

  /**
   * Query param: End of range, exclusive. Required when `time_bucket_width` is set.
   * Without `time_bucket_width`, defaults to the earlier of now and `starting_at` +
   * 31 days. The range may span at most 31 days. With `claude_project_id` or a tag
   * in `group_by[]`, the limit can be lower and `ending_at` can be required: see the
   * `claude_project_id` row field and `group_by[]`. A `starting_at` or `ending_at`
   * in the last second of a minute, such as 23:59:59, counts as the start of the
   * next minute.
   */
  ending_at?: string | null;

  /**
   * Query param: Filter to usage incurred by Claude Managed Agents sessions that ran
   * in specific environments. Use `group_by[]=environment_id` to break out
   * per-environment values.
   */
  environment_ids?: Array<string> | null;

  /**
   * Query param: If true, omit rows whose `actor` is a `user_actor` with
   * `deleted: true`. Requires `group_by[]=actor`. Rows for other actor types, and
   * rows whose `actor` is null, are always kept. A page may contain fewer than
   * `limit` rows; use `has_more` and `next_page` to paginate as usual.
   */
  exclude_deleted_users?: boolean;

  /**
   * Query param: Dimensions to break cost out by (at most 5, not counting
   * `cost_type` and `token_type`): one row per combination of their values with cost
   * in the range (and per time bucket, when `time_bucket_width` is set), every
   * combination returned across pages rather than a capped top set. `cost_type` and
   * `token_type` do not count toward `limit`: `cost_type` returns one row per cost
   * component (tokens, web search, code execution, and `session_usage`, Claude
   * Managed Agents session time); `token_type` returns one row per token type, each
   * with `cost_type: "tokens"`; combining both returns the per-token-type rows plus
   * the web-search, code-execution and session-usage rows. When omitted, a single
   * row aggregates the whole range. Also takes up to 5 claude.ai Project tags, as
   * `tags.claude_project[<key>]`, such as `tags.claude_project[cost_code]`; these
   * don't count toward the 5 dimensions. `tags.claude_apps[<key>]` tags work the
   * same way, and the two kinds share the limit of 5. A `tags.claude_apps[<key>]`
   * tag shows the chat or session's value for usage with no `claude_project_id`, and
   * otherwise the Project's value. If the Project has no value for the key, it's
   * null. A value set on a chat or session while it's in that Project may or may not
   * count. With `time_bucket_width` "1h" or "1m", `group_by[]` takes only 1 tag.
   * Grouping by a tag has the date-range limits given on the `claude_project_id` row
   * field, and cannot be combined with `group_by[]=rbac_group_id` or the
   * `rbac_group_ids[]` filter. For those date-range limits, one
   * `tags.claude_apps[<key>]` key counts as grouping by Project. Beside
   * `claude_project_id`, it needs daily buckets or none. Beside a Project tag or
   * another `tags.claude_apps[<key>]` key, it counts as another dimension for those
   * limits, though not toward the 5 dimensions. For a parent organization's API key,
   * or where the organization can't use these tags, a request that groups by one
   * gets a 400.
   */
  group_by?: Array<BetaAnalyticsCostGroupBy | (string & {})> | null;

  /**
   * Query param: Filter to specific inference regions. `not_available` matches rows
   * where the region is unset. Use `group_by[]=inference_geo` to break out
   * per-region values.
   */
  inference_geos?: Array<AnalyticsAPI.BetaAnalyticsInferenceGeoFilter> | null;

  /**
   * Query param: Number of rows per page (1-1000, default 20).
   * `cost_type`/`token_type` fan-out rows (cost endpoint only) do not count toward
   * this limit, so `data` can exceed it.
   */
  limit?: number;

  /**
   * Query param: Models to include. Defaults to all models. Use `group_by[]=model`
   * to break out per-model values.
   */
  models?: Array<string> | null;

  /**
   * Query param: Sort direction of the `order_by` metric, or of the time buckets
   * when `order_by` is `time` and `time_bucket_width` is set. Defaults to `desc`.
   */
  order?: AnalyticsAPI.BetaAnalyticsUsageCostSortOrder;

  /**
   * Query param: Row order. A metric ranks rows by that metric in the `order`
   * direction. `time` orders rows by time bucket in the `order` direction (newest
   * first by default) and, within a bucket, by `amount`, highest first. `time` takes
   * effect only with `time_bucket_width`; without it, `time` is the same as
   * `amount`. Defaults to `amount`.
   */
  order_by?: BetaAnalyticsCostOrderBy;

  /**
   * Query param: Filter a parent organization's report to specific child
   * organizations, by organization UUID or `org_` ID; an ID that is not one of its
   * child organizations matches nothing. The report leaves out child organizations
   * with HIPAA readiness enabled, and naming one returns a 400 error. Requires an
   * API key created at the parent organization level. Use
   * `group_by[]=organization_id` to break out per-organization values.
   */
  organization_ids?: Array<string> | null;

  /**
   * Query param: Product surfaces to include. Defaults to all products.
   */
  products?: Array<AnalyticsAPI.BetaAnalyticsUsageCostProductFilter> | null;

  /**
   * Query param: Filter to usage attributed to specific RBAC groups. Accepts tagged
   * RBAC group IDs (`rbac_group_...`) or bare group UUIDs. A row matches when the
   * user belonged to any of the listed groups on the (UTC) day the usage occurred;
   * usage with no group attribution never matches.
   */
  rbac_group_ids?: Array<string> | null;

  /**
   * Query param: Filter to specific service tiers. Use `group_by[]=service_tier` to
   * break out per-tier values.
   */
  service_tiers?: Array<AnalyticsAPI.BetaAnalyticsServiceTier> | null;

  /**
   * Query param: Filter to usage incurred by specific Claude Managed Agents
   * sessions, by tagged session ID (`sesn_...`). Use `group_by[]=session_id` to
   * break out per-session values.
   */
  session_ids?: Array<string> | null;

  /**
   * Query param: Filter to usage originating from specific Slack channels. Use
   * `group_by[]=slack_channel_id` to break out per-channel values.
   */
  slack_channel_ids?: Array<string> | null;

  /**
   * Query param: Filter to fast or standard inference mode. Use `group_by[]=speed`
   * to break out per-mode values.
   */
  speeds?: Array<AnalyticsAPI.BetaAnalyticsSpeed> | null;

  /**
   * Query param: Filters by tag value. `tags[claude_project][cost_code][]=CC4410`
   * matches the tags of the claude.ai Project the usage ran in.
   * `tags[claude_apps][cost_code][]=CC4410` matches the value that
   * `tags.claude_apps[cost_code]` shows in `group_by[]`. Values for one key combine
   * with OR, and different keys combine with AND. An empty value matches usage with
   * no value for that key. A request may hold at most 20 values across all keys. A
   * filter's keys and values are part of the URL, so they can appear in request
   * logs. For a parent organization's API key, or where the organization can't use
   * these tags, a request with this filter gets a 400.
   */
  tags?: CostListParams.Tags;

  /**
   * Query param: Time-bucket granularity. When set, rows are returned per time
   * bucket (one per bucket and dimension combination with usage) and each row's
   * `starting_at` and `ending_at` are that bucket's bounds; the time bucket counts
   * toward `limit`. `ending_at` is required when `time_bucket_width` is set, and
   * with `time_bucket_width="1m"` the range may span at most 24 hours, or 6 hours
   * when `group_by[]` has `claude_project_id` or a tag. When omitted, each row
   * aggregates the requested range with `starting_at` and `ending_at` each rounded
   * down to the hour.
   */
  time_bucket_width?: AnalyticsAPI.BetaAnalyticsTimeBucketWidth | null;

  /**
   * Query param: Filter to usage attributed to specific user profiles, by tagged
   * user profile ID (`uprof_...`). Use `group_by[]=user_profile_id` to break out
   * per-profile values.
   */
  user_profile_ids?: Array<string> | null;

  /**
   * Query param: Filter to usage in specific workspaces, by tagged workspace ID
   * (`wrkspc_...`). Use `group_by[]=workspace_id` to break out per-workspace values.
   */
  workspace_ids?: Array<string> | null;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `analytics-usage-cost-2026-08-24` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export namespace CostListParams {
  /**
   * Filters by tag value. `tags[claude_project][cost_code][]=CC4410` matches the
   * tags of the claude.ai Project the usage ran in.
   * `tags[claude_apps][cost_code][]=CC4410` matches the value that
   * `tags.claude_apps[cost_code]` shows in `group_by[]`. Values for one key combine
   * with OR, and different keys combine with AND. An empty value matches usage with
   * no value for that key. A request may hold at most 20 values across all keys. A
   * filter's keys and values are part of the URL, so they can appear in request
   * logs. For a parent organization's API key, or where the organization can't use
   * these tags, a request with this filter gets a 400.
   */
  export interface Tags {
    claude_apps?: { [key: string]: Array<string> };

    claude_project?: { [key: string]: Array<string> };
  }
}

export declare namespace Cost {
  export {
    type BetaAnalyticsCostGroup as BetaAnalyticsCostGroup,
    type BetaAnalyticsCostGroupBy as BetaAnalyticsCostGroupBy,
    type BetaAnalyticsCostItem as BetaAnalyticsCostItem,
    type BetaAnalyticsCostMetrics as BetaAnalyticsCostMetrics,
    type BetaAnalyticsCostOrderBy as BetaAnalyticsCostOrderBy,
    type BetaAnalyticsCostItemsReportPageCursor as BetaAnalyticsCostItemsReportPageCursor,
    type CostListParams as CostListParams,
  };
}

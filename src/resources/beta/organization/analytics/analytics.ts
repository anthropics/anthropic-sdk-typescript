import { APIResource } from '../../../../core/resource';
import * as MessagesAPI from '../../messages/messages';
import * as ArtifactsAPI from './artifacts';
import { ArtifactListParams, Artifacts } from './artifacts';
import * as ConnectorsAPI from './connectors';
import { ConnectorListParams, Connectors } from './connectors';
import * as CostAPI from './cost';
import {
  BetaAnalyticsCostGroup,
  BetaAnalyticsCostGroupBy,
  BetaAnalyticsCostItem,
  BetaAnalyticsCostItemsReportPageCursor,
  BetaAnalyticsCostMetrics,
  BetaAnalyticsCostOrderBy,
  Cost,
  CostListParams,
} from './cost';
import * as CostReportAPI from './cost-report';
import { CostReport, CostReportListParams } from './cost-report';
import * as PluginsAPI from './plugins';
import { PluginListParams, Plugins } from './plugins';
import * as ProjectsAPI from './projects';
import { ProjectListParams, Projects } from './projects';
import * as SkillsAPI from './skills';
import { SkillListParams, Skills } from './skills';
import * as SummariesAPI from './summaries';
import { Summaries, SummaryListParams } from './summaries';
import * as UsageAPI from './usage';
import {
  BetaAnalyticsUsageGroup,
  BetaAnalyticsUsageGroupBy,
  BetaAnalyticsUsageItem,
  BetaAnalyticsUsageItemsReportPageCursor,
  BetaAnalyticsUsageMetrics,
  BetaAnalyticsUsageOrderBy,
  Usage,
  UsageListParams,
} from './usage';
import * as UsageReportAPI from './usage-report';
import { UsageReport, UsageReportListParams } from './usage-report';
import * as UserCostReportAPI from './user-cost-report';
import { UserCostReport, UserCostReportListParams } from './user-cost-report';
import * as UserUsageReportAPI from './user-usage-report';
import { UserUsageReport, UserUsageReportListParams } from './user-usage-report';
import * as UsersAPI from './users';
import { UserListParams, Users } from './users';
import * as AppsAPI from './apps/apps';
import { Apps } from './apps/apps';
import { PageCursor, ReportPageCursor } from '../../../../core/pagination';

export class Analytics extends APIResource {
  summaries: SummariesAPI.Summaries = new SummariesAPI.Summaries(this._client);
  users: UsersAPI.Users = new UsersAPI.Users(this._client);
  apps: AppsAPI.Apps = new AppsAPI.Apps(this._client);
  projects: ProjectsAPI.Projects = new ProjectsAPI.Projects(this._client);
  connectors: ConnectorsAPI.Connectors = new ConnectorsAPI.Connectors(this._client);
  plugins: PluginsAPI.Plugins = new PluginsAPI.Plugins(this._client);
  skills: SkillsAPI.Skills = new SkillsAPI.Skills(this._client);
  artifacts: ArtifactsAPI.Artifacts = new ArtifactsAPI.Artifacts(this._client);
  usage: UsageAPI.Usage = new UsageAPI.Usage(this._client);
  cost: CostAPI.Cost = new CostAPI.Cost(this._client);
  usageReport: UsageReportAPI.UsageReport = new UsageReportAPI.UsageReport(this._client);
  userUsageReport: UserUsageReportAPI.UserUsageReport = new UserUsageReportAPI.UserUsageReport(this._client);
  costReport: CostReportAPI.CostReport = new CostReportAPI.CostReport(this._client);
  userCostReport: UserCostReportAPI.UserCostReport = new UserCostReportAPI.UserCostReport(this._client);
}

export type BetaAnalyticsSingleDayActivitySummariesPageCursor =
  PageCursor<BetaAnalyticsSingleDayActivitySummary>;

export type BetaAnalyticsUserActivitiesPageCursor = PageCursor<BetaAnalyticsUserActivity>;

export type BetaAnalyticsProjectActivitiesPageCursor = PageCursor<BetaAnalyticsProjectActivity>;

export type BetaAnalyticsSessionProjectActivitiesPageCursor = PageCursor<BetaAnalyticsSessionProjectActivity>;

export type BetaAnalyticsConnectorActivitiesPageCursor = PageCursor<BetaAnalyticsConnectorActivity>;

export type BetaAnalyticsPluginActivitiesPageCursor = PageCursor<BetaAnalyticsPluginActivity>;

export type BetaAnalyticsSkillActivitiesPageCursor = PageCursor<BetaAnalyticsSkillActivity>;

export type BetaAnalyticsArtifactActivitiesPageCursor = PageCursor<BetaAnalyticsArtifactActivity>;

export type BetaAnalyticsUsageReportTimeBucketsReportPageCursor =
  ReportPageCursor<BetaAnalyticsUsageReportTimeBucket>;

export type BetaAnalyticsUsageUsersItemsReportPageCursor = ReportPageCursor<BetaAnalyticsUsageUsersItem>;

export type BetaAnalyticsCostReportTimeBucketsReportPageCursor =
  ReportPageCursor<BetaAnalyticsCostReportTimeBucket>;

export type BetaAnalyticsCostUsersItemsReportPageCursor = ReportPageCursor<BetaAnalyticsCostUsersItem>;

export type BetaAnalyticsActor =
  | BetaAnalyticsReportUserActor
  | BetaAnalyticsServiceAccountActor
  | BetaAnalyticsFederatedActor
  | BetaAnalyticsAPIActor;

/**
 * Kind of identity a row's usage is attributed to.
 */
export type BetaAnalyticsActorType = 'api_actor' | 'federated_actor' | 'service_account_actor' | 'user_actor';

export interface BetaAnalyticsAPIActor {
  /**
   * Tagged API key ID.
   */
  api_key_id: string;

  type: 'api_actor';
}

/**
 * Artifact-creation activity for one (`artifact_type`, `is_shared`) bucket on a
 * given day.
 *
 * Artifacts form a small finite cube — the canonical MIME type (8 values incl.
 * `other`) crossed with shared-vs-private — so the response is the full set of
 * non-empty buckets, not a ranked/paginated list. Claude Code and Cowork artifacts
 * report under `text/html` and are counted from 2026-08-17 onward; earlier days
 * contain claude.ai chat artifacts only. With `group_by[]=product` / `user_id` /
 * `rbac_group_id` each row is further split by the flat group keys and counts are
 * scoped to that cut.
 */
export interface BetaAnalyticsArtifactActivity {
  /**
   * Canonical artifact MIME type (e.g. `text/markdown`, `application/vnd.ant.react`,
   * `image/svg+xml`), or `other`. Claude Code and Cowork artifacts report as
   * `text/html`.
   */
  artifact_type: string;

  /**
   * Number of artifacts created in this bucket on the requested day
   */
  artifacts_created_count: number;

  /**
   * Number of distinct users who created artifacts in this bucket on the requested
   * day
   */
  distinct_user_count: number;

  /**
   * Whether the artifacts in this bucket have ever been shared (a Claude Code /
   * Cowork artifact is shared once anyone beyond its creator may open it: named
   * members, the whole organization, or anyone with the link).
   */
  is_shared: boolean;

  /**
   * Number of those artifacts that have been published (for Claude Code / Cowork
   * artifacts: open to anyone with the link); never exceeds
   * `artifacts_created_count`
   */
  published_artifacts_created_count: number;

  /**
   * Product that produced this row's activity: one of `chat`, `claude_code`,
   * `cowork`, `office_agent`, or `chat_cowork_unified` (Chat and Cowork unified).
   * These are the canonical Cost & Usage product names; an `office_agent` row's
   * per-surface breakdown is in its `office_metrics`. On `/plugins` only `cowork`,
   * `claude_code` and `chat_cowork_unified` occur (the only surfaces with plugin
   * attribution); on `/artifacts` only `chat`, `claude_code`, `cowork` and
   * `chat_cowork_unified` occur (the surfaces that create artifacts);
   * `/apps/chat/projects` does not support the product dimension (a `product` entry
   * in `group_by[]` or `filter[]` there is rejected). Present only when the request
   * grouped by `product`.
   */
  product?: string | null;

  /**
   * Tagged RBAC group identifier (`rbac_group_...`), matching the spend-limits API
   * spelling. Present only when the request grouped by `rbac_group_id`.
   */
  rbac_group_id?: string | null;

  /**
   * Resolved RBAC group display name, alongside `rbac_group_id` when name resolution
   * is available. Null if the group has been deleted or its name could not be
   * resolved; `rbac_group_id` remains the stable key.
   */
  rbac_group_name?: string | null;

  /**
   * Tagged user identifier (e.g. `user_...`). Present only when the request grouped
   * by `user_id`.
   */
  user_id?: string | null;
}

/**
 * A dimension to group artifact activity by.
 */
export type BetaAnalyticsArtifactGroupBy = 'product' | 'rbac_group_id' | 'user_id';

/**
 * Chat activity recorded while members had Chat and Cowork unified turned on.
 */
export interface BetaAnalyticsChatCoworkUnifiedChatMetrics {
  /**
   * Same measure as `chat_metrics.connectors_used_count`, for activity recorded
   * while members had Chat and Cowork unified turned on.
   */
  connectors_used_count: number;

  /**
   * Same measure as `chat_metrics.distinct_artifacts_created_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Exact in
   * date-range mode: a creation belongs to exactly one day, so the per-day counts
   * never overlap and their sum over the window is the exact count of distinct
   * creations in it.
   */
  distinct_artifacts_created_count: number;

  /**
   * Same measure as `chat_metrics.distinct_connectors_used_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_connectors_used_count: number | null;

  /**
   * Number of distinct chat conversations the user participated in while they had
   * Chat and Cowork unified turned on. A chat can be left out on a day when all its
   * messages count in `sessions.message_count`. Approximate (typical error <2%) in
   * date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_conversation_count: number | null;

  /**
   * Number of distinct files linked to the user while they had Chat and Cowork
   * unified turned on, such as files they upload and images Claude's tools return
   * while it works. Unlike `chat_metrics.distinct_files_uploaded_count`, it often
   * includes files Claude delivers to them in Chat. Long text pasted into Chat
   * usually counts as one file. Approximate (typical error <2%) in date-range mode.
   * Null on aggregated rows where a distinct count cannot be computed.
   */
  distinct_files_uploaded_count: number | null;

  /**
   * Same measure as `chat_metrics.distinct_projects_created_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Exact in
   * date-range mode: a creation belongs to exactly one day, so the per-day counts
   * never overlap and their sum over the window is the exact count of distinct
   * creations in it.
   */
  distinct_projects_created_count: number;

  /**
   * Same measure as `chat_metrics.distinct_projects_used_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_projects_used_count: number | null;

  /**
   * Always null: shared-artifact views are not currently measured.
   */
  distinct_shared_artifacts_viewed_count: number | null;

  /**
   * Same measure as `chat_metrics.distinct_skills_used_count`, for activity recorded
   * while members had Chat and Cowork unified turned on. Approximate (typical error
   * <2%) in date-range mode. Null on aggregated rows where a distinct count cannot
   * be computed.
   */
  distinct_skills_used_count: number | null;

  /**
   * Number of chat messages sent while members had Chat and Cowork unified turned
   * on. A chat can start counting as a Cowork session, for example when Claude runs
   * code or edits a file in it. Later messages in that chat can then count in
   * `sessions.message_count` instead of here. So don't compare this count directly
   * with `chat_metrics.message_count`.
   */
  message_count: number;

  /**
   * Same measure as `chat_metrics.shared_conversations_viewed_count`, for activity
   * recorded while members had Chat and Cowork unified turned on.
   */
  shared_conversations_viewed_count: number;

  /**
   * Number of chat messages that used extended thinking while members had Chat and
   * Cowork unified turned on. It leaves out messages that count in
   * `sessions.message_count`, and `sessions` has no thinking count.
   */
  thinking_message_count: number;
}

/**
 * Activity in Chat and Cowork unified for one user on one day: `chat` holds chat
 * activity and `sessions` holds Cowork session activity.
 */
export interface BetaAnalyticsChatCoworkUnifiedMetrics {
  /**
   * Chat activity recorded while members had Chat and Cowork unified turned on.
   */
  chat: BetaAnalyticsChatCoworkUnifiedChatMetrics;

  /**
   * Cowork session activity recorded while members had Chat and Cowork unified
   * turned on.
   */
  sessions: BetaAnalyticsChatCoworkUnifiedSessionsMetrics;
}

/**
 * Cowork session activity recorded while members had Chat and Cowork unified
 * turned on.
 */
export interface BetaAnalyticsChatCoworkUnifiedSessionsMetrics {
  /**
   * Same measure as `cowork_metrics.action_count`, for activity recorded while
   * members had Chat and Cowork unified turned on.
   */
  action_count: number;

  /**
   * Same measure as `cowork_metrics.artifacts_created_count`, for activity recorded
   * while members had Chat and Cowork unified turned on. Exact in date-range mode: a
   * creation belongs to exactly one day, so the per-day counts never overlap and
   * their sum over the window is the exact count of distinct creations in it.
   */
  artifacts_created_count: number;

  /**
   * Same measure as `cowork_metrics.connectors_used_count`, for activity recorded
   * while members had Chat and Cowork unified turned on.
   */
  connectors_used_count: number;

  /**
   * Same measure as `cowork_metrics.dispatch_turn_count`, for activity recorded
   * while members had Chat and Cowork unified turned on.
   */
  dispatch_turn_count: number;

  /**
   * Same measure as `cowork_metrics.distinct_connectors_used_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_connectors_used_count: number | null;

  /**
   * Same measure as `cowork_metrics.distinct_plugins_used_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_plugins_used_count: number | null;

  /**
   * Same measure as `cowork_metrics.distinct_session_count`, for activity recorded
   * while members had Chat and Cowork unified turned on. Approximate (typical error
   * <2%) in date-range mode. Null on aggregated rows where a distinct count cannot
   * be computed.
   */
  distinct_session_count: number | null;

  /**
   * Same measure as `cowork_metrics.distinct_skills_used_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_skills_used_count: number | null;

  /**
   * Same measure as `cowork_metrics.edit_tool_count`, for activity recorded while
   * members had Chat and Cowork unified turned on.
   */
  edit_tool_count: number | null;

  /**
   * Same measure as `cowork_metrics.file_edit_count`, for activity recorded while
   * members had Chat and Cowork unified turned on.
   */
  file_edit_count: number | null;

  /**
   * Same measure as `cowork_metrics.message_count`, for activity recorded while
   * members had Chat and Cowork unified turned on.
   */
  message_count: number;

  /**
   * Same measure as `cowork_metrics.multi_edit_tool_count`, for activity recorded
   * while members had Chat and Cowork unified turned on. Claude no longer has a
   * multi-edit tool, so expect 0 when not null; each edit is now a separate Edit
   * tool call, counted in `edit_tool_count` and `file_edit_count`.
   */
  multi_edit_tool_count: number | null;

  /**
   * Same measure as `cowork_metrics.notebook_edit_tool_count`, for activity recorded
   * while members had Chat and Cowork unified turned on.
   */
  notebook_edit_tool_count: number | null;

  /**
   * Same measure as `cowork_metrics.plugins_used_count`, for activity recorded while
   * members had Chat and Cowork unified turned on.
   */
  plugins_used_count: number | null;

  /**
   * Same measure as `cowork_metrics.sessions_with_file_edits_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  sessions_with_file_edits_count: number | null;

  /**
   * Same measure as `cowork_metrics.skills_used_count`, for activity recorded while
   * members had Chat and Cowork unified turned on.
   */
  skills_used_count: number;

  /**
   * Same measure as `cowork_metrics.write_tool_count`, for activity recorded while
   * members had Chat and Cowork unified turned on.
   */
  write_tool_count: number | null;
}

/**
 * Claude.ai activity metrics for a single user on a given day.
 */
export interface BetaAnalyticsChatMetrics {
  /**
   * Number of MCP connector invocations.
   */
  connectors_used_count: number;

  /**
   * Number of distinct artifacts created. Exact in date-range mode: a creation
   * belongs to exactly one day, so the per-day counts never overlap and their sum
   * over the window is the exact count of distinct creations in it.
   */
  distinct_artifacts_created_count: number;

  /**
   * Distinct claude.ai connectors this user used. Excludes calls whose connector
   * could not be identified and all calls from organizations with zero data
   * retention. Approximate (typical error <2%) in date-range mode. Null on
   * aggregated rows where a distinct count cannot be computed.
   */
  distinct_connectors_used_count: number | null;

  /**
   * Number of distinct conversations the user participated in. Approximate (typical
   * error <2%) in date-range mode. Null on aggregated rows where a distinct count
   * cannot be computed.
   */
  distinct_conversation_count: number | null;

  /**
   * Number of distinct files linked to the user. This includes files they upload and
   * images Claude's tools return while it works, but usually not files Claude
   * delivers to them in Chat. An image or PDF uploaded to a chat while code
   * execution and file creation is on often counts as two files. Long text pasted
   * into Chat usually counts as one file. Approximate (typical error <2%) in
   * date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_files_uploaded_count: number | null;

  /**
   * Number of distinct projects created. Exact in date-range mode: a creation
   * belongs to exactly one day, so the per-day counts never overlap and their sum
   * over the window is the exact count of distinct creations in it.
   */
  distinct_projects_created_count: number;

  /**
   * Number of distinct projects used. Approximate (typical error <2%) in date-range
   * mode. Null on aggregated rows where a distinct count cannot be computed.
   */
  distinct_projects_used_count: number | null;

  /**
   * Number of distinct shared artifacts the user viewed. Approximate (typical error
   * <2%) in date-range mode. Null on aggregated rows where a distinct count cannot
   * be computed.
   */
  distinct_shared_artifacts_viewed_count: number | null;

  /**
   * Number of distinct skills used. Approximate (typical error <2%) in date-range
   * mode. Null on aggregated rows where a distinct count cannot be computed.
   */
  distinct_skills_used_count: number | null;

  /**
   * Number of messages sent
   */
  message_count: number;

  /**
   * Number of times the user opened a shared conversation in a project
   */
  shared_conversations_viewed_count: number;

  /**
   * Number of messages that used extended thinking
   */
  thinking_message_count: number;
}

/**
 * Claude Code activity metrics for a single user on a given day.
 */
export interface BetaAnalyticsClaudeCodeMetrics {
  /**
   * Core Claude Code activity metrics for a single user on a given day.
   */
  core_metrics: BetaAnalyticsCoreCodeMetrics;

  /**
   * Per-tool accepted/rejected counts for Claude Code file modification tools.
   */
  tool_actions: BetaAnalyticsToolActions;
}

export type BetaAnalyticsClaudeTagCategory = 'dm' | 'engaged' | 'monitoring' | 'proactive' | 'scheduled';

/**
 * Claude Tag activity metrics for a single linked user on a given day.
 */
export interface BetaAnalyticsClaudeTagMetrics {
  /**
   * 1 on a day the user was active in Claude Tag in Slack, otherwise 0. Summed over
   * the window in date-range mode, so it is the number of active days; on grouped
   * rows, the total of each member's active days. Null when Claude Tag data cannot
   * be read for the request. Otherwise, 0 on a row filtered by project, and null on
   * any other row when no covered day was measured.
   */
  active_day_count: number | null;

  /**
   * Number of the user's Slack messages that made them active: @-mentions, direct
   * messages, group direct message asks, and thread posts Claude answered. Other
   * messages are not counted. Null when Claude Tag data cannot be read for the
   * request. Otherwise, 0 on a row filtered by project, and null on any other row
   * when no covered day was measured.
   */
  active_message_count: number | null;
}

/**
 * Per-connector activity data for a given day.
 */
export interface BetaAnalyticsConnectorActivity {
  /**
   * Claude.ai activity metrics for a single connector on a given day.
   */
  chat_metrics: BetaAnalyticsConnectorChatMetrics;

  /**
   * Claude Code activity metrics for a single connector on a given day.
   */
  claude_code_metrics: BetaAnalyticsConnectorClaudeCodeMetrics;

  /**
   * Human-readable display name for rows whose `connector_name` is an opaque
   * connector id rather than a readable name, resolved at request time from the
   * organization's connectors (including connectors that have since been removed).
   * `connector_name` remains the row's stable key for sorting and pagination, and
   * `filter[]=connector_name:{value}` also matches these rows by display name.
   * Display names are not unique, and the same connector's claude.ai usage can
   * appear under a separate row with a readable `connector_name`. Null when
   * `connector_name` is already a readable name, when the id cannot be resolved to
   * one of the organization's connectors, or when display-name resolution is not
   * enabled for this organization.
   */
  connector_display_name: string | null;

  /**
   * Name of the connector. Some rows carry an opaque connector id here instead of a
   * readable name; `connector_display_name` holds the resolved name for those rows.
   */
  connector_name: string;

  /**
   * Cowork activity metrics for a single connector on a given day.
   */
  cowork_metrics: BetaAnalyticsConnectorCoworkMetrics;

  /**
   * Number of distinct users who used the connector on the requested day, or, in
   * date-range mode, over the requested window — recomputed as an exact distinct
   * count over the window, never a sum of per-day values.
   */
  distinct_user_count: number;

  /**
   * Number of distinct users whose use of this connector on the requested day ran on
   * their own individual credential, connected through their own consent flow.
   * Companion bucket to `managed_auth_distinct_user_count`, which carries the
   * measurement, attribution, and null rules. Users whose requests used no stored
   * credential count in neither bucket.
   */
  individual_auth_distinct_user_count: number | null;

  /**
   * Number of distinct users whose use of this connector on the requested day ran on
   * Enterprise Managed Auth (an organization-managed credential provisioned through
   * the organization's identity provider), read from the token record each request
   * used. Null, never 0, when managed-auth reporting is not enabled for the
   * organization, the value cannot be attributed to the row, no credentialed
   * requests and no managed-token mint events (a managed credential being
   * provisioned for a user's use of the connector) were observed that day, or the
   * day predates 2026-07-01, the first day the backing data exists (forward-only
   * data, no backfill). When credentialed requests or mint events were observed and
   * attributed, both managed-auth fields populate, reporting 0 for a bucket with no
   * users; the two counts are independent, not a partition — a user whose requests
   * that day used both kinds of credential counts in both. Mint events carry user
   * but not surface attribution, so they count as observed auth activity on
   * `user_id` and `rbac_group_id` cuts — attributed to the user the credential was
   * provisioned for — but never on a cut that references `product` (group or
   * filter). Date-range rollup mode (`starting_date`/`ending_date`) computes both
   * fields exactly over the window — distinct users with at least one qualifying day
   * — when the whole window starts on or after 2026-07-01, with the null-versus-0
   * and mint-event rules applying with the window in place of the day; a range
   * starting earlier reports every managed-auth field as null, never a
   * partial-window value.
   */
  managed_auth_distinct_user_count: number | null;

  /**
   * Office Agent activity metrics for a single connector on a given day, broken out
   * by Office product.
   */
  office_metrics: BetaAnalyticsConnectorOfficeMetrics;

  /**
   * Number of connector tool calls on the requested day whose trusted read-only
   * annotation marked them read-only. Call count, not distinct users. Every call
   * recorded on a classified surface lands in exactly one of `read_call_count`,
   * `write_call_count`, or `unclassified_call_count`, so the three sum to the day's
   * classified calls. Classification is forward-only per surface: claude.ai from
   * 2026-06-01, Claude Code from 2026-05-30, Claude in Office from 2026-05-29,
   * Cowork from 2026-06-02 (Cowork clients predating annotation forwarding land in
   * `unclassified_call_count`). Null, never 0, when the value cannot be stated: the
   * read/write split is not enabled for this organization, or the day predates
   * 2026-05-29. For a date-range total, sum the per-day values, but treat a window
   * that extends before 2026-05-29 as null rather than summing only its covered days
   * — date-range rollup mode (`starting_date`/`ending_date`) applies both rules
   * server-side.
   */
  read_call_count: number | null;

  /**
   * Number of connector tool calls on the requested day with no trusted read-only
   * annotation — the annotation is optional in the MCP spec and is discarded when
   * connector access controls are active, so unclassified calls are common. This
   * field shows how much of the day's classified activity the read/write split
   * actually covers. Call count, not distinct users. One of the three
   * call-classification buckets; see `read_call_count` for the per-surface
   * data-start dates, null conditions, and date-range guidance.
   */
  unclassified_call_count: number | null;

  /**
   * Number of connector tool calls on the requested day whose trusted read-only
   * annotation marked them not read-only. Call count, not distinct users. One of the
   * three call-classification buckets; see `read_call_count` for the per-surface
   * data-start dates, null conditions, and date-range guidance.
   */
  write_call_count: number | null;

  /**
   * Connector use recorded while members had Chat and Cowork unified (Cowork's
   * features inside claude.ai chat) turned on, split into chat conversations and
   * Cowork sessions. A count is null in date-range mode where it cannot be computed.
   * Omitted from the response where Chat and Cowork unified is not available.
   */
  chat_cowork_unified_metrics?: BetaAnalyticsConnectorChatCoworkUnifiedMetrics | null;

  /**
   * Product that produced this row's activity: one of `chat`, `claude_code`,
   * `cowork`, `office_agent`, or `chat_cowork_unified` (Chat and Cowork unified).
   * These are the canonical Cost & Usage product names; an `office_agent` row's
   * per-surface breakdown is in its `office_metrics`. On `/plugins` only `cowork`,
   * `claude_code` and `chat_cowork_unified` occur (the only surfaces with plugin
   * attribution); on `/artifacts` only `chat`, `claude_code`, `cowork` and
   * `chat_cowork_unified` occur (the surfaces that create artifacts);
   * `/apps/chat/projects` does not support the product dimension (a `product` entry
   * in `group_by[]` or `filter[]` there is rejected). Present only when the request
   * grouped by `product`.
   */
  product?: string | null;

  /**
   * Tagged RBAC group identifier (`rbac_group_...`), matching the spend-limits API
   * spelling. Present only when the request grouped by `rbac_group_id`.
   */
  rbac_group_id?: string | null;

  /**
   * Resolved RBAC group display name, alongside `rbac_group_id` when name resolution
   * is available. Null if the group has been deleted or its name could not be
   * resolved; `rbac_group_id` remains the stable key.
   */
  rbac_group_name?: string | null;

  /**
   * Tagged user identifier (e.g. `user_...`). Present only when the request grouped
   * by `user_id`.
   */
  user_id?: string | null;
}

/**
 * A connector's use in chat conversations recorded while members had Chat and
 * Cowork unified turned on.
 */
export interface BetaAnalyticsConnectorChatCoworkUnifiedChatMetrics {
  /**
   * Same measure as `chat_metrics.distinct_conversation_connector_used_count`, for
   * activity recorded while members had Chat and Cowork unified turned on.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  distinct_conversation_connector_used_count: number | null;
}

/**
 * A connector's use in Chat and Cowork unified on one day: `chat` holds its use in
 * chat conversations and `sessions` its use in Cowork sessions.
 */
export interface BetaAnalyticsConnectorChatCoworkUnifiedMetrics {
  /**
   * A connector's use in chat conversations recorded while members had Chat and
   * Cowork unified turned on.
   */
  chat: BetaAnalyticsConnectorChatCoworkUnifiedChatMetrics;

  /**
   * A connector's use in Cowork sessions recorded while members had Chat and Cowork
   * unified turned on.
   */
  sessions: BetaAnalyticsConnectorChatCoworkUnifiedSessionsMetrics;
}

/**
 * A connector's use in Cowork sessions recorded while members had Chat and Cowork
 * unified turned on.
 */
export interface BetaAnalyticsConnectorChatCoworkUnifiedSessionsMetrics {
  /**
   * Same measure as `cowork_metrics.distinct_session_connector_used_count`, for
   * activity recorded while members had Chat and Cowork unified turned on.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  distinct_session_connector_used_count: number | null;
}

/**
 * Claude.ai activity metrics for a single connector on a given day.
 */
export interface BetaAnalyticsConnectorChatMetrics {
  /**
   * Number of distinct conversations in which the connector was used. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_conversation_connector_used_count: number | null;
}

/**
 * Claude Code activity metrics for a single connector on a given day.
 */
export interface BetaAnalyticsConnectorClaudeCodeMetrics {
  /**
   * Number of distinct Claude Code sessions in which the connector was used.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  distinct_session_connector_used_count: number | null;
}

/**
 * Cowork activity metrics for a single connector on a given day.
 */
export interface BetaAnalyticsConnectorCoworkMetrics {
  /**
   * Number of distinct Cowork sessions in which the connector was used. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_session_connector_used_count: number | null;
}

/**
 * A dimension to group connector activity by.
 */
export type BetaAnalyticsConnectorGroupBy = 'product' | 'rbac_group_id' | 'user_id';

/**
 * Office Agent activity metrics for a single connector on a given day, broken out
 * by Office product.
 */
export interface BetaAnalyticsConnectorOfficeMetrics {
  /**
   * Office Agent activity metrics for a single connector on a given day within one
   * Office product.
   */
  excel: BetaAnalyticsConnectorOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single connector on a given day within one
   * Office product.
   */
  outlook: BetaAnalyticsConnectorOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single connector on a given day within one
   * Office product.
   */
  powerpoint: BetaAnalyticsConnectorOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single connector on a given day within one
   * Office product.
   */
  word: BetaAnalyticsConnectorOfficeProductMetrics;
}

/**
 * Office Agent activity metrics for a single connector on a given day within one
 * Office product.
 */
export interface BetaAnalyticsConnectorOfficeProductMetrics {
  /**
   * Number of distinct Office Agent sessions in which the connector was used.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  distinct_session_connector_used_count: number | null;
}

export type BetaAnalyticsContextWindow = '0-200k' | '200k-1M';

/**
 * Core Claude Code activity metrics for a single user on a given day.
 */
export interface BetaAnalyticsCoreCodeMetrics {
  /**
   * Number of artifacts created in Claude Code sessions: an artifact counts once, on
   * the day a session first saves it. Counted from 2026-08-17; 0 on earlier days.
   * Exact in date-range mode: a creation belongs to exactly one day, so the per-day
   * counts never overlap and their sum over the window is the exact count of
   * distinct creations in it.
   */
  artifacts_created_count: number;

  /**
   * Number of commits made via Claude Code
   */
  commit_count: number;

  /**
   * Number of distinct Claude Code sessions. On aggregated rows and in date-range
   * mode: summed per-day distinct counts. A session essentially never spans a UTC
   * day, so the sum is in practice the true distinct count.
   */
  distinct_session_count: number | null;

  /**
   * Lines of code added and removed via Claude Code.
   */
  lines_of_code: BetaAnalyticsLinesOfCode;

  /**
   * Number of pull requests created via Claude Code
   */
  pull_request_count: number;
}

export interface BetaAnalyticsCostBucketedResult {
  /**
   * Amount (post-discount, pre-credit) in fractional cents.
   */
  amount: string;

  /**
   * Claude Tag (Claude in Slack) spend category: `engaged` (a person addressed
   * Claude in a channel or thread), `proactive` (Claude responded without being
   * addressed), `scheduled` (a scheduled routine ran), `monitoring` (Claude watching
   * a channel it was asked to monitor), or `dm` (direct messages with Claude).
   * Populated only when `claude_tag_category` is in `group_by[]`; null for usage
   * that is not Claude Tag. New categories may be added over time.
   */
  claude_tag_category: BetaAnalyticsClaudeTagCategory | null;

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
  context_window: BetaAnalyticsContextWindow | null;

  /**
   * Cost component when `group_by[]=cost_type`; null otherwise (amount is the
   * combined total).
   */
  cost_type: BetaAnalyticsCostType | null;

  /**
   * Currency code for the cost amount. Currently always `"USD"`.
   */
  currency: string;

  /**
   * Inference region of the usage or cost. Null unless `inference_geo` is in
   * `group_by[]`; it can also be null on grouped rows where the region is not set
   * (the rows that `inference_geos[]=not_available` matches).
   */
  inference_geo: 'global' | 'us' | null;

  /**
   * List-price amount (pre-discount) in fractional cents.
   */
  list_amount: string;

  /**
   * Model that produced the usage or cost, as a model name in the form the
   * `models[]` filter accepts (for example, `claude-opus-5-5`). Null unless `model`
   * is in `group_by[]`; it can also be null on grouped rows whose usage or cost is
   * not attributed to a specific model, such as code execution or some flat fees.
   */
  model: string | null;

  /**
   * Product surface that produced the usage or cost. Null unless product is in
   * `group_by[]`; it can also be null on grouped rows whose usage cannot be
   * attributed to a known surface. Values include `chat`, `claude_code`, `cowork`,
   * `office_agent`, `claude_in_chrome`, `claude_design`, `claude-tag`,
   * `chat_cowork_unified`, `claude_meetings`, and `science`. `claude-tag` is Claude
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
   * Number of API requests in this row's scope. Null when `group_by` includes
   * `cost_type` or `token_type` (the count has no per-component attribution; read it
   * from the ungrouped response). For sandbox / code-execution events, this counts
   * execution spans rather than HTTP requests (these rows surface with
   * `product: null`).
   */
  requests: number | null;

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
  speed: 'fast' | 'standard' | null;

  /**
   * Token type when `group_by[]=token_type` and `cost_type=tokens`; null otherwise.
   */
  token_type: BetaAnalyticsTokenType | null;
}

export interface BetaAnalyticsCostReportTimeBucket {
  /**
   * End of the time bucket (exclusive) in RFC 3339 format.
   */
  ending_at: string;

  /**
   * Rows for this time bucket. Empty when the bucket has no data; otherwise a single
   * combined row when `group_by[]` is omitted, or one row per group (subject to the
   * per-bucket group cap described on the `group_by[]` parameter).
   */
  results: Array<BetaAnalyticsCostBucketedResult>;

  /**
   * Start of the time bucket (inclusive) in RFC 3339 format.
   */
  starting_at: string;
}

export type BetaAnalyticsCostType = 'code_execution' | 'tokens' | 'web_search';

export interface BetaAnalyticsCostUsersItem {
  /**
   * The user this row's usage or cost is attributed to. Always a `user_actor`.
   */
  actor: BetaAnalyticsUserActor;

  /**
   * Amount (post-discount, pre-credit) in fractional cents (minor units).
   */
  amount: string;

  /**
   * Claude Tag (Claude in Slack) spend category: `engaged` (a person addressed
   * Claude in a channel or thread), `proactive` (Claude responded without being
   * addressed), `scheduled` (a scheduled routine ran), `monitoring` (Claude watching
   * a channel it was asked to monitor), or `dm` (direct messages with Claude).
   * Populated only when `claude_tag_category` is in `group_by[]`; null for usage
   * that is not Claude Tag. New categories may be added over time.
   */
  claude_tag_category: BetaAnalyticsClaudeTagCategory | null;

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
  context_window: BetaAnalyticsContextWindow | null;

  /**
   * Cost component breakdown; null when returning the combined total.
   */
  cost_type: BetaAnalyticsCostType | null;

  /**
   * Currency code for the cost amount. Currently always `"USD"`.
   */
  currency: string;

  /**
   * End of the row's UTC time bucket (exclusive), as an RFC 3339 timestamp; equal to
   * `starting_at` plus one `bucket_width`. Null unless `bucket_width` is set.
   */
  ending_at: string | null;

  /**
   * Inference region of the usage or cost. Null unless `inference_geo` is in
   * `group_by[]`; it can also be null on grouped rows where the region is not set
   * (the rows that `inference_geos[]=not_available` matches).
   */
  inference_geo: 'global' | 'us' | null;

  /**
   * List-price amount (pre-discount) in fractional cents.
   */
  list_amount: string;

  /**
   * Model that produced the usage or cost, as a model name in the form the
   * `models[]` filter accepts (for example, `claude-opus-5-5`). Null unless `model`
   * is in `group_by[]`; it can also be null on grouped rows whose usage or cost is
   * not attributed to a specific model, such as code execution or some flat fees.
   */
  model: string | null;

  /**
   * Product surface that produced the usage or cost. Null unless product is in
   * `group_by[]`; it can also be null on grouped rows whose usage cannot be
   * attributed to a known surface. Values include `chat`, `claude_code`, `cowork`,
   * `office_agent`, `claude_in_chrome`, `claude_design`, `claude-tag`,
   * `chat_cowork_unified`, `claude_meetings`, and `science`. `claude-tag` is Claude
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
   * Number of API requests in this row's scope. Null when `group_by` includes
   * `cost_type` or `token_type` (the count has no per-component attribution; read it
   * from the ungrouped response). For sandbox / code-execution events, this counts
   * execution spans rather than HTTP requests (these rows surface with
   * `product: null`).
   */
  requests: number | null;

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
  speed: 'fast' | 'standard' | null;

  /**
   * Start of the row's UTC time bucket (inclusive), as an RFC 3339 timestamp. Null
   * unless `bucket_width` is set; without `bucket_width`, each row aggregates the
   * requested range with `starting_at` and `ending_at` each rounded down to the
   * hour.
   */
  starting_at: string | null;

  /**
   * Token type when `cost_type` is `tokens`; null otherwise.
   */
  token_type: BetaAnalyticsTokenType | null;
}

/**
 * Cowork activity metrics for a single user on a given day.
 */
export interface BetaAnalyticsCoworkMetrics {
  /**
   * Number of tool actions completed in Cowork sessions
   */
  action_count: number;

  /**
   * Number of artifacts created in Cowork sessions: an artifact counts once, on the
   * day a session first saves it. Counted from 2026-08-17; 0 on earlier days. Exact
   * in date-range mode: a creation belongs to exactly one day, so the per-day counts
   * never overlap and their sum over the window is the exact count of distinct
   * creations in it.
   */
  artifacts_created_count: number;

  /**
   * Total number of connector invocations in Cowork sessions
   */
  connectors_used_count: number;

  /**
   * Number of Dispatch (background agent) turns completed
   */
  dispatch_turn_count: number;

  /**
   * Number of distinct connectors used in Cowork sessions. Approximate (typical
   * error <2%) in date-range mode. Null on aggregated rows where a distinct count
   * cannot be computed.
   */
  distinct_connectors_used_count: number | null;

  /**
   * Number of distinct plugins used in Cowork sessions. Null while Cowork plugin-use
   * metrics are not enabled for this organization. Approximate (typical error <2%)
   * in date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_plugins_used_count: number | null;

  /**
   * Number of distinct Cowork sessions. Approximate (typical error <2%) in
   * date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_session_count: number | null;

  /**
   * Number of distinct skills used in Cowork sessions. Approximate (typical error
   * <2%) in date-range mode. Null on aggregated rows where a distinct count cannot
   * be computed.
   */
  distinct_skills_used_count: number | null;

  /**
   * Number of successful Edit tool calls in Cowork sessions. Null while the
   * file-edit metrics are not enabled for this organization.
   */
  edit_tool_count: number | null;

  /**
   * Number of successful file-edit tool calls (Edit, MultiEdit, Write, NotebookEdit)
   * in Cowork sessions. Null, never 0, while the file-edit metrics are not enabled
   * for this organization.
   */
  file_edit_count: number | null;

  /**
   * Number of messages sent in Cowork sessions
   */
  message_count: number;

  /**
   * Number of successful MultiEdit tool calls in Cowork sessions. Null while the
   * file-edit metrics are not enabled for this organization.
   */
  multi_edit_tool_count: number | null;

  /**
   * Number of successful NotebookEdit tool calls in Cowork sessions. Null while the
   * file-edit metrics are not enabled for this organization.
   */
  notebook_edit_tool_count: number | null;

  /**
   * Total number of plugin invocations in Cowork sessions. Null while Cowork
   * plugin-use metrics are not enabled for this organization.
   */
  plugins_used_count: number | null;

  /**
   * Number of distinct Cowork sessions with at least one successful file-edit tool
   * call. Null while the file-edit metrics are not enabled for this organization.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  sessions_with_file_edits_count: number | null;

  /**
   * Total number of skill invocations in Cowork sessions
   */
  skills_used_count: number;

  /**
   * Number of successful Write tool calls in Cowork sessions. Null while the
   * file-edit metrics are not enabled for this organization.
   */
  write_tool_count: number | null;
}

/**
 * Claude Design activity metrics for a single user on a given day.
 */
export interface BetaAnalyticsDesignMetrics {
  /**
   * Number of distinct Claude Design projects created. Exact in date-range mode: a
   * creation belongs to exactly one day, so the per-day counts never overlap and
   * their sum over the window is the exact count of distinct creations in it.
   */
  distinct_projects_created_count: number;

  /**
   * Number of distinct Claude Design projects the user worked in. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_projects_used_count: number | null;

  /**
   * Number of distinct Claude Design sessions. Approximate (typical error <2%) in
   * date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_session_count: number | null;

  /**
   * Number of messages sent in Claude Design sessions
   */
  message_count: number;
}

export interface BetaAnalyticsFederatedActor {
  /**
   * The trusted provider that asserted the caller's identity.
   */
  provider: BetaAnalyticsFederatedActorProvider;

  /**
   * The provider's identifier for the caller: on `aws`, the IAM principal ARN (one
   * role is one actor across its sessions); on `gcp`, the caller's IAM principal
   * identifier as Google Cloud reports it, such as `serviceAccount:<email>`,
   * `user:<email>`, or a `principal://...` URI.
   */
  subject: string | null;

  type: 'federated_actor';
}

export interface BetaAnalyticsFederatedActorAWSProvider {
  /**
   * The AWS account the organization is bound to.
   */
  account_id: string;

  /**
   * The AWS-signed ARN of the IAM principal that made the requests.
   */
  signed_principal: string;

  type: 'aws';
}

export interface BetaAnalyticsFederatedActorAzureProvider {
  /**
   * The Azure subscription the organization is bound to.
   */
  subscription_id: string;

  type: 'azure';
}

export interface BetaAnalyticsFederatedActorGCPProvider {
  /**
   * The Google Cloud project the organization is bound to.
   */
  project_number: string;

  type: 'gcp';
}

export interface BetaAnalyticsFederatedActorOIDCProvider {
  /**
   * The federation issuer's URL.
   */
  issuer: string | null;

  type: 'oidc';
}

export type BetaAnalyticsFederatedActorProvider =
  | BetaAnalyticsFederatedActorAWSProvider
  | BetaAnalyticsFederatedActorAzureProvider
  | BetaAnalyticsFederatedActorGCPProvider
  | BetaAnalyticsFederatedActorOIDCProvider;

export type BetaAnalyticsGroupedCostType = 'code_execution' | 'session_usage' | 'tokens' | 'web_search';

export type BetaAnalyticsInferenceGeoFilter = 'global' | 'not_available' | 'us';

/**
 * Lines of code added and removed via Claude Code.
 */
export interface BetaAnalyticsLinesOfCode {
  /**
   * Lines of code added
   */
  added_count: number;

  /**
   * Lines of code removed
   */
  removed_count: number;
}

/**
 * Office Agent activity metrics for a single user on a given day, broken out by
 * Office product.
 */
export interface BetaAnalyticsOfficeMetrics {
  /**
   * Office Agent activity metrics for a single user on a given day within one Office
   * product.
   */
  excel: BetaAnalyticsOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single user on a given day within one Office
   * product.
   */
  outlook: BetaAnalyticsOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single user on a given day within one Office
   * product.
   */
  powerpoint: BetaAnalyticsOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single user on a given day within one Office
   * product.
   */
  word: BetaAnalyticsOfficeProductMetrics;
}

/**
 * Office Agent activity metrics for a single user on a given day within one Office
 * product.
 */
export interface BetaAnalyticsOfficeProductMetrics {
  /**
   * Number of MCP connector invocations
   */
  connectors_used_count: number;

  /**
   * Number of distinct MCP connectors used. Approximate (typical error <2%) in
   * date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_connectors_used_count: number | null;

  /**
   * Number of distinct Office Agent sessions. Approximate (typical error <2%) in
   * date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_session_count: number | null;

  /**
   * Number of distinct skills used. Approximate (typical error <2%) in date-range
   * mode. Null on aggregated rows where a distinct count cannot be computed.
   */
  distinct_skills_used_count: number | null;

  /**
   * Number of messages sent
   */
  message_count: number;

  /**
   * Number of skill invocations
   */
  skills_used_count: number;
}

/**
 * Sort direction: `asc` or `desc`. Defaults to `asc` for the endpoint's sort
 * column and to `desc` when `order_by` names a metric (a top-N ranking). Applies
 * to `order_by`, or to the endpoint's default sort field when `order_by` is
 * omitted.
 */
export type BetaAnalyticsOrder = 'asc' | 'desc';

/**
 * Per-plugin install + invocation activity for a given day.
 *
 * With `group_by[]=user_id` / `rbac_group_id` / `product` (`cowork`, `claude_code`
 * and `chat_cowork_unified` only on this endpoint) each row is one (plugin, user),
 * (plugin, group), or (plugin, product) cut: the flat `user_id` / `rbac_group_id`
 * / `product` keys carry the cut and the counts are scoped to it.
 */
export interface BetaAnalyticsPluginActivity {
  /**
   * Claude Code activity metrics for a single plugin on a given day.
   */
  claude_code_metrics: BetaAnalyticsPluginClaudeCodeMetrics;

  /**
   * Cowork activity metrics for a single plugin on a given day.
   */
  cowork_metrics: BetaAnalyticsPluginCoworkMetrics;

  /**
   * Number of distinct users with recorded install or invocation activity for the
   * plugin on the requested day (install-only users count), or, in date-range mode,
   * over the requested window — recomputed as an exact distinct count over the
   * window, never a sum of per-day values.
   */
  distinct_user_count: number;

  /**
   * Number of distinct users who installed the plugin on the requested day, or, in
   * date-range mode, over the requested window — recomputed as an exact distinct
   * count over the window, never a sum of per-day values.
   */
  install_count: number | null;

  /**
   * Number of plugin invocations on the requested day
   */
  invocation_count: number;

  /**
   * ID of the organization's own plugin, as the Plugins API returns it. Null for
   * other plugins, and if the ID isn't known. A future API version will return it as
   * `plugin_id` instead.
   */
  organization_plugin_id: string | null;

  /**
   * Same as `qualified_plugin_name`. A future API version will return the plugin's
   * ID here instead.
   */
  plugin_id: string | null;

  /**
   * Name of the plugin
   */
  plugin_name: string;

  /**
   * Plugin and marketplace name (e.g. `serena@claude-plugins-official`). Null if it
   * isn't known.
   */
  qualified_plugin_name: string | null;

  /**
   * Plugin use recorded while members had Chat and Cowork unified (Cowork's features
   * inside claude.ai chat) turned on. A count is null in date-range mode where it
   * cannot be computed. Omitted from the response where Chat and Cowork unified is
   * not available.
   */
  chat_cowork_unified_metrics?: BetaAnalyticsPluginChatCoworkUnifiedMetrics | null;

  /**
   * Product that produced this row's activity: one of `chat`, `claude_code`,
   * `cowork`, `office_agent`, or `chat_cowork_unified` (Chat and Cowork unified).
   * These are the canonical Cost & Usage product names; an `office_agent` row's
   * per-surface breakdown is in its `office_metrics`. On `/plugins` only `cowork`,
   * `claude_code` and `chat_cowork_unified` occur (the only surfaces with plugin
   * attribution); on `/artifacts` only `chat`, `claude_code`, `cowork` and
   * `chat_cowork_unified` occur (the surfaces that create artifacts);
   * `/apps/chat/projects` does not support the product dimension (a `product` entry
   * in `group_by[]` or `filter[]` there is rejected). Present only when the request
   * grouped by `product`.
   */
  product?: string | null;

  /**
   * Tagged RBAC group identifier (`rbac_group_...`), matching the spend-limits API
   * spelling. Present only when the request grouped by `rbac_group_id`.
   */
  rbac_group_id?: string | null;

  /**
   * Resolved RBAC group display name, alongside `rbac_group_id` when name resolution
   * is available. Null if the group has been deleted or its name could not be
   * resolved; `rbac_group_id` remains the stable key.
   */
  rbac_group_name?: string | null;

  /**
   * Tagged user identifier (e.g. `user_...`). Present only when the request grouped
   * by `user_id`.
   */
  user_id?: string | null;
}

/**
 * A plugin's use in Cowork sessions recorded while members had Chat and Cowork
 * unified turned on.
 */
export interface BetaAnalyticsPluginChatCoworkUnifiedMetrics {
  /**
   * Same measure as `cowork_metrics.distinct_session_plugin_used_count`, for
   * activity recorded while members had Chat and Cowork unified turned on. Null on
   * aggregated rows where a distinct count cannot be computed.
   */
  distinct_session_plugin_used_count: number | null;
}

/**
 * Claude Code activity metrics for a single plugin on a given day.
 */
export interface BetaAnalyticsPluginClaudeCodeMetrics {
  /**
   * Number of distinct Claude Code sessions in which the plugin was invoked. Null on
   * aggregated rows where a distinct count cannot be computed.
   */
  distinct_session_plugin_used_count: number | null;
}

/**
 * Cowork activity metrics for a single plugin on a given day.
 */
export interface BetaAnalyticsPluginCoworkMetrics {
  /**
   * Number of distinct Cowork sessions in which the plugin was invoked. Null on
   * aggregated rows where a distinct count cannot be computed.
   */
  distinct_session_plugin_used_count: number | null;
}

/**
 * A dimension to group plugin activity by.
 */
export type BetaAnalyticsPluginGroupBy = 'product' | 'rbac_group_id' | 'user_id';

/**
 * Publicly documented product surfaces. `claude-tag` is Claude Tag, the Claude
 * product in Slack. `chat_cowork_unified` is Chat and Cowork unified, Cowork's
 * features inside claude.ai chat: chat and Cowork usage by a member who has it
 * turned on is reported under this value instead of `chat` or `cowork`. It is
 * accepted as a filter only where Chat and Cowork unified is available.
 * `claude_meetings` is work that Claude Meetings runs for the organization rather
 * than for a user account. Some of that work is reported under `claude_code`
 * instead, including work from before the organization's reports began to show
 * `claude_meetings`. Other Claude Meetings usage, such as Claude using a member's
 * connectors in a meeting, is reported as a member's own usage and not under
 * `claude_meetings`. `science` is Claude Science. Use of the Claude Science plugin
 * in chat and Cowork can be reported under `chat`, `cowork`, or
 * `chat_cowork_unified` instead.
 */
export type BetaAnalyticsProductFilter =
  | 'chat'
  | 'chat_cowork_unified'
  | 'claude-tag'
  | 'claude_code'
  | 'claude_design'
  | 'claude_in_chrome'
  | 'claude_meetings'
  | 'cowork'
  | 'office_agent'
  | 'science';

/**
 * Per-project activity data for a given day.
 */
export interface BetaAnalyticsProjectActivity {
  /**
   * Project creation timestamp in RFC 3339 format. Null if the project was deleted
   * before attribution was recorded.
   */
  created_at: string | null;

  /**
   * User who created the project. Null if the project was deleted before attribution
   * was recorded, or if the creator's account no longer exists.
   */
  created_by: BetaAnalyticsUser | null;

  /**
   * Number of distinct conversations in the project. Null on aggregated rows where a
   * distinct count cannot be computed.
   */
  distinct_conversation_count: number | null;

  /**
   * Number of distinct users who used the project on the requested day, or, in
   * date-range mode, over the requested window — recomputed as an exact distinct
   * count over the window, never a sum of per-day values.
   */
  distinct_user_count: number;

  /**
   * Number of messages sent in the project on the requested day
   */
  message_count: number;

  /**
   * Tagged project identifier (e.g. `claude_proj_...`)
   */
  project_id: string;

  /**
   * Name of the project
   */
  project_name: string;

  /**
   * Tagged RBAC group identifier (`rbac_group_...`), matching the spend-limits API
   * spelling. Present only when the request grouped by `rbac_group_id`.
   */
  rbac_group_id?: string | null;

  /**
   * Resolved RBAC group display name, alongside `rbac_group_id` when name resolution
   * is available. Null if the group has been deleted or its name could not be
   * resolved; `rbac_group_id` remains the stable key.
   */
  rbac_group_name?: string | null;

  /**
   * Tagged user identifier (e.g. `user_...`). Present only when the request grouped
   * by `user_id`.
   */
  user_id?: string | null;
}

/**
 * The user who created the project, identified by user ID and email address.
 */
export interface BetaAnalyticsProjectCreatorActor {
  /**
   * Email address of the user
   */
  email_address: string;

  /**
   * Actor type. Always `user_actor`.
   */
  type: 'user_actor';

  /**
   * Tagged user identifier (e.g. `user_...`)
   */
  user_id: string;
}

/**
 * A dimension to group chat project activity by.
 */
export type BetaAnalyticsProjectGroupBy = 'rbac_group_id' | 'user_id';

export interface BetaAnalyticsReportUserActor {
  /**
   * True when the account has been deleted, or when the user is no longer a member
   * of the organization or its associated organizations (for example, their
   * membership was removed or they were deprovisioned via your identity provider).
   * `email_address` and `name` follow the rules described on those fields. The
   * `user_id` is still populated for reconciliation.
   */
  deleted: boolean;

  /**
   * The user's current email address, including for most users who are no longer
   * members of the organization. Null when the account has been deleted and for
   * system-minted service accounts. Can also be withheld (null) for a user who is no
   * longer a member.
   */
  email_address: string | null;

  /**
   * The user's current full name. `"Deleted User"` when the account has been
   * deleted, or when the user is no longer a member and the organization hides
   * removed users' names. Otherwise null when the user has not set one, or when
   * `email_address` is withheld.
   */
  name: string | null;

  /**
   * Actor type. Always `"user_actor"`.
   */
  type: 'user_actor';

  /**
   * Tagged user ID.
   */
  user_id: string;
}

/**
 * Claude Science activity metrics for a single user on a given day.
 */
export interface BetaAnalyticsScienceMetrics {
  /**
   * Number of delegations (handoffs to a specialized agent) in Claude Science
   * sessions
   */
  delegation_count: number;

  /**
   * Number of distinct Claude Science sessions. Approximate (typical error <2%) in
   * date-range mode. Null on aggregated rows where a distinct count cannot be
   * computed.
   */
  distinct_session_count: number | null;

  /**
   * Number of messages sent in Claude Science sessions
   */
  message_count: number;

  /**
   * Number of remote compute jobs launched from Claude Science sessions
   */
  remote_compute_job_count: number;

  /**
   * Total number of skill invocations in Claude Science sessions
   */
  skills_used_count: number;
}

export interface BetaAnalyticsServerToolUse {
  /**
   * The number of web search requests made.
   */
  web_search_requests: number;
}

export interface BetaAnalyticsServiceAccountActor {
  /**
   * Tagged service account ID.
   */
  service_account_id: string;

  type: 'service_account_actor';
}

export type BetaAnalyticsServiceTier =
  | 'batch'
  | 'flex'
  | 'flex_discount'
  | 'priority'
  | 'priority_on_demand'
  | 'standard';

/**
 * Per-project activity data for a given day, for projects in the new projects
 * experience.
 */
export interface BetaAnalyticsSessionProjectActivity {
  /**
   * List-price (rate-card) value of the requests sessions made in this project, as a
   * decimal string in the minor unit of `currency`. Undiscounted, and it does not
   * tie to billed spend. Null under the same conditions as
   * `estimated_overage_spend`.
   */
  attributed_list_price: string | null;

  /**
   * Project creation timestamp in RFC 3339 format. Null if no creation was recorded.
   */
  created_at: string | null;

  /**
   * User who created the project. Null if no creation was recorded, or if the
   * creator's account no longer exists.
   */
  created_by: BetaAnalyticsProjectCreatorActor | null;

  /**
   * Currency for this row's monetary fields (`estimated_overage_spend` and
   * `attributed_list_price`), as an uppercase ISO-4217 code. Always "USD" when
   * either amount is populated; null whenever both amounts are null.
   */
  currency: string | null;

  /**
   * Number of sessions (the project chat or a thread) that made at least one request
   * to Claude. A failed or cancelled request counts only if its list price is above
   * zero. Null on aggregated rows where a distinct count cannot be computed.
   */
  distinct_session_count: number | null;

  /**
   * Number of distinct users with activity in the project on the requested day, or,
   * in date-range mode, over the requested window — recomputed as an exact distinct
   * count over the window, never a sum of per-day values. A user has activity if
   * they sent a message, or if a session or routine they started made a request to
   * Claude. A failed or cancelled request counts only if its list price is above
   * zero.
   */
  distinct_user_count: number;

  /**
   * Estimated overage spend attributed to this project, as a decimal string in the
   * minor unit of `currency` (cents for USD): an allocation of each member's daily
   * post-discount, pre-credit metered overage spend on each product these sessions
   * billed under, across that member's projects, in proportion to the list price of
   * the requests their sessions made in each. Usage outside a project is not
   * represented. An estimate, not a billing number. Null when spend reporting is not
   * enabled for this organization or spend data is temporarily unavailable.
   * Date-range rollup mode returns the window's sum.
   */
  estimated_overage_spend: string | null;

  /**
   * Number of messages users sent in the project on the requested day
   */
  message_count: number;

  /**
   * Tagged project identifier (e.g. `chan_...`)
   */
  project_id: string;

  /**
   * Name a member gave the project. Null when there is no name to show: the project
   * has no name, is private, is deleted, or cannot be resolved.
   */
  project_name: string | null;

  /**
   * State of the project now, not on the requested day. `active` or `archived`, or
   * null when the project is deleted or cannot be resolved. More values may be
   * added.
   */
  project_status: BetaAnalyticsSessionProjectStatus | null;

  /**
   * Product the project's usage bills under for its whole life, set when the project
   * is created: `claude_code` or `chat_cowork_unified` (Chat and Cowork unified).
   * Omitted when the product is not known. More values may be added. Not a
   * `group_by[]` or `filter[]` dimension here.
   */
  product?: string | null;

  /**
   * Tagged RBAC group identifier (`rbac_group_...`), matching the spend-limits API
   * spelling. Present only when the request grouped by `rbac_group_id`.
   */
  rbac_group_id?: string | null;

  /**
   * Resolved RBAC group display name, alongside `rbac_group_id` when name resolution
   * is available. Null if the group has been deleted or its name could not be
   * resolved; `rbac_group_id` remains the stable key.
   */
  rbac_group_name?: string | null;

  /**
   * Tagged user identifier (e.g. `user_...`). Present only when the request grouped
   * by `user_id`.
   */
  user_id?: string | null;
}

/**
 * A dimension to group project activity by.
 */
export type BetaAnalyticsSessionProjectGroupBy = 'rbac_group_id' | 'user_id';

export type BetaAnalyticsSessionProjectStatus = 'active' | 'archived';

/**
 * Per-day entry in the /summaries response.
 */
export interface BetaAnalyticsSingleDayActivitySummary {
  /**
   * Number of seats currently assigned to members. Null when the response is scoped
   * to an RBAC group — seat assignment is org-wide and has no per-group analogue.
   */
  assigned_seat_count: number | null;

  /**
   * Number of users with Cowork activity on the requested day
   */
  cowork_daily_active_user_count: number;

  /**
   * Number of users with Cowork activity in the 30-day rolling window
   */
  cowork_monthly_active_user_count: number;

  /**
   * Number of users with Cowork activity in the 7-day rolling window
   */
  cowork_weekly_active_user_count: number;

  /**
   * Number of users with token consumption on the requested day
   */
  daily_active_user_count: number;

  /**
   * Percentage of assigned seats with activity on the requested day
   * (`DAU / assigned_seat_count * 100`). Null when the response is scoped to an RBAC
   * group.
   */
  daily_adoption_rate: number | null;

  /**
   * End of the aggregation period (exclusive), UTC midnight in RFC 3339 format (e.g.
   * `2026-01-16T00:00:00Z`).
   */
  ending_at: string;

  /**
   * Number of users with token consumption in the 30-day rolling window
   */
  monthly_active_user_count: number;

  /**
   * Percentage of assigned seats with activity in the 30-day rolling window
   * (`MAU / assigned_seat_count * 100`). Null when the response is scoped to an RBAC
   * group.
   */
  monthly_adoption_rate: number | null;

  /**
   * Number of pending invitations to join the organization. Null when the response
   * is scoped to an RBAC group.
   */
  pending_invite_count: number | null;

  /**
   * Start of the aggregation period (inclusive), UTC midnight in RFC 3339 format
   * (e.g. `2026-01-15T00:00:00Z`).
   */
  starting_at: string;

  /**
   * Number of users with token consumption in the 7-day rolling window
   */
  weekly_active_user_count: number;

  /**
   * Percentage of assigned seats with activity in the 7-day rolling window
   * (`WAU / assigned_seat_count * 100`). Null when the response is scoped to an RBAC
   * group.
   */
  weekly_adoption_rate: number | null;

  /**
   * Number of users with activity in Chat and Cowork unified on the requested day.
   * Omitted from the response where Chat and Cowork unified is not available.
   */
  chat_cowork_unified_daily_active_user_count?: number | null;

  /**
   * Number of users with activity in Chat and Cowork unified in the 28-day rolling
   * window (30 days when the request filters by `rbac_group_id`). Omitted from the
   * response where Chat and Cowork unified is not available.
   */
  chat_cowork_unified_monthly_active_user_count?: number | null;

  /**
   * Number of users with activity in Chat and Cowork unified in the 7-day rolling
   * window. Omitted from the response where Chat and Cowork unified is not
   * available.
   */
  chat_cowork_unified_weekly_active_user_count?: number | null;

  /**
   * Number of users with claude.ai (chat) activity on the requested day. Omitted
   * from the response while the per-product breakdown is not enabled for this
   * organization.
   */
  chat_daily_active_user_count?: number | null;

  /**
   * Number of users with claude.ai (chat) activity in the 30-day rolling window.
   * Omitted from the response while the per-product breakdown is not enabled for
   * this organization.
   */
  chat_monthly_active_user_count?: number | null;

  /**
   * Number of users with claude.ai (chat) activity in the 7-day rolling window.
   * Omitted from the response while the per-product breakdown is not enabled for
   * this organization.
   */
  chat_weekly_active_user_count?: number | null;

  /**
   * Number of users with Claude Code activity on the requested day. Omitted from the
   * response while the per-product breakdown is not enabled for this organization.
   */
  claude_code_daily_active_user_count?: number | null;

  /**
   * Number of users with Claude Code activity in the 30-day rolling window. Omitted
   * from the response while the per-product breakdown is not enabled for this
   * organization.
   */
  claude_code_monthly_active_user_count?: number | null;

  /**
   * Number of users with Claude Code activity in the 7-day rolling window. Omitted
   * from the response while the per-product breakdown is not enabled for this
   * organization.
   */
  claude_code_weekly_active_user_count?: number | null;

  /**
   * Number of users with Claude Design activity on the requested day. Omitted from
   * the response while the per-product breakdown is not enabled for this
   * organization.
   */
  claude_design_daily_active_user_count?: number | null;

  /**
   * Number of users with Claude Design activity in the 30-day rolling window.
   * Omitted from the response while the per-product breakdown is not enabled for
   * this organization.
   */
  claude_design_monthly_active_user_count?: number | null;

  /**
   * Number of users with Claude Design activity in the 7-day rolling window. Omitted
   * from the response while the per-product breakdown is not enabled for this
   * organization.
   */
  claude_design_weekly_active_user_count?: number | null;

  /**
   * Number of Slack users active in Claude Tag on the requested day. Counts distinct
   * Slack users, including users who have not linked a Claude account, so it can
   * exceed `daily_active_user_count` and `assigned_seat_count`. Null on a day with
   * no measured value, when Claude Tag data cannot be read for the request, and when
   * the response is scoped to an RBAC group, because an unlinked user belongs to no
   * group. Omitted from the response on deployments that do not offer Claude Tag
   * reporting.
   */
  claude_tag_daily_active_user_count?: number | null;

  /**
   * Number of Slack users active in Claude Tag in the 28-day rolling window. Counts
   * distinct Slack users, including users who have not linked a Claude account, so
   * it can exceed `daily_active_user_count` and `assigned_seat_count`. Null on a day
   * with no measured value, when Claude Tag data cannot be read for the request, and
   * when the response is scoped to an RBAC group, because an unlinked user belongs
   * to no group. Omitted from the response on deployments that do not offer Claude
   * Tag reporting.
   */
  claude_tag_monthly_active_user_count?: number | null;

  /**
   * Number of Slack users active in Claude Tag in the 7-day rolling window. Counts
   * distinct Slack users, including users who have not linked a Claude account, so
   * it can exceed `daily_active_user_count` and `assigned_seat_count`. Null on a day
   * with no measured value, when Claude Tag data cannot be read for the request, and
   * when the response is scoped to an RBAC group, because an unlinked user belongs
   * to no group. Omitted from the response on deployments that do not offer Claude
   * Tag reporting.
   */
  claude_tag_weekly_active_user_count?: number | null;

  /**
   * Number of users with Claude in Office activity on the requested day. Omitted
   * from the response while the per-product breakdown is not enabled for this
   * organization.
   */
  office_agent_daily_active_user_count?: number | null;

  /**
   * Number of users with Claude in Office activity in the 30-day rolling window.
   * Omitted from the response while the per-product breakdown is not enabled for
   * this organization.
   */
  office_agent_monthly_active_user_count?: number | null;

  /**
   * Number of users with Claude in Office activity in the 7-day rolling window.
   * Omitted from the response while the per-product breakdown is not enabled for
   * this organization.
   */
  office_agent_weekly_active_user_count?: number | null;

  /**
   * Number of users with Claude Science activity on the requested day. Omitted from
   * the response while the per-product breakdown is not enabled for this
   * organization.
   */
  science_daily_active_user_count?: number | null;

  /**
   * Number of users with a Claude Science seat entitlement (per-seat RBAC) at the
   * time of the daily snapshot. The funnel top; independent of the org-level Claude
   * Science toggle. Null when the response is scoped to an RBAC group — entitlement
   * is org-wide and has no per-group analogue. Omitted from the response while the
   * per-product breakdown is not enabled for this organization.
   */
  science_entitled_user_count?: number | null;

  /**
   * Number of users with Claude Science activity in the 30-day rolling window.
   * Omitted from the response while the per-product breakdown is not enabled for
   * this organization.
   */
  science_monthly_active_user_count?: number | null;

  /**
   * Number of users with Claude Science activity in the 7-day rolling window.
   * Omitted from the response while the per-product breakdown is not enabled for
   * this organization.
   */
  science_weekly_active_user_count?: number | null;
}

/**
 * Per-skill activity data for a given day.
 */
export interface BetaAnalyticsSkillActivity {
  /**
   * List-price (rate-card) value of the member requests attributed to this skill, as
   * a decimal string in the minor unit of `currency` (cents for USD), from Claude
   * Code, Cowork, and Office Agent request-level attribution — the value of requests
   * that involved the skill, not the skill's incremental cost. Unlike
   * `estimated_overage_spend` this reflects usage value regardless of how it was
   * funded — seat-covered usage counts — but it is undiscounted and does not tie to
   * billed spend or the organization's spend reporting. claude.ai chat usage carries
   * no request-level attribution and contributes nothing: the field is null on
   * `chat` product rows and on `office_agent` product cuts dated before 2026-06-18
   * (the Office Agent attribution data-start), and on ungrouped rows it covers the
   * Claude Code + Cowork + Office Agent share only (null when no attributable usage
   * exists). Also null under the same conditions as `estimated_overage_spend` (spend
   * reporting not enabled for this organization, `office_agent` product cuts before
   * the 2026-06-18 data-start). "0" means attributable usage existed but none was
   * attributed to this skill. Addable across days: date-range rollup mode returns
   * the window's sum. On `group_by[]` and `filter[]` shapes both amounts can total
   * below the ungrouped value for the same skill over the same date or range: spend
   * attributed to a member–skill pair with no counted usage on that day is excluded
   * from those cuts.
   */
  attributed_list_price: string | null;

  /**
   * Claude.ai activity metrics for a single skill on a given day.
   */
  chat_metrics: BetaAnalyticsSkillChatMetrics;

  /**
   * Claude Code activity metrics for a single skill on a given day.
   */
  claude_code_metrics: BetaAnalyticsSkillClaudeCodeMetrics;

  /**
   * Cowork activity metrics for a single skill on a given day.
   */
  cowork_metrics: BetaAnalyticsSkillCoworkMetrics;

  /**
   * Currency for this row's monetary fields (`estimated_overage_spend` and
   * `attributed_list_price`), as an uppercase ISO-4217 code. Always "USD" when
   * either amount is populated; null whenever both amounts are null.
   */
  currency: string | null;

  /**
   * Number of distinct users who used the skill on the requested day, or, in
   * date-range mode, over the requested window — recomputed as an exact distinct
   * count over the window, never a sum of per-day values. A skill counts as used
   * only when it is explicitly activated — the model (or the user, via the skill's
   * slash command) invokes it, reading its instructions into context as part of that
   * activation. Skills that are merely installed or listed as available, or whose
   * content reaches the context without an activation (preloaded, hook-injected, or
   * read as a plain file), are not counted.
   */
  distinct_user_count: number;

  /**
   * Distinct accounts that enabled this skill on the requested day (claude.ai only —
   * the skill analog of plugin `install_count`). The count is org-wide: null when
   * enable reporting is not enabled for this organization, or when the request
   * scopes to `user_id` / `rbac_group_id` / `product` via `group_by[]` or `filter[]`
   * (an org-wide count would be misleading on per-cut rows). A distinct count, not
   * an event count: summing across days double-counts members who enable the skill
   * on more than one day, so it is also null in date-range rollup mode
   * (`starting_date`/`ending_date`).
   */
  enable_count: number | null;

  /**
   * Estimated overage spend attributed to this skill, as a decimal string in the
   * minor unit of `currency` (cents for USD; "1250" is $12.50, fractional cents
   * possible) — an allocation of each member's daily post-discount, pre-credit
   * metered overage spend (the same cost basis as the organization's spend reporting
   * and the Cost & Usage API, so per-skill figures are directly comparable; spend
   * with no skill attribution — including any member-day without skill invocations —
   * is not represented, so skill rows sum to at most those totals) across the skills
   * the member used. Overage only: usage covered by included seat allowances bills
   * nothing and allocates $0 here — see `attributed_list_price` for the
   * funding-independent usage-value companion. Claude Code, Cowork, and Office Agent
   * spend use request-level skill attribution; claude.ai chat spend is approximated
   * proportionally to skill-invoking messages. An estimate, not a billing number —
   * and the cost of the requests/messages that involved the skill, not the skill's
   * incremental cost (the same request would still have cost something without the
   * skill active). "0" means no overage spend was attributed; null when spend
   * reporting is not enabled for this organization, on `office_agent` product cuts
   * dated before 2026-06-18 (the Office Agent attribution data-start). Addable
   * across days: date-range rollup mode (`starting_date`/`ending_date`) returns the
   * window's sum. With `group_by[]=user_id` each row carries the user's own
   * attributed spend. On `group_by[]` and `filter[]` shapes both amounts can total
   * below the ungrouped value for the same skill over the same date or range: spend
   * attributed to a member–skill pair with no counted usage on that day is excluded
   * from those cuts.
   */
  estimated_overage_spend: string | null;

  /**
   * Total number of times this skill was invoked on the requested day (the skill
   * analog of plugin `invocation_count`). Unlike `distinct_user_count` — which
   * answers '# of users' — this is the true '# of uses'. A skill counts as used only
   * when it is explicitly activated — the model (or the user, via the skill's slash
   * command) invokes it, reading its instructions into context as part of that
   * activation. Skills that are merely installed or listed as available, or whose
   * content reaches the context without an activation (preloaded, hook-injected, or
   * read as a plain file), are not counted. Null when invocation reporting is not
   * enabled for this organization. Sum across a date range for total uses in the
   * window — date-range rollup mode (`starting_date`/`ending_date`) returns this sum
   * directly.
   */
  invocation_count: number | null;

  /**
   * Office Agent activity metrics for a single skill on a given day, broken out by
   * Office product.
   */
  office_metrics: BetaAnalyticsSkillOfficeMetrics;

  /**
   * ID of the plugin that the skill came from, as the Plugins API returns it. Null
   * if that isn't known, and for Anthropic's plugins.
   */
  plugin_id: string | null;

  /**
   * Skill share status (claude.ai only): one of `private`, `organization`, or
   * `public`. Null for skills used only in Claude Code or Office (no per-skill
   * share-status concept) and when share-status reporting is not yet available for
   * the organization. Filterable via `filter[]=share_status:{value}`.
   */
  share_status: 'organization' | 'private' | 'public' | null;

  /**
   * Human-readable display name for rows whose `skill_name` is an opaque skill id
   * (user/organization skill types and plugin-delivered skills, whose user-defined
   * names usage reports generally withhold). Organization-shared skills and skills
   * delivered by the organization's own plugins (its plugin marketplaces and its
   * library) resolve; plugin skill names are shown without their 'plugin:' prefix.
   * The literal 'unknown' bucket row gets a fixed 'Unknown skill' label. For a
   * member's own skill (private or personal-plugin) it is null, except when the
   * skill's owner used it from Claude Code or Cowork in the requested period: then
   * it shows the name that client reported at the time. Apart from that, the names
   * of members' own skills are not disclosed to analytics-key holders. Also null for
   * Anthropic-provided plugin skills (not resolved), for an organization skill or
   * plugin whose name can no longer be found (for example, one since deleted), when
   * `skill_name` is already a display name, or when display-name resolution is not
   * enabled for this organization.
   */
  skill_display_name: string | null;

  /**
   * Name of the skill
   */
  skill_name: string;

  /**
   * Skill use recorded while members had Chat and Cowork unified (Cowork's features
   * inside claude.ai chat) turned on, split into chat conversations and Cowork
   * sessions. A count is null in date-range mode where it cannot be computed.
   * Omitted from the response where Chat and Cowork unified is not available.
   */
  chat_cowork_unified_metrics?: BetaAnalyticsSkillChatCoworkUnifiedMetrics | null;

  /**
   * Product that produced this row's activity: one of `chat`, `claude_code`,
   * `cowork`, `office_agent`, or `chat_cowork_unified` (Chat and Cowork unified).
   * These are the canonical Cost & Usage product names; an `office_agent` row's
   * per-surface breakdown is in its `office_metrics`. On `/plugins` only `cowork`,
   * `claude_code` and `chat_cowork_unified` occur (the only surfaces with plugin
   * attribution); on `/artifacts` only `chat`, `claude_code`, `cowork` and
   * `chat_cowork_unified` occur (the surfaces that create artifacts);
   * `/apps/chat/projects` does not support the product dimension (a `product` entry
   * in `group_by[]` or `filter[]` there is rejected). Present only when the request
   * grouped by `product`.
   */
  product?: string | null;

  /**
   * Tagged RBAC group identifier (`rbac_group_...`), matching the spend-limits API
   * spelling. Present only when the request grouped by `rbac_group_id`.
   */
  rbac_group_id?: string | null;

  /**
   * Resolved RBAC group display name, alongside `rbac_group_id` when name resolution
   * is available. Null if the group has been deleted or its name could not be
   * resolved; `rbac_group_id` remains the stable key.
   */
  rbac_group_name?: string | null;

  /**
   * Tagged user identifier (e.g. `user_...`). Present only when the request grouped
   * by `user_id`.
   */
  user_id?: string | null;
}

/**
 * A skill's use in chat conversations recorded while members had Chat and Cowork
 * unified turned on.
 */
export interface BetaAnalyticsSkillChatCoworkUnifiedChatMetrics {
  /**
   * Same measure as `chat_metrics.distinct_conversation_skill_used_count`, for
   * activity recorded while members had Chat and Cowork unified turned on.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  distinct_conversation_skill_used_count: number | null;
}

/**
 * A skill's use in Chat and Cowork unified on one day: `chat` holds its use in
 * chat conversations and `sessions` its use in Cowork sessions.
 */
export interface BetaAnalyticsSkillChatCoworkUnifiedMetrics {
  /**
   * A skill's use in chat conversations recorded while members had Chat and Cowork
   * unified turned on.
   */
  chat: BetaAnalyticsSkillChatCoworkUnifiedChatMetrics;

  /**
   * A skill's use in Cowork sessions recorded while members had Chat and Cowork
   * unified turned on.
   */
  sessions: BetaAnalyticsSkillChatCoworkUnifiedSessionsMetrics;
}

/**
 * A skill's use in Cowork sessions recorded while members had Chat and Cowork
 * unified turned on.
 */
export interface BetaAnalyticsSkillChatCoworkUnifiedSessionsMetrics {
  /**
   * Same measure as `cowork_metrics.distinct_session_skill_used_count`, for activity
   * recorded while members had Chat and Cowork unified turned on. Approximate
   * (typical error <2%) in date-range mode. Null on aggregated rows where a distinct
   * count cannot be computed.
   */
  distinct_session_skill_used_count: number | null;
}

/**
 * Claude.ai activity metrics for a single skill on a given day.
 */
export interface BetaAnalyticsSkillChatMetrics {
  /**
   * Number of distinct conversations in which the skill was used. A skill counts as
   * used only when it is explicitly activated — the model (or the user, via the
   * skill's slash command) invokes it, reading its instructions into context as part
   * of that activation. Skills that are merely installed or listed as available, or
   * whose content reaches the context without an activation (preloaded,
   * hook-injected, or read as a plain file), are not counted. Approximate (typical
   * error <2%) in date-range mode. Null on aggregated rows where a distinct count
   * cannot be computed.
   */
  distinct_conversation_skill_used_count: number | null;
}

/**
 * Claude Code activity metrics for a single skill on a given day.
 */
export interface BetaAnalyticsSkillClaudeCodeMetrics {
  /**
   * Number of distinct Claude Code sessions in which the skill was used. A skill
   * counts as used only when it is explicitly activated — the model (or the user,
   * via the skill's slash command) invokes it, reading its instructions into context
   * as part of that activation. Skills that are merely installed or listed as
   * available, or whose content reaches the context without an activation
   * (preloaded, hook-injected, or read as a plain file), are not counted.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  distinct_session_skill_used_count: number | null;
}

/**
 * Cowork activity metrics for a single skill on a given day.
 */
export interface BetaAnalyticsSkillCoworkMetrics {
  /**
   * Number of distinct Cowork sessions in which the skill was used. A skill counts
   * as used only when it is explicitly activated — the model (or the user, via the
   * skill's slash command) invokes it, reading its instructions into context as part
   * of that activation. Skills that are merely installed or listed as available, or
   * whose content reaches the context without an activation (preloaded,
   * hook-injected, or read as a plain file), are not counted. Approximate (typical
   * error <2%) in date-range mode. Null on aggregated rows where a distinct count
   * cannot be computed.
   */
  distinct_session_skill_used_count: number | null;
}

/**
 * A dimension to group skill activity by.
 */
export type BetaAnalyticsSkillGroupBy = 'product' | 'rbac_group_id' | 'user_id';

/**
 * Office Agent activity metrics for a single skill on a given day, broken out by
 * Office product.
 */
export interface BetaAnalyticsSkillOfficeMetrics {
  /**
   * Office Agent activity metrics for a single skill on a given day within one
   * Office product.
   */
  excel: BetaAnalyticsSkillOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single skill on a given day within one
   * Office product.
   */
  outlook: BetaAnalyticsSkillOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single skill on a given day within one
   * Office product.
   */
  powerpoint: BetaAnalyticsSkillOfficeProductMetrics;

  /**
   * Office Agent activity metrics for a single skill on a given day within one
   * Office product.
   */
  word: BetaAnalyticsSkillOfficeProductMetrics;
}

/**
 * Office Agent activity metrics for a single skill on a given day within one
 * Office product.
 */
export interface BetaAnalyticsSkillOfficeProductMetrics {
  /**
   * Number of distinct Office Agent sessions in which the skill was used. A skill
   * counts as used only when it is explicitly activated — the model (or the user,
   * via the skill's slash command) invokes it, reading its instructions into context
   * as part of that activation. Skills that are merely installed or listed as
   * available, or whose content reaches the context without an activation
   * (preloaded, hook-injected, or read as a plain file), are not counted.
   * Approximate (typical error <2%) in date-range mode. Null on aggregated rows
   * where a distinct count cannot be computed.
   */
  distinct_session_skill_used_count: number | null;
}

export type BetaAnalyticsSpeed = 'fast' | 'standard';

export type BetaAnalyticsTimeBucketWidth = '1d' | '1h' | '1m';

export type BetaAnalyticsTokenType =
  | 'cache_creation.ephemeral_1h_input_tokens'
  | 'cache_creation.ephemeral_5m_input_tokens'
  | 'cache_read_input_tokens'
  | 'output_tokens'
  | 'uncached_input_tokens';

/**
 * Accepted/rejected counts for a single Claude Code tool type.
 */
export interface BetaAnalyticsToolActionCounts {
  /**
   * Number of tool proposals accepted
   */
  accepted_count: number;

  /**
   * Number of tool proposals rejected
   */
  rejected_count: number;
}

/**
 * Per-tool accepted/rejected counts for Claude Code file modification tools.
 */
export interface BetaAnalyticsToolActions {
  /**
   * Accepted/rejected counts for a single Claude Code tool type.
   */
  edit_tool: BetaAnalyticsToolActionCounts;

  /**
   * Accepted/rejected counts for a single Claude Code tool type.
   */
  multi_edit_tool: BetaAnalyticsToolActionCounts;

  /**
   * Accepted/rejected counts for a single Claude Code tool type.
   */
  notebook_edit_tool: BetaAnalyticsToolActionCounts;

  /**
   * Accepted/rejected counts for a single Claude Code tool type.
   */
  write_tool: BetaAnalyticsToolActionCounts;
}

export interface BetaAnalyticsUsageBucketedResult {
  /**
   * The number of input tokens for cache creation.
   */
  cache_creation: MessagesAPI.BetaCacheCreation;

  /**
   * The number of input tokens read from the cache.
   */
  cache_read_input_tokens: number;

  /**
   * Claude Tag (Claude in Slack) spend category: `engaged` (a person addressed
   * Claude in a channel or thread), `proactive` (Claude responded without being
   * addressed), `scheduled` (a scheduled routine ran), `monitoring` (Claude watching
   * a channel it was asked to monitor), or `dm` (direct messages with Claude).
   * Populated only when `claude_tag_category` is in `group_by[]`; null for usage
   * that is not Claude Tag. New categories may be added over time.
   */
  claude_tag_category: BetaAnalyticsClaudeTagCategory | null;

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
  context_window: BetaAnalyticsContextWindow | null;

  /**
   * Inference region of the usage or cost. Null unless `inference_geo` is in
   * `group_by[]`; it can also be null on grouped rows where the region is not set
   * (the rows that `inference_geos[]=not_available` matches).
   */
  inference_geo: 'global' | 'us' | null;

  /**
   * Model that produced the usage or cost, as a model name in the form the
   * `models[]` filter accepts (for example, `claude-opus-5-5`). Null unless `model`
   * is in `group_by[]`; it can also be null on grouped rows whose usage or cost is
   * not attributed to a specific model, such as code execution or some flat fees.
   */
  model: string | null;

  /**
   * The number of output tokens generated.
   */
  output_tokens: number;

  /**
   * Product surface that produced the usage or cost. Null unless product is in
   * `group_by[]`; it can also be null on grouped rows whose usage cannot be
   * attributed to a known surface. Values include `chat`, `claude_code`, `cowork`,
   * `office_agent`, `claude_in_chrome`, `claude_design`, `claude-tag`,
   * `chat_cowork_unified`, `claude_meetings`, and `science`. `claude-tag` is Claude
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
   * Number of API requests in this row's scope. For sandbox / code-execution events,
   * this counts execution spans rather than HTTP requests (these rows surface with
   * `product: null`).
   */
  requests: number | null;

  /**
   * Server-side tool usage metrics.
   */
  server_tool_use: BetaAnalyticsServerToolUse;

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
  speed: 'fast' | 'standard' | null;

  /**
   * The number of uncached input tokens processed.
   */
  uncached_input_tokens: number;
}

export type BetaAnalyticsUsageCostInferenceGeo = 'global' | 'us';

/**
 * Publicly documented product surfaces. `claude_tag` is Claude Tag, the Claude
 * product in Slack. `chat_cowork_unified` is Chat and Cowork unified, Cowork's
 * features inside claude.ai chat: chat and Cowork usage by a member who has it
 * turned on is reported under this value instead of `chat` or `cowork`. It is
 * accepted as a filter only where Chat and Cowork unified is available.
 * `claude_meetings` is work that Claude Meetings runs for the organization rather
 * than for a user account. Some of that work is reported under `claude_code`
 * instead, including work from before the organization's reports began to show
 * `claude_meetings`. Other Claude Meetings usage, such as Claude using a member's
 * connectors in a meeting, is reported as a member's own usage and not under
 * `claude_meetings`. `science` is Claude Science. Use of the Claude Science plugin
 * in chat and Cowork can be reported under `chat`, `cowork`, or
 * `chat_cowork_unified` instead.
 */
export type BetaAnalyticsUsageCostProductFilter =
  | 'chat'
  | 'chat_cowork_unified'
  | 'claude_code'
  | 'claude_console'
  | 'claude_design'
  | 'claude_in_chrome'
  | 'claude_meetings'
  | 'claude_tag'
  | 'cowork'
  | 'managed_agents_api'
  | 'message_batches_api'
  | 'messages_api'
  | 'office_agent'
  | 'science';

export type BetaAnalyticsUsageCostSortOrder = 'asc' | 'desc';

export interface BetaAnalyticsUsageReportTimeBucket {
  /**
   * End of the time bucket (exclusive) in RFC 3339 format.
   */
  ending_at: string;

  /**
   * Rows for this time bucket. Empty when the bucket has no data; otherwise a single
   * combined row when `group_by[]` is omitted, or one row per group (subject to the
   * per-bucket group cap described on the `group_by[]` parameter).
   */
  results: Array<BetaAnalyticsUsageBucketedResult>;

  /**
   * Start of the time bucket (inclusive) in RFC 3339 format.
   */
  starting_at: string;
}

export interface BetaAnalyticsUsageUsersItem {
  /**
   * The user this row's usage or cost is attributed to. Always a `user_actor`.
   */
  actor: BetaAnalyticsUserActor;

  /**
   * The number of input tokens for cache creation.
   */
  cache_creation: MessagesAPI.BetaCacheCreation;

  /**
   * The number of input tokens read from the cache.
   */
  cache_read_input_tokens: number;

  /**
   * Claude Tag (Claude in Slack) spend category: `engaged` (a person addressed
   * Claude in a channel or thread), `proactive` (Claude responded without being
   * addressed), `scheduled` (a scheduled routine ran), `monitoring` (Claude watching
   * a channel it was asked to monitor), or `dm` (direct messages with Claude).
   * Populated only when `claude_tag_category` is in `group_by[]`; null for usage
   * that is not Claude Tag. New categories may be added over time.
   */
  claude_tag_category: BetaAnalyticsClaudeTagCategory | null;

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
  context_window: BetaAnalyticsContextWindow | null;

  /**
   * End of the row's UTC time bucket (exclusive), as an RFC 3339 timestamp; equal to
   * `starting_at` plus one `bucket_width`. Null unless `bucket_width` is set.
   */
  ending_at: string | null;

  /**
   * Inference region of the usage or cost. Null unless `inference_geo` is in
   * `group_by[]`; it can also be null on grouped rows where the region is not set
   * (the rows that `inference_geos[]=not_available` matches).
   */
  inference_geo: 'global' | 'us' | null;

  /**
   * Model that produced the usage or cost, as a model name in the form the
   * `models[]` filter accepts (for example, `claude-opus-5-5`). Null unless `model`
   * is in `group_by[]`; it can also be null on grouped rows whose usage or cost is
   * not attributed to a specific model, such as code execution or some flat fees.
   */
  model: string | null;

  /**
   * The number of output tokens generated.
   */
  output_tokens: number;

  /**
   * Product surface that produced the usage or cost. Null unless product is in
   * `group_by[]`; it can also be null on grouped rows whose usage cannot be
   * attributed to a known surface. Values include `chat`, `claude_code`, `cowork`,
   * `office_agent`, `claude_in_chrome`, `claude_design`, `claude-tag`,
   * `chat_cowork_unified`, `claude_meetings`, and `science`. `claude-tag` is Claude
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
   * Number of API requests in this row's scope. For sandbox / code-execution events,
   * this counts execution spans rather than HTTP requests (these rows surface with
   * `product: null`).
   */
  requests: number | null;

  /**
   * Server-side tool usage metrics.
   */
  server_tool_use: BetaAnalyticsServerToolUse;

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
  speed: 'fast' | 'standard' | null;

  /**
   * Start of the row's UTC time bucket (inclusive), as an RFC 3339 timestamp. Null
   * unless `bucket_width` is set; without `bucket_width`, each row aggregates the
   * requested range with `starting_at` and `ending_at` each rounded down to the
   * hour.
   */
  starting_at: string | null;

  /**
   * Total token count across all token types. This is the value the default
   * `order_by` (`total_tokens`) sorts on.
   */
  total_tokens: number;

  /**
   * The number of uncached input tokens processed.
   */
  uncached_input_tokens: number;
}

/**
 * A user in the organization, identified by tagged id and email address.
 */
export interface BetaAnalyticsUser {
  /**
   * Tagged user identifier (e.g. `user_...`)
   */
  id: string;

  /**
   * Email address of the user
   */
  email_address: string;

  /**
   * Object type. Always `user`.
   */
  type: 'user';
}

/**
 * Per-user activity data for a given day.
 */
export interface BetaAnalyticsUserActivity {
  /**
   * Claude.ai activity metrics for a single user on a given day.
   */
  chat_metrics: BetaAnalyticsChatMetrics;

  /**
   * Number of the user's requests to Claude models that ran under a tag, across all
   * products. A request in a project counts if the project has a tag. Any other
   * request counts if its chat or session has one. A recent day's count can still
   * grow. Null if tags aren't available to the organization, the date range is over
   * 31 days, rows are grouped, the request filters by `rbac_group_id` or
   * `project_id`, or the counts can't be read.
   */
  claude_apps_tagged_request_count: number | null;

  /**
   * Claude Code activity metrics for a single user on a given day.
   */
  claude_code_metrics: BetaAnalyticsClaudeCodeMetrics;

  /**
   * Number of completed connector file downloads by the user, into any product. File
   * content that a connector takes or returns inside a tool call does not count,
   * which leaves out the Google Drive, Gmail and Microsoft 365 connectors. A
   * transfer on a day when the user had no other activity is not reported. Null if
   * the organization has a customer-managed encryption key, on a row filtered by
   * project, when no covered day was measured, and when the value cannot be read for
   * the request. Counted from 2026-12-14; a date range that starts earlier covers
   * only the days since.
   */
  connector_file_download_count: number | null;

  /**
   * Number of completed connector file uploads by the user, from any product. File
   * content that a connector takes or returns inside a tool call does not count,
   * which leaves out the Google Drive, Gmail and Microsoft 365 connectors. A
   * transfer on a day when the user had no other activity is not reported. Null if
   * the organization has a customer-managed encryption key, on a row filtered by
   * project, when no covered day was measured, and when the value cannot be read for
   * the request. Counted from 2026-12-14; a date range that starts earlier covers
   * only the days since.
   */
  connector_file_upload_count: number | null;

  /**
   * Cowork activity metrics for a single user on a given day.
   */
  cowork_metrics: BetaAnalyticsCoworkMetrics;

  /**
   * Claude Design activity metrics for a single user on a given day.
   */
  design_metrics: BetaAnalyticsDesignMetrics;

  /**
   * Number of distinct active users represented by this row. Only set for grouped
   * rollups (`group_by[]`); null for per-user rows. In date-range mode, recomputed
   * as an exact distinct count of the group's active members over the requested
   * window, never a sum of per-day values.
   */
  distinct_user_count: number | null;

  /**
   * Office Agent activity metrics for a single user on a given day, broken out by
   * Office product.
   */
  office_metrics: BetaAnalyticsOfficeMetrics;

  /**
   * Claude Science activity metrics for a single user on a given day.
   */
  science_metrics: BetaAnalyticsScienceMetrics;

  /**
   * The user this row describes. Null on rows aggregated across users.
   */
  user: BetaAnalyticsUser | null;

  /**
   * Number of web searches performed
   */
  web_search_count: number;

  /**
   * Activity recorded while the member had Chat and Cowork unified (Cowork's
   * features inside claude.ai chat) turned on, split into `chat` (chat activity) and
   * `sessions` (Cowork activity). Omitted from the response where Chat and Cowork
   * unified is not available.
   */
  chat_cowork_unified_metrics?: BetaAnalyticsChatCoworkUnifiedMetrics | null;

  /**
   * Claude Tag activity in Slack by a user who has linked a Claude account. Activity
   * by Slack users who have not linked an account appears only in the `/summaries`
   * Claude Tag counts, so these rows do not add up to those counts. Omitted from the
   * response on deployments that do not offer Claude Tag reporting.
   */
  claude_tag_metrics?: BetaAnalyticsClaudeTagMetrics | null;

  /**
   * Most recent UTC day (YYYY-MM-DD) on which the user had any counted activity,
   * within the requested window: equal to the requested `date` in single-day mode,
   * and to the latest active day from `starting_date` (inclusive) to `ending_date`
   * (exclusive) in date-range rollup mode — never a day earlier than the window
   * start. On filtered requests (`filter[]`) only days matching the filter count:
   * with `filter[]=rbac_group_id:{id}` it is the last day the user was active while
   * a member of that group, consistent with the row's other metrics. On grouped
   * (`group_by[]`) rows it is the latest day any member of the group was active (the
   * requested `date` in single-day mode). Omitted from the response while
   * last-activity reporting is not enabled for this organization.
   */
  last_activity_date?: string | null;

  /**
   * Tagged RBAC group identifier (`rbac_group_...`), matching the spend-limits API
   * spelling. Present only when the request grouped by `rbac_group_id`.
   */
  rbac_group_id?: string | null;

  /**
   * Resolved RBAC group display name, alongside `rbac_group_id` when name resolution
   * is available. Null if the group has been deleted or its name could not be
   * resolved; `rbac_group_id` remains the stable key.
   */
  rbac_group_name?: string | null;
}

export interface BetaAnalyticsUserActor {
  /**
   * True when the account has been deleted, or when the user is no longer a member
   * of the organization or its associated organizations (for example, their
   * membership was removed or they were deprovisioned via your identity provider).
   * `email_address` and `name` follow the rules described on those fields. The
   * `user_id` is still populated for reconciliation.
   */
  deleted: boolean;

  /**
   * The user's email address, including for most users who are no longer members of
   * the organization or its associated organizations. Null when the account has been
   * deleted and for system-minted service accounts, which have no person's mailbox
   * behind them (check `name`). Can also be withheld (null) for a user who is no
   * longer a member.
   */
  email_address: string | null;

  /**
   * The user's full name. Null when the user has not set a name. Returns
   * `"Deleted User"` when the account itself has been deleted, or when the user is
   * no longer a member of the organization or its associated organizations and the
   * organization has chosen to hide the names of removed users. Otherwise, the name
   * stays populated for removed users, unless `email_address` is withheld. The name
   * is then null too. Rows for system-minted service accounts render the service
   * name (for example, `"Claude Security"`) or null.
   */
  name: string | null;

  /**
   * Actor type. Always `"user_actor"`.
   */
  type: 'user_actor';

  /**
   * Tagged user ID.
   */
  user_id: string;
}

/**
 * A dimension to group user activity by.
 */
export type BetaAnalyticsUserGroupBy = 'rbac_group_id';

Analytics.Summaries = Summaries;
Analytics.Users = Users;
Analytics.Apps = Apps;
Analytics.Projects = Projects;
Analytics.Connectors = Connectors;
Analytics.Plugins = Plugins;
Analytics.Skills = Skills;
Analytics.Artifacts = Artifacts;
Analytics.Usage = Usage;
Analytics.Cost = Cost;
Analytics.UsageReport = UsageReport;
Analytics.UserUsageReport = UserUsageReport;
Analytics.CostReport = CostReport;
Analytics.UserCostReport = UserCostReport;

export declare namespace Analytics {
  export {
    type BetaAnalyticsActor as BetaAnalyticsActor,
    type BetaAnalyticsActorType as BetaAnalyticsActorType,
    type BetaAnalyticsAPIActor as BetaAnalyticsAPIActor,
    type BetaAnalyticsArtifactActivity as BetaAnalyticsArtifactActivity,
    type BetaAnalyticsArtifactGroupBy as BetaAnalyticsArtifactGroupBy,
    type BetaAnalyticsChatCoworkUnifiedChatMetrics as BetaAnalyticsChatCoworkUnifiedChatMetrics,
    type BetaAnalyticsChatCoworkUnifiedMetrics as BetaAnalyticsChatCoworkUnifiedMetrics,
    type BetaAnalyticsChatCoworkUnifiedSessionsMetrics as BetaAnalyticsChatCoworkUnifiedSessionsMetrics,
    type BetaAnalyticsChatMetrics as BetaAnalyticsChatMetrics,
    type BetaAnalyticsClaudeCodeMetrics as BetaAnalyticsClaudeCodeMetrics,
    type BetaAnalyticsClaudeTagCategory as BetaAnalyticsClaudeTagCategory,
    type BetaAnalyticsClaudeTagMetrics as BetaAnalyticsClaudeTagMetrics,
    type BetaAnalyticsConnectorActivity as BetaAnalyticsConnectorActivity,
    type BetaAnalyticsConnectorChatCoworkUnifiedChatMetrics as BetaAnalyticsConnectorChatCoworkUnifiedChatMetrics,
    type BetaAnalyticsConnectorChatCoworkUnifiedMetrics as BetaAnalyticsConnectorChatCoworkUnifiedMetrics,
    type BetaAnalyticsConnectorChatCoworkUnifiedSessionsMetrics as BetaAnalyticsConnectorChatCoworkUnifiedSessionsMetrics,
    type BetaAnalyticsConnectorChatMetrics as BetaAnalyticsConnectorChatMetrics,
    type BetaAnalyticsConnectorClaudeCodeMetrics as BetaAnalyticsConnectorClaudeCodeMetrics,
    type BetaAnalyticsConnectorCoworkMetrics as BetaAnalyticsConnectorCoworkMetrics,
    type BetaAnalyticsConnectorGroupBy as BetaAnalyticsConnectorGroupBy,
    type BetaAnalyticsConnectorOfficeMetrics as BetaAnalyticsConnectorOfficeMetrics,
    type BetaAnalyticsConnectorOfficeProductMetrics as BetaAnalyticsConnectorOfficeProductMetrics,
    type BetaAnalyticsContextWindow as BetaAnalyticsContextWindow,
    type BetaAnalyticsCoreCodeMetrics as BetaAnalyticsCoreCodeMetrics,
    type BetaAnalyticsCostBucketedResult as BetaAnalyticsCostBucketedResult,
    type BetaAnalyticsCostReportTimeBucket as BetaAnalyticsCostReportTimeBucket,
    type BetaAnalyticsCostType as BetaAnalyticsCostType,
    type BetaAnalyticsCostUsersItem as BetaAnalyticsCostUsersItem,
    type BetaAnalyticsCoworkMetrics as BetaAnalyticsCoworkMetrics,
    type BetaAnalyticsDesignMetrics as BetaAnalyticsDesignMetrics,
    type BetaAnalyticsFederatedActor as BetaAnalyticsFederatedActor,
    type BetaAnalyticsFederatedActorAWSProvider as BetaAnalyticsFederatedActorAWSProvider,
    type BetaAnalyticsFederatedActorAzureProvider as BetaAnalyticsFederatedActorAzureProvider,
    type BetaAnalyticsFederatedActorGCPProvider as BetaAnalyticsFederatedActorGCPProvider,
    type BetaAnalyticsFederatedActorOIDCProvider as BetaAnalyticsFederatedActorOIDCProvider,
    type BetaAnalyticsFederatedActorProvider as BetaAnalyticsFederatedActorProvider,
    type BetaAnalyticsGroupedCostType as BetaAnalyticsGroupedCostType,
    type BetaAnalyticsInferenceGeoFilter as BetaAnalyticsInferenceGeoFilter,
    type BetaAnalyticsLinesOfCode as BetaAnalyticsLinesOfCode,
    type BetaAnalyticsOfficeMetrics as BetaAnalyticsOfficeMetrics,
    type BetaAnalyticsOfficeProductMetrics as BetaAnalyticsOfficeProductMetrics,
    type BetaAnalyticsOrder as BetaAnalyticsOrder,
    type BetaAnalyticsPluginActivity as BetaAnalyticsPluginActivity,
    type BetaAnalyticsPluginChatCoworkUnifiedMetrics as BetaAnalyticsPluginChatCoworkUnifiedMetrics,
    type BetaAnalyticsPluginClaudeCodeMetrics as BetaAnalyticsPluginClaudeCodeMetrics,
    type BetaAnalyticsPluginCoworkMetrics as BetaAnalyticsPluginCoworkMetrics,
    type BetaAnalyticsPluginGroupBy as BetaAnalyticsPluginGroupBy,
    type BetaAnalyticsProductFilter as BetaAnalyticsProductFilter,
    type BetaAnalyticsProjectActivity as BetaAnalyticsProjectActivity,
    type BetaAnalyticsProjectCreatorActor as BetaAnalyticsProjectCreatorActor,
    type BetaAnalyticsProjectGroupBy as BetaAnalyticsProjectGroupBy,
    type BetaAnalyticsReportUserActor as BetaAnalyticsReportUserActor,
    type BetaAnalyticsScienceMetrics as BetaAnalyticsScienceMetrics,
    type BetaAnalyticsServerToolUse as BetaAnalyticsServerToolUse,
    type BetaAnalyticsServiceAccountActor as BetaAnalyticsServiceAccountActor,
    type BetaAnalyticsServiceTier as BetaAnalyticsServiceTier,
    type BetaAnalyticsSessionProjectActivity as BetaAnalyticsSessionProjectActivity,
    type BetaAnalyticsSessionProjectGroupBy as BetaAnalyticsSessionProjectGroupBy,
    type BetaAnalyticsSessionProjectStatus as BetaAnalyticsSessionProjectStatus,
    type BetaAnalyticsSingleDayActivitySummary as BetaAnalyticsSingleDayActivitySummary,
    type BetaAnalyticsSkillActivity as BetaAnalyticsSkillActivity,
    type BetaAnalyticsSkillChatCoworkUnifiedChatMetrics as BetaAnalyticsSkillChatCoworkUnifiedChatMetrics,
    type BetaAnalyticsSkillChatCoworkUnifiedMetrics as BetaAnalyticsSkillChatCoworkUnifiedMetrics,
    type BetaAnalyticsSkillChatCoworkUnifiedSessionsMetrics as BetaAnalyticsSkillChatCoworkUnifiedSessionsMetrics,
    type BetaAnalyticsSkillChatMetrics as BetaAnalyticsSkillChatMetrics,
    type BetaAnalyticsSkillClaudeCodeMetrics as BetaAnalyticsSkillClaudeCodeMetrics,
    type BetaAnalyticsSkillCoworkMetrics as BetaAnalyticsSkillCoworkMetrics,
    type BetaAnalyticsSkillGroupBy as BetaAnalyticsSkillGroupBy,
    type BetaAnalyticsSkillOfficeMetrics as BetaAnalyticsSkillOfficeMetrics,
    type BetaAnalyticsSkillOfficeProductMetrics as BetaAnalyticsSkillOfficeProductMetrics,
    type BetaAnalyticsSpeed as BetaAnalyticsSpeed,
    type BetaAnalyticsTimeBucketWidth as BetaAnalyticsTimeBucketWidth,
    type BetaAnalyticsTokenType as BetaAnalyticsTokenType,
    type BetaAnalyticsToolActionCounts as BetaAnalyticsToolActionCounts,
    type BetaAnalyticsToolActions as BetaAnalyticsToolActions,
    type BetaAnalyticsUsageBucketedResult as BetaAnalyticsUsageBucketedResult,
    type BetaAnalyticsUsageCostInferenceGeo as BetaAnalyticsUsageCostInferenceGeo,
    type BetaAnalyticsUsageCostProductFilter as BetaAnalyticsUsageCostProductFilter,
    type BetaAnalyticsUsageCostSortOrder as BetaAnalyticsUsageCostSortOrder,
    type BetaAnalyticsUsageReportTimeBucket as BetaAnalyticsUsageReportTimeBucket,
    type BetaAnalyticsUsageUsersItem as BetaAnalyticsUsageUsersItem,
    type BetaAnalyticsUser as BetaAnalyticsUser,
    type BetaAnalyticsUserActivity as BetaAnalyticsUserActivity,
    type BetaAnalyticsUserActor as BetaAnalyticsUserActor,
    type BetaAnalyticsUserGroupBy as BetaAnalyticsUserGroupBy,
  };

  export { Summaries as Summaries, type SummaryListParams as SummaryListParams };

  export { Users as Users, type UserListParams as UserListParams };

  export { Apps as Apps };

  export { Projects as Projects, type ProjectListParams as ProjectListParams };

  export { Connectors as Connectors, type ConnectorListParams as ConnectorListParams };

  export { Plugins as Plugins, type PluginListParams as PluginListParams };

  export { Skills as Skills, type SkillListParams as SkillListParams };

  export { Artifacts as Artifacts, type ArtifactListParams as ArtifactListParams };

  export {
    Usage as Usage,
    type BetaAnalyticsUsageGroup as BetaAnalyticsUsageGroup,
    type BetaAnalyticsUsageGroupBy as BetaAnalyticsUsageGroupBy,
    type BetaAnalyticsUsageItem as BetaAnalyticsUsageItem,
    type BetaAnalyticsUsageMetrics as BetaAnalyticsUsageMetrics,
    type BetaAnalyticsUsageOrderBy as BetaAnalyticsUsageOrderBy,
    type BetaAnalyticsUsageItemsReportPageCursor as BetaAnalyticsUsageItemsReportPageCursor,
    type UsageListParams as UsageListParams,
  };

  export {
    Cost as Cost,
    type BetaAnalyticsCostGroup as BetaAnalyticsCostGroup,
    type BetaAnalyticsCostGroupBy as BetaAnalyticsCostGroupBy,
    type BetaAnalyticsCostItem as BetaAnalyticsCostItem,
    type BetaAnalyticsCostMetrics as BetaAnalyticsCostMetrics,
    type BetaAnalyticsCostOrderBy as BetaAnalyticsCostOrderBy,
    type BetaAnalyticsCostItemsReportPageCursor as BetaAnalyticsCostItemsReportPageCursor,
    type CostListParams as CostListParams,
  };

  export { UsageReport as UsageReport, type UsageReportListParams as UsageReportListParams };

  export { UserUsageReport as UserUsageReport, type UserUsageReportListParams as UserUsageReportListParams };

  export { CostReport as CostReport, type CostReportListParams as CostReportListParams };

  export { UserCostReport as UserCostReport, type UserCostReportListParams as UserCostReportListParams };
}

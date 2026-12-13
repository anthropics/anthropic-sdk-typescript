import { APIResource } from '../../../core/resource';
import * as BetaAPI from '../beta';
import { APIPromise } from '../../../core/api-promise';
import { BadRequestError, ConflictError, PermissionDeniedError } from '../../../core/error';
import { buildHeaders } from '../../../internal/headers';
import { RequestOptions } from '../../../internal/request-options';
import { startApiCallSpan } from '../../../internal/tracing';

/**
 * The list cannot be empty while it is enforced. Add a range, or turn enforcement
 * off first.
 */
export class BetaIPAllowlistCannotRemoveLastRangeError extends BadRequestError {
  declare readonly errorCode: 'ip_allowlist_cannot_remove_last_range';
  declare readonly details: BetaIPAllowlistCannotRemoveLastRangeErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistCannotRemoveLastRangeError';
}

/**
 * Two elements of `ip_ranges` are the same network.
 */
export class BetaIPAllowlistDuplicateRangeError extends BadRequestError {
  declare readonly errorCode: 'ip_allowlist_duplicate_range';
  declare readonly details: BetaIPAllowlistDuplicateRangeErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistDuplicateRangeError';
}

/**
 * A range the request adds is broader than the API accepts.
 */
export class BetaIPAllowlistRangeTooBroadError extends BadRequestError {
  declare readonly errorCode: 'ip_allowlist_range_too_broad';
  declare readonly details: BetaIPAllowlistRangeTooBroadErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistRangeTooBroadError';
}

/**
 * The request adds and removes more ranges than one request can. Make the change
 * over several requests.
 */
export class BetaIPAllowlistTooManyChangesError extends BadRequestError {
  declare readonly errorCode: 'ip_allowlist_too_many_changes';
  declare readonly details: BetaIPAllowlistTooManyChangesErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistTooManyChangesError';
}

/**
 * The list would grow past the most ranges it can hold.
 */
export class BetaIPAllowlistTooManyRangesError extends BadRequestError {
  declare readonly errorCode: 'ip_allowlist_too_many_ranges';
  declare readonly details: BetaIPAllowlistTooManyRangesErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistTooManyRangesError';
}

/**
 * The list is enforced, and the new list leaves out the address the request came
 * from.
 */
export class BetaIPAllowlistWouldLockOutError extends BadRequestError {
  declare readonly errorCode: 'ip_allowlist_would_lock_out';
  declare readonly details: BetaIPAllowlistWouldLockOutErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistWouldLockOutError';
}

/**
 * Anthropic sets this organization's IP allowlist, so only Anthropic support can
 * change it.
 */
export class BetaIPAllowlistChangesDisabledError extends PermissionDeniedError {
  declare readonly errorCode: 'ip_allowlist_changes_disabled';
  declare readonly details: BetaIPAllowlistChangesDisabledErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistChangesDisabledError';
}

/**
 * Other changes to the organization were in progress, so nothing was saved. Repeat
 * the request.
 */
export class BetaIPAllowlistBusyError extends ConflictError {
  declare readonly errorCode: 'ip_allowlist_busy';
  declare readonly details: BetaIPAllowlistBusyErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistBusyError';
}

/**
 * The list has changed since `ip_ranges_version` was read, so nothing was saved.
 * Read the list again.
 */
export class BetaIPAllowlistVersionMismatchError extends ConflictError {
  declare readonly errorCode: 'ip_allowlist_version_mismatch';
  declare readonly details: BetaIPAllowlistVersionMismatchErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'BetaIPAllowlistVersionMismatchError';
}

export class IPAllowlist extends APIResource {
  /**
   * Retrieve the organization's IP allowlist and whether it is enforced.
   *
   * **Accepted credentials:** in a Claude Enterprise organization, an
   * organization-level Admin API key with the `read:ip_allowlist`,
   * `write:ip_allowlist` or `read:org_audit` scope. In a Claude Console
   * organization, an Admin API key, an OAuth access token with the `org:admin`
   * scope, or a personal key or service account key that isn't scoped to a workspace
   * and whose linked account has the admin role.
   *
   * While the list is enforced and holds a range, a request from an address outside
   * it returns `403`.
   *
   * Every request must include the beta header
   * `anthropic-beta: admin-ip-allowlist-2026-10-22`. A request without it, or from
   * an organization not enabled for this beta, returns `404`. The IP Allowlist API
   * is in beta and is available to Claude Enterprise and Claude Console
   * organizations. It is not available to organizations managed through a cloud
   * provider.
   *
   * @throws {OrganizationTypeNotSupportedError}
   * @throws {BetaIPNotInAllowedRangeError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const betaIPAllowlist =
   *   await client.beta.organization.ipAllowlist.retrieve();
   * ```
   */
  retrieve(
    params: IPAllowlistRetrieveParams | null | undefined = {},
    options?: RequestOptions,
  ): APIPromise<BetaIPAllowlist> {
    const { betas } = params ?? {};
    return this._client.get('/v1/organizations/ip_allowlist', {
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'admin-ip-allowlist-2026-10-22'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.organization.ip_allowlist.retrieve', options, {
        route: '/v1/organizations/ip_allowlist',
      }),
    });
  }

  /**
   * Replace the organization's IP allowlist with a new list, in one atomic write.
   * Ranges the request leaves out are removed. This does not turn enforcement on or
   * off.
   *
   * Send the `ip_ranges_version` from the read the change is based on. If the list
   * has changed since then and the request would change it, the request returns
   * `409` with the error code `ip_allowlist_version_mismatch`: read the list again,
   * reapply your change to it, and send the new version.
   *
   * While the list is enforced, it cannot be empty and must include the address the
   * request comes from. Only that address is checked, so a replace can shut out your
   * other systems. A change normally applies within about 15 minutes and can take
   * longer. Until then, a removed range can still be accepted and an added one
   * refused, so wait before you move traffic to a new range.
   *
   * A request cannot grow the list past 1,000 ranges, and a new range can be no
   * broader than `/8` in IPv4 or `/32` in IPv6. One request can add and remove up to
   * 450 ranges in total, so make a larger change over several requests.
   *
   * An SDK can retry a request by itself, so an error can follow an attempt that
   * applied. Wait a few seconds and read the list before you retry.
   *
   * **Accepted credentials:** in a Claude Enterprise organization, an
   * organization-level Admin API key with the `write:ip_allowlist` scope. In a
   * Claude Console organization, an Admin API key, an OAuth access token with the
   * `org:admin` scope, or a personal key or service account key that isn't scoped to
   * a workspace and whose linked account has the admin role.
   *
   * While the list is enforced and holds a range, a request from an address outside
   * it returns `403`.
   *
   * Every request must include the beta header
   * `anthropic-beta: admin-ip-allowlist-2026-10-22`. A request without it, or from
   * an organization not enabled for this beta, returns `404`. The IP Allowlist API
   * is in beta and is available to Claude Enterprise and Claude Console
   * organizations. It is not available to organizations managed through a cloud
   * provider.
   *
   * @throws {BetaIPAllowlistCannotRemoveLastRangeError}
   * @throws {BetaIPAllowlistDuplicateRangeError}
   * @throws {BetaIPAllowlistRangeTooBroadError}
   * @throws {BetaIPAllowlistTooManyChangesError}
   * @throws {BetaIPAllowlistTooManyRangesError}
   * @throws {BetaIPAllowlistWouldLockOutError}
   * @throws {OrganizationTypeNotSupportedError}
   * @throws {BetaIPAllowlistChangesDisabledError}
   * @throws {BetaIPNotInAllowedRangeError}
   * @throws {SandboxEgressRestrictedError}
   * @throws {BetaIPAllowlistBusyError}
   * @throws {BetaIPAllowlistVersionMismatchError}
   *
   * @example
   * ```ts
   * const betaIPAllowlist =
   *   await client.beta.organization.ipAllowlist.update({
   *     ip_ranges: ['192.0.2.0/24', '2001:db8::/48'],
   *     ip_ranges_version:
   *       '308c1d686d21b8f5ba8ad995ce27a5c68ffb2278b0979e6446406b4fdb02a5ae',
   *   });
   * ```
   */
  update(params: IPAllowlistUpdateParams, options?: RequestOptions): APIPromise<BetaIPAllowlist> {
    const { betas, ...body } = params;
    return this._client.post('/v1/organizations/ip_allowlist', {
      body,
      ...options,
      headers: buildHeaders([
        { 'anthropic-beta': [...(betas ?? []), 'admin-ip-allowlist-2026-10-22'].toString() },
        options?.headers,
      ]),
      __qualifiers: { beta: 'true' },
      __span: startApiCallSpan(this._client, 'anthropic.organization.ip_allowlist.update', options, {
        route: '/v1/organizations/ip_allowlist',
      }),
    });
  }
}

/**
 * The organization's IP allowlist.
 */
export interface BetaIPAllowlist {
  /**
   * Whether the list is enforced. Read-only: turn enforcement on or off in the
   * organization's settings.
   */
  enforcement: BetaIPAllowlistEnforcement;

  /**
   * The allowed ranges in CIDR notation, sorted by their text.
   */
  ip_ranges: Array<string>;

  /**
   * An opaque version of `ip_ranges`. Send it with a replace, so that the replace
   * cannot overwrite a change made since this read.
   */
  ip_ranges_version: string;

  type: 'ip_allowlist';
}

export type BetaIPAllowlistAdminAccess =
  | BetaIPAllowlistAdminAccessAnyAddress
  | BetaIPAllowlistAdminAccessListedAddressesOnly;

/**
 * People who manage the list may open its settings page from any address.
 */
export interface BetaIPAllowlistAdminAccessAnyAddress {
  type: 'any_address';
}

/**
 * People who manage the list must open its settings page from a listed address.
 */
export interface BetaIPAllowlistAdminAccessListedAddressesOnly {
  type: 'listed_addresses_only';
}

/**
 * Other changes to the organization were in progress, so nothing was saved. Repeat
 * the request.
 */
export interface BetaIPAllowlistBusyErrorDetails {
  error_code: 'ip_allowlist_busy';
}

/**
 * The list cannot be empty while it is enforced. Add a range, or turn enforcement
 * off first.
 */
export interface BetaIPAllowlistCannotRemoveLastRangeErrorDetails {
  error_code: 'ip_allowlist_cannot_remove_last_range';
}

/**
 * Anthropic sets this organization's IP allowlist, so only Anthropic support can
 * change it.
 */
export interface BetaIPAllowlistChangesDisabledErrorDetails {
  error_code: 'ip_allowlist_changes_disabled';
}

/**
 * Two elements of `ip_ranges` are the same network.
 */
export interface BetaIPAllowlistDuplicateRangeErrorDetails {
  error_code: 'ip_allowlist_duplicate_range';

  /**
   * The network, normalized.
   */
  ip_range: string;
}

export type BetaIPAllowlistEnforcement =
  | BetaIPAllowlistEnforcementEnabled
  | BetaIPAllowlistEnforcementDisabled;

/**
 * The organization's allowlist is not enforced.
 */
export interface BetaIPAllowlistEnforcementDisabled {
  type: 'disabled';
}

/**
 * The organization's allowlist is enforced.
 */
export interface BetaIPAllowlistEnforcementEnabled {
  /**
   * Whether people who manage the list may open its settings page from an address
   * outside it, where that page is available. This does not exempt API keys.
   */
  admin_access: BetaIPAllowlistAdminAccess;

  type: 'enabled';
}

/**
 * A range the request adds is broader than the API accepts.
 */
export interface BetaIPAllowlistRangeTooBroadErrorDetails {
  error_code: 'ip_allowlist_range_too_broad';

  /**
   * The range, normalized.
   */
  ip_range: string;

  /**
   * The shortest prefix accepted for the range's IP version.
   */
  min_prefix_length: number;
}

/**
 * The request adds and removes more ranges than one request can. Make the change
 * over several requests.
 */
export interface BetaIPAllowlistTooManyChangesErrorDetails {
  /**
   * The number of ranges the request adds.
   */
  added: number;

  error_code: 'ip_allowlist_too_many_changes';

  /**
   * The most changes one request can make.
   */
  max_changes: number;

  /**
   * The number of ranges the request removes.
   */
  removed: number;
}

/**
 * The list would grow past the most ranges it can hold.
 */
export interface BetaIPAllowlistTooManyRangesErrorDetails {
  error_code: 'ip_allowlist_too_many_ranges';

  /**
   * The most ranges the list can hold.
   */
  max_ranges: number;
}

/**
 * The list has changed since `ip_ranges_version` was read, so nothing was saved.
 * Read the list again.
 */
export interface BetaIPAllowlistVersionMismatchErrorDetails {
  error_code: 'ip_allowlist_version_mismatch';
}

/**
 * The list is enforced, and the new list leaves out the address the request came
 * from.
 */
export interface BetaIPAllowlistWouldLockOutErrorDetails {
  /**
   * The address the request came from.
   */
  current_ip: string;

  error_code: 'ip_allowlist_would_lock_out';
}

export interface IPAllowlistRetrieveParams {
  /**
   * This endpoint is in beta: requests must send `admin-ip-allowlist-2026-10-22` in
   * this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

export interface IPAllowlistUpdateParams {
  /**
   * Body param: Every range the list should hold, each an IPv4 or IPv6 range in CIDR
   * notation or a single address. The response returns each range in a normalized
   * form, so `10.0.0.5/24` becomes `10.0.0.0/24`.
   */
  ip_ranges: Array<string>;

  /**
   * Body param: The `ip_ranges_version` from the read or replace this change is
   * based on.
   */
  ip_ranges_version: string;

  /**
   * Header param: This endpoint is in beta: requests must send
   * `admin-ip-allowlist-2026-10-22` in this header.
   */
  betas?: Array<BetaAPI.AnthropicBeta>;
}

IPAllowlist.BetaIPAllowlistCannotRemoveLastRangeError = BetaIPAllowlistCannotRemoveLastRangeError;
IPAllowlist.BetaIPAllowlistDuplicateRangeError = BetaIPAllowlistDuplicateRangeError;
IPAllowlist.BetaIPAllowlistRangeTooBroadError = BetaIPAllowlistRangeTooBroadError;
IPAllowlist.BetaIPAllowlistTooManyChangesError = BetaIPAllowlistTooManyChangesError;
IPAllowlist.BetaIPAllowlistTooManyRangesError = BetaIPAllowlistTooManyRangesError;
IPAllowlist.BetaIPAllowlistWouldLockOutError = BetaIPAllowlistWouldLockOutError;
IPAllowlist.BetaIPAllowlistChangesDisabledError = BetaIPAllowlistChangesDisabledError;
IPAllowlist.BetaIPAllowlistBusyError = BetaIPAllowlistBusyError;
IPAllowlist.BetaIPAllowlistVersionMismatchError = BetaIPAllowlistVersionMismatchError;

export declare namespace IPAllowlist {
  export {
    BetaIPAllowlistCannotRemoveLastRangeError as BetaIPAllowlistCannotRemoveLastRangeError,
    BetaIPAllowlistDuplicateRangeError as BetaIPAllowlistDuplicateRangeError,
    BetaIPAllowlistRangeTooBroadError as BetaIPAllowlistRangeTooBroadError,
    BetaIPAllowlistTooManyChangesError as BetaIPAllowlistTooManyChangesError,
    BetaIPAllowlistTooManyRangesError as BetaIPAllowlistTooManyRangesError,
    BetaIPAllowlistWouldLockOutError as BetaIPAllowlistWouldLockOutError,
    BetaIPAllowlistChangesDisabledError as BetaIPAllowlistChangesDisabledError,
    BetaIPAllowlistBusyError as BetaIPAllowlistBusyError,
    BetaIPAllowlistVersionMismatchError as BetaIPAllowlistVersionMismatchError,
    type BetaIPAllowlist as BetaIPAllowlist,
    type BetaIPAllowlistAdminAccess as BetaIPAllowlistAdminAccess,
    type BetaIPAllowlistAdminAccessAnyAddress as BetaIPAllowlistAdminAccessAnyAddress,
    type BetaIPAllowlistAdminAccessListedAddressesOnly as BetaIPAllowlistAdminAccessListedAddressesOnly,
    type BetaIPAllowlistBusyErrorDetails as BetaIPAllowlistBusyErrorDetails,
    type BetaIPAllowlistCannotRemoveLastRangeErrorDetails as BetaIPAllowlistCannotRemoveLastRangeErrorDetails,
    type BetaIPAllowlistChangesDisabledErrorDetails as BetaIPAllowlistChangesDisabledErrorDetails,
    type BetaIPAllowlistDuplicateRangeErrorDetails as BetaIPAllowlistDuplicateRangeErrorDetails,
    type BetaIPAllowlistEnforcement as BetaIPAllowlistEnforcement,
    type BetaIPAllowlistEnforcementDisabled as BetaIPAllowlistEnforcementDisabled,
    type BetaIPAllowlistEnforcementEnabled as BetaIPAllowlistEnforcementEnabled,
    type BetaIPAllowlistRangeTooBroadErrorDetails as BetaIPAllowlistRangeTooBroadErrorDetails,
    type BetaIPAllowlistTooManyChangesErrorDetails as BetaIPAllowlistTooManyChangesErrorDetails,
    type BetaIPAllowlistTooManyRangesErrorDetails as BetaIPAllowlistTooManyRangesErrorDetails,
    type BetaIPAllowlistVersionMismatchErrorDetails as BetaIPAllowlistVersionMismatchErrorDetails,
    type BetaIPAllowlistWouldLockOutErrorDetails as BetaIPAllowlistWouldLockOutErrorDetails,
    type IPAllowlistRetrieveParams as IPAllowlistRetrieveParams,
    type IPAllowlistUpdateParams as IPAllowlistUpdateParams,
  };
}

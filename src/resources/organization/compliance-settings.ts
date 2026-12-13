import { APIResource } from '../../core/resource';
import { APIPromise } from '../../core/api-promise';
import { BadRequestError } from '../../core/error';
import { RequestOptions } from '../../internal/request-options';
import { startApiCallSpan } from '../../internal/tracing';

/**
 * The Compliance API can't be disabled because the organization has a feature that
 * requires it. The error message says which feature. For help, contact Anthropic
 * support.
 */
export class ComplianceAPIInUseError extends BadRequestError {
  declare readonly errorCode: 'compliance_api_in_use';
  declare readonly details: ComplianceAPIInUseErrorDetails;

  /** @internal */
  static override readonly _errorName: string = 'ComplianceAPIInUseError';
}

export class ComplianceSettings extends APIResource {
  /**
   * Retrieve your organization's Compliance Settings.
   *
   * Compliance Settings is a singleton resource: there is exactly one per
   * organization, addressed without an identifier. The `state` field reflects
   * whether the Compliance API is enabled. An organization with a parent
   * organization reads the state inherited from the parent's configuration.
   *
   * @example
   * ```ts
   * const organizationComplianceSettings =
   *   await client.organization.complianceSettings.retrieve();
   * ```
   */
  retrieve(options?: RequestOptions): APIPromise<OrganizationComplianceSettings> {
    return this._client.get('/v1/organizations/compliance_settings', {
      ...options,
      __span: startApiCallSpan(this._client, 'anthropic.organization.compliance_settings.retrieve', options, {
        route: '/v1/organizations/compliance_settings',
      }),
    });
  }

  /**
   * Update your organization's Compliance Settings.
   *
   * Setting `state` to `enabled` turns on the Compliance API and begins capturing
   * organization activity events. Setting it to `disabled` turns both off. Access
   * Transparency events are an exception: they are still captured while the
   * Compliance API is disabled, and the Compliance API activity feed returns them
   * once it is enabled again. `state` reflects whether the Compliance API is
   * enabled.
   *
   * A request that sets `state` to its current value succeeds and leaves the
   * resource unchanged. Automated provisioning never disables compliance settings.
   *
   * A `disabled` request that would turn the Compliance API off can be refused with
   * a 400 error (`error_code` `compliance_api_in_use`) if the organization has a
   * feature that requires it. The error message says which feature.
   *
   * @throws {ComplianceAPIInUseError}
   * @throws {SandboxEgressRestrictedError}
   *
   * @example
   * ```ts
   * const organizationComplianceSettings =
   *   await client.organization.complianceSettings.update({
   *     state: { type: 'enabled' },
   *   });
   * ```
   */
  update(
    body: ComplianceSettingUpdateParams,
    options?: RequestOptions,
  ): APIPromise<OrganizationComplianceSettings> {
    return this._client.post('/v1/organizations/compliance_settings', {
      body,
      ...options,
      __span: startApiCallSpan(this._client, 'anthropic.organization.compliance_settings.update', options, {
        route: '/v1/organizations/compliance_settings',
      }),
    });
  }
}

/**
 * The Compliance API can't be disabled because the organization has a feature that
 * requires it. The error message says which feature. For help, contact Anthropic
 * support.
 */
export interface ComplianceAPIInUseErrorDetails {
  error_code: 'compliance_api_in_use';
}

export type ComplianceSettingsState = ComplianceSettingsStateEnabled | ComplianceSettingsStateDisabled;

export interface ComplianceSettingsStateDisabled {
  type: 'disabled';
}

export interface ComplianceSettingsStateDisabledParam {
  type: 'disabled';
}

export interface ComplianceSettingsStateEnabled {
  type: 'enabled';
}

export interface ComplianceSettingsStateEnabledParam {
  type: 'enabled';
}

export type ComplianceSettingsStateParam =
  | ComplianceSettingsStateEnabledParam
  | ComplianceSettingsStateDisabledParam;

export interface OrganizationComplianceSettings {
  /**
   * Whether the Compliance API is enabled for this organization.
   */
  state: ComplianceSettingsState;

  type: 'compliance_settings';
}

export interface ComplianceSettingUpdateParams {
  /**
   * Desired state. Accepts the string shorthand "enabled" or "disabled" in place of
   * the object form; the response always returns the canonical object form.
   */
  state: ComplianceSettingsStateParam;
}

ComplianceSettings.ComplianceAPIInUseError = ComplianceAPIInUseError;

export declare namespace ComplianceSettings {
  export {
    ComplianceAPIInUseError as ComplianceAPIInUseError,
    type ComplianceAPIInUseErrorDetails as ComplianceAPIInUseErrorDetails,
    type ComplianceSettingsState as ComplianceSettingsState,
    type ComplianceSettingsStateDisabled as ComplianceSettingsStateDisabled,
    type ComplianceSettingsStateDisabledParam as ComplianceSettingsStateDisabledParam,
    type ComplianceSettingsStateEnabled as ComplianceSettingsStateEnabled,
    type ComplianceSettingsStateEnabledParam as ComplianceSettingsStateEnabledParam,
    type ComplianceSettingsStateParam as ComplianceSettingsStateParam,
    type OrganizationComplianceSettings as OrganizationComplianceSettings,
    type ComplianceSettingUpdateParams as ComplianceSettingUpdateParams,
  };
}

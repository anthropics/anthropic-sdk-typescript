import { AnthropicError, CredentialsError } from './error';
import { getPlatformHeaders } from '../internal/detect-platform';
import { castToError } from '../internal/errors';
import { readEnv } from '../internal/utils';
import { decodeUTF8 } from '../internal/utils/bytes';
import type { TrustedPath } from '../internal/secure-fs/node';

/** Current schema version written to `configs/<profile>.json`. Absent on read ⇒ "1.0". */
export const CONFIG_FILE_VERSION = '1.0';
/** Current schema version written to `credentials/<profile>.json`. Absent on read ⇒ "1.0". */
export const CREDENTIALS_FILE_VERSION = '1.0';

/**
 * Authentication-mode-specific configuration. On the wire (configs/<profile>.json)
 * this is a flat JSON object under the top-level `authentication` key — `type`,
 * `credentials_path`, and the variant-specific fields all sit at the same level.
 *
 * Unknown fields are silently ignored for forward compatibility. Unknown
 * authentication types are rejected because the SDK has no way to resolve
 * credentials for them.
 */
export type AuthenticationInfo = {
  /**
   * Filesystem path to the credentials JSON that stores access/refresh tokens.
   * Defaults to `<config_dir>/credentials/<profile>.json` when omitted.
   */
  credentials_path?: string | undefined;
} & (
  | {
      type: 'oidc_federation';
      /** Tagged ID (`fdrl_...`) of the federation rule. Required. */
      federation_rule_id: string;
      /** Optional `svac_...` expected-target check. */
      service_account_id?: string | undefined;
      identity_token?:
        | {
            source: 'file';
            path: string;
          }
        | undefined;
      /** Display-only; the SDK does not send this on the jwt-bearer exchange. */
      scope?: string | undefined;
    }
  | {
      type: 'user_oauth';
      /** OAuth client ID for refresh. Empty → access token is treated as static. */
      client_id?: string | undefined;
      /** Display-only; the SDK does not send this on refresh. */
      scope?: string | undefined;
      /** Console URL the profile was created against. Display-only. */
      console_url?: string | undefined;
    }
);

export type AnthropicConfig = {
  version?: string;
  authentication: AuthenticationInfo;
  base_url?: string | undefined;
  organization_id?: string | undefined;
  workspace_id?: string | undefined;
};

export type AnthropicCredentials = {
  version?: string;
  type: 'oauth_token';
  access_token: string;
  expires_at?: number;
  refresh_token?: string;
  scope?: string;
  organization_uuid?: string;
  organization_name?: string;
  account_email?: string;
};

/**
 * Loads the Anthropic configuration from a profile or the environment.
 *
 * Returns `null` when running in a browser or no configuration can be resolved.
 * Throws a {@link CredentialsError} for a file that another user can change.
 *
 * **Resolution order** (first match wins):
 *   1. The profile the `profile` argument names. Nothing below is tried, so
 *      the result is `null` when that profile does not exist.
 *   2. The profile the `ANTHROPIC_PROFILE` environment variable names. Nothing
 *      below is tried, and an {@link AnthropicError} is thrown when that
 *      profile does not exist.
 *   3. An `oidc_federation` config synthesized entirely from environment
 *      variables, when `ANTHROPIC_FEDERATION_RULE_ID`,
 *      `ANTHROPIC_ORGANIZATION_ID` and one of `ANTHROPIC_IDENTITY_TOKEN_FILE`
 *      and `ANTHROPIC_IDENTITY_TOKEN` are set. No profile is read.
 *   4. The active profile: the one the `<config_dir>/active_config` file
 *      names, otherwise `"default"`.
 *   5. The config of step 3 without an identity token, when the first two of
 *      its variables are set. Otherwise the result is `null`.
 *
 * `ANTHROPIC_CONFIG_DIR` sets `<config_dir>`. It does not select a profile.
 *
 * **Config resolution:**
 *   - A profile is loaded from `<config_dir>/configs/<profile>.json`, and
 *     missing fields are filled from environment variables. Values present
 *     in the file take precedence — env vars only fill gaps:
 *       - `ANTHROPIC_BASE_URL` → `base_url`
 *       - `ANTHROPIC_ORGANIZATION_ID` → `organization_id`
 *       - `ANTHROPIC_WORKSPACE_ID` → `workspace_id`
 *       - `ANTHROPIC_SCOPE` → `authentication.scope`
 *       - `ANTHROPIC_FEDERATION_RULE_ID` → `authentication.federation_rule_id` (oidc_federation)
 *       - `ANTHROPIC_IDENTITY_TOKEN_FILE` → `authentication.identity_token` (oidc_federation)
 *       - `ANTHROPIC_SERVICE_ACCOUNT_ID` → `authentication.service_account_id` (oidc_federation)
 */
export const loadConfig = async (profile?: string): Promise<AnthropicConfig | null> => {
  return (await loadConfigWithSource(profile))?.config ?? null;
};

/**
 * Source-tagged result of {@link loadConfigWithSource}. `fromFile` is `true`
 * when the config was loaded from `<config_dir>/configs/<profile>.json`; `false`
 * when it was synthesized purely from environment variables.
 *
 * The credential chain uses this distinction to decide whether to back the
 * federation exchange with a disk cache: file-backed profiles get a cache at
 * `<config_dir>/credentials/<profile>.json`, env-only configs do not.
 */
export type LoadedConfig = { config: AnthropicConfig; fromFile: boolean };

/**
 * Same as {@link loadConfig}, but also reports whether the config was loaded
 * from a profile file on disk (`fromFile: true`) or synthesized entirely from
 * environment variables (`fromFile: false`).
 */
export const loadConfigWithSource = async (profile?: string): Promise<LoadedConfig | null> => {
  const rootConfigPath = await getRootConfigPath();
  if (rootConfigPath === null) {
    return null;
  }

  const namedInEnv = profile == null && readEnv('ANTHROPIC_PROFILE') != null;
  let fromEnv: LoadedConfig | null = null;
  if (profile == null && !namedInEnv) {
    const organizationId = readEnv('ANTHROPIC_ORGANIZATION_ID');
    const identityTokenFile = readEnv('ANTHROPIC_IDENTITY_TOKEN_FILE');
    const federationRuleId = readEnv('ANTHROPIC_FEDERATION_RULE_ID');
    if (federationRuleId && organizationId) {
      fromEnv = {
        fromFile: false,
        config: {
          organization_id: organizationId,
          // A defaulted-but-empty CI variable (`ANTHROPIC_WORKSPACE_ID=""`) is
          // treated as unset — readEnv coerces empty to undefined, and the body
          // builder's truthy check skips it — so `"workspace_id": ""` never goes
          // on the wire.
          workspace_id: readEnv('ANTHROPIC_WORKSPACE_ID'),
          base_url: readEnv('ANTHROPIC_BASE_URL'),
          authentication: {
            type: 'oidc_federation',
            federation_rule_id: federationRuleId,
            service_account_id: readEnv('ANTHROPIC_SERVICE_ACCOUNT_ID'),
            identity_token: identityTokenFile ? { source: 'file', path: identityTokenFile } : undefined,
            scope: readEnv('ANTHROPIC_SCOPE'),
          },
        },
      };
      if (identityTokenFile || readEnv('ANTHROPIC_IDENTITY_TOKEN')) {
        return fromEnv;
      }
    }
  }

  const profileName = profile ?? (await getActiveProfileName());
  if (profileName === null) {
    return null;
  }

  const configFile = rootConfigPath.child('configs').child(`${profileName}.json`);
  const configPath = configFile.value;
  const configRaw = await readConfig(configFile);
  if (configRaw === undefined) {
    if (namedInEnv) {
      throw new AnthropicError(
        `ANTHROPIC_PROFILE names the profile "${profileName}", but ${configPath} does not exist. ` +
          'Set ANTHROPIC_PROFILE to a profile that exists, or unset it.',
      );
    }
    return fromEnv;
  }

  let config: AnthropicConfig;
  try {
    config = JSON.parse(configRaw);
  } catch (err) {
    throw new Error(`failed to parse config file ${configPath}: ${err}`);
  }
  if (!config.authentication) {
    throw new Error(`config file ${configPath} is missing "authentication"`);
  }
  const authType = config.authentication.type;
  if (authType !== 'oidc_federation' && authType !== 'user_oauth') {
    throw new Error(`authentication.type "${authType}" is not a known authentication type`);
  }

  // File values are authoritative; env vars only fill fields the file left unset.
  config.organization_id ??= readEnv('ANTHROPIC_ORGANIZATION_ID');
  config.workspace_id ??= readEnv('ANTHROPIC_WORKSPACE_ID');
  config.base_url ??= readEnv('ANTHROPIC_BASE_URL');
  config.authentication.scope ??= readEnv('ANTHROPIC_SCOPE');

  if (config.authentication.type === 'oidc_federation') {
    if (!config.authentication.identity_token) {
      const identityTokenFile = readEnv('ANTHROPIC_IDENTITY_TOKEN_FILE');
      if (identityTokenFile) {
        config.authentication.identity_token = {
          source: 'file',
          path: identityTokenFile,
        };
      }
    }

    // Unlike siblings using `??= readEnv()` (which leaves `undefined`), coerce
    // to '' so the type stays `string` (always set). The downstream required
    // check in credential-chain rejects empty, so semantics match but types are
    // cleaner.
    if (!config.authentication.federation_rule_id) {
      config.authentication.federation_rule_id = readEnv('ANTHROPIC_FEDERATION_RULE_ID') ?? '';
    }
    config.authentication.service_account_id ??= readEnv('ANTHROPIC_SERVICE_ACCOUNT_ID');
  }

  return { config, fromFile: true };
};

/**
 * Loads the credential material for the active profile.
 *
 * Returns the parsed credentials or `null` when running in a browser or
 * no credentials file can be found. Throws a {@link CredentialsError} for a
 * file that another user can access.
 *
 * **Profile resolution** (first match wins):
 *   1. `ANTHROPIC_PROFILE` environment variable
 *   2. Contents of `<config_dir>/active_config` file
 *   3. `"default"`
 *
 * **Credentials path resolution** (first match wins):
 *   1. `authentication.credentials_path` from the active profile's config (via {@link loadConfig})
 *   2. `<config_dir>/credentials/<profile>.json`
 */
export const loadCredentials = async (): Promise<AnthropicCredentials | null> => {
  const profile = (await getActiveProfileName()) ?? undefined;
  const config = await loadConfig(profile);
  const credentialsPath = await getCredentialsPath(config, profile);
  if (!credentialsPath) {
    return null;
  }

  const { readSecretFile, TrustedPath } = await import('../internal/secure-fs/node');
  let raw: Uint8Array | undefined;
  try {
    raw = await readSecretFile(TrustedPath.trust(credentialsPath));
  } catch (err) {
    throw new CredentialsError(`failed to read credentials file: ${castToError(err).message}`, {
      cause: err,
    });
  }
  if (!raw) {
    return null;
  }

  let creds: AnthropicCredentials;
  try {
    creds = JSON.parse(decodeUTF8(raw));
  } catch {
    // The parse error quotes the file.
    throw new Error(`credentials file ${credentialsPath} is not valid JSON`);
  }
  if (creds.type && creds.type !== 'oauth_token') {
    throw new Error(
      `credentials file ${credentialsPath} has unsupported type "${creds.type}" (want "oauth_token")`,
    );
  }
  return creds;
};

/**
 * Resolves the credentials file path for the given config.
 *
 * Uses `authentication.credentials_path` from the config if set, otherwise
 * falls back to `<config_dir>/credentials/<profile>.json`.
 *
 * Returns `null` when running in a browser or the path cannot be resolved.
 */
export const getCredentialsPath = async (
  config: AnthropicConfig | null,
  profile?: string,
): Promise<string | null> => {
  if (config?.authentication.credentials_path) {
    return config.authentication.credentials_path;
  }

  const rootConfigPath = await getRootConfigPath();
  if (!rootConfigPath) {
    return null;
  }

  const profileName = profile ?? (await getActiveProfileName());
  if (!profileName) {
    return null;
  }

  return rootConfigPath.child('credentials').child(`${profileName}.json`).value;
};

const getRootConfigPath = async (): Promise<TrustedPath | null> => {
  if (!supportsLocalConfigFiles()) {
    return null;
  }

  const { TrustedPath } = await import('../internal/secure-fs/node');

  const configDir = readEnv('ANTHROPIC_CONFIG_DIR');
  if (configDir) {
    return TrustedPath.trust(configDir);
  }

  const os = getPlatformHeaders()['X-Stainless-OS'];
  if (os === 'Windows') {
    const appData = readEnv('APPDATA');
    if (appData) {
      return TrustedPath.trust(appData).child('Anthropic');
    }
    const userProfile = readEnv('USERPROFILE');
    if (userProfile) {
      return TrustedPath.trust(userProfile).child('AppData').child('Roaming').child('Anthropic');
    }
    // No usable Windows config root — return null so callers fall through to
    // "no config available" rather than silently writing under C:\.
    return null;
  }

  const xdgConfigHome = readEnv('XDG_CONFIG_HOME');
  if (xdgConfigHome) {
    return TrustedPath.trust(xdgConfigHome).child('anthropic');
  }

  const home = readEnv('HOME');
  if (home) {
    return TrustedPath.trust(home).child('.config').child('anthropic');
  }
  return null;
};

const supportsLocalConfigFiles = (): boolean => {
  const runtime = getPlatformHeaders()['X-Stainless-Runtime'];
  return runtime === 'node' || runtime === 'deno';
};

const getActiveProfileName = async (): Promise<string | null> => {
  const rootConfigPath = await getRootConfigPath();
  if (!rootConfigPath) {
    return null;
  }

  const profileName = readEnv('ANTHROPIC_PROFILE');
  if (profileName) {
    return profileName;
  }

  return (await readConfig(rootConfigPath.child('active_config')))?.trim() || 'default';
};

const readConfig = async (path: TrustedPath): Promise<string | undefined> => {
  const { readConfigFile } = await import('../internal/secure-fs/node');
  try {
    const raw = await readConfigFile(path);
    return raw && decodeUTF8(raw);
  } catch (err) {
    throw new CredentialsError(`failed to read config file: ${castToError(err).message}`, { cause: err });
  }
};

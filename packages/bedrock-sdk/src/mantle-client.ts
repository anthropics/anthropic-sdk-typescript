import type { NullableHeaders } from './internal/headers';
import { buildHeaders } from './internal/headers';
import * as Errors from './core/error';
import { readEnv } from './internal/utils/env';
import { APIRequest, BaseAnthropic, ClientOptions } from '@anthropic-ai/sdk/client';
import * as Resources from '@anthropic-ai/sdk/resources/index';
import { VERSION } from '@anthropic-ai/sdk/version';
import { VERSION as PACKAGE_VERSION } from './version';
import { AwsCredentialIdentity, AwsCredentialIdentityProvider } from '@smithy/types';
import { getAuthHeaders } from './core/aws-auth';
import type { Middleware } from './core/middleware';
import { FinalRequestOptions } from './internal/request-options';
import { loggerFor } from './internal/utils/log';
import { TemporaryCredentialsCache } from './internal/utils/temporary-credentials';
import {
  isObj,
  rejectUnsupportedCredentials,
  safeJSON,
  type PlatformCredentials,
} from './internal/utils/values';

const DEFAULT_SERVICE_NAME = 'bedrock-mantle';
const USER_PROFILE_ID_HEADER = 'anthropic-user-profile-id';
const USER_PROFILE_ID_BODY_ENDPOINTS = new Set<string>([
  '/v1/messages',
  '/v1/messages?beta=true',
  '/v1/messages/count_tokens',
  '/v1/messages/count_tokens?beta=true',
]);

const CREDENTIALS: PlatformCredentials = {
  accepts: ['apiKey'],
  unsupportedOptionMessage: (option) =>
    `The \`${option}\` option is not supported by AnthropicBedrockMantle; authentication uses a Bedrock API key (\`apiKey\`) or AWS credentials (SigV4).`,
};

export interface BedrockMantleClientOptions extends ClientOptions {
  /**
   * AWS region for the Bedrock Mantle API.
   *
   * Resolved by precedence: `awsRegion` arg > `AWS_REGION` env var > `AWS_DEFAULT_REGION` env var.
   */
  awsRegion?: string | undefined;

  /**
   * API key for Bearer token authentication.
   *
   * Takes precedence over AWS credential options. If neither `apiKey` nor
   * AWS credentials are provided, falls back to the `AWS_BEARER_TOKEN_BEDROCK`
   * environment variable, then to `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`
   * from the environment, then to the default AWS credential chain. `null`
   * skips `AWS_BEARER_TOKEN_BEDROCK`.
   */
  apiKey?: string | null | undefined;

  /**
   * AWS access key ID for SigV4 authentication.
   *
   * Must be provided together with `awsSecretAccessKey`.
   */
  awsAccessKey?: string | null | undefined;

  /**
   * AWS secret access key for SigV4 authentication.
   *
   * Must be provided together with `awsAccessKey`.
   */
  awsSecretAccessKey?: string | null | undefined;

  /**
   * AWS session token for temporary credentials.
   */
  awsSessionToken?: string | null | undefined;

  /**
   * AWS named profile for credential resolution.
   *
   * When set, credentials are loaded from the AWS credential chain using this
   * profile (even if `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` are set in the
   * environment).
   */
  awsProfile?: string | undefined;

  /**
   * Custom provider chain resolver for AWS credentials.
   * Useful for non-Node environments, like edge workers, where the default
   * credential provider chain may not work.
   *
   * Called for every request, and the client doesn't cache what it returns. Without it,
   * temporary credentials are reused until five minutes before they expire, or until a 401 or 403.
   */
  providerChainResolver?: (() => Promise<AwsCredentialIdentityProvider>) | null;

  /**
   * Skip authentication for requests. This is useful when you have a gateway
   * or proxy that handles authentication on your behalf.
   *
   * @default false
   */
  skipAuth?: boolean;
}

/**
 * API Client for interfacing with the Anthropic Bedrock Mantle API.
 *
 * This client uses SigV4 authentication with the `bedrock-mantle` service name
 * and targets `https://bedrock-mantle.{region}.api.aws/anthropic`.
 *
 * Only the `messages` and `beta.messages` resources are supported.
 */
export class AnthropicBedrockMantle extends BaseAnthropic {
  /** @internal */
  override _genAIProviderName = 'aws.bedrock';

  /** @internal */
  override _instrumentationScope() {
    return { platform: 'bedrock', version: PACKAGE_VERSION };
  }

  messages: Resources.Messages = new Resources.Messages(this);
  beta: MantleBetaResource = makeMantleBetaResource(this);

  awsRegion: string | undefined;
  awsAccessKey: string | null;
  awsSecretAccessKey: string | null;
  awsSessionToken: string | null;
  awsProfile: string | null;
  providerChainResolver: (() => Promise<AwsCredentialIdentityProvider>) | null;
  skipAuth: boolean = false;

  private _useSigV4: boolean;
  #credentialsCache = new TemporaryCredentialsCache<AwsCredentialIdentity>();

  /**
   * API Client for interfacing with the Anthropic Bedrock Mantle API.
   *
   * Auth is resolved by precedence: `apiKey` constructor arg > explicit AWS
   * credentials > `awsProfile` > `AWS_BEARER_TOKEN_BEDROCK` env var >
   * `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` env vars > default AWS
   * credential chain. The `authToken`, `credentials`, `config`, and `profile`
   * options throw an `AnthropicError`.
   *
   * @param {string | undefined} [opts.apiKey] - API key for Bearer token authentication.
   * @param {string | null | undefined} [opts.awsAccessKey] - AWS access key ID for SigV4 authentication.
   * @param {string | null | undefined} [opts.awsSecretAccessKey] - AWS secret access key for SigV4 authentication.
   * @param {string | null | undefined} [opts.awsSessionToken] - AWS session token for temporary credentials.
   * @param {string | undefined} [opts.awsProfile] - AWS named profile for credential resolution.
   * @param {string | undefined} [opts.awsRegion] - AWS region. Resolved by precedence: arg > `AWS_REGION` env > `AWS_DEFAULT_REGION` env.
   * @param {(() => Promise<AwsCredentialIdentityProvider>) | null} [opts.providerChainResolver] - Custom provider chain resolver for AWS credentials.
   * @param {string} [opts.baseURL=process.env['ANTHROPIC_BEDROCK_MANTLE_BASE_URL'] ?? https://bedrock-mantle.{awsRegion}.api.aws/anthropic] - Override the default base URL for the API.
   * @param {number} [opts.timeout=10 minutes] - The maximum amount of time (in milliseconds) the client will wait for a response before timing out.
   * @param {MergedRequestInit} [opts.fetchOptions] - Additional `RequestInit` options to be passed to `fetch` calls.
   * @param {Fetch} [opts.fetch] - Specify a custom `fetch` function implementation.
   * @param {number} [opts.maxRetries=2] - The maximum number of times the client will retry a request.
   * @param {HeadersLike} opts.defaultHeaders - Default headers to include with every request to the API.
   * @param {Record<string, string | undefined>} opts.defaultQuery - Default query parameters to include with every request to the API.
   * @param {boolean} [opts.dangerouslyAllowBrowser=false] - By default, client-side use of this library is not allowed, as it risks exposing your secret API credentials to attackers.
   * @param {boolean} [opts.skipAuth=false] - Skip authentication for requests. This is useful when you have a gateway or proxy that handles authentication on your behalf.
   */
  constructor({
    awsRegion,
    baseURL,
    apiKey,
    awsAccessKey = null,
    awsSecretAccessKey = null,
    awsSessionToken = null,
    awsProfile,
    providerChainResolver = null,
    skipAuth = false,
    ...opts
  }: BedrockMantleClientOptions = {}) {
    rejectUnsupportedCredentials(opts, CREDENTIALS);

    // Region resolution: arg > AWS_REGION env > AWS_DEFAULT_REGION env
    const resolvedRegion = awsRegion ?? readEnv('AWS_REGION') ?? readEnv('AWS_DEFAULT_REGION');

    const explicitBaseURL = baseURL ?? readEnv('ANTHROPIC_BEDROCK_MANTLE_BASE_URL');
    const resolvedBaseURL =
      explicitBaseURL ??
      (resolvedRegion ? `https://bedrock-mantle.${resolvedRegion}.api.aws/anthropic` : undefined);

    if (!resolvedBaseURL) {
      throw new Errors.AnthropicError(
        'No AWS region or base URL found. Set `awsRegion` in the constructor, the `AWS_REGION` / `AWS_DEFAULT_REGION` environment variable, or provide a `baseURL` / `ANTHROPIC_BEDROCK_MANTLE_BASE_URL` environment variable.',
      );
    }

    // Precedence-based auth resolution:
    // 1. apiKey constructor arg
    // 2. awsAccessKey/awsSecretAccessKey constructor args (SigV4)
    // 3. awsProfile constructor arg (SigV4)
    // 4. AWS_BEARER_TOKEN_BEDROCK env var, unless `apiKey` is `null`: that clears
    //    the key, as in `withOptions({ apiKey: null })`
    // 5. Default AWS credential chain (SigV4)
    const hasExplicitApiKey = apiKey != null;
    const hasPartialAwsCreds = (awsAccessKey != null) !== (awsSecretAccessKey != null);
    if (hasPartialAwsCreds) {
      throw new Errors.AnthropicError(
        '`awsAccessKey` and `awsSecretAccessKey` must be provided together. You provided only one.',
      );
    }
    const hasExplicitAwsCreds = awsAccessKey != null && awsSecretAccessKey != null;
    const hasAwsProfile = awsProfile != null;

    let resolvedApiKey: string | undefined;
    if (hasExplicitApiKey) {
      resolvedApiKey = apiKey;
    } else if (apiKey === undefined && !hasExplicitAwsCreds && !hasAwsProfile) {
      resolvedApiKey = readEnv('AWS_BEARER_TOKEN_BEDROCK') ?? undefined;
    }

    super({
      apiKey: resolvedApiKey ?? null,
      authToken: null,
      baseURL: resolvedBaseURL,
      ...opts,
    });
    if (explicitBaseURL === undefined) {
      this._baseURLIsExplicit = false;
      this._options.baseURL = undefined;
    }

    this.awsRegion = resolvedRegion;
    this.awsAccessKey = awsAccessKey;
    this.awsSecretAccessKey = awsSecretAccessKey;
    this.awsSessionToken = awsSessionToken;
    this.awsProfile = awsProfile ?? null;
    this.providerChainResolver = providerChainResolver;
    this.skipAuth = skipAuth;
    this._useSigV4 = resolvedApiKey == null;
  }

  /**
   * Create a new client instance re-using the same options given to the
   * current client, including the AWS ones, with optional overriding.
   */
  override withOptions(options: Partial<BedrockMantleClientOptions>): this {
    // AWS credentials are replaced as a whole, so that new keys are never
    // signed with the old session token.
    const replacesAWSCredentials =
      options.awsAccessKey != null ||
      options.awsSecretAccessKey != null ||
      options.awsSessionToken != null ||
      options.awsProfile != null ||
      options.providerChainResolver != null;
    const client = super.withOptions({
      awsRegion: this.awsRegion,
      skipAuth: this.skipAuth,
      ...(replacesAWSCredentials ?
        {}
      : {
          awsAccessKey: this.awsAccessKey,
          awsSecretAccessKey: this.awsSecretAccessKey,
          awsSessionToken: this.awsSessionToken,
          awsProfile: this.awsProfile ?? undefined,
          providerChainResolver: this.providerChainResolver,
        }),
      ...options,
    });
    client.#credentialsCache = this.#credentialsCache;
    return client;
  }

  protected override async authHeaders(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {
    if (this.skipAuth) {
      return undefined;
    }

    if (!this._useSigV4) {
      // API key / bearer token mode — use Authorization: Bearer header
      return buildHeaders([{ Authorization: `Bearer ${this.apiKey}` }]);
    }

    // SigV4 mode — auth is handled in prepareRequest since it needs the full request
    return undefined;
  }

  protected override validateHeaders(): void {
    // Auth validation is handled in the constructor and the backend middleware
  }

  // Auth is the Mantle API key or SigV4 only; never resolve unrelated local
  // Anthropic credentials (which could also supply a base URL).
  protected override _shouldResolveDefaultCredentials(): boolean {
    return false;
  }

  protected override getUserAgent(): string {
    return `AnthropicBedrockMantle/JS ${VERSION}`;
  }

  protected override backendMiddleware(): ReadonlyArray<Middleware> {
    return [
      async (request, next, ctx) => {
        const response = await next(
          await this.#signRequest(this.#moveUserProfileIDToBody(request, ctx.options)),
        );
        if (response.status === 401 || response.status === 403) {
          this.#credentialsCache.invalidate();
        }
        return response;
      },
    ];
  }

  // Mantle drops custom request headers, so it reads the user profile ID from the body.
  #moveUserProfileIDToBody(request: APIRequest, options: FinalRequestOptions | undefined): APIRequest {
    if (options?.method !== 'post' || !USER_PROFILE_ID_BODY_ENDPOINTS.has(options.path)) {
      return request;
    }

    const headers = new Headers(request.headers);
    const userProfileID = headers.get(USER_PROFILE_ID_HEADER);
    if (userProfileID == null || typeof request.body !== 'string') {
      return request;
    }

    const body = safeJSON(request.body);
    if (!isObj(body)) {
      return request;
    }

    headers.delete(USER_PROFILE_ID_HEADER);
    return { ...request, headers, body: JSON.stringify({ user_profile_id: userProfileID, ...body }) };
  }

  /**
   * SigV4-signs the request. Runs inside the user middleware chain, so the
   * signature always covers the final, middleware-mutated request.
   */
  async #signRequest(request: APIRequest): Promise<APIRequest> {
    if (this.skipAuth || !this._useSigV4) {
      return request;
    }

    const regionName = this.awsRegion;
    if (!regionName) {
      throw new Errors.AnthropicError(
        'No AWS region found. Set `awsRegion` in the constructor or the `AWS_REGION` / `AWS_DEFAULT_REGION` environment variable.',
      );
    }

    const headers = await getAuthHeaders(request, {
      url: request.url,
      regionName,
      serviceName: DEFAULT_SERVICE_NAME,
      awsAccessKey: this.awsAccessKey,
      awsSecretAccessKey: this.awsSecretAccessKey,
      awsSessionToken: this.awsSessionToken,
      awsProfile: this.awsProfile,
      providerChainResolver: this.providerChainResolver,
      logger: loggerFor(this),
      credentialsCache: this.#credentialsCache,
    });
    // Signed headers take precedence: the signature must match what goes
    // over the wire, so it can't be overridden by other header sources.
    return { ...request, headers: buildHeaders([request.headers, headers]).values };
  }
}

/**
 * Bedrock Mantle does not support models or non-messages beta resources.
 */
type MantleBetaResource = Pick<Resources.Beta, 'messages'>;

function makeMantleBetaResource(client: AnthropicBedrockMantle): MantleBetaResource {
  const { messages } = new Resources.Beta(client);
  return { messages };
}

import { APIRequest, BaseAnthropic, ClientOptions as CoreClientOptions } from '@anthropic-ai/sdk/client';
import * as Resources from '@anthropic-ai/sdk/resources/index';
import { Bedrock } from '@anthropic-ai/sdk/resources/beta/bedrock/bedrock';
import { VERSION } from '@anthropic-ai/sdk/version';
import { VERSION as PACKAGE_VERSION } from './version';
import { AwsCredentialIdentity, AwsCredentialIdentityProvider } from '@smithy/types';
import { toBase64 } from '@smithy/util-base64';
import { getAuthHeaders } from './core/auth';
import * as Errors from './core/error';
import { eventStreamToSSEResponse } from './core/streaming';
import type { Middleware } from './core/middleware';
import { encodeUTF8 } from './internal/utils/bytes';
import { readEnv } from './internal/utils/env';
import { FinalRequestOptions } from './internal/request-options';
import {
  isObj,
  rejectUnsupportedCredentials,
  safeJSON,
  type PlatformCredentials,
} from './internal/utils/values';
import type { NullableHeaders } from './internal/headers';
import { buildHeaders } from './internal/headers';
import { path } from './internal/utils/path';
import { loggerFor } from './internal/utils/log';
import { TemporaryCredentialsCache } from './internal/utils/temporary-credentials';

export { BaseAnthropic } from '@anthropic-ai/sdk/client';

const COUNT_TOKENS_PATH = '/v1/messages/count_tokens';
const MODEL_ENDPOINTS = new Set<string>([
  '/v1/messages',
  '/v1/messages?beta=true',
  COUNT_TOKENS_PATH,
  `${COUNT_TOKENS_PATH}?beta=true`,
]);
const USER_PROFILE_ID_HEADER = 'anthropic-user-profile-id';

const CREDENTIALS: PlatformCredentials = {
  accepts: ['apiKey'],
  unsupportedOptionMessage: (option) =>
    `The \`${option}\` option is not supported by AnthropicBedrock; authentication uses a Bedrock API key (\`apiKey\`) or AWS credentials (SigV4).`,
};

export type ClientOptions = Omit<CoreClientOptions, 'apiKey' | 'authToken'> & {
  /**
   * Defaults to process.env['AWS_BEARER_TOKEN_BEDROCK']. `null` skips the
   * variable, so the client signs with AWS credentials.
   */
  apiKey?: string | null | undefined;

  awsSecretKey?: string | null | undefined;
  awsAccessKey?: string | null | undefined;

  /**
   * Defaults to process.env['AWS_REGION'].
   */
  awsRegion?: string | undefined;
  awsSessionToken?: string | null | undefined;
  skipAuth?: boolean;

  /**
   * Custom provider chain resolver for AWS credentials. Useful for non-Node environments, like edge workers, where the default credential provider chain may not work.
   *
   * Called for every request, and the client doesn't cache what it returns. Without it,
   * temporary credentials are reused until five minutes before they expire, or until a 401 or 403.
   */
  providerChainResolver?: (() => Promise<AwsCredentialIdentityProvider>) | null;
};

type BothStaticCreds = {
  awsAccessKey: string;
  awsSecretKey: string;
  awsSessionToken?: string | null | undefined;
};

type NoStaticCreds = {
  awsAccessKey?: null | undefined;
  awsSecretKey?: null | undefined;
  awsSessionToken?: null | undefined;
};

type AccessOnly = {
  awsAccessKey: string;
  awsSecretKey?: null | undefined;
  awsSessionToken?: string | null | undefined;
};

type SecretOnly = {
  awsSecretKey: string;
  awsAccessKey?: null | undefined;
  awsSessionToken?: string | null | undefined;
};

/** API Client for interfacing with the Anthropic Bedrock API. */
export class AnthropicBedrock extends BaseAnthropic {
  /** @internal */
  override _genAIProviderName = 'aws.bedrock';

  /** @internal */
  override _instrumentationScope() {
    return { platform: 'bedrock', version: PACKAGE_VERSION };
  }

  awsSecretKey: string | null;
  awsAccessKey: string | null;
  awsRegion: string;
  awsSessionToken: string | null;
  skipAuth: boolean = false;
  providerChainResolver: (() => Promise<AwsCredentialIdentityProvider>) | null;

  #credentialsCache = new TemporaryCredentialsCache<AwsCredentialIdentity>();

  constructor(opts: ClientOptions & BothStaticCreds);
  constructor(opts?: ClientOptions & NoStaticCreds);

  /**
   * @deprecated Passing only `awsAccessKey` without `awsSecretKey` is deprecated.
   * Provide both keys, or provide neither and rely on the AWS credential provider chain.
   */
  constructor(opts: ClientOptions & AccessOnly);

  /**
   * @deprecated Passing only `awsSecretKey` without `awsAccessKey` is deprecated.
   * Provide both keys, or provide neither and rely on the AWS credential provider chain.
   */
  constructor(opts: ClientOptions & SecretOnly);

  /**
   * API Client for interfacing with the Anthropic Bedrock API.
   *
   * Auth is resolved by precedence: `apiKey` constructor arg >
   * `AWS_BEARER_TOKEN_BEDROCK` env var > explicit AWS credentials >
   * `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` env vars > default AWS
   * credential chain. The `authToken`, `credentials`, `config`, and `profile`
   * options throw an `AnthropicError`.
   *
   * @param {string | null | undefined} [opts.awsSecretKey]
   * @param {string | null | undefined} [opts.awsAccessKey]
   * @param {string | undefined} [opts.awsRegion=process.env['AWS_REGION'] ?? us-east-1]
   * @param {string | null | undefined} [opts.awsSessionToken]
   * @param {(() => Promise<AwsCredentialIdentityProvider>) | null} [opts.providerChainResolver] - Custom provider chain resolver for AWS credentials. Useful for non-Node environments.
   * @param {string} [opts.baseURL=process.env['ANTHROPIC_BEDROCK_BASE_URL'] ?? https://bedrock-runtime.${this.awsRegion}.amazonaws.com] - Override the default base URL for the API. Every request goes to it, including those that otherwise go to `https://bedrock.${this.awsRegion}.amazonaws.com/anthropic`.
   * @param {number} [opts.timeout=10 minutes] - The maximum amount of time (in milliseconds) the client will wait for a response before timing out.
   * @param {MergedRequestInit} [opts.fetchOptions] - Additional `RequestInit` options to be passed to `fetch` calls.
   * @param {Fetch} [opts.fetch] - Specify a custom `fetch` function implementation.
   * @param {number} [opts.maxRetries=2] - The maximum number of times the client will retry a request.
   * @param {HeadersLike} opts.defaultHeaders - Default headers to include with every request to the API.
   * @param {Record<string, string | undefined>} opts.defaultQuery - Default query parameters to include with every request to the API.
   * @param {boolean} [opts.dangerouslyAllowBrowser=false] - By default, client-side use of this library is not allowed, as it risks exposing your secret API credentials to attackers.
   * @param {boolean} [opts.skipAuth=false] - Skip authentication for this request. This is useful if you have an internal proxy that handles authentication for you.
   */
  constructor({
    awsRegion = readEnv('AWS_REGION') ?? 'us-east-1',
    baseURL = readEnv('ANTHROPIC_BEDROCK_BASE_URL'),
    apiKey,
    awsSecretKey = null,
    awsAccessKey = null,
    awsSessionToken = null,
    providerChainResolver = null,
    ...opts
  }: ClientOptions = {}) {
    rejectUnsupportedCredentials(opts, CREDENTIALS);

    // `null` clears the key, as in `withOptions({ apiKey: null })`, and a copy of
    // a client that signs passes it too. Neither may go back to the environment.
    if (apiKey === undefined) {
      apiKey = readEnv('AWS_BEARER_TOKEN_BEDROCK');
    }

    const derivesBaseURL = baseURL === undefined;
    if (derivesBaseURL) baseURL = `https://bedrock-runtime.${awsRegion}.amazonaws.com`;

    // `?? null` / `null`, not `undefined`: `undefined` makes the base client
    // fall back to the ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN env vars,
    // which are not auth sources for Bedrock — the key would suppress SigV4
    // signing, and the token would be folded into the SigV4-signed request.
    super({ baseURL, ...opts, apiKey: apiKey ?? null, authToken: null });
    if (derivesBaseURL) {
      this._baseURLIsExplicit = false;
      this._options.baseURL = undefined;
    }

    const hasAccess = awsAccessKey != null;
    const hasSecret = awsSecretKey != null;
    if (hasAccess !== hasSecret) {
      loggerFor(this).warn(
        'Warning: Passing only one of `awsAccessKey` or `awsSecretKey` is deprecated. ' +
          'Please provide both keys, or provide neither and rely on the AWS credential provider chain.',
      );
    }

    this.awsSecretKey = awsSecretKey;
    this.awsAccessKey = awsAccessKey;
    this.awsRegion = awsRegion;
    this.awsSessionToken = awsSessionToken;
    this.skipAuth = opts.skipAuth ?? false;
    this.providerChainResolver = providerChainResolver;
  }

  messages: MessagesResource = makeMessagesResource(this);
  beta: BetaResource = makeBetaResource(this);

  /** Amazon Bedrock does not serve user profiles, so reading this throws. */
  get userProfiles(): never {
    return throwUserProfilesUnavailable();
  }

  /**
   * Create a new client instance re-using the same options given to the
   * current client, including the AWS ones, with optional overriding.
   */
  override withOptions(options: Partial<ClientOptions>): this {
    // AWS credentials are replaced as a whole, so that new keys are never
    // signed with the old session token.
    const replacesAWSCredentials =
      options.awsAccessKey != null ||
      options.awsSecretKey != null ||
      options.awsSessionToken != null ||
      options.providerChainResolver != null;
    const client = super.withOptions({
      awsRegion: this.awsRegion,
      ...(replacesAWSCredentials ?
        {}
      : {
          awsAccessKey: this.awsAccessKey,
          awsSecretKey: this.awsSecretKey,
          awsSessionToken: this.awsSessionToken,
          providerChainResolver: this.providerChainResolver,
        }),
      ...options,
    });
    client.#credentialsCache = this.#credentialsCache;
    return client;
  }

  override async buildRequest(
    options: FinalRequestOptions,
    props: { retryCount?: number } = {},
  ): ReturnType<BaseAnthropic['buildRequest']> {
    if (isBedrockOnly(options) && !this._baseURLIsExplicit) {
      options = {
        ...options,
        path: `https://bedrock.${this.awsRegion}.amazonaws.com/anthropic${options.path}`,
      };
    }
    return await super.buildRequest(options, props);
  }

  protected override validateHeaders() {
    // auth validation is handled in the backend middleware since it needs to be async
  }

  // Auth is the Bedrock bearer token or SigV4 only; never resolve unrelated
  // local Anthropic credentials (which could also supply a base URL).
  protected override _shouldResolveDefaultCredentials(): boolean {
    return false;
  }

  protected override getUserAgent(): string {
    return `AnthropicBedrock/JS ${VERSION}`;
  }

  protected override async authHeaders(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {
    // The bearer token (AWS_BEARER_TOKEN_BEDROCK) is the client's logical
    // credential, applied outside user middleware so middleware can observe
    // it; SigV4 is a backend credential transformation and happens inside,
    // in the backend middleware.
    return this.skipAuth ? undefined : super.authHeaders(opts);
  }

  protected override backendMiddleware(): ReadonlyArray<Middleware> {
    return [
      async (request, next, ctx) => {
        const response = await next(await this.#adaptRequest(request, ctx.options));
        if (response.status === 401 || response.status === 403) {
          this.#credentialsCache.invalidate();
        }
        return isCountTokensRequest(request, ctx.options) ?
            fromCountTokensResponse(response)
          : this.#adaptResponse(response);
      },
    ];
  }

  /**
   * Rewrites the canonical Anthropic-shaped request into Bedrock's wire shape
   * and SigV4-signs it. Runs inside the user middleware chain, so the
   * signature always covers the final, middleware-mutated request.
   */
  async #adaptRequest(request: APIRequest, options: FinalRequestOptions | undefined): Promise<APIRequest> {
    const url = new URL(request.url);
    const headers = new Headers(request.headers);
    // The runtime API takes the version and the betas from the body.
    const versionInBody = !isBedrockOnly(options);
    const version = headers.get('anthropic-version');
    if (versionInBody) headers.delete('anthropic-version');

    let parsedBody: Record<string, unknown> | undefined;
    if (typeof request.body === 'string' && versionInBody) {
      const parsed = safeJSON(request.body);
      if (isObj(parsed)) parsedBody = parsed;
    }

    if (parsedBody) {
      if (version && !parsedBody['anthropic_version']) {
        parsedBody['anthropic_version'] = version;
      }

      const betas = headers.get('anthropic-beta');
      if (betas != null && !parsedBody['anthropic_beta']) {
        // `Headers.get` joins multiple values with ', '
        parsedBody['anthropic_beta'] = betas.split(',').map((beta) => beta.trim());
      }
    }

    if (options && MODEL_ENDPOINTS.has(options.path) && options.method === 'post') {
      const canonicalPath = options.path.split('?')[0]!;

      const userProfileID = headers.get(USER_PROFILE_ID_HEADER);
      if (parsedBody && userProfileID != null) {
        headers.delete(USER_PROFILE_ID_HEADER);
        // Bedrock refuses the ID in a token count.
        if (canonicalPath !== COUNT_TOKENS_PATH && !('user_profile_id' in parsedBody)) {
          parsedBody['user_profile_id'] = userProfileID;
        }
      }

      // Rewrite by canonical-suffix replacement so base URLs with path
      // prefixes keep working. If middleware rewrote the path away from the
      // canonical shape, it took control of the wire shape: skip the rewrite
      // but still sign below.
      if (url.pathname.endsWith(canonicalPath)) {
        if (!parsedBody) {
          throw new Error(`Expected request body to be a JSON object for post ${canonicalPath}`);
        }

        const model = parsedBody['model'] as string;
        delete parsedBody['model'];

        const stream = parsedBody['stream'];
        delete parsedBody['stream'];

        let action = stream ? 'invoke-with-response-stream' : 'invoke';
        if (isCountTokensRequest(request, options)) {
          action = 'count-tokens';
          parsedBody = toCountTokensBody(parsedBody);
        }

        const prefix = url.pathname.slice(0, url.pathname.length - canonicalPath.length);
        url.pathname = prefix + path`/model/${model}/${action}`;
        // The canonical `?beta=true` marker has no meaning on Bedrock.
        url.searchParams.delete('beta');
      }
    }

    const adapted = { ...request, url: url.toString(), headers } as APIRequest;
    if (parsedBody) {
      adapted.body = JSON.stringify(parsedBody);
    }

    if (!this.skipAuth && !this.apiKey) {
      const regionName = this.awsRegion;
      if (!regionName) {
        throw new Error(
          'Expected `awsRegion` option to be passed to the client or the `AWS_REGION` environment variable to be present',
        );
      }

      const authHeaders = await getAuthHeaders(adapted, {
        url: adapted.url,
        regionName,
        awsAccessKey: this.awsAccessKey,
        awsSecretKey: this.awsSecretKey,
        awsSessionToken: this.awsSessionToken,
        fetchOptions: this.fetchOptions,
        providerChainResolver: this.providerChainResolver,
        logger: loggerFor(this),
        credentialsCache: this.#credentialsCache,
      });
      // Signed headers take precedence: the signature must match what goes
      // over the wire, so it can't be overridden by other header sources.
      adapted.headers = buildHeaders([adapted.headers, authHeaders]).values;
    }

    return adapted;
  }

  /**
   * Normalizes Bedrock's binary AWS EventStream framing back to the SSE
   * format the Anthropic API uses, so user middleware (and the client's own
   * parsing) observe canonical streaming responses.
   */
  #adaptResponse(response: Response): Response {
    // Match the wire content type positively so that anything else — plain
    // JSON, error bodies, or already-SSE responses from a gateway — passes
    // through untouched.
    if (
      response.body &&
      response.headers.get('content-type')?.includes('application/vnd.amazon.eventstream')
    ) {
      return eventStreamToSSEResponse(response);
    }
    return response;
  }
}

/** Whether a request counts tokens, and middleware didn't take over its wire shape. */
function isCountTokensRequest(request: APIRequest, options: FinalRequestOptions | undefined): boolean {
  return (
    options?.method === 'post' &&
    MODEL_ENDPOINTS.has(options.path) &&
    options.path.startsWith(COUNT_TOKENS_PATH) &&
    new URL(request.url).pathname.endsWith(COUNT_TOKENS_PATH)
  );
}

/** Turns the body of a token counting request into the one of Bedrock's CountTokens API. */
function toCountTokensBody(body: Record<string, unknown>): Record<string, unknown> {
  // Bedrock counts an InvokeModel body, and rejects one whose
  // `max_tokens` is missing or not above the thinking budget.
  const thinking = body['thinking'] as Resources.ThinkingConfigParam | undefined;
  const minimum = Math.max(1024, thinking?.type === 'enabled' ? thinking.budget_tokens + 1 : 0);
  const counted = { ...body, max_tokens: body['max_tokens'] ?? minimum };
  return { input: { invokeModel: { body: toBase64(encodeUTF8(JSON.stringify(counted))) } } };
}

/** Renames the `inputTokens` of Bedrock's CountTokens API to `input_tokens`. */
async function fromCountTokensResponse(response: Response): Promise<Response> {
  if (!response.ok) return response;

  const { inputTokens, ...rest } = (await response.json()) as Record<string, unknown>;
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  const normalized = new Response(JSON.stringify({ input_tokens: inputTokens, ...rest }), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  Object.defineProperty(normalized, 'url', { value: response.url });
  return normalized;
}

/**
 * The Bedrock API does not currently support the Batch API.
 */
type MessagesResource = Omit<Resources.Messages, 'batches'>;

function makeMessagesResource(client: AnthropicBedrock): MessagesResource {
  const resource = new Resources.Messages(client);

  // @ts-expect-error we're deleting non-optional properties
  delete resource.batches;

  return resource;
}

/**
 * The Bedrock API does not currently support prompt caching, the Batch API, user profiles or the Admin API.
 *
 * The resources of `Bedrock` replace their first-party namesakes, because Amazon Bedrock accepts and returns different fields.
 */
type BetaResource = Omit<
  Resources.Beta,
  'promptCaching' | 'messages' | 'userProfiles' | 'organization' | keyof Bedrock
> &
  Bedrock & {
    messages: Omit<Resources.Beta['messages'], 'batches'>;
  };

function makeBetaResource(client: AnthropicBedrock): BetaResource {
  const resource = new Resources.Beta(client);

  // @ts-expect-error we're deleting non-optional properties
  delete resource.promptCaching;

  // @ts-expect-error we're deleting non-optional properties
  delete resource.messages.batches;

  Object.defineProperty(resource, 'userProfiles', { enumerable: false, get: throwUserProfilesUnavailable });
  Object.defineProperty(resource, 'organization', {
    enumerable: false,
    get() {
      throw new Errors.AnthropicError(
        'The Admin API is not available on `AnthropicBedrock`. Use `Anthropic` from `@anthropic-ai/sdk` to manage your organization.',
      );
    },
  });

  return Object.assign(resource, new Bedrock(client));
}

function isBedrockOnly(options: FinalRequestOptions | undefined): boolean {
  return options?.__qualifiers?.['bedrock'] === 'true';
}

function throwUserProfilesUnavailable(): never {
  throw new Errors.AnthropicError(
    'User profiles are not available on `AnthropicBedrock`. Use `AnthropicAws` from `@anthropic-ai/aws-sdk` to manage them.',
  );
}

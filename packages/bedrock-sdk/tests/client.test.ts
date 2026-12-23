import type { Mock } from 'vitest';
import type { Middleware } from '@anthropic-ai/sdk';
import { getAuthHeaders } from '@anthropic-ai/bedrock-sdk/core/auth';
import { Bedrock } from '@anthropic-ai/sdk/resources/beta/bedrock/bedrock';
import { VERSION } from '@anthropic-ai/sdk/version';
import { copyClientForHelper } from '@anthropic-ai/sdk/lib/helper-client';
import AnthropicBedrock from '../src';
import { BadRequestError } from '../src/core/error';
import * as fs from 'fs';
import { mkdtempSync } from 'fs';
import * as path from 'path';
import { tmpdir } from 'os';

// Mock the client to allow for a more integration-style test
// We're mocking specific parts of the AnthropicBedrock client to avoid
// dependencies while still testing the integration behavior

// Mock specific parts of the client
vi.mock('../src/core/auth', () => ({
  getAuthHeaders: vi.fn().mockResolvedValue({}),
}));

// Create a mock fetch function
const mockFetch = vi.fn().mockImplementation(() => {
  return Promise.resolve({
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve({}),
    text: () => Promise.resolve('{}'),
  });
});

// Store original fetch function
const originalFetch = global.fetch;

describe('Bedrock model ARN URL encoding integration test', () => {
  beforeEach(() => {
    // Replace global fetch with our mock
    global.fetch = mockFetch;
    // Clear mock history
    mockFetch.mockClear();
  });

  afterEach(() => {
    // Restore original fetch
    global.fetch = originalFetch;
  });

  test('properly encodes model ARNs with slashes in URL path', async () => {
    // Import the client - do this inside the test to ensure mocks are set up first
    const { AnthropicBedrock } = await import('../src');

    // Create client instance
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });

    // Model ARN with slashes that needs encoding
    const modelArn =
      'arn:aws:bedrock:us-east-2:1234:inference-profile/us.anthropic.claude-3-7-sonnet-20250219-v1:0';

    // Make a request to trigger the URL construction with the ARN
    try {
      await client.messages.create({
        model: modelArn,
        max_tokens: 1024,
        messages: [{ content: 'Test message', role: 'user' }],
      });
    } catch (e) {
      // We expect errors due to mocking - we're just interested in the URL construction
    }

    // Verify that fetch was called
    expect(mockFetch).toHaveBeenCalled();

    // Get the URL that was passed to fetch
    const fetchUrl = mockFetch.mock.calls[0]![0];

    // Expected URL with properly encoded ARN (slash encoded as %2F)
    const expectedUrl =
      'http://localhost:4010/model/arn:aws:bedrock:us-east-2:1234:inference-profile%2Fus.anthropic.claude-3-7-sonnet-20250219-v1:0/invoke';

    // Verify the exact URL matches what we expect
    expect(fetchUrl).toBe(expectedUrl);
  });

  test('properly constructs URL path for normal model names', async () => {
    // Import the client - do this inside the test to ensure mocks are set up first
    const { AnthropicBedrock } = await import('../src');

    // Create client instance
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });

    // Regular model name (still contains characters that need encoding)
    const modelName = 'anthropic.claude-3-5-sonnet-20241022-v2:0';

    // Make a request to trigger the URL construction
    try {
      await client.messages.create({
        model: modelName,
        max_tokens: 1024,
        messages: [{ content: 'Test message', role: 'user' }],
      });
    } catch (e) {
      // We expect errors due to mocking - we're just interested in the URL construction
    }

    // Verify that fetch was called
    expect(mockFetch).toHaveBeenCalled();

    // Get the URL that was passed to fetch
    const fetchUrl = mockFetch.mock.calls[0]![0];

    // Expected URL with properly encoded model name
    const expectedUrl = 'http://localhost:4010/model/anthropic.claude-3-5-sonnet-20241022-v2:0/invoke';

    // Verify the exact URL matches what we expect
    expect(fetchUrl).toBe(expectedUrl);
  });

  const createWithModel = (model: string, stream: boolean) =>
    new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      skipAuth: true,
      fetch: mockFetch as any,
    }).messages.create({
      model,
      stream,
      max_tokens: 1024,
      messages: [{ content: 'Test message', role: 'user' }],
    });

  test.each([
    { stream: false, sent: 'a;b/invoke' },
    { stream: true, sent: 'a;b/invoke-with-response-stream' },
  ])('model a;b with stream $stream is sent as $sent', async ({ stream, sent }) => {
    await createWithModel('a;b', stream);

    expect(mockFetch.mock.calls.map(([wireUrl]) => wireUrl)).toEqual([`http://localhost:4010/model/${sent}`]);
  });

  test.each(
    ['', '.', '..', ';x', '.;x', '..;x'].flatMap((model) => [
      { model, stream: false },
      { model, stream: true },
    ]),
  )('model $model with stream $stream throws before any request is sent', async ({ model, stream }) => {
    await expect(createWithModel(model, stream)).rejects.toThrow(
      `Value "${model}" can't be safely passed as a path parameter`,
    );

    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('Bedrock bearer token authentication', () => {
  const mockFetch = vi.fn().mockImplementation(() => {
    return Promise.resolve({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({}),
      text: () => Promise.resolve('{}'),
    });
  });

  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = mockFetch;
    mockFetch.mockClear();
    (getAuthHeaders as Mock).mockClear();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('sends Authorization Bearer header when apiKey is provided', async () => {
    const { AnthropicBedrock } = await import('../src');

    const client = new AnthropicBedrock({
      apiKey: 'test-bearer-token',
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });

    try {
      await client.messages.create({
        model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        max_tokens: 1024,
        messages: [{ content: 'Hello', role: 'user' }],
      });
    } catch (e) {
      // may error due to mocking, we only care about the request
    }

    expect(mockFetch).toHaveBeenCalled();

    const [_url, init] = mockFetch.mock.calls[0]!;
    const headers = new Headers(init.headers);

    expect(headers.get('Authorization')).toBe('Bearer test-bearer-token');
  });

  test('withOptions keeps the apiKey, and an apiKey override replaces it', async () => {
    const { AnthropicBedrock } = await import('../src');

    const client = new AnthropicBedrock({
      apiKey: 'test-bearer-token',
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });

    for (const clone of [
      client.withOptions({ timeout: 1234 }),
      client.withOptions({ apiKey: 'new-token' }),
    ]) {
      try {
        await clone.messages.create({
          model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
          max_tokens: 1024,
          messages: [{ content: 'Hello', role: 'user' }],
        });
      } catch (e) {
        // may error due to mocking, we only care about the request
      }
    }

    const sent = mockFetch.mock.calls.map(([, init]) => new Headers(init.headers).get('Authorization'));
    expect(sent).toEqual(['Bearer test-bearer-token', 'Bearer new-token']);
  });

  test('a copy signs with the region, AWS keys and resolver of its parent', async () => {
    vi.stubEnv('AWS_REGION', 'us-east-1');
    const providerChainResolver = vi.fn();

    try {
      const client = new AnthropicBedrock({
        awsRegion: 'eu-west-1',
        awsAccessKey: 'my-access-key',
        awsSecretKey: 'my-secret-key',
        awsSessionToken: 'my-session-token',
        providerChainResolver,
      });
      await client.withOptions({ timeout: 1234 }).messages.create({
        model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        max_tokens: 1024,
        messages: [{ content: 'Hello', role: 'user' }],
      });
    } finally {
      vi.unstubAllEnvs();
    }

    expect(getAuthHeaders).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        regionName: 'eu-west-1',
        awsAccessKey: 'my-access-key',
        awsSecretKey: 'my-secret-key',
        awsSessionToken: 'my-session-token',
        providerChainResolver,
      }),
    );
  });

  const otherResolver = vi.fn();

  test.each<[string, object]>([
    ['keys', { awsAccessKey: 'other-access-key', awsSecretKey: 'other-secret-key' }],
    ['a resolver', { providerChainResolver: otherResolver }],
  ])('a copy given %s uses none of the AWS credentials of its parent', async (_what, extra) => {
    const client = new AnthropicBedrock({
      awsRegion: 'eu-west-1',
      awsAccessKey: 'my-access-key',
      awsSecretKey: 'my-secret-key',
      awsSessionToken: 'my-session-token',
      providerChainResolver: vi.fn(),
    });

    await client.withOptions(extra).messages.create({
      model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
      max_tokens: 1024,
      messages: [{ content: 'Hello', role: 'user' }],
    });

    expect(getAuthHeaders).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        regionName: 'eu-west-1',
        awsAccessKey: null,
        awsSecretKey: null,
        awsSessionToken: null,
        providerChainResolver: null,
        ...extra,
      }),
    );
  });

  describe.each<[string, (extra: object) => AnthropicBedrock]>([
    ['the constructor', (extra) => new AnthropicBedrock({ apiKey: 'test-bearer-token', ...extra })],
    ['withOptions', (extra) => new AnthropicBedrock({ apiKey: 'test-bearer-token' }).withOptions(extra)],
  ])('%s', (_where, build) => {
    test.each<[string, object]>([
      ['authToken', { authToken: 'first-party-token' }],
      ['credentials', { credentials: async () => ({ token: 'first-party-token', expiresAt: null }) }],
      ['config', { config: { authentication: { type: 'user_oauth' } } }],
      ['profile', { profile: 'my-profile' }],
    ])('rejects `%s`', (name, extra) => {
      expect(() => build(extra)).toThrow(
        `The \`${name}\` option is not supported by AnthropicBedrock; ` +
          'authentication uses a Bedrock API key (`apiKey`) or AWS credentials (SigV4).',
      );
    });
  });

  test('a copy that clears the apiKey signs, and reads no key from the parent or AWS_BEARER_TOKEN_BEDROCK', async () => {
    vi.stubEnv('AWS_BEARER_TOKEN_BEDROCK', 'env-bearer-token');

    try {
      const client = new AnthropicBedrock({ apiKey: 'test-bearer-token', awsRegion: 'us-east-1' });
      await client.withOptions({ apiKey: null }).messages.create({
        model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        max_tokens: 1024,
        messages: [{ content: 'Hello', role: 'user' }],
      });
    } finally {
      vi.unstubAllEnvs();
    }

    const [, init] = mockFetch.mock.calls[0]!;
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    expect(getAuthHeaders).toHaveBeenCalledTimes(1);
  });

  test('a helper sub-client is refused rather than sent out with the environment key', () => {
    const client = new AnthropicBedrock({ apiKey: 'test-bearer-token' });

    expect(() =>
      // @ts-expect-error the helpers take an `Anthropic` client
      copyClientForHelper(client, { authToken: 'environment-key', helper: 'environments-work-poller' }),
    ).toThrow('The `authToken` option is not supported by AnthropicBedrock');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('does not send Authorization header when no apiKey is provided', async () => {
    const { AnthropicBedrock } = await import('../src');

    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });

    try {
      await client.messages.create({
        model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        max_tokens: 1024,
        messages: [{ content: 'Hello', role: 'user' }],
      });
    } catch (e) {
      // may error due to mocking
    }

    expect(mockFetch).toHaveBeenCalled();

    const [, init] = mockFetch.mock.calls[0]!;
    const headers = new Headers(init.headers);

    expect(headers.get('Authorization')).toBeNull();
  });

  test('skips SigV4 signing when apiKey is provided', async () => {
    const authModule = await import('../src/core/auth');
    const getAuthHeadersSpy = vi.spyOn(authModule, 'getAuthHeaders');

    const { AnthropicBedrock } = await import('../src');

    const client = new AnthropicBedrock({
      apiKey: 'test-bearer-token',
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });

    try {
      await client.messages.create({
        model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
        max_tokens: 1024,
        messages: [{ content: 'Hello', role: 'user' }],
      });
    } catch (e) {
      // may error due to mocking
    }

    expect(getAuthHeadersSpy).not.toHaveBeenCalled();
    getAuthHeadersSpy.mockRestore();
  });
});

describe('ambient first-party credentials never reach Bedrock', () => {
  const mockFetch = vi.fn().mockImplementation(() => {
    return Promise.resolve({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({}),
      text: () => Promise.resolve('{}'),
    });
  });

  const originalFetch = global.fetch;
  const envVars = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_CONFIG_DIR'];
  const originalEnv: Record<string, string | undefined> = {};
  let testDir: string;

  beforeEach(() => {
    global.fetch = mockFetch;
    mockFetch.mockClear();
    (getAuthHeaders as Mock).mockClear();
    for (const name of envVars) {
      originalEnv[name] = process.env[name];
      delete process.env[name];
    }
    testDir = mkdtempSync(path.join(tmpdir(), 'bedrock-creds-test-'));
  });

  afterEach(() => {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value !== undefined) {
        process.env[key] = value;
      } else {
        delete process.env[key];
      }
    }
    fs.rmSync(testDir, { recursive: true });
  });

  const createParams = {
    model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
    max_tokens: 1024,
    messages: [{ content: 'Hello', role: 'user' as const }],
  };

  test('env ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN are not sent and do not suppress SigV4', async () => {
    process.env['ANTHROPIC_API_KEY'] = 'env-anthropic-key';
    process.env['ANTHROPIC_AUTH_TOKEN'] = 'env-oauth-token';

    const { AnthropicBedrock } = await import('../src');
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });
    expect(client.apiKey).toBeNull();
    expect(client.authToken).toBeNull();

    try {
      await client.messages.create(createParams);
    } catch (e) {
      // may error due to mocking, we only care about the request
    }

    // SigV4 still signs the request — the ambient bearer token must not
    // flip the client out of SigV4 mode.
    expect(getAuthHeaders).toHaveBeenCalledTimes(1);
    const [, init] = mockFetch.mock.calls[0]!;
    const headers = new Headers(init.headers);
    expect(headers.get('x-api-key')).toBeNull();
    expect(headers.get('authorization')).toBeNull();
  });

  test('a resolvable shared-config-store profile is never consulted', async () => {
    process.env['ANTHROPIC_CONFIG_DIR'] = testDir;
    const tokenPath = path.join(testDir, 'id-token');
    fs.mkdirSync(path.join(testDir, 'configs'), { recursive: true });
    fs.writeFileSync(tokenPath, 'my-jwt');
    fs.writeFileSync(
      path.join(testDir, 'configs', 'default.json'),
      JSON.stringify({
        organization_id: 'org-123',
        authentication: {
          type: 'oidc_federation',
          federation_rule_id: 'fdrl_01abc',
          identity_token: { source: 'file', path: tokenPath },
        },
      }),
    );

    const { AnthropicBedrock } = await import('../src');
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
    });

    try {
      await client.messages.create(createParams);
    } catch (e) {
      // may error due to mocking
    }

    // Exactly the one Bedrock request — no token-exchange call — and no
    // store-derived auth or org header on the wire.
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0]!;
    expect(url).not.toContain('/v1/oauth/token');
    const headers = new Headers(init.headers);
    expect(headers.get('x-api-key')).toBeNull();
    expect(headers.get('authorization')).toBeNull();
    expect(headers.get('anthropic-organization-id')).toBeNull();
  });
});

describe('middleware order (Bedrock adaptation runs inside user middleware)', () => {
  const mockFetch = vi.fn().mockImplementation(() => {
    return Promise.resolve({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({}),
      text: () => Promise.resolve('{}'),
    });
  });

  beforeEach(() => {
    mockFetch.mockClear();
    (getAuthHeaders as Mock).mockClear();
  });

  const createParams = {
    model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
    max_tokens: 1024,
    messages: [{ content: 'Hello', role: 'user' as const }],
  };

  test('middleware observes the canonical Anthropic request; the wire receives the Bedrock shape', async () => {
    const observed: { url?: string; body?: any; version?: string | null } = {};
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      skipAuth: true,
      fetch: mockFetch as any,
      middleware: [
        async (request, next) => {
          observed.url = request.url;
          observed.body = JSON.parse(request.body as string);
          observed.version = request.headers.get('anthropic-version');
          return next(request);
        },
      ],
    });

    await client.messages.create(createParams);

    expect(observed.url).toBe('http://localhost:4010/v1/messages');
    expect(observed.body.model).toBe(createParams.model);
    expect(observed.body.anthropic_version).toBeUndefined();

    const [wireUrl, wireInit] = mockFetch.mock.calls[0]!;
    expect(wireUrl).toBe(`http://localhost:4010/model/${createParams.model}/invoke`);
    expect(new Headers(wireInit.headers).has('anthropic-version')).toBe(false);
    const wireBody = JSON.parse(wireInit.body);
    expect(wireBody.model).toBeUndefined();
    expect(wireBody.anthropic_version).toBe(observed.version);
  });

  test.each([
    { name: 'a header the caller set', headers: { 'anthropic-version': '2030-01-01' }, sent: '2030-01-01' },
    { name: 'a header the caller removed', headers: { 'anthropic-version': null }, sent: undefined },
    { name: 'a body value the caller set', body: { anthropic_version: '2030-01-02' }, sent: '2030-01-02' },
  ])('$name sends $sent in the body', async ({ headers, body, sent }) => {
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      skipAuth: true,
      fetch: mockFetch as any,
      defaultHeaders: headers,
    });

    await client.messages.create({ ...createParams, ...body });

    const [, wireInit] = mockFetch.mock.calls[0]!;
    expect(new Headers(wireInit.headers).has('anthropic-version')).toBe(false);
    expect(JSON.parse(wireInit.body).anthropic_version).toBe(sent);
  });

  test('preserves base URL path prefixes when rewriting', async () => {
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010/prefix',
      skipAuth: true,
      fetch: mockFetch as any,
    });

    await client.messages.create(createParams);

    const [wireUrl] = mockFetch.mock.calls[0]!;
    expect(wireUrl).toBe(`http://localhost:4010/prefix/model/${createParams.model}/invoke`);
  });

  test('SigV4 signing covers the middleware-mutated request', async () => {
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      awsAccessKey: 'access-key',
      awsSecretKey: 'secret-key',
      fetch: mockFetch as any,
      middleware: [
        async (request, next) => {
          const body = JSON.parse(request.body as string);
          body.metadata = { user_id: 'user-123' };
          return next({ ...request, body: JSON.stringify(body) });
        },
      ],
    });

    await client.messages.create(createParams);

    expect(getAuthHeaders).toHaveBeenCalledTimes(1);
    const [signedRequest, signedProps] = (getAuthHeaders as Mock).mock.calls[0]!;
    const signedBody = JSON.parse(signedRequest.body);
    expect(signedBody.metadata).toEqual({ user_id: 'user-123' });
    expect(signedBody.model).toBeUndefined();
    expect(signedRequest.headers.has('anthropic-version')).toBe(false);
    expect(signedProps.url).toBe(`http://localhost:4010/model/${createParams.model}/invoke`);
  });

  test('sends the user profile ID in the body, not the header', async () => {
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      skipAuth: true,
      fetch: mockFetch as any,
    });

    await client.messages.create({ ...createParams, user_profile_id: 'uprof_test' });

    const [, wireInit] = mockFetch.mock.calls[0]!;
    expect(new Headers(wireInit.headers).has('anthropic-user-profile-id')).toBe(false);
    expect(JSON.parse(wireInit.body).user_profile_id).toBe('uprof_test');
  });

  test('no user profile ID sends no body field', async () => {
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      skipAuth: true,
      fetch: mockFetch as any,
    });

    await client.messages.create(createParams);

    const [, wireInit] = mockFetch.mock.calls[0]!;
    expect(JSON.parse(wireInit.body)).not.toHaveProperty('user_profile_id');
  });

  test('anthropic-beta headers set by middleware move into the body', async () => {
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      skipAuth: true,
      fetch: mockFetch as any,
      middleware: [
        async (request, next) => {
          request.headers.set('anthropic-beta', 'beta-1,beta-2');
          return next(request);
        },
      ],
    });

    await client.messages.create(createParams);

    const [, wireInit] = mockFetch.mock.calls[0]!;
    const wireBody = JSON.parse(wireInit.body);
    expect(wireBody.anthropic_beta).toEqual(['beta-1', 'beta-2']);
  });
});

describe('token counting', () => {
  const model = 'anthropic.claude-haiku-4-5-20251001-v1:0';
  const params = { model, messages: [{ role: 'user' as const, content: 'Héllo, 世界 👋' }] };
  const countTokensURL = `http://localhost:4010/model/${model}/count-tokens`;

  const jsonResponse = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
    new Response(JSON.stringify(body), {
      status: init.status ?? 200,
      headers: { 'content-type': 'application/json', ...init.headers },
    });

  const mockFetch = vi.fn();

  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockImplementation(async () => jsonResponse({ inputTokens: 42 }));
    (getAuthHeaders as Mock).mockClear();
  });

  const newClient = (extra: object = {}) =>
    new AnthropicBedrock({
      awsRegion: 'us-east-1',
      baseURL: 'http://localhost:4010',
      skipAuth: true,
      fetch: mockFetch as any,
      ...extra,
    });

  const countedBody = (wireBody: string) =>
    JSON.parse(Buffer.from(JSON.parse(wireBody).input.invokeModel.body, 'base64').toString('utf8'));

  describe.each<
    [string, (client: AnthropicBedrock, extra?: object) => Promise<{ input_tokens: number }>, object]
  >([
    ['messages.countTokens', (client, extra) => client.messages.countTokens({ ...params, ...extra }), {}],
    [
      'beta.messages.countTokens',
      (client, extra) => client.beta.messages.countTokens({ ...params, betas: ['beta-1'], ...extra }),
      { anthropic_beta: expect.arrayContaining(['beta-1']) },
    ],
  ])('%s', (_name, countTokens, betas) => {
    test('sends a Bedrock CountTokens request and returns its count as input_tokens', async () => {
      const system = 'Be brief.';
      const tools = [{ name: 'get_weather', input_schema: { type: 'object' } }];
      const client = newClient({ defaultHeaders: { 'anthropic-version': '2030-01-01' } });

      const count = await countTokens(client, { system, tools });

      expect(count).toEqual({ input_tokens: 42 });
      const [wireUrl, wireInit] = mockFetch.mock.calls[0]!;
      expect(wireUrl).toBe(countTokensURL);
      expect(new Headers(wireInit.headers).has('anthropic-version')).toBe(false);
      expect(JSON.parse(wireInit.body)).toEqual({ input: { invokeModel: { body: expect.any(String) } } });
      expect(countedBody(wireInit.body)).toEqual({
        anthropic_version: '2030-01-01',
        ...betas,
        max_tokens: 1024,
        messages: params.messages,
        system,
        tools,
      });
    });

    test('middleware observes the canonical Anthropic request and response', async () => {
      const observed: { url?: string; body?: unknown; response?: unknown } = {};
      const client = newClient({
        middleware: [
          async (request, next) => {
            observed.url = request.url;
            observed.body = JSON.parse(request.body as string);
            const response = await next(request);
            observed.response = await response.clone().json();
            return response;
          },
        ] satisfies Middleware[],
      });

      await countTokens(client);

      expect(observed).toEqual({
        url: 'http://localhost:4010/v1/messages/count_tokens',
        body: params,
        response: { input_tokens: 42 },
      });
    });

    test.each([
      { name: 'no thinking', extra: {}, sent: 1024 },
      { name: 'adaptive thinking', extra: { thinking: { type: 'adaptive' } }, sent: 1024 },
      { name: 'a budget of 512', extra: { thinking: { type: 'enabled', budget_tokens: 512 } }, sent: 1024 },
      { name: 'a budget of 1024', extra: { thinking: { type: 'enabled', budget_tokens: 1024 } }, sent: 1025 },
      { name: 'a budget of 2048', extra: { thinking: { type: 'enabled', budget_tokens: 2048 } }, sent: 2049 },
      { name: 'a null max_tokens', extra: { max_tokens: null }, sent: 1024 },
      { name: 'a max_tokens the caller set', extra: { max_tokens: 1 }, sent: 1 },
      {
        name: 'a max_tokens the caller set with a budget',
        extra: { max_tokens: 4096, thinking: { type: 'enabled', budget_tokens: 2048 } },
        sent: 4096,
      },
    ])('$name counts with max_tokens $sent', async ({ extra, sent }) => {
      await countTokens(newClient(), extra);

      const [, wireInit] = mockFetch.mock.calls[0]!;
      expect(countedBody(wireInit.body).max_tokens).toBe(sent);
    });

    test.each<{ name: string; defaultHeaders?: Record<string, string>; extra?: object }>([
      { name: 'the argument', extra: { user_profile_id: 'uprof_test' } },
      { name: 'a client default header', defaultHeaders: { 'anthropic-user-profile-id': 'uprof_test' } },
    ])('a user profile ID from $name is left out of the request', async ({ defaultHeaders, extra }) => {
      await countTokens(newClient({ defaultHeaders }), extra);

      const [, wireInit] = mockFetch.mock.calls[0]!;
      expect(new Headers(wireInit.headers).has('anthropic-user-profile-id')).toBe(false);
      expect(JSON.parse(wireInit.body)).toEqual({ input: { invokeModel: { body: expect.any(String) } } });
      expect(countedBody(wireInit.body)).not.toHaveProperty('user_profile_id');
    });
  });

  test('a `user_profile_id` the caller put in the body is counted as sent', async () => {
    await newClient().post('/v1/messages/count_tokens', {
      body: { ...params, user_profile_id: 'uprof_body' },
      headers: { 'anthropic-user-profile-id': 'uprof_header' },
    });

    const [, wireInit] = mockFetch.mock.calls[0]!;
    expect(new Headers(wireInit.headers).has('anthropic-user-profile-id')).toBe(false);
    expect(countedBody(wireInit.body).user_profile_id).toBe('uprof_body');
  });

  test("the caller's betas are counted", async () => {
    await newClient().beta.messages.countTokens({ ...params, betas: ['beta-1', 'beta-2'] });

    const [, wireInit] = mockFetch.mock.calls[0]!;
    expect(countedBody(wireInit.body).anthropic_beta).toEqual(expect.arrayContaining(['beta-1', 'beta-2']));
  });

  test.each([
    { name: 'a body value the caller set', body: { anthropic_version: '2030-01-02' }, sent: '2030-01-02' },
    {
      name: 'a body value over a header',
      headers: { 'anthropic-version': '2030-01-01' },
      body: { anthropic_version: '2030-01-02' },
      sent: '2030-01-02',
    },
  ])('$name counts with anthropic_version $sent', async ({ headers, body, sent }) => {
    await newClient({ defaultHeaders: headers }).messages.countTokens({ ...params, ...body });

    const [, wireInit] = mockFetch.mock.calls[0]!;
    expect(countedBody(wireInit.body).anthropic_version).toBe(sent);
  });

  test('SigV4 signing covers the count-tokens URL and the wrapped body', async () => {
    const client = newClient({
      skipAuth: false,
      apiKey: null,
      awsAccessKey: 'access-key',
      awsSecretKey: 'secret-key',
    });

    await client.messages.countTokens({ ...params, user_profile_id: 'uprof_test' });

    expect(getAuthHeaders).toHaveBeenCalledTimes(1);
    const [signedRequest, signedProps] = (getAuthHeaders as Mock).mock.calls[0]!;
    expect(signedProps.url).toBe(countTokensURL);
    expect(new Headers(signedRequest.headers).has('anthropic-user-profile-id')).toBe(false);
    expect(signedRequest.body).toBe(mockFetch.mock.calls[0]![1].body);
    expect(countedBody(signedRequest.body).messages).toEqual(params.messages);
  });

  test('a Bedrock API key is sent as a bearer token, unsigned', async () => {
    await newClient({ skipAuth: false, apiKey: 'test-bearer-token' }).messages.countTokens(params);

    const [wireUrl, wireInit] = mockFetch.mock.calls[0]!;
    expect(wireUrl).toBe(countTokensURL);
    expect(new Headers(wireInit.headers).get('Authorization')).toBe('Bearer test-bearer-token');
    expect(getAuthHeaders).not.toHaveBeenCalled();
  });

  test('a 400 from Bedrock throws BadRequestError with the body intact', async () => {
    const body = { message: "The provided model doesn't support counting tokens." };
    mockFetch.mockImplementation(async () =>
      jsonResponse(body, { status: 400, headers: { 'x-amzn-errortype': 'ValidationException' } }),
    );

    const error = await newClient()
      .messages.countTokens(params)
      .catch((err) => err);

    expect(mockFetch.mock.calls[0]![0]).toBe(countTokensURL);
    expect(error).toBeInstanceOf(BadRequestError);
    expect(error.error).toEqual(body);
  });

  test('a retry sends the same singly wrapped body', async () => {
    mockFetch.mockImplementationOnce(async () =>
      jsonResponse({ message: 'Service unavailable' }, { status: 503, headers: { 'retry-after-ms': '1' } }),
    );

    const count = await newClient().messages.countTokens(params);

    expect(count).toEqual({ input_tokens: 42 });
    const bodies = mockFetch.mock.calls.map(([, init]) => init.body);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toBe(bodies[0]);
    expect(countedBody(bodies[1]).messages).toEqual(params.messages);
  });

  test.each([
    {
      model: 'arn:aws:bedrock:us-east-2:1234:inference-profile/us.anthropic.claude-3-7-sonnet-20250219-v1:0',
      sent: 'arn:aws:bedrock:us-east-2:1234:inference-profile%2Fus.anthropic.claude-3-7-sonnet-20250219-v1:0',
    },
    { model: 'a;b', sent: 'a;b' },
  ])('model $model is sent as $sent', async ({ model, sent }) => {
    await newClient().messages.countTokens({ ...params, model });

    expect(mockFetch.mock.calls.map(([wireUrl]) => wireUrl)).toEqual([
      `http://localhost:4010/model/${sent}/count-tokens`,
    ]);
  });

  test.each(['', '.', '..', ';x', '.;x', '..;x'])('refuses the model %j', async (invalid) => {
    await expect(newClient().messages.countTokens({ ...params, model: invalid })).rejects.toThrow(
      `Value "${invalid}"`,
    );
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('preserves a base URL path prefix and drops the `?beta=true` marker', async () => {
    const client = newClient({ baseURL: 'http://localhost:4010/prefix' });

    await client.post('/v1/messages/count_tokens?beta=true', { body: params });

    expect(mockFetch.mock.calls[0]![0]).toBe(`http://localhost:4010/prefix/model/${model}/count-tokens`);
  });

  test('a response that already has `input_tokens` passes through', async () => {
    mockFetch.mockImplementation(async () => jsonResponse({ input_tokens: 7 }));

    const count = await newClient().messages.countTokens(params);

    expect(count).toEqual({ input_tokens: 7 });
    expect(mockFetch.mock.calls[0]![0]).toBe(countTokensURL);
  });

  test("a request sent straight to Bedrock's count-tokens path keeps Bedrock's response", async () => {
    const body = { input: { invokeModel: { body: 'e30=' } } };

    const count = await newClient().post(`/model/${model}/count-tokens`, { body });

    expect(count).toEqual({ inputTokens: 42 });
    expect(mockFetch.mock.calls[0]![0]).toBe(countTokensURL);
  });

  test("middleware that takes over the wire shape keeps Bedrock's response", async () => {
    const observed: { response?: unknown } = {};
    const client = newClient({
      middleware: [
        async (request, next) => {
          const response = await next({ ...request, url: countTokensURL });
          observed.response = await response.clone().json();
          return response;
        },
      ] satisfies Middleware[],
    });

    await client.messages.countTokens(params);

    expect(observed.response).toEqual({ inputTokens: 42 });
    expect(JSON.parse(mockFetch.mock.calls[0]![1].body).input).toBeUndefined();
  });

  test("a resource that only Amazon Bedrock has keeps its body and Bedrock's response", async () => {
    const body = { name: 'test' };

    const created = await newClient().beta.memoryStores.create(body);

    expect(created).toEqual({ inputTokens: 42 });
    expect(mockFetch.mock.calls[0]![1].body).toBe(JSON.stringify(body));
  });

  test('batches stay off the client', () => {
    const client = newClient();

    expect('batches' in client.messages).toBe(false);
    expect('batches' in client.beta.messages).toBe(false);
  });
});

describe('AnthropicBedrock constructor deprecation warnings', () => {
  // Inject a fresh logger per test instead of spying on console.warn:
  // loggerFor() caches bound log functions per logger object, so a
  // console spy installed after the cache is populated is bypassed.
  const makeLogger = () => ({
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  });

  test('does not warn when both credentials are provided', () => {
    const logger = makeLogger();
    new AnthropicBedrock({
      awsAccessKey: 'access-key',
      awsSecretKey: 'secret-key',
      awsRegion: 'us-east-1',
      logger,
    });

    expect(logger.warn).not.toHaveBeenCalled();
  });

  test('does not warn when neither credential is provided', () => {
    const logger = makeLogger();
    new AnthropicBedrock({
      awsRegion: 'us-east-1',
      logger,
    });

    expect(logger.warn).not.toHaveBeenCalled();
  });

  test('warns when only one credential is provided', () => {
    const logger = makeLogger();
    new AnthropicBedrock({
      awsAccessKey: 'access-key',
      awsRegion: 'us-east-1',
      logger,
    });

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('Passing only one of `awsAccessKey` or `awsSecretKey` is deprecated'),
    );
  });
});

describe('AnthropicBedrock user profiles', () => {
  const unavailable = 'User profiles are not available on `AnthropicBedrock`';
  const newClient = () =>
    new AnthropicBedrock({ awsAccessKey: 'access-key', awsSecretKey: 'secret-key', awsRegion: 'us-east-1' });

  test('userProfiles throws an explanatory error', () => {
    expect(() => newClient().userProfiles).toThrow(unavailable);
  });

  test('beta.userProfiles throws an explanatory error', () => {
    expect(() => (newClient().beta as any).userProfiles).toThrow(unavailable);
  });

  test('a clone from withOptions has no user profiles either', () => {
    const clone = newClient().withOptions({ maxRetries: 0 });

    expect(() => clone.userProfiles).toThrow(unavailable);
    expect(() => (clone.beta as any).userProfiles).toThrow(unavailable);
  });
});

describe('AnthropicBedrock resources that only Amazon Bedrock has', () => {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () => new Response('{}', { headers: { 'content-type': 'application/json' } }),
  );
  const agentParams = {
    model: 'global.anthropic.claude-sonnet-5-5',
    name: 'My First Agent',
    execution_identity: {
      type: 'aws_role' as const,
      role_arn: 'arn:aws:iam::111122223333:role/ExampleAgentRole',
    },
  };
  const messageParams = {
    model: 'global.anthropic.claude-sonnet-5-5',
    max_tokens: 1,
    messages: [{ role: 'user' as const, content: 'Hello' }],
  };
  const gateway = 'https://gateway.example.com';

  beforeEach(() => {
    fetch.mockClear();
    (getAuthHeaders as Mock).mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each(Object.entries(new Bedrock(new AnthropicBedrock({ apiKey: 'test-key' }))))(
    'beta.%s is that of the generated class',
    (name, value) => {
      const client = new AnthropicBedrock({ apiKey: 'test-key' });

      expect(client.beta).toHaveProperty(name, expect.any(value.constructor));
    },
  );

  test.each([
    {
      name: 'derived from the region',
      bedrock: 'https://bedrock.eu-west-1.amazonaws.com/anthropic',
      runtime: 'https://bedrock-runtime.eu-west-1.amazonaws.com',
    },
    { name: 'from the baseURL option', baseURL: gateway, bedrock: gateway, runtime: gateway },
    {
      name: 'from a baseURL option that ends in /anthropic',
      baseURL: `${gateway}/anthropic`,
      bedrock: `${gateway}/anthropic`,
      runtime: `${gateway}/anthropic`,
    },
    { name: 'from ANTHROPIC_BEDROCK_BASE_URL', env: gateway, bedrock: gateway, runtime: gateway },
  ])('a client and its copy send to a base URL $name', async ({ env, baseURL, bedrock, runtime }) => {
    vi.stubEnv('ANTHROPIC_BEDROCK_BASE_URL', env);
    const client = new AnthropicBedrock({ awsRegion: 'eu-west-1', apiKey: 'test-key', fetch, baseURL });
    vi.unstubAllEnvs();
    const copy = client.withOptions({});

    await client.beta.agents.list({ limit: 1 });
    await client.beta.files.list({ limit: 1 });
    await copy.beta.agents.list({ limit: 1 });
    await copy.beta.files.list({ limit: 1 });
    await client.messages.create(messageParams);
    await client.messages.countTokens(messageParams);
    await copy.messages.countTokens(messageParams);

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${bedrock}/v1/agents?limit=1`,
      `${runtime}/v1/files?limit=1`,
      `${bedrock}/v1/agents?limit=1`,
      `${runtime}/v1/files?limit=1`,
      `${runtime}/model/${messageParams.model}/invoke`,
      `${runtime}/model/${messageParams.model}/count-tokens`,
      `${runtime}/model/${messageParams.model}/count-tokens`,
    ]);
  });

  test('a copy re-derives its endpoints after an awsRegion override', async () => {
    const client = new AnthropicBedrock({ awsRegion: 'us-east-1', apiKey: 'test-key', fetch });
    const copy = client.withOptions({ awsRegion: 'eu-west-1' });

    await copy.messages.create(messageParams);
    await copy.beta.agents.list({ limit: 1 });

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://bedrock-runtime.eu-west-1.amazonaws.com/model/global.anthropic.claude-sonnet-5-5/invoke',
      'https://bedrock.eu-west-1.amazonaws.com/anthropic/v1/agents?limit=1',
    ]);
  });

  test('a copy keeps an explicit base URL after an awsRegion override', async () => {
    const client = new AnthropicBedrock({
      awsRegion: 'us-east-1',
      apiKey: 'test-key',
      fetch,
      baseURL: gateway,
    });

    await client.withOptions({ awsRegion: 'eu-west-1' }).messages.create(messageParams);

    expect(fetch.mock.calls[0]![0]).toBe(`${gateway}/model/${messageParams.model}/invoke`);
  });

  test('a copy given a base URL sends to it', async () => {
    const client = new AnthropicBedrock({ apiKey: 'test-key', fetch });

    await client.withOptions({ baseURL: gateway }).beta.agents.list();

    expect(fetch.mock.calls[0]![0]).toBe(`${gateway}/v1/agents`);
  });

  test('the version and the betas stay in the headers, and the body is as given', async () => {
    const client = new AnthropicBedrock({ apiKey: 'test-key', fetch });

    await client.beta.agents.create(agentParams);

    const init = fetch.mock.calls[0]![1]!;
    const headers = new Headers(init.headers);
    expect(init.body).toBe(JSON.stringify(agentParams));
    expect(headers.has('anthropic-version')).toBe(true);
    expect(headers.get('anthropic-beta')).toBe('managed-agents-2026-04-01');
    expect(headers.get('authorization')).toBe('Bearer test-key');
  });

  test('SigV4 signing covers the URL that is sent', async () => {
    const client = new AnthropicBedrock({
      awsRegion: 'eu-west-1',
      apiKey: null,
      awsAccessKey: 'access-key',
      awsSecretKey: 'secret-key',
      fetch,
    });

    await client.beta.agents.create(agentParams);

    expect(getAuthHeaders).toHaveBeenCalledWith(
      expect.objectContaining({ body: JSON.stringify(agentParams) }),
      expect.objectContaining({
        url: 'https://bedrock.eu-west-1.amazonaws.com/anthropic/v1/agents',
        regionName: 'eu-west-1',
      }),
    );
  });
});

test('beta.organization throws an explanatory error', () => {
  const client = new AnthropicBedrock({
    awsAccessKey: 'access-key',
    awsSecretKey: 'secret-key',
    awsRegion: 'us-east-1',
  });

  expect(() => (client.beta as any).organization).toThrow(
    'The Admin API is not available on `AnthropicBedrock`',
  );
});

test('a raw request to an endpoint that Bedrock lacks is sent', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({}));
  const client = new AnthropicBedrock({ apiKey: 'key', baseURL: 'http://localhost:4010', fetch });

  await client.post('/v1/messages/future', { body: { model: 'claude-a' } });

  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe('http://localhost:4010/v1/messages/future');
  expect(JSON.parse(init.body).model).toBe('claude-a');
});

describe('AnthropicBedrock user agent', () => {
  test('is a hardcoded string', async () => {
    const originalName = AnthropicBedrock.name;
    // Rename the class, as a minifier would, to prove the header isn't derived from it.
    Object.defineProperty(AnthropicBedrock, 'name', { value: 'MinifiedClient' });
    try {
      const client = new AnthropicBedrock({
        awsAccessKey: 'access-key',
        awsSecretKey: 'secret-key',
        awsRegion: 'us-east-1',
      });
      expect(client.constructor.name).toBe('MinifiedClient');
      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.get('user-agent')).toBe(`AnthropicBedrock/JS ${VERSION}`);
    } finally {
      Object.defineProperty(AnthropicBedrock, 'name', { value: originalName });
    }
  });
});

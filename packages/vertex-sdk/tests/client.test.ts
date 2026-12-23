// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

import type { Mock } from 'vitest';
import { Stream } from '@anthropic-ai/sdk/streaming';
import { VERSION } from '@anthropic-ai/sdk/version';
import { copyClientForHelper } from '@anthropic-ai/sdk/lib/helper-client';
import { AnthropicVertex } from '../src/client';
import { APIConnectionError } from '../src/core/error';
import * as fs from 'fs';
import { mkdtempSync } from 'fs';
import * as path from 'path';
import { tmpdir } from 'os';

// Mock GoogleAuth to prevent credential loading during tests
vi.mock('google-auth-library', () => ({
  // vitest only allows `new` on mocks implemented with `function`/`class`, not arrow functions
  GoogleAuth: vi.fn().mockImplementation(function () {
    return {
      getClient: vi.fn().mockResolvedValue({
        projectId: 'test-project',
        getRequestHeaders: vi.fn().mockResolvedValue({
          authorization: 'Bearer fake-token',
        }),
      }),
    };
  }),
}));

describe('AnthropicVertex', () => {
  describe('baseURL configuration', () => {
    test('global region uses correct base URL', () => {
      const client = new AnthropicVertex({
        region: 'global',
        projectId: 'test-project',
        accessToken: 'fake-token',
      });
      expect(client.baseURL).toBe('https://aiplatform.googleapis.com/v1');
    });

    test('us region uses correct base URL', () => {
      const client = new AnthropicVertex({
        region: 'us',
        projectId: 'test-project',
        accessToken: 'fake-token',
      });
      expect(client.baseURL).toBe('https://aiplatform.us.rep.googleapis.com/v1');
    });

    test('eu region eues correct base URL', () => {
      const client = new AnthropicVertex({
        region: 'eu',
        projectId: 'test-project',
        accessToken: 'fake-token',
      });
      expect(client.baseURL).toBe('https://aiplatform.eu.rep.googleapis.com/v1');
    });

    test.each(['us-central1', 'europe-west1', 'asia-southeast1'])(
      'regional endpoint %s uses correct base URL format',
      (region) => {
        const client = new AnthropicVertex({
          region,
          projectId: 'test-project',
          accessToken: 'fake-token',
        });
        const expectedUrl = `https://${region}-aiplatform.googleapis.com/v1`;
        expect(client.baseURL).toBe(expectedUrl);
      },
    );

    test('explicit baseURL option takes precedence over region', () => {
      const customUrl = 'https://test.googleapis.com/v1';

      const client = new AnthropicVertex({
        region: 'global', // this should get ignored since we're providing an explicit baseURL
        projectId: 'test-project',
        accessToken: 'fake-token',
        baseURL: customUrl,
      });
      expect(client.baseURL).toBe(customUrl);
    });

    test('throws error when region is not provided', () => {
      const originalEnv = process.env['CLOUD_ML_REGION'];
      delete process.env['CLOUD_ML_REGION'];

      try {
        expect(() => {
          new AnthropicVertex({
            projectId: 'test-project',
            accessToken: 'fake-token',
          });
        }).toThrow(
          'No region was given. The client should be instantiated with the `region` option or the `CLOUD_ML_REGION` environment variable should be set.',
        );
      } finally {
        if (originalEnv !== undefined) {
          process.env['CLOUD_ML_REGION'] = originalEnv;
        }
      }
    });

    test('throws error when region is empty', () => {
      expect(() => {
        new AnthropicVertex({
          region: '',
          projectId: 'test-project',
          accessToken: 'fake-token',
        });
      }).toThrow('No region was given.');
    });
  });

  describe('middleware order (Vertex adaptation runs inside user middleware)', () => {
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
    });

    const createParams = {
      model: 'claude-sonnet-5-5',
      max_tokens: 1024,
      messages: [{ content: 'Hello', role: 'user' as const }],
    };
    const countTokensParams = { model: createParams.model, messages: createParams.messages };

    test('middleware observes the canonical request without Google credentials; the wire receives the Vertex shape', async () => {
      const observed: { url?: string; body?: any; authorization?: string | null; version?: string | null } =
        {};
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
        middleware: [
          async (request, next) => {
            observed.url = request.url;
            observed.body = JSON.parse(request.body as string);
            observed.authorization = request.headers.get('authorization');
            observed.version = request.headers.get('anthropic-version');
            return next(request);
          },
        ],
      });

      await client.messages.create(createParams);

      expect(observed.url).toBe('https://us-east5-aiplatform.googleapis.com/v1/v1/messages');
      expect(observed.body.model).toBe(createParams.model);
      expect(observed.body.anthropic_version).toBeUndefined();
      expect(observed.authorization).toBeNull();

      const [wireUrl, wireInit] = mockFetch.mock.calls[0]!;
      expect(wireUrl).toBe(
        `https://us-east5-aiplatform.googleapis.com/v1/projects/test-project/locations/us-east5/publishers/anthropic/models/${createParams.model}:rawPredict`,
      );
      const wireHeaders = new Headers(wireInit.headers);
      expect(wireHeaders.get('authorization')).toBe('Bearer fake-token');
      expect(wireHeaders.has('anthropic-version')).toBe(false);
      const wireBody = JSON.parse(wireInit.body);
      expect(wireBody.model).toBeUndefined();
      expect(wireBody.anthropic_version).toBe(observed.version);
    });

    test.each([
      { name: 'a header the caller set', headers: { 'anthropic-version': '2030-01-01' }, sent: '2030-01-01' },
      { name: 'a header the caller removed', headers: { 'anthropic-version': null }, sent: undefined },
      { name: 'a body value the caller set', body: { anthropic_version: '2030-01-02' }, sent: '2030-01-02' },
    ])('$name sends $sent in the body', async ({ headers, body, sent }) => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
        defaultHeaders: headers,
      });

      await client.messages.create({ ...createParams, ...body });

      const [, wireInit] = mockFetch.mock.calls[0]!;
      expect(new Headers(wireInit.headers).has('anthropic-version')).toBe(false);
      expect(JSON.parse(wireInit.body).anthropic_version).toBe(sent);
    });

    test('an Authorization header set by middleware wins over the Google credentials', async () => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
        middleware: [
          async (request, next) => {
            request.headers.set('authorization', 'Bearer middleware-token');
            return next(request);
          },
        ],
      });

      await client.messages.create(createParams);

      const [, wireInit] = mockFetch.mock.calls[0]!;
      expect(new Headers(wireInit.headers).get('authorization')).toBe('Bearer middleware-token');
    });

    test('the stream flag stays in the body and selects the streamRawPredict endpoint', async () => {
      mockFetch.mockImplementationOnce(() =>
        Promise.resolve(
          new Response('event: message_stop\ndata: {"type":"message_stop"}\n\n', {
            status: 200,
            headers: { 'content-type': 'text/event-stream' },
          }),
        ),
      );
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });

      await client.messages.create({ ...createParams, stream: true });

      const [wireUrl, wireInit] = mockFetch.mock.calls[0]!;
      expect(wireUrl).toBe(
        `https://us-east5-aiplatform.googleapis.com/v1/projects/test-project/locations/us-east5/publishers/anthropic/models/${createParams.model}:streamRawPredict`,
      );
      expect(JSON.parse(wireInit.body).stream).toBe(true);
    });

    test.each([
      {
        name: 'a failed response',
        stream: false,
        respond: () =>
          new Response('{"type":"error","error":{"type":"invalid_request_error","message":"Bad request"}}', {
            status: 400,
            headers: { 'content-type': 'application/json' },
          }),
        endpoint: 'rawPredict',
      },
      {
        name: "a stream's error event",
        stream: true,
        respond: () =>
          new Response(
            'event: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}\n\n',
            { status: 200, headers: { 'content-type': 'text/event-stream' } },
          ),
        endpoint: 'streamRawPredict',
      },
    ])('$name names the URL that was requested', async ({ stream, respond, endpoint }) => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        // `fetch` records the URL it requested in `Response.url`, which `new Response()` leaves empty.
        fetch: async (url) => Object.defineProperty(respond(), 'url', { value: String(url) }),
      });

      const send = async () => {
        const result = await client.messages.create({ ...createParams, stream });
        if (result instanceof Stream) {
          for await (const _ of result) {
            // consume
          }
        }
      };

      const path = `/v1/projects/test-project/locations/us-east5/publishers/anthropic/models/${createParams.model}:${endpoint}`;
      await expect(send()).rejects.toMatchObject({
        message: expect.stringContaining(`path: ${path}`),
        request: { method: 'post', url: `https://us-east5-aiplatform.googleapis.com${path}` },
      });
    });

    test.each(
      [
        { model: 'claude-sonnet-4-5@20250929', encoded: 'claude-sonnet-4-5@20250929' },
        { model: '../../x', encoded: '..%2F..%2Fx' },
        { model: '..', encoded: '..' },
        { model: '.', encoded: '.' },
        { model: 'a;b', encoded: 'a%3Bb' },
        { model: 'a;b;c', encoded: 'a%3Bb%3Bc' },
        { model: 'a;', encoded: 'a%3B' },
        { model: '...;x', encoded: '...%3Bx' },
        { model: '..x;y', encoded: '..x%3By' },
        { model: 'x;..', encoded: 'x%3B..' },
        { model: 'a/b;c', encoded: 'a%2Fb%3Bc' },
        { model: 'm:otherVerb;x', encoded: 'm:otherVerb%3Bx' },
      ].flatMap(({ model, encoded }) => [
        { model, stream: false, sent: `${encoded}:rawPredict` },
        { model, stream: true, sent: `${encoded}:streamRawPredict` },
      ]),
    )('model $model is sent as $sent', async ({ model, stream, sent }) => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });

      await client.messages.create({ ...createParams, model, stream });

      const [wireUrl] = mockFetch.mock.calls[0]!;
      expect(wireUrl).toBe(
        `https://us-east5-aiplatform.googleapis.com/v1/projects/test-project/locations/us-east5/publishers/anthropic/models/${sent}`,
      );
    });

    test('an empty model throws before any request is sent', async () => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });

      await expect(client.messages.create({ ...createParams, model: '' })).rejects.toThrow(
        'Value "" can\'t be safely passed as a path parameter',
      );

      expect(mockFetch).not.toHaveBeenCalled();
    });

    test.each(
      [';', ';x', '.;', '.;x', '..;', '..;x'].flatMap((model) => [
        { model, stream: false },
        { model, stream: true },
      ]),
    )('model $model with stream $stream throws before any request is sent', async ({ model, stream }) => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });

      // The method name shares the model's path segment, so the error can quote both.
      await expect(client.messages.create({ ...createParams, model, stream })).rejects.toThrow(
        `Path parameters result in path with invalid segments:\nValue "${model}`,
      );

      expect(mockFetch).not.toHaveBeenCalled();
    });

    test('rewrites count_tokens requests to the count-tokens endpoint', async () => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });

      await client.messages.countTokens({
        model: createParams.model,
        messages: createParams.messages,
      });

      const [wireUrl] = mockFetch.mock.calls[0]!;
      expect(wireUrl).toBe(
        'https://us-east5-aiplatform.googleapis.com/v1/projects/test-project/locations/us-east5/publishers/anthropic/models/count-tokens:rawPredict',
      );
    });

    test('a copy re-derives its host after a region override', async () => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        accessToken: 'fake-token',
        fetch: mockFetch as any,
      });

      await client.withOptions({ region: 'europe-west1' }).messages.create(createParams);

      expect(mockFetch.mock.calls[0]![0]).toBe(
        'https://europe-west1-aiplatform.googleapis.com/v1/projects/test-project/locations/europe-west1/publishers/anthropic/models/claude-sonnet-5-5:rawPredict',
      );
    });

    test('a copy keeps an explicit base URL after a region override', async () => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        accessToken: 'fake-token',
        baseURL: 'https://vertex.test/v1',
        fetch: mockFetch as any,
      });

      await client.withOptions({ region: 'europe-west1' }).messages.create(createParams);

      expect(mockFetch.mock.calls[0]![0]).toBe(
        'https://vertex.test/v1/projects/test-project/locations/europe-west1/publishers/anthropic/models/claude-sonnet-5-5:rawPredict',
      );
    });

    test.each([
      { name: 'the usual project ID and region', sent: 'projects/test-project/locations/us-east5' },
      { name: 'a "/" in the project ID', projectId: 'a/b', sent: 'projects/a%2Fb/locations/us-east5' },
      { name: 'a "/" in the region', region: 'a/b', sent: 'projects/test-project/locations/a%2Fb' },
      { name: 'a ";" in the project ID', projectId: 'a;b', sent: 'projects/a;b/locations/us-east5' },
      { name: 'a ";" in the region', region: 'a;b', sent: 'projects/test-project/locations/a;b' },
    ])('$name is sent as $sent', async ({ projectId = 'test-project', region = 'us-east5', sent }) => {
      const client = new AnthropicVertex({
        region,
        projectId,
        // The default host is built from the region.
        baseURL: 'https://vertex.test/v1',
        fetch: mockFetch as any,
      });

      await client.messages.create(createParams);
      await client.messages.countTokens(countTokensParams);

      const modelsURL = `https://vertex.test/v1/${sent}/publishers/anthropic/models`;
      expect(mockFetch.mock.calls.map(([wireUrl]) => wireUrl)).toEqual([
        `${modelsURL}/${createParams.model}:rawPredict`,
        `${modelsURL}/count-tokens:rawPredict`,
      ]);
    });

    test('a ";" in the project ID and region is sent as it is when the model has one too', async () => {
      const client = new AnthropicVertex({
        region: 'c;d',
        projectId: 'a;b',
        baseURL: 'https://vertex.test/v1',
        fetch: mockFetch as any,
      });

      await client.messages.create({ ...createParams, model: 'e;f' });

      const [wireUrl] = mockFetch.mock.calls[0]!;
      expect(wireUrl).toBe(
        'https://vertex.test/v1/projects/a;b/locations/c;d/publishers/anthropic/models/e%3Bf:rawPredict',
      );
    });

    test.each([
      { path: '/v1/projects/p/locations/us-east5/models', sent: '/v1/projects/p/locations/us-east5/models' },
      { path: '/projects/p/locations/us-east5/models', sent: '/v1/projects/p/locations/us-east5/models' },
      { path: '/v1/new?beta=true', sent: '/v1/new?beta=true' },
    ])('a raw request to $path goes to $sent', async ({ path, sent }) => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });

      await client.get(path);

      expect(mockFetch.mock.calls[0]![0]).toBe(`https://us-east5-aiplatform.googleapis.com${sent}`);
    });

    test('a message keeps a base URL that has the version twice', async () => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        baseURL: 'https://gateway.test/v1/v1',
        fetch: mockFetch as any,
      });

      await client.messages.create(createParams);

      expect(mockFetch.mock.calls[0]![0]).toMatch(/^https:\/\/gateway\.test\/v1\/v1\/projects\//);
    });

    test.each(
      ['..', ';x', '.;x', '..;x'].flatMap((value) => [
        { name: 'project ID', value, override: { projectId: value } },
        { name: 'region', value, override: { region: value } },
      ]),
    )('a $name of $value throws before any request is sent', async ({ value, override }) => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        ...override,
        baseURL: 'https://vertex.test/v1',
        fetch: mockFetch as any,
      });

      const message = `Value "${value}" can't be safely passed as a path parameter`;
      await expect(client.messages.create(createParams)).rejects.toThrow(message);
      await expect(client.messages.countTokens(countTokensParams)).rejects.toThrow(message);

      expect(mockFetch).not.toHaveBeenCalled();
    });

    test('an empty project ID that the credentials cannot fill in throws before any request is sent', async () => {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: '',
        authClient: {
          getRequestHeaders: async () => new Headers({ authorization: 'Bearer fake-token' }),
        } as any,
        fetch: mockFetch as any,
      });

      const message = 'No projectId was given and it could not be resolved from credentials.';
      await expect(client.messages.create(createParams)).rejects.toThrow(message);
      await expect(client.messages.countTokens(countTokensParams)).rejects.toThrow(message);

      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('user profiles', () => {
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({}),
        text: () => Promise.resolve('{}'),
      }),
    );

    beforeEach(() => {
      mockFetch.mockClear();
    });

    const newClient = () =>
      new AnthropicVertex({ region: 'us-east5', projectId: 'test-project', fetch: mockFetch as any });

    const params = {
      model: 'claude-sonnet-5-5',
      max_tokens: 1024,
      messages: [{ content: 'Hello', role: 'user' as const }],
    };
    const countTokensParams = { model: params.model, messages: params.messages };
    const modelsURL =
      'https://us-east5-aiplatform.googleapis.com/v1/projects/test-project/locations/us-east5/publishers/anthropic/models';

    test.each<[string, (client: AnthropicVertex) => Promise<unknown>, string]>([
      [
        'messages.create',
        (client) => client.messages.create({ ...params, user_profile_id: 'uprof_fake' }),
        `${modelsURL}/${params.model}:rawPredict`,
      ],
      [
        'beta.messages.create',
        (client) => client.beta.messages.create({ ...params, user_profile_id: 'uprof_fake' }),
        `${modelsURL}/${params.model}:rawPredict`,
      ],
      [
        'messages.countTokens',
        (client) => client.messages.countTokens({ ...countTokensParams, user_profile_id: 'uprof_fake' }),
        `${modelsURL}/count-tokens:rawPredict`,
      ],
      [
        'beta.messages.countTokens',
        (client) => client.beta.messages.countTokens({ ...countTokensParams, user_profile_id: 'uprof_fake' }),
        `${modelsURL}/count-tokens:rawPredict`,
      ],
    ])('%s sends the ID as a header', async (_name, send, url) => {
      await send(newClient());

      const [wireUrl, wireInit] = mockFetch.mock.calls[0]!;
      expect(wireUrl).toBe(url);
      expect(new Headers(wireInit.headers).get('anthropic-user-profile-id')).toBe('uprof_fake');
      expect(JSON.parse(wireInit.body).user_profile_id).toBeUndefined();
    });

    const unavailable = 'Managing user profiles is not available on `AnthropicVertex`';

    test('userProfiles throws an explanatory error', () => {
      expect(() => newClient().userProfiles).toThrow(unavailable);
    });

    test('beta.userProfiles throws an explanatory error', () => {
      expect(() => (newClient().beta as any).userProfiles).toThrow(unavailable);
    });
  });

  test('beta.organization throws an explanatory error', () => {
    const client = new AnthropicVertex({ region: 'us-east5', projectId: 'test-project' });

    expect(() => (client.beta as any).organization).toThrow(
      'The Admin API is not available on `AnthropicVertex`',
    );
  });

  test('a raw request to an endpoint that Vertex lacks is sent', async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json({}));
    const client = new AnthropicVertex({
      region: 'us-east5',
      projectId: 'test-project',
      baseURL: 'http://localhost:4010',
      fetch,
    });

    await client.post('/v1/messages/future', { body: { model: 'claude-a' } });

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://localhost:4010/v1/messages/future');
    expect(JSON.parse(init.body).model).toBe('claude-a');
  });

  describe('ambient first-party credentials never reach Vertex', () => {
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({}),
        text: () => Promise.resolve('{}'),
      }),
    );

    const envVars = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_CONFIG_DIR'];
    const originalEnv: Record<string, string | undefined> = {};
    let testDir: string;

    beforeEach(() => {
      mockFetch.mockClear();
      for (const name of envVars) {
        originalEnv[name] = process.env[name];
        delete process.env[name];
      }
      testDir = mkdtempSync(path.join(tmpdir(), 'vertex-creds-test-'));
    });

    afterEach(() => {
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
      model: 'claude-sonnet-5-5',
      max_tokens: 1024,
      messages: [{ content: 'Hello', role: 'user' as const }],
    };

    test('env ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN are not sent to the Google endpoint', async () => {
      process.env['ANTHROPIC_API_KEY'] = 'env-anthropic-key';
      process.env['ANTHROPIC_AUTH_TOKEN'] = 'env-oauth-token';

      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });
      expect(client.apiKey).toBeNull();
      expect(client.authToken).toBeNull();

      await client.messages.create(createParams);

      const [, wireInit] = mockFetch.mock.calls[0]!;
      const wireHeaders = new Headers(wireInit.headers);
      expect(wireHeaders.get('x-api-key')).toBeNull();
      expect(wireHeaders.get('authorization')).toBe('Bearer fake-token');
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

      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        fetch: mockFetch as any,
      });

      await client.messages.create(createParams);

      // Exactly the one Vertex request — no token-exchange call — and only
      // the Google credential on the wire.
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [wireUrl, wireInit] = mockFetch.mock.calls[0]!;
      expect(wireUrl).not.toContain('/v1/oauth/token');
      const wireHeaders = new Headers(wireInit.headers);
      expect(wireHeaders.get('x-api-key')).toBeNull();
      expect(wireHeaders.get('authorization')).toBe('Bearer fake-token');
      expect(wireHeaders.get('anthropic-organization-id')).toBeNull();
    });
  });

  describe.each<[string, (extra: object) => AnthropicVertex]>([
    [
      'the constructor',
      (extra) => new AnthropicVertex({ region: 'us-east5', projectId: 'test-project', ...extra }),
    ],
    [
      'withOptions',
      (extra) => new AnthropicVertex({ region: 'us-east5', projectId: 'test-project' }).withOptions(extra),
    ],
  ])('%s', (_where, build) => {
    test.each<[string, object]>([
      ['apiKey', { apiKey: 'first-party-key' }],
      ['authToken', { authToken: 'first-party-token' }],
      ['credentials', { credentials: async () => ({ token: 'first-party-token', expiresAt: null }) }],
      ['config', { config: { authentication: { type: 'user_oauth' } } }],
      ['profile', { profile: 'my-profile' }],
    ])('rejects `%s`', (name, extra) => {
      expect(() => build(extra)).toThrow(
        `The \`${name}\` option is not supported by AnthropicVertex; authentication uses ` +
          'Google credentials (`googleAuth`, `authClient`, or Application Default Credentials).',
      );
    });
  });

  test('a copy keeps the region and project of its parent', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { headers: { 'content-type': 'application/json' } }));
    const client = new AnthropicVertex({ region: 'us-east5', projectId: 'my-project', fetch: mockFetch });

    await client.withOptions({ timeout: 1234 }).messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 1024,
      messages: [{ content: 'Hello', role: 'user' }],
    });

    expect(mockFetch.mock.calls[0]![0]).toBe(
      'https://us-east5-aiplatform.googleapis.com/v1/projects/my-project/locations/us-east5/publishers/anthropic/models/claude-sonnet-5-5:rawPredict',
    );
  });

  test.each<[string, string]>([
    ['googleAuth', 'authClient'],
    ['authClient', 'googleAuth'],
  ])('a copy of a client built with `%s` can be given `%s`', async (parentOption, copyOption) => {
    const mockFetch = vi
      .fn()
      .mockImplementation(
        async () => new Response('{}', { headers: { 'content-type': 'application/json' } }),
      );
    const authClient = (token: string) => ({
      projectId: 'my-project',
      getRequestHeaders: async () => ({ authorization: `Bearer ${token}` }),
    });
    const credential = (option: string, token: string) => ({
      [option]: option === 'authClient' ? authClient(token) : { getClient: async () => authClient(token) },
    });
    const client = new AnthropicVertex({
      region: 'us-east5',
      fetch: mockFetch,
      ...credential(parentOption, 'parent-token'),
    });

    await client.withOptions(credential(copyOption, 'copy-token')).messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 1024,
      messages: [{ content: 'Hello', role: 'user' }],
    });

    expect(new Headers(mockFetch.mock.calls[0]![1].headers).get('authorization')).toBe('Bearer copy-token');
  });

  test('a helper sub-client is refused rather than sent out with the Google credentials', () => {
    const client = new AnthropicVertex({ region: 'us-east5', projectId: 'test-project' });

    expect(() =>
      // @ts-expect-error the helpers take an `Anthropic` client
      copyClientForHelper(client, { authToken: 'environment-key', helper: 'environments-work-poller' }),
    ).toThrow('The `authToken` option is not supported by AnthropicVertex');
  });

  test('user agent is a hardcoded string', async () => {
    const originalName = AnthropicVertex.name;
    // Rename the class, as a minifier would, to prove the header isn't derived from it.
    Object.defineProperty(AnthropicVertex, 'name', { value: 'MinifiedClient' });
    try {
      const client = new AnthropicVertex({
        region: 'us-east5',
        projectId: 'test-project',
        accessToken: 'fake-token',
      });
      expect(client.constructor.name).toBe('MinifiedClient');
      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.get('user-agent')).toBe(`AnthropicVertex/JS ${VERSION}`);
    } finally {
      Object.defineProperty(AnthropicVertex, 'name', { value: originalName });
    }
  });
});

describe('credential resolution retries', () => {
  const mockFetch = vi.fn().mockImplementation(() =>
    Promise.resolve({
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({}),
      text: () => Promise.resolve('{}'),
    }),
  );

  beforeEach(() => {
    mockFetch.mockClear();
  });

  const createParams = {
    model: 'claude-opus-4-8',
    max_tokens: 1024,
    messages: [{ content: 'Hello', role: 'user' as const }],
  };

  const transientFailure = new Error('metadata server unavailable');

  const makeClient = (getRequestHeaders: Mock, maxRetries: number) =>
    new AnthropicVertex({
      region: 'us-central1',
      projectId: 'test-project',
      authClient: { projectId: 'test-project', getRequestHeaders } as any,
      fetch: mockFetch as any,
      maxRetries,
    });

  test('a transient OAuth token failure is retried', async () => {
    const getRequestHeaders = vi
      .fn()
      .mockRejectedValueOnce(transientFailure)
      .mockResolvedValue({ authorization: 'Bearer fake-token' });

    await makeClient(getRequestHeaders, 2).messages.create(createParams);

    expect(getRequestHeaders).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('persistent OAuth failures surface as APIConnectionError once retries are exhausted', async () => {
    const getRequestHeaders = vi.fn().mockRejectedValue(transientFailure);

    await expect(makeClient(getRequestHeaders, 1).messages.create(createParams)).rejects.toThrow(
      APIConnectionError,
    );

    expect(getRequestHeaders).toHaveBeenCalledTimes(2);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test('does not emit unhandledRejection when credentials fail to load; the error surfaces on the first request', async () => {
    const loadFailure = new Error('Could not load the default credentials');

    const handler = vi.fn();
    process.on('unhandledRejection', handler);
    try {
      const client = new AnthropicVertex({
        region: 'us-central1',
        projectId: 'test-project',
        googleAuth: { getClient: () => Promise.reject(loadFailure) } as any,
        fetch: mockFetch as any,
        maxRetries: 0,
      });
      await new Promise((r) => setImmediate(r));
      expect(handler).not.toHaveBeenCalled();

      const error = await client.messages.create(createParams).catch((err) => err);
      expect(error).toBeInstanceOf(APIConnectionError);
      expect(error.cause).toBe(loadFailure);
      expect(mockFetch).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', handler);
    }
  });
});

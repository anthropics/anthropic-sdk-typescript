import type { MockInstance } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { VERSION } from '@anthropic-ai/sdk/version';
import { AnthropicGoogleCloud } from '../src';
import { APIConnectionError } from '@anthropic-ai/sdk';
import { GoogleAuth, UserRefreshClient, gaxios } from 'google-auth-library';

// A fully-resolvable Anthropic profile (config + oauth credentials + base_url)
// that the base client's credential chain would adopt if it ever ran.
const PROFILE_FIXTURE_DIR = path.join(__dirname, 'fixtures', 'anthropic-config');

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

const makeRequest = async (client: AnthropicGoogleCloud) => {
  await client.messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 1024,
    messages: [{ content: 'Test message', role: 'user' }],
  });
};

const getRequestHeaders = (): Headers => {
  const [, options] = mockFetch.mock.calls[0]!;
  return options.headers as Headers;
};

const requestedURLs = (): string[] => mockFetch.mock.calls.map(([url]) => url);

describe('AnthropicGoogleCloud', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    global.fetch = mockFetch;
    mockFetch.mockClear();
    // Keep the suite hermetic: without this, constructing a client with no
    // bearerTokenProvider/authClient starts a real ADC probe (keyfile reads
    // and a GCE metadata request) whose outcome depends on the machine.
    vi.spyOn(GoogleAuth.prototype, 'getClient').mockResolvedValue({
      getAccessToken: vi.fn().mockResolvedValue({ token: 'adc-token' }),
    } as any);
    process.env = { ...originalEnv };
    delete process.env['ANTHROPIC_API_KEY'];
    delete process.env['ANTHROPIC_AUTH_TOKEN'];
    delete process.env['ANTHROPIC_BASE_URL'];
    delete process.env['ANTHROPIC_CONFIG_DIR'];
    delete process.env['ANTHROPIC_PROFILE'];
    delete process.env['ANTHROPIC_CUSTOM_HEADERS'];
    delete process.env['ANTHROPIC_GOOGLE_CLOUD_BASE_URL'];
    delete process.env['ANTHROPIC_GOOGLE_CLOUD_PROJECT'];
    delete process.env['ANTHROPIC_GOOGLE_CLOUD_LOCATION'];
    delete process.env['ANTHROPIC_GOOGLE_CLOUD_WORKSPACE_ID'];
    delete process.env['GOOGLE_CLOUD_PROJECT'];
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  describe('base URL derivation', () => {
    test('derives the gateway URL from project + location + workspace', () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
      });

      expect(client.baseURL).toBe(
        'https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/workspaces/wrkspc_test/invoke',
      );
    });

    test('location defaults to global', () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        workspaceId: 'wrkspc_test',
      });

      expect(client.location).toBe('global');
      expect(client.baseURL).toBe(
        'https://claude.googleapis.com/v1/projects/my-project/locations/global/workspaces/wrkspc_test/invoke',
      );
    });

    test('explicit baseURL is used verbatim', () => {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://my-gateway.example.com',
        workspaceId: 'wrkspc_test',
      });

      expect(client.baseURL).toBe('https://my-gateway.example.com');
    });

    const options = {
      project: 'my-project',
      location: 'us-central1',
      workspaceId: 'wrkspc_test',
      bearerTokenProvider: async () => 'my-google-token',
      maxRetries: 0,
    };

    test.each([
      { project: 'my-project', location: 'global' },
      { project: 'example.com:my-project', location: 'us-central1' },
    ])('project $project and location $location are sent as they are', async ({ project, location }) => {
      const client = new AnthropicGoogleCloud({
        ...options,
        project,
        location,
        workspaceId: 'wrkspc_01AbCdEf',
      });

      await makeRequest(client);
      await client.beta.organization.workspaces.list();

      const locationURL = `https://claude.googleapis.com/v1/projects/${project}/locations/${location}`;
      expect(requestedURLs()).toEqual([
        `${locationURL}/workspaces/wrkspc_01AbCdEf/invoke/v1/messages`,
        `${locationURL}/claudeOrganization/invoke/v1/organizations/workspaces`,
      ]);
    });

    test.each([
      { override: { project: 'a/b' }, sent: 'projects/a%2Fb/locations/us-central1' },
      { override: { location: 'a/b' }, sent: 'projects/my-project/locations/a%2Fb' },
      { override: { project: 'a;b' }, sent: 'projects/a;b/locations/us-central1' },
      { override: { location: 'a;b' }, sent: 'projects/my-project/locations/a;b' },
    ])('$override is sent as $sent', async ({ override, sent }) => {
      const client = new AnthropicGoogleCloud({ ...options, ...override });

      await makeRequest(client);
      await client.beta.organization.workspaces.list();

      const locationURL = `https://claude.googleapis.com/v1/${sent}`;
      expect(requestedURLs()).toEqual([
        `${locationURL}/workspaces/wrkspc_test/invoke/v1/messages`,
        `${locationURL}/claudeOrganization/invoke/v1/organizations/workspaces`,
      ]);
    });

    test.each([
      { workspaceId: 'a/b', sent: 'a%2Fb' },
      { workspaceId: 'a;b', sent: 'a;b' },
    ])('workspace ID $workspaceId is sent as $sent', async ({ workspaceId, sent }) => {
      const client = new AnthropicGoogleCloud({ ...options, workspaceId });

      await makeRequest(client);

      expect(requestedURLs()).toEqual([
        `https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/workspaces/${sent}/invoke/v1/messages`,
      ]);
    });

    test.each(
      ['.', '..', ';x', '.;x', '..;x'].flatMap((value) => [
        { name: 'project', value, override: { project: value } },
        { name: 'project with no workspace ID', value, override: { project: value, workspaceId: undefined } },
        { name: 'location', value, override: { location: value } },
        { name: 'workspace ID', value, override: { workspaceId: value } },
      ]),
    )('a $name of $value throws from the constructor', ({ value, override }) => {
      expect(() => new AnthropicGoogleCloud({ ...options, ...override })).toThrow(
        `Value "${value}" can't be safely passed as a path parameter`,
      );
      expect(mockFetch).not.toHaveBeenCalled();
    });

    test.each(
      ['..', ';x', '.;x', '..;x'].flatMap((value) => [
        { name: 'resolved project', value, resolved: value, override: {} },
        { name: 'location', value, resolved: 'adc-project', override: { location: value } },
        { name: 'workspace ID', value, resolved: 'adc-project', override: { workspaceId: value } },
      ]),
    )(
      'when the project is resolved lazily, a $name of $value rejects ready and the first request',
      async ({ value, resolved, override }) => {
        const getProjectIdSpy: MockInstance = vi.spyOn(GoogleAuth.prototype, 'getProjectId');
        getProjectIdSpy.mockResolvedValue(resolved);
        const client = new AnthropicGoogleCloud({ ...options, project: undefined, ...override });

        const message = `Value "${value}" can't be safely passed as a path parameter`;
        await expect(client.ready).rejects.toThrow(message);
        await expect(makeRequest(client)).rejects.toThrow(message);
        expect(mockFetch).not.toHaveBeenCalled();
      },
    );
  });

  describe('environment resolution', () => {
    test('resolves project, base URL, and workspace from env vars', () => {
      process.env['ANTHROPIC_GOOGLE_CLOUD_PROJECT'] = 'env-project';
      process.env['ANTHROPIC_GOOGLE_CLOUD_WORKSPACE_ID'] = 'wrkspc_env';

      const client = new AnthropicGoogleCloud({ location: 'europe-west1' });

      expect(client.project).toBe('env-project');
      expect(client.workspaceId).toBe('wrkspc_env');
      expect(client.baseURL).toContain('claude.googleapis.com');
      expect(client.baseURL).toContain('locations/europe-west1');
      expect(client.baseURL).toContain('projects/env-project');
      expect(client.baseURL).toContain('workspaces/wrkspc_env');
    });

    test('ANTHROPIC_GOOGLE_CLOUD_BASE_URL overrides derivation', () => {
      process.env['ANTHROPIC_GOOGLE_CLOUD_BASE_URL'] = 'https://env-gateway.example.com';

      const client = new AnthropicGoogleCloud({ workspaceId: 'wrkspc_test' });

      expect(client.baseURL).toBe('https://env-gateway.example.com');
    });

    test('resolves location from ANTHROPIC_GOOGLE_CLOUD_LOCATION', () => {
      process.env['ANTHROPIC_GOOGLE_CLOUD_LOCATION'] = 'europe-west4';

      const client = new AnthropicGoogleCloud({ project: 'my-project', workspaceId: 'wrkspc_test' });

      expect(client.location).toBe('europe-west4');
      expect(client.baseURL).toContain('locations/europe-west4');
    });

    test('falls back to GOOGLE_CLOUD_PROJECT after ANTHROPIC_GOOGLE_CLOUD_PROJECT', () => {
      process.env['GOOGLE_CLOUD_PROJECT'] = 'gcp-env-project';

      const client = new AnthropicGoogleCloud({ location: 'us-central1', workspaceId: 'wrkspc_test' });

      expect(client.project).toBe('gcp-env-project');
      expect(client.baseURL).toContain('projects/gcp-env-project');
    });

    test('ANTHROPIC_GOOGLE_CLOUD_PROJECT beats GOOGLE_CLOUD_PROJECT', () => {
      process.env['ANTHROPIC_GOOGLE_CLOUD_PROJECT'] = 'anthropic-env-project';
      process.env['GOOGLE_CLOUD_PROJECT'] = 'gcp-env-project';

      const client = new AnthropicGoogleCloud({ location: 'us-central1', workspaceId: 'wrkspc_test' });

      expect(client.project).toBe('anthropic-env-project');
    });

    test('constructor args take precedence over env vars', () => {
      process.env['ANTHROPIC_GOOGLE_CLOUD_WORKSPACE_ID'] = 'wrkspc_env';

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        project: 'my-project',
        workspaceId: 'wrkspc_arg',
      });

      expect(client.workspaceId).toBe('wrkspc_arg');
    });

    test('empty-string ANTHROPIC_GOOGLE_CLOUD_* env vars are treated as unset', () => {
      // Exported-but-empty vars (common in CI templating) must not derive a ""
      // base URL or treat an empty workspace ID as set.
      process.env['ANTHROPIC_GOOGLE_CLOUD_BASE_URL'] = '';
      process.env['ANTHROPIC_GOOGLE_CLOUD_PROJECT'] = '';
      process.env['ANTHROPIC_GOOGLE_CLOUD_LOCATION'] = '';
      process.env['ANTHROPIC_GOOGLE_CLOUD_WORKSPACE_ID'] = '';
      process.env['GOOGLE_CLOUD_PROJECT'] = '';

      expect(
        new AnthropicGoogleCloud({ project: 'my-project', location: 'us-central1' }).workspaceId,
      ).toBeUndefined();

      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
      });
      expect(client.baseURL).toContain('claude.googleapis.com');
      expect(client.baseURL).toContain('projects/my-project');
    });
  });

  describe('validation', () => {
    test('throws when skipAuth is set and neither project nor baseURL is given', () => {
      // With skipAuth there are no Google credentials to resolve a project from lazily.
      expect(
        () =>
          new AnthropicGoogleCloud({ location: 'us-central1', workspaceId: 'wrkspc_test', skipAuth: true }),
      ).toThrow('No project was given');
    });

    test.each([
      ['a derived URL', { project: 'my-project' }],
      ['a derived URL and skipAuth', { project: 'my-project', skipAuth: true }],
      ['an explicit baseURL', { baseURL: 'https://gw.example.com' }],
    ])('does not require a workspace ID to construct with %s', (_, options) => {
      const client = new AnthropicGoogleCloud(options);

      expect(client.workspaceId).toBeUndefined();
    });

    test('throws when both authClient and googleAuth are given', () => {
      expect(
        () =>
          new AnthropicGoogleCloud({
            baseURL: 'https://gw.example.com',
            workspaceId: 'wrkspc_test',
            authClient: {} as any,
            googleAuth: {} as any,
          }),
      ).toThrow('mutually exclusive');
    });

    test.each(['apiKey', 'authToken'])('rejects an explicit `%s` option at runtime', (key) => {
      expect(
        () =>
          new AnthropicGoogleCloud({
            baseURL: 'https://gw.example.com',
            workspaceId: 'wrkspc_test',
            [key]: 'first-party-cred',
          } as any),
      ).toThrow(`The \`${key}\` option is not supported`);
    });

    test.each([
      ['bearerTokenProvider', async () => 'token'],
      ['googleAuth', {}],
      ['authClient', {}],
    ])('throws when skipAuth is combined with %s', (key, value) => {
      expect(
        () =>
          new AnthropicGoogleCloud({
            baseURL: 'https://gw.example.com',
            skipAuth: true,
            [key]: value,
          } as any),
      ).toThrow('mutually exclusive');
    });
  });

  describe('lazy project resolution', () => {
    let getProjectIdSpy: MockInstance;

    beforeEach(() => {
      getProjectIdSpy = vi.spyOn(GoogleAuth.prototype, 'getProjectId');
    });

    test('back-fills the project from credentials; first request goes to the derived URL', async () => {
      // Must not leak in while the base URL is still unresolved.
      process.env['ANTHROPIC_BASE_URL'] = 'https://api.anthropic.com';
      getProjectIdSpy.mockResolvedValue('adc-project');

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        maxRetries: 0,
      });

      expect(client.project).toBeNull();

      await makeRequest(client);

      expect(client.project).toBe('adc-project');
      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toBe(
        'https://claude.googleapis.com/v1/projects/adc-project/locations/us-central1/workspaces/wrkspc_test/invoke/v1/messages',
      );
      expect(getRequestHeaders().get('authorization')).toBe('Bearer adc-token');
    });

    test('ready resolves with the back-filled project and base URL', async () => {
      getProjectIdSpy.mockResolvedValue('adc-project');

      const client = new AnthropicGoogleCloud({ location: 'europe-west1', workspaceId: 'wrkspc_test' });

      await expect(client.ready).resolves.toBeUndefined();
      expect(client.project).toBe('adc-project');
      expect(client.baseURL).toContain('projects/adc-project');
    });

    test('ready resolves immediately when the project is given', async () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
      });

      await expect(client.ready).resolves.toBeUndefined();
      expect(getProjectIdSpy).not.toHaveBeenCalled();
    });

    test('ready resolves immediately when an explicit baseURL is given', async () => {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
      });

      await expect(client.ready).resolves.toBeUndefined();
      expect(getProjectIdSpy).not.toHaveBeenCalled();
    });

    test('resolves the project even when tokens come from a bearerTokenProvider', async () => {
      getProjectIdSpy.mockResolvedValue('adc-project');

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      await makeRequest(client);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toContain('projects/adc-project');
      expect(getRequestHeaders().get('authorization')).toBe('Bearer my-google-token');
    });

    test('first request rejects with a clear error when no project is resolvable', async () => {
      getProjectIdSpy.mockRejectedValue(
        new Error('Unable to detect a Project Id in the current environment.'),
      );

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        maxRetries: 0,
      });

      await expect(makeRequest(client)).rejects.toThrow(
        'No project was given and it could not be resolved from Google credentials. Set `project` or the ' +
          '`ANTHROPIC_GOOGLE_CLOUD_PROJECT` environment variable (or provide `baseURL`).',
      );
      expect(mockFetch).not.toHaveBeenCalled();
    });

    test('does not emit unhandledRejection when ready rejects and is not awaited', async () => {
      getProjectIdSpy.mockRejectedValue(new Error('no project'));

      const handler = vi.fn();
      process.on('unhandledRejection', handler);
      try {
        new AnthropicGoogleCloud({ location: 'us-central1', workspaceId: 'wrkspc_test' });
        // Let any microtask/rejection settle
        await new Promise((r) => setImmediate(r));
        expect(handler).not.toHaveBeenCalled();
      } finally {
        process.off('unhandledRejection', handler);
      }
    });

    test('does not emit unhandledRejection when ADC discovery fails; the error surfaces on the first request', async () => {
      vi.spyOn(GoogleAuth.prototype, 'getClient').mockRejectedValue(
        new Error('Could not load the default credentials'),
      );

      const handler = vi.fn();
      process.on('unhandledRejection', handler);
      try {
        const client = new AnthropicGoogleCloud({
          project: 'my-project',
          location: 'us-central1',
          workspaceId: 'wrkspc_test',
          maxRetries: 0,
        });
        await new Promise((r) => setImmediate(r));
        expect(handler).not.toHaveBeenCalled();

        await expect(makeRequest(client)).rejects.toThrow('Could not load the default credentials');
      } finally {
        process.off('unhandledRejection', handler);
      }
    });

    test('prefers a caller-supplied googleAuth for project resolution even when bearerTokenProvider is set', async () => {
      getProjectIdSpy.mockResolvedValue('ambient-project');
      const googleAuth = new GoogleAuth({ scopes: 'https://www.googleapis.com/auth/cloud-platform' });
      vi.spyOn(googleAuth, 'getProjectId').mockResolvedValue('caller-project');

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        googleAuth,
        maxRetries: 0,
      });

      await makeRequest(client);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toContain('projects/caller-project');
      expect(getRequestHeaders().get('authorization')).toBe('Bearer my-google-token');
    });
  });

  describe('buildRequest gating', () => {
    test('the unresolved-state baseURL is an unroutable placeholder, never the default API host', () => {
      vi.spyOn(GoogleAuth.prototype, 'getProjectId').mockReturnValue(new Promise(() => {}));

      const client = new AnthropicGoogleCloud({ location: 'us-central1', workspaceId: 'wrkspc_test' });

      expect(client.baseURL).toBe('https://unresolved.invalid');
    });

    test('a direct buildRequest() call waits for resolution and targets the derived gateway URL', async () => {
      let resolveProject!: (project: string) => void;
      vi.spyOn(GoogleAuth.prototype, 'getProjectId').mockReturnValue(
        new Promise<string>((r) => (resolveProject = r)),
      );

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
      });

      const pending = client.buildRequest({ method: 'post', path: '/v1/messages', body: {} } as any);
      let settled = false;
      pending.then(
        () => (settled = true),
        () => (settled = true),
      );
      await new Promise((r) => setImmediate(r));
      expect(settled).toBe(false);

      resolveProject('adc-project');
      const { url, req } = await pending;
      expect(url).toBe(
        'https://claude.googleapis.com/v1/projects/adc-project/locations/us-central1/workspaces/wrkspc_test/invoke/v1/messages',
      );
      expect(url).not.toContain('api.anthropic.com');
      expect((req.headers as Headers).get('authorization')).toBe('Bearer my-google-token');
    });

    test('buildRequest() rejects when resolution failed — no default-host request can carry the bearer', async () => {
      vi.spyOn(GoogleAuth.prototype, 'getProjectId').mockRejectedValue(new Error('no project'));

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
      });

      await expect(
        client.buildRequest({ method: 'post', path: '/v1/messages', body: {} } as any),
      ).rejects.toThrow('No project was given');
      // The failure must leave the unroutable placeholder in place.
      expect(client.baseURL).toBe('https://unresolved.invalid');
    });
  });

  describe('withOptions', () => {
    test('clones keep the gateway options: URL, workspace ID, and token provider', async () => {
      const bearerTokenProvider = vi.fn().mockResolvedValue('my-google-token');
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_clone',
        bearerTokenProvider,
        maxRetries: 0,
      });

      const clone = client.withOptions({ timeout: 1234 });
      expect(clone.project).toBe('my-project');
      expect(clone.workspaceId).toBe('wrkspc_clone');
      expect(clone.timeout).toBe(1234);

      await makeRequest(clone);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toContain('projects/my-project');
      expect(url).toContain('workspaces/wrkspc_clone');
      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBe('Bearer my-google-token');
      expect(headers.get('anthropic-workspace-id')).toBeNull();
      expect(bearerTokenProvider).toHaveBeenCalledTimes(1);
    });

    test('clones keep a caller-supplied authClient', async () => {
      const authClient = { getAccessToken: vi.fn().mockResolvedValue({ token: 'impersonated-token' }) };
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        authClient: authClient as any,
        maxRetries: 0,
      });

      await makeRequest(client.withOptions({ maxRetries: 1 }));

      expect(authClient.getAccessToken).toHaveBeenCalledTimes(1);
      expect(getRequestHeaders().get('authorization')).toBe('Bearer impersonated-token');
    });

    test('clones keep skipAuth', async () => {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        skipAuth: true,
        maxRetries: 0,
      });

      const clone = client.withOptions({ timeout: 999 });
      expect(clone.skipAuth).toBe(true);

      await makeRequest(clone);
      expect(getRequestHeaders().get('authorization')).toBeNull();
    });

    test('a clone created mid-resolution resolves the project itself', async () => {
      vi.spyOn(GoogleAuth.prototype, 'getProjectId').mockResolvedValue('adc-project');

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        maxRetries: 0,
      });
      const clone = client.withOptions({ timeout: 999 }); // parent still resolving

      await makeRequest(clone);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toContain('projects/adc-project');
      expect(url).not.toContain('api.anthropic.com');
      expect(getRequestHeaders().get('authorization')).toBe('Bearer adc-token');
    });

    test('a clone created post-resolution inherits the derived URL without re-resolving', async () => {
      const getProjectIdSpy = vi.spyOn(GoogleAuth.prototype, 'getProjectId').mockResolvedValue('adc-project');

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        maxRetries: 0,
      });
      await client.ready;

      const clone = client.withOptions({ timeout: 999 });
      expect(clone.project).toBe('adc-project');
      expect(clone.baseURL).toContain('projects/adc-project');

      await makeRequest(clone);
      expect(getProjectIdSpy).toHaveBeenCalledTimes(1);
    });

    test('overriding workspaceId on a derived-URL clone re-derives the URL path', () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_a',
      });

      const clone = client.withOptions({ workspaceId: 'wrkspc_b' });
      expect(clone.workspaceId).toBe('wrkspc_b');
      expect(clone.project).toBe('my-project');
      expect(clone.baseURL).toBe(
        'https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/workspaces/wrkspc_b/invoke',
      );
    });

    test('overriding location on a derived-URL clone re-derives the URL path', () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_a',
      });

      const clone = client.withOptions({ location: 'europe-west4' });
      expect(clone.location).toBe('europe-west4');
      expect(clone.baseURL).toBe(
        'https://claude.googleapis.com/v1/projects/my-project/locations/europe-west4/workspaces/wrkspc_a/invoke',
      );
    });

    test('an explicit baseURL passes through clones even when gateway options change', () => {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_a',
      });

      const clone = client.withOptions({ workspaceId: 'wrkspc_b' });
      expect(clone.baseURL).toBe('https://gw.example.com');
      expect(clone.workspaceId).toBe('wrkspc_b');
    });

    test('a clone created mid-resolution derives with its overridden workspaceId', async () => {
      vi.spyOn(GoogleAuth.prototype, 'getProjectId').mockResolvedValue('adc-project');

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_a',
        maxRetries: 0,
      });
      const clone = client.withOptions({ workspaceId: 'wrkspc_b' }); // parent still resolving

      await makeRequest(clone);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toContain('projects/adc-project');
      expect(url).toContain('workspaces/wrkspc_b');
      expect(getRequestHeaders().get('anthropic-workspace-id')).toBeNull();
    });

    test.each([
      {
        name: 'googleAuth -> authClient',
        from: () => ({
          googleAuth: { getClient: async () => ({ getAccessToken: async () => ({ token: 'old' }) }) } as any,
        }),
        to: () => ({ authClient: { getAccessToken: async () => ({ token: 'new-auth-client' }) } as any }),
        expectedAuth: 'Bearer new-auth-client',
      },
      {
        name: 'authClient -> googleAuth',
        from: () => ({ authClient: { getAccessToken: async () => ({ token: 'old' }) } as any }),
        to: () => ({
          googleAuth: {
            getClient: async () => ({ getAccessToken: async () => ({ token: 'new-google-auth' }) }),
          } as any,
        }),
        expectedAuth: 'Bearer new-google-auth',
      },
      {
        name: 'googleAuth -> skipAuth',
        from: () => ({
          googleAuth: { getClient: async () => ({ getAccessToken: async () => ({ token: 'old' }) }) } as any,
        }),
        to: () => ({ skipAuth: true }),
        expectedAuth: null,
      },
      {
        name: 'bearerTokenProvider -> skipAuth',
        from: () => ({ bearerTokenProvider: async () => 'old-provider' }),
        to: () => ({ skipAuth: true }),
        expectedAuth: null,
      },
      {
        name: 'skipAuth -> bearerTokenProvider',
        from: () => ({ skipAuth: true }),
        to: () => ({ bearerTokenProvider: async () => 'new-provider' }),
        expectedAuth: 'Bearer new-provider',
      },
      {
        name: 'bearerTokenProvider -> authClient',
        from: () => ({ bearerTokenProvider: async () => 'old-provider' }),
        to: () => ({ authClient: { getAccessToken: async () => ({ token: 'new-auth-client' }) } as any }),
        expectedAuth: 'Bearer new-auth-client',
      },
      {
        name: 'bearerTokenProvider -> googleAuth',
        from: () => ({ bearerTokenProvider: async () => 'old-provider' }),
        to: () => ({
          googleAuth: {
            getClient: async () => ({ getAccessToken: async () => ({ token: 'new-google-auth' }) }),
          } as any,
        }),
        expectedAuth: 'Bearer new-google-auth',
      },
    ])('switching auth mode: $name', async ({ from, to, expectedAuth }) => {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        maxRetries: 0,
        ...from(),
      });

      await makeRequest(client.withOptions(to()));

      expect(getRequestHeaders().get('authorization')).toBe(expectedAuth);
    });
  });

  describe('organization routes', () => {
    const ORGANIZATION_BASE_URL =
      'https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/claudeOrganization/invoke';
    const WORKSPACE_BASE_URL =
      'https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/workspaces/wrkspc_test/invoke';

    test('go to the organization base, with auth attached as usual', async () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      await client.beta.organization.workspaces.list();

      expect(requestedURLs()).toEqual([`${ORGANIZATION_BASE_URL}/v1/organizations/workspaces`]);
      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBe('Bearer my-google-token');
      expect(headers.get('anthropic-workspace-id')).toBeNull();
    });

    const PROFILES_URL = `${ORGANIZATION_BASE_URL}/v1/user_profiles`;

    const userProfileCases: Array<
      [string, (client: AnthropicGoogleCloud) => PromiseLike<unknown>, string, string]
    > = [
      ['create', (client) => client.userProfiles.create({}), 'POST', PROFILES_URL],
      [
        'retrieve',
        (client) => client.userProfiles.retrieve('uprof_fake'),
        'GET',
        `${PROFILES_URL}/uprof_fake`,
      ],
      [
        'update',
        (client) => client.userProfiles.update('uprof_fake', { metadata: { key: 'value' } }),
        'POST',
        `${PROFILES_URL}/uprof_fake`,
      ],
      ['list', (client) => client.userProfiles.list(), 'GET', PROFILES_URL],
      [
        'list with a query',
        (client) => client.userProfiles.list({ limit: 1 }),
        'GET',
        `${PROFILES_URL}?limit=1`,
      ],
      [
        'delete',
        (client) => client.userProfiles.delete('uprof_fake'),
        'DELETE',
        `${PROFILES_URL}/uprof_fake`,
      ],
      ['beta list', (client) => client.beta.userProfiles.list(), 'GET', PROFILES_URL],
      [
        'beta retrieve',
        (client) => client.beta.userProfiles.retrieve('uprof_fake'),
        'GET',
        `${PROFILES_URL}/uprof_fake`,
      ],
      [
        'actionURLs create',
        (client) =>
          client.userProfiles.actionURLs.create('uprof_fake', { action: { type: 'enroll_end_user' } }),
        'POST',
        `${PROFILES_URL}/uprof_fake/action_urls`,
      ],
      [
        'beta actionURLs create',
        (client) =>
          client.beta.userProfiles.actionURLs.create('uprof_fake', { action: { type: 'enroll_end_user' } }),
        'POST',
        `${PROFILES_URL}/uprof_fake/action_urls`,
      ],
      [
        'beta createEnrollmentURL',
        (client) => client.beta.userProfiles.createEnrollmentURL('uprof_fake'),
        'POST',
        `${PROFILES_URL}/uprof_fake/enrollment_url`,
      ],
    ];

    describe.each([
      ['with a workspace ID', 'wrkspc_test'],
      ['without a workspace ID', undefined],
    ])('user profile routes %s', (_, workspaceId) => {
      test.each(userProfileCases)('%s goes to the organization base', async (_name, send, method, url) => {
        const client = new AnthropicGoogleCloud({
          project: 'my-project',
          location: 'us-central1',
          workspaceId,
          bearerTokenProvider: async () => 'my-google-token',
          maxRetries: 0,
        });

        await send(client);

        expect(mockFetch).toHaveBeenCalledTimes(1);
        const [requestURL, requestInit] = mockFetch.mock.calls[0]!;
        expect(requestURL).toBe(url);
        expect(requestInit.method.toUpperCase()).toBe(method);
        const headers = getRequestHeaders();
        expect(headers.get('authorization')).toBe('Bearer my-google-token');
        expect(headers.get('anthropic-workspace-id')).toBeNull();
      });
    });

    test.each([
      ['with a workspace ID', 'wrkspc_test'],
      ['without a workspace ID', undefined],
    ])('compliance review routes go to the organization base %s', async (_, workspaceId) => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId,
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });
      const review = client.beta.compliance.review;

      await review.cases.list();
      await review.cases.retrieve('rvc_fake');
      await review.cases.respond('rvc_fake', { determination: 'no_violation' });
      await review.notices.list();
      await review.items.retrieve('item_fake');

      expect(requestedURLs()).toEqual([
        `${ORGANIZATION_BASE_URL}/v1/compliance/review/cases`,
        `${ORGANIZATION_BASE_URL}/v1/compliance/review/cases/rvc_fake`,
        `${ORGANIZATION_BASE_URL}/v1/compliance/review/cases/rvc_fake/respond`,
        `${ORGANIZATION_BASE_URL}/v1/compliance/review/notices`,
        `${ORGANIZATION_BASE_URL}/v1/compliance/review/items/item_fake`,
      ]);
    });

    test('a compliance route outside review goes to the organization base', async () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      await client.get('/v1/compliance/activities');
      await client.get('/v1/compliance/review');
      await client.get('/v1/compliance/reviews/x');

      expect(requestedURLs()).toEqual([
        `${ORGANIZATION_BASE_URL}/v1/compliance/activities`,
        `${ORGANIZATION_BASE_URL}/v1/compliance/review`,
        `${ORGANIZATION_BASE_URL}/v1/compliance/reviews/x`,
      ]);
    });

    test.each(['/v1/user_profiles_export', '/v1/compliance', '/v1/compliances/x'])(
      '%s only starts like an organization route, so it keeps the workspace base',
      async (route) => {
        const client = new AnthropicGoogleCloud({
          project: 'my-project',
          location: 'us-central1',
          workspaceId: 'wrkspc_test',
          bearerTokenProvider: async () => 'my-google-token',
          maxRetries: 0,
        });

        await client.get(route);

        expect(requestedURLs()).toEqual([`${WORKSPACE_BASE_URL}${route}`]);
      },
    );

    test('every other route keeps the workspace base', async () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      await client.organization.retrieve();
      await makeRequest(client);
      await client.models.retrieve('claude-haiku-4-5');

      expect(requestedURLs()).toEqual([
        `${ORGANIZATION_BASE_URL}/v1/organizations/me`,
        'https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/workspaces/wrkspc_test/invoke/v1/messages',
        'https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/workspaces/wrkspc_test/invoke/v1/models/claude-haiku-4-5',
      ]);
    });

    describe('route families', () => {
      const ORGANIZATION_FAMILIES = ['compliance', 'organizations', 'user_profiles'];
      const WORKSPACE_FAMILIES = [
        'agents',
        'deployment_runs',
        'deployments',
        'dreams',
        'environments',
        'files',
        'memory_stores',
        'messages',
        'models',
        'sessions',
        'skills',
        'tunnels',
        'vaults',
      ];

      test('every generated route family has an endpoint decision', () => {
        const decided = [...ORGANIZATION_FAMILIES, ...WORKSPACE_FAMILIES];

        const resources = path.join(__dirname, '..', '..', '..', 'src', 'resources');
        const families = fs
          .readdirSync(resources, { recursive: true, encoding: 'utf8' })
          .filter((file) => file.endsWith('.ts'))
          .map((file) => fs.readFileSync(path.join(resources, file), 'utf8'))
          .flatMap((source) => [...source.matchAll(/(?:'|path`)\/v1\/([\w-]+)/g)])
          .map(([, family]) => family!);
        const generated = [...new Set(families)].sort();
        const undecided = generated.filter((family) => !decided.includes(family));

        expect(generated.length).toBeGreaterThanOrEqual(10);
        expect(generated).toEqual(expect.arrayContaining(['messages', 'compliance']));
        expect(
          undecided,
          `src/resources has routes under /v1/${undecided.join(', /v1/')} with no endpoint decision. ` +
            'Decide whether Google Cloud serves each family at the organization or the workspace endpoint. ' +
            "Add an organization family to the `google_cloud` client's `organization` host in the generator's config, " +
            "then add each family to ORGANIZATION_FAMILIES or WORKSPACE_FAMILIES in the generator's template of this test.",
        ).toEqual([]);
      });

      test.each([
        ...ORGANIZATION_FAMILIES.map((family) => [family, 'organization', ORGANIZATION_BASE_URL]),
        ...WORKSPACE_FAMILIES.map((family) => [family, 'workspace', WORKSPACE_BASE_URL]),
      ])('/v1/%s routes go to the %s base', async (family, _, baseURL) => {
        const client = new AnthropicGoogleCloud({
          project: 'my-project',
          location: 'us-central1',
          workspaceId: 'wrkspc_test',
          bearerTokenProvider: async () => 'my-google-token',
          maxRetries: 0,
        });

        await client.get(`/v1/${family}/x`);

        expect(requestedURLs()).toEqual([`${baseURL}/v1/${family}/x`]);
      });
    });

    test.each([
      ['with auth', { bearerTokenProvider: async () => 'my-google-token' }],
      ['with skipAuth', { skipAuth: true }],
    ])('need no workspace ID (%s)', async (_, options) => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        maxRetries: 0,
        ...options,
      });

      await client.beta.organization.workspaces.list();

      expect(requestedURLs()).toEqual([`${ORGANIZATION_BASE_URL}/v1/organizations/workspaces`]);
    });

    test.each([
      ['with auth', { bearerTokenProvider: async () => 'my-google-token' }],
      ['with skipAuth', { skipAuth: true }],
    ])(
      'a workspace route without a workspace ID fails before the request is sent (%s)',
      async (_, options) => {
        const client = new AnthropicGoogleCloud({
          project: 'my-project',
          location: 'us-central1',
          maxRetries: 0,
          ...options,
        });

        const error = await makeRequest(client).catch((e) => e);

        expect(error).toBeInstanceOf(AnthropicGoogleCloud.AnthropicError);
        expect(error.message).toContain('No workspace ID found');
        expect(error.message).toContain('workspaceId');
        expect(error.message).toContain('ANTHROPIC_GOOGLE_CLOUD_WORKSPACE_ID');
        expect(mockFetch).not.toHaveBeenCalled();
      },
    );

    test.each([
      ['the constructor option', () => new AnthropicGoogleCloud({ baseURL: 'https://gw.example.com' })],
      [
        'ANTHROPIC_GOOGLE_CLOUD_BASE_URL',
        () => {
          process.env['ANTHROPIC_GOOGLE_CLOUD_BASE_URL'] = 'https://gw.example.com';
          return new AnthropicGoogleCloud({ project: 'my-project', workspaceId: 'wrkspc_test' });
        },
      ],
      [
        'a later assignment',
        () => {
          const client = new AnthropicGoogleCloud({ project: 'my-project', workspaceId: 'wrkspc_test' });
          client.baseURL = 'https://gw.example.com';
          return client;
        },
      ],
    ])('an explicit baseURL from %s takes every route', async (_, makeClient) => {
      const client = makeClient();

      await client.beta.organization.workspaces.list();
      await client.userProfiles.list();
      await makeRequest(client);

      expect(requestedURLs()).toEqual([
        'https://gw.example.com/v1/organizations/workspaces',
        'https://gw.example.com/v1/user_profiles',
        'https://gw.example.com/v1/messages',
      ]);
    });

    describe('lazy project resolution', () => {
      let getProjectIdSpy: MockInstance;

      beforeEach(() => {
        getProjectIdSpy = vi.spyOn(GoogleAuth.prototype, 'getProjectId');
      });

      test.each([
        ['with a workspace ID', 'wrkspc_test'],
        ['without a workspace ID', undefined],
      ])(
        'back-fills the project when the first request is an organization route (%s)',
        async (_, workspaceId) => {
          getProjectIdSpy.mockResolvedValue('my-project');

          const client = new AnthropicGoogleCloud({ location: 'us-central1', workspaceId, maxRetries: 0 });

          await client.beta.organization.workspaces.list();

          expect(client.project).toBe('my-project');
          expect(requestedURLs()).toEqual([`${ORGANIZATION_BASE_URL}/v1/organizations/workspaces`]);
          expect(getRequestHeaders().get('authorization')).toBe('Bearer adc-token');
        },
      );

      test('an organization route rejects with a clear error when no project is resolvable', async () => {
        getProjectIdSpy.mockRejectedValue(new Error('no project'));

        const client = new AnthropicGoogleCloud({ location: 'us-central1', maxRetries: 0 });

        await expect(client.beta.organization.workspaces.list()).rejects.toThrow(
          'No project was given and it could not be resolved from Google credentials.',
        );
        expect(mockFetch).not.toHaveBeenCalled();
      });

      test.each([
        ['lands', () => getProjectIdSpy.mockResolvedValue('my-project')],
        ['fails', () => getProjectIdSpy.mockRejectedValue(new Error('no project'))],
      ])('a baseURL assigned before resolution %s takes every route', async (_, mockResolution) => {
        mockResolution();

        const client = new AnthropicGoogleCloud({
          location: 'us-central1',
          workspaceId: 'wrkspc_test',
          maxRetries: 0,
        });
        client.baseURL = 'https://gw.example.com';
        await client.ready.catch(() => {});

        await client.beta.organization.workspaces.list();
        await makeRequest(client);

        expect(requestedURLs()).toEqual([
          'https://gw.example.com/v1/organizations/workspaces',
          'https://gw.example.com/v1/messages',
        ]);
      });
    });

    describe('withOptions', () => {
      test('clones of a derived client keep routing', async () => {
        const client = new AnthropicGoogleCloud({
          project: 'my-project',
          location: 'us-central1',
          workspaceId: 'wrkspc_test',
          bearerTokenProvider: async () => 'my-google-token',
          maxRetries: 0,
        });

        const clone = client.withOptions({ location: 'europe-west4' });
        await clone.beta.organization.workspaces.list();
        await makeRequest(clone);

        expect(requestedURLs()).toEqual([
          'https://claude.googleapis.com/v1/projects/my-project/locations/europe-west4/claudeOrganization/invoke/v1/organizations/workspaces',
          'https://claude.googleapis.com/v1/projects/my-project/locations/europe-west4/workspaces/wrkspc_test/invoke/v1/messages',
        ]);
        expect(getRequestHeaders().get('authorization')).toBe('Bearer my-google-token');
      });

      test('clones of a derived client with no workspace ID keep routing', async () => {
        const client = new AnthropicGoogleCloud({
          project: 'my-project',
          location: 'us-central1',
          bearerTokenProvider: async () => 'my-google-token',
          maxRetries: 0,
        });

        const clone = client.withOptions({ timeout: 1234 });
        await clone.beta.organization.workspaces.list();

        expect(requestedURLs()).toEqual([`${ORGANIZATION_BASE_URL}/v1/organizations/workspaces`]);
        await expect(makeRequest(clone)).rejects.toThrow('No workspace ID found');
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });

      test.each([
        [
          'an explicit',
          (options: { workspaceId?: string }) =>
            new AnthropicGoogleCloud({
              baseURL: 'https://gw.example.com',
              bearerTokenProvider: async () => 'my-google-token',
              maxRetries: 0,
              ...options,
            }),
        ],
        [
          'an assigned',
          (options: { workspaceId?: string }) => {
            const client = new AnthropicGoogleCloud({
              project: 'my-project',
              bearerTokenProvider: async () => 'my-google-token',
              maxRetries: 0,
              ...options,
            });
            client.baseURL = 'https://gw.example.com';
            return client;
          },
        ],
      ])('clones of a client with %s baseURL keep it for every route', async (_, makeClient) => {
        for (const options of [{ workspaceId: 'wrkspc_test' }, {}]) {
          mockFetch.mockClear();

          const clone = makeClient(options).withOptions({ timeout: 1234 });
          expect(clone.baseURL).toBe('https://gw.example.com');

          await clone.beta.organization.workspaces.list();
          await makeRequest(clone);

          expect(requestedURLs()).toEqual([
            'https://gw.example.com/v1/organizations/workspaces',
            'https://gw.example.com/v1/messages',
          ]);
        }
      });
    });
  });

  describe('auth headers', () => {
    test('sends a bearer token from bearerTokenProvider and no workspace header', async () => {
      const bearerTokenProvider = vi.fn().mockResolvedValue('my-google-token');

      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_abc',
        bearerTokenProvider,
        maxRetries: 0,
      });

      await makeRequest(client);

      expect(bearerTokenProvider).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toBe(
        'https://claude.googleapis.com/v1/projects/my-project/locations/us-central1/workspaces/wrkspc_abc/invoke/v1/messages',
      );

      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBe('Bearer my-google-token');
      // The workspace ID travels only in the URL path, never as a header.
      expect(headers.get('anthropic-workspace-id')).toBeNull();
      expect(headers.get('anthropic-version')).toBeTruthy();
    });

    test('uses a google-auth AuthClient when no bearerTokenProvider is given', async () => {
      const authClient = { getAccessToken: vi.fn().mockResolvedValue({ token: 'adc-token' }) };

      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        authClient: authClient as any,
        maxRetries: 0,
      });

      await makeRequest(client);

      expect(authClient.getAccessToken).toHaveBeenCalledTimes(1);
      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBe('Bearer adc-token');
    });

    describe('a token request', () => {
      const requestWith = (tokenFetch: typeof fetch) =>
        makeRequest(
          new AnthropicGoogleCloud({
            baseURL: 'https://gw.example.com',
            workspaceId: 'wrkspc_test',
            authClient: new UserRefreshClient({
              clientId: 'client-id',
              clientSecret: 'FAKE_secret',
              refreshToken: 'FAKE_refresh_token',
              transporterOptions: { fetchImplementation: tokenFetch, retryConfig: { retry: 0 } },
            }),
            maxRetries: 0,
          }),
        );

      test.each<[string, typeof fetch]>([
        ['before the response', () => Promise.reject(new TypeError('fetch failed'))],
        [
          'part-way through the response',
          async () => new Response(new ReadableStream({ pull: (c) => c.error(new TypeError('terminated')) })),
        ],
      ])('that loses its connection %s raises APIConnectionError', async (_, tokenFetch) => {
        const request = requestWith(tokenFetch);

        await expect(request).rejects.toBeInstanceOf(APIConnectionError);
        await expect(request).rejects.toHaveProperty('cause', expect.any(gaxios.GaxiosError));
      });

      test('that Google refuses keeps its error', async () => {
        const request = requestWith(async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));

        await expect(request).rejects.toBeInstanceOf(gaxios.GaxiosError);
        await expect(request).rejects.toHaveProperty('status', 400);
      });
    });

    test('a constructor defaultHeaders Authorization suppresses the token fetch', async () => {
      const bearerTokenProvider = vi.fn();
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        defaultHeaders: { Authorization: 'Bearer caller-token' },
        bearerTokenProvider,
        maxRetries: 0,
      });

      await makeRequest(client);

      expect(bearerTokenProvider).not.toHaveBeenCalled();
      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBe('Bearer caller-token');
      expect(headers.get('anthropic-workspace-id')).toBeNull();
    });

    test('a per-request `Authorization: null` sends the request unauthenticated', async () => {
      const bearerTokenProvider = vi.fn();
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider,
        maxRetries: 0,
      });

      await client.messages.create(
        {
          model: 'claude-haiku-4-5',
          max_tokens: 1024,
          messages: [{ content: 'Test message', role: 'user' }],
        },
        { headers: { Authorization: null } },
      );

      expect(bearerTokenProvider).not.toHaveBeenCalled();
      expect(getRequestHeaders().get('authorization')).toBeNull();
    });

    test('an Authorization in ANTHROPIC_CUSTOM_HEADERS wins under the only-if-absent contract', async () => {
      // Exactly one Authorization header goes out — the env-supplied one — and
      // the token provider is never called.
      process.env['ANTHROPIC_CUSTOM_HEADERS'] = 'Authorization: Bearer env-token';
      const bearerTokenProvider = vi.fn();

      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider,
        maxRetries: 0,
      });

      await makeRequest(client);

      expect(bearerTokenProvider).not.toHaveBeenCalled();
      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBe('Bearer env-token');
      // Headers normalises the merge — guard against a duplicate slipping in.
      expect([...headers.entries()].filter(([k]) => k === 'authorization')).toHaveLength(1);
      expect(headers.get('anthropic-workspace-id')).toBeNull();
    });

    test('an explicit credential source suppresses ADC discovery', async () => {
      const getClientSpy = vi.spyOn(GoogleAuth.prototype, 'getClient');
      getClientSpy.mockClear();

      const provider = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });
      await makeRequest(provider);
      expect(getClientSpy).not.toHaveBeenCalled();

      const authClient = { getAccessToken: vi.fn().mockResolvedValue({ token: 'tok' }) };
      const explicit = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        authClient: authClient as any,
        maxRetries: 0,
      });
      await makeRequest(explicit);
      expect(getClientSpy).not.toHaveBeenCalled();
    });

    test('passes ANTHROPIC_CUSTOM_HEADERS through without a workspace header', async () => {
      process.env['ANTHROPIC_CUSTOM_HEADERS'] = 'x-my-trace: abc';

      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      await makeRequest(client);

      const headers = getRequestHeaders();
      expect(headers.get('x-my-trace')).toBe('abc');
      expect(headers.get('anthropic-workspace-id')).toBeNull();
      expect(headers.get('authorization')).toBe('Bearer my-google-token');
    });

    test('the bearer token never appears in debug logs', async () => {
      const logged: string[] = [];
      const push = (...args: unknown[]) => {
        logged.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
      };
      const logger = { debug: push, info: push, warn: push, error: push };
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
        logger,
        logLevel: 'debug',
      });

      await makeRequest(client);

      const all = logged.join('\n');
      expect(all).toContain('sending request');
      expect(all).not.toContain('my-google-token');
    });
  });

  describe('no env-credential leak', () => {
    test('does not send the API key even when ANTHROPIC_API_KEY is set', async () => {
      process.env['ANTHROPIC_API_KEY'] = 'sk-ant-should-not-leak';

      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      expect(client.apiKey).toBeNull();

      await makeRequest(client);

      const headers = getRequestHeaders();
      expect(headers.get('x-api-key')).toBeNull();
      expect(headers.get('authorization')).toBe('Bearer my-google-token');
    });

    test('does not send a base-derived Authorization even when ANTHROPIC_AUTH_TOKEN is set', async () => {
      process.env['ANTHROPIC_AUTH_TOKEN'] = 'base-token-should-not-leak';

      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      expect(client.authToken).toBeNull();

      await makeRequest(client);

      // The bearer must be ours only.
      expect(getRequestHeaders().get('authorization')).toBe('Bearer my-google-token');
    });

    test('does not inherit ANTHROPIC_BASE_URL', () => {
      process.env['ANTHROPIC_BASE_URL'] = 'https://api.anthropic.com';

      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
      });

      expect(client.baseURL).toContain('claude.googleapis.com');
    });

    test('skipAuth sends no Authorization even when ANTHROPIC_AUTH_TOKEN is set', async () => {
      process.env['ANTHROPIC_AUTH_TOKEN'] = 'base-token-should-not-leak';

      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        skipAuth: true,
        maxRetries: 0,
      });

      await makeRequest(client);

      expect(getRequestHeaders().get('authorization')).toBeNull();
    });
  });

  describe('profile-chain isolation', () => {
    beforeEach(() => {
      process.env['ANTHROPIC_CONFIG_DIR'] = PROFILE_FIXTURE_DIR;
    });

    test('a resolvable profile cannot rewrite the derived base URL or attach credentials', async () => {
      const client = new AnthropicGoogleCloud({
        project: 'my-project',
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
        maxRetries: 0,
      });

      await makeRequest(client);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toContain('claude.googleapis.com');
      expect(url).toContain('locations/us-central1');
      expect(url).not.toContain('profile-gateway.example.com');

      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBe('Bearer my-google-token');
      // The profile token chain stamps an oauth anthropic-beta value; its
      // absence proves the chain never ran.
      expect(headers.get('anthropic-beta') ?? '').not.toContain('oauth');
    });

    test('the profile base_url cannot win the race against lazy project resolution', async () => {
      const getProjectIdSpy: MockInstance = vi.spyOn(GoogleAuth.prototype, 'getProjectId');
      getProjectIdSpy.mockResolvedValue('adc-project');

      const client = new AnthropicGoogleCloud({
        location: 'us-central1',
        workspaceId: 'wrkspc_test',
        maxRetries: 0,
      });

      await makeRequest(client);

      const [url] = mockFetch.mock.calls[0]!;
      expect(url).toContain('projects/adc-project');
      expect(url).not.toContain('profile-gateway.example.com');
      expect(getRequestHeaders().get('authorization')).toBe('Bearer adc-token');
    });

    test.each([
      ['credentials', async () => ({ token: 't', expiresAt: 0 })],
      ['config', { authentication: { type: 'user_oauth' } }],
      ['profile', 'default'],
    ])('rejects the base `%s` option at runtime', (key, value) => {
      const options = { baseURL: 'https://gw.example.com', workspaceId: 'wrkspc_test' };
      for (const build of [
        () => new AnthropicGoogleCloud({ ...options, [key]: value } as any),
        () => new AnthropicGoogleCloud(options).withOptions({ [key]: value } as any),
      ]) {
        expect(build).toThrow(`The \`${key}\` option is not supported by AnthropicGoogleCloud`);
      }
    });
  });

  describe('skipAuth', () => {
    test('does not require a workspace ID when baseURL is explicit', () => {
      expect(
        () => new AnthropicGoogleCloud({ baseURL: 'https://gw.example.com', skipAuth: true }),
      ).not.toThrow();
    });

    test('sends neither an Authorization nor an x-api-key header', async () => {
      process.env['ANTHROPIC_API_KEY'] = 'sk-ant-should-not-leak';

      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        skipAuth: true,
        maxRetries: 0,
      });

      await makeRequest(client);

      const headers = getRequestHeaders();
      expect(headers.get('authorization')).toBeNull();
      expect(headers.get('x-api-key')).toBeNull();
    });

    test('sends no workspace header even when a workspace ID is given', async () => {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        skipAuth: true,
        maxRetries: 0,
      });

      await makeRequest(client);

      const headers = getRequestHeaders();
      expect(headers.get('anthropic-workspace-id')).toBeNull();
      expect(headers.get('authorization')).toBeNull();
    });
  });

  describe('surface', () => {
    test('keeps messages, models, beta, and batches', () => {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
      });

      expect(client.messages).toBeDefined();
      expect(client.models).toBeDefined();
      expect(client.beta).toBeDefined();
      expect(client.messages.batches).toBeDefined();
    });
  });

  test('user agent is a hardcoded string', async () => {
    const originalName = AnthropicGoogleCloud.name;
    // Rename the class, as a minifier would, to prove the header isn't derived from it.
    Object.defineProperty(AnthropicGoogleCloud, 'name', { value: 'MinifiedClient' });
    try {
      const client = new AnthropicGoogleCloud({
        baseURL: 'https://gw.example.com',
        workspaceId: 'wrkspc_test',
        bearerTokenProvider: async () => 'my-google-token',
      });
      expect(client.constructor.name).toBe('MinifiedClient');
      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.get('user-agent')).toBe(`AnthropicGoogleCloud/JS ${VERSION}`);
    } finally {
      Object.defineProperty(AnthropicGoogleCloud, 'name', { value: originalName });
    }
  });
});

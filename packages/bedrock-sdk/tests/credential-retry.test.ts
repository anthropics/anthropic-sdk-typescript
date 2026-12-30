import type { AwsCredentialIdentityProvider } from '@smithy/types';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { APIConnectionError } from '../src/core/error';
import type { Fetch } from '../src/internal/builtin-types';
import { AnthropicBedrock, AnthropicBedrockMantle } from '../src';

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

const createParams = {
  model: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
  max_tokens: 1024,
  messages: [{ content: 'Hello', role: 'user' as const }],
};

const MINUTE = 60 * 1000;

const transientFailure = new Error('could not reach IMDS');
const credentials = { accessKeyId: 'access-key', secretAccessKey: 'secret-key' };

describe.each([
  [
    'AnthropicBedrock',
    (provider: AwsCredentialIdentityProvider, maxRetries: number) =>
      new AnthropicBedrock({
        awsRegion: 'us-east-1',
        baseURL: 'http://localhost:4010',
        fetch: mockFetch as any,
        maxRetries,
        providerChainResolver: async () => provider,
      }),
  ],
  [
    'AnthropicBedrockMantle',
    (provider: AwsCredentialIdentityProvider, maxRetries: number) =>
      new AnthropicBedrockMantle({
        awsRegion: 'us-east-1',
        baseURL: 'http://localhost:4010',
        fetch: mockFetch as any,
        maxRetries,
        providerChainResolver: async () => provider,
      }),
  ],
])('%s credential resolution', (_name, makeClient) => {
  const originalEnv = process.env;

  beforeEach(() => {
    mockFetch.mockClear();
    // A bearer token from the environment would switch the client out of
    // SigV4 mode and skip credential resolution entirely.
    process.env = { ...originalEnv };
    delete process.env['AWS_BEARER_TOKEN_BEDROCK'];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  test('a transient credential provider failure is retried', async () => {
    const provider = vi
      .fn<() => Promise<typeof credentials>>()
      .mockRejectedValueOnce(transientFailure)
      .mockResolvedValue(credentials);

    await makeClient(provider, 2).messages.create(createParams);

    expect(provider).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('a custom provider is called for every request', async () => {
    const provider = vi.fn(async () => ({ ...credentials, expiration: new Date(Date.now() + 60 * MINUTE) }));
    const client = makeClient(provider, 0);

    await client.messages.create(createParams);
    await client.messages.create(createParams);

    expect(provider).toHaveBeenCalledTimes(2);
  });

  test('persistent credential failures surface as APIConnectionError once retries are exhausted', async () => {
    const provider = vi.fn<() => Promise<typeof credentials>>().mockRejectedValue(transientFailure);

    await expect(makeClient(provider, 1).messages.create(createParams)).rejects.toThrow(APIConnectionError);

    expect(provider).toHaveBeenCalledTimes(2);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe.each([
  ['AnthropicBedrock', (fetch: Fetch) => new AnthropicBedrock({ fetch, maxRetries: 0 })],
  ['AnthropicBedrockMantle', (fetch: Fetch) => new AnthropicBedrockMantle({ fetch, maxRetries: 0 })],
])('%s default credential chain', (name, makeClient) => {
  const originalEnv = process.env;
  let awsDir: string;
  let issued: number;

  const apiFetch = vi.fn<Fetch>();
  const stsFetch = vi.fn<() => Promise<Response>>();

  const assumeRoleResponse = async () =>
    new Response(
      `<AssumeRoleWithWebIdentityResponse xmlns="https://sts.amazonaws.com/doc/2011-06-15/">
        <AssumeRoleWithWebIdentityResult><Credentials>
          <AccessKeyId>ASIAFAKE${++issued}</AccessKeyId>
          <SecretAccessKey>fake-secret</SecretAccessKey>
          <SessionToken>fake-token</SessionToken>
          <Expiration>${new Date(Date.now() + 60 * MINUTE).toISOString()}</Expiration>
        </Credentials></AssumeRoleWithWebIdentityResult>
      </AssumeRoleWithWebIdentityResponse>`,
      { headers: { 'content-type': 'text/xml' } },
    );

  const configureCredentialProcess = (section: string, expiration: Date | undefined) => {
    const script = path.join(awsDir, 'credentials.cjs');
    fs.writeFileSync(
      script,
      `const fs = require('fs');
      fs.appendFileSync(__filename + '.runs', 'x');
      console.log(JSON.stringify({
        Version: 1,
        AccessKeyId: 'FAKEPROCESS' + fs.readFileSync(__filename + '.runs').length,
        SecretAccessKey: 'fake-secret',
        Expiration: ${JSON.stringify(expiration)},
      }));`,
    );
    fs.writeFileSync(
      path.join(awsDir, 'config'),
      `[${section}]\ncredential_process = "${process.execPath}" "${script}"\n`,
    );
  };

  const signingKeys = () =>
    apiFetch.mock.calls.map(
      ([, init]) => /Credential=(\w+)\//.exec(new Headers(init!.headers).get('authorization')!)![1],
    );

  beforeEach(() => {
    issued = 0;
    apiFetch.mockReset().mockImplementation(async () => Response.json({}));
    stsFetch.mockReset().mockImplementation(assumeRoleResponse);
    vi.stubGlobal('fetch', stsFetch);
    vi.useFakeTimers({ toFake: ['Date'] });

    awsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aws-credentials-'));
    const tokenFile = path.join(awsDir, 'token');
    fs.writeFileSync(tokenFile, 'fake-web-identity-token');
    process.env = {
      ...Object.fromEntries(Object.entries(originalEnv).filter(([name]) => !/^(AWS|ANTHROPIC)_/.test(name))),
      AWS_REGION: 'us-east-1',
      AWS_CONFIG_FILE: path.join(awsDir, 'config'),
      AWS_SHARED_CREDENTIALS_FILE: path.join(awsDir, 'credentials'),
      AWS_ROLE_ARN: 'arn:aws:iam::000000000000:role/default',
      AWS_WEB_IDENTITY_TOKEN_FILE: tokenFile,
      AWS_EC2_METADATA_DISABLED: 'true',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fs.rmSync(awsDir, { recursive: true, force: true });
  });

  test('reuses temporary credentials until five minutes before they expire', async () => {
    const client = makeClient(apiFetch);

    await client.messages.create(createParams);
    vi.setSystemTime(Date.now() + 54 * MINUTE);
    await client.messages.create(createParams);
    vi.setSystemTime(Date.now() + 2 * MINUTE);
    await client.messages.create(createParams);

    expect(signingKeys()).toEqual(['ASIAFAKE1', 'ASIAFAKE1', 'ASIAFAKE2']);
  });

  test('concurrent requests share one lookup', async () => {
    const client = makeClient(apiFetch);

    await Promise.all([client.messages.create(createParams), client.messages.create(createParams)]);

    expect(signingKeys()).toEqual(['ASIAFAKE1', 'ASIAFAKE1']);
  });

  test('a lookup that is still pending after ten seconds is not shared', async () => {
    let finishSlowLookup!: () => void;
    stsFetch.mockImplementationOnce(() =>
      new Promise<void>((resolve) => (finishSlowLookup = resolve)).then(assumeRoleResponse),
    );
    const client = makeClient(apiFetch);

    const slowRequest = client.messages.create(createParams);
    await vi.waitFor(() => expect(stsFetch).toHaveBeenCalled());
    vi.setSystemTime(Date.now() + 11 * 1000);
    await client.messages.create(createParams);
    finishSlowLookup();
    await slowRequest;
    await client.messages.create(createParams);

    expect(signingKeys()).toEqual(['ASIAFAKE1', 'ASIAFAKE2', 'ASIAFAKE1']);
  });

  test('a failed lookup is tried again on the next request', async () => {
    stsFetch.mockImplementationOnce(
      async () =>
        new Response('<ErrorResponse><Error><Code>AccessDenied</Code></Error></ErrorResponse>', {
          status: 403,
          headers: { 'content-type': 'text/xml' },
        }),
    );
    const client = makeClient(apiFetch);

    await expect(client.messages.create(createParams)).rejects.toThrow(APIConnectionError);
    await client.messages.create(createParams);

    expect(signingKeys()).toEqual(['ASIAFAKE1']);
  });

  test.each([
    [400, 'ASIAFAKE1'],
    [401, 'ASIAFAKE2'],
    [403, 'ASIAFAKE2'],
  ])('after a %i response the next request is signed with %s', async (status, nextKey) => {
    apiFetch.mockImplementationOnce(async () => Response.json({}, { status }));
    const client = makeClient(apiFetch);

    await expect(client.messages.create(createParams)).rejects.toMatchObject({ status });
    await client.messages.create(createParams);

    expect(signingKeys()).toEqual(['ASIAFAKE1', nextKey]);
  });

  test('keys set in the environment later take precedence', async () => {
    const client = makeClient(apiFetch);

    await client.messages.create(createParams);
    process.env['AWS_ACCESS_KEY_ID'] = 'AKIAFAKEENV';
    process.env['AWS_SECRET_ACCESS_KEY'] = 'fake-secret';
    await client.messages.create(createParams);

    expect(signingKeys()).toEqual(['ASIAFAKE1', 'AKIAFAKEENV']);
  });

  test('credentials with no expiry are looked up for each request', async () => {
    configureCredentialProcess('default', undefined);
    const client = makeClient(apiFetch);

    await client.messages.create(createParams);
    await client.messages.create(createParams);

    expect(signingKeys()).toEqual(['FAKEPROCESS1', 'FAKEPROCESS2']);
  });

  test('a withOptions copy shares the credentials', async () => {
    const client = makeClient(apiFetch);

    await client.messages.create(createParams);
    await client.withOptions({ timeout: 1000 }).messages.create(createParams);

    expect(signingKeys()).toEqual(['ASIAFAKE1', 'ASIAFAKE1']);
  });

  test.runIf(name === 'AnthropicBedrockMantle')(
    'a withOptions copy for another profile has its own credentials',
    async () => {
      configureCredentialProcess('profile other', new Date(Date.now() + 60 * MINUTE));
      const client = new AnthropicBedrockMantle({ fetch: apiFetch, maxRetries: 0 });
      const copy = client.withOptions({ awsProfile: 'other' });

      await client.messages.create(createParams);
      await copy.messages.create(createParams);
      await copy.messages.create(createParams);
      await client.messages.create(createParams);

      expect(signingKeys()).toEqual(['ASIAFAKE1', 'FAKEPROCESS1', 'FAKEPROCESS1', 'ASIAFAKE1']);
    },
  );
});

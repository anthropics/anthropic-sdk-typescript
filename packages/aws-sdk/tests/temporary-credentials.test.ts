import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AnthropicAws } from '../src';

const EXPIRATION = '2999-01-01T00:00:00Z';

const createParams = {
  model: 'claude-opus-4-8',
  max_tokens: 1024,
  messages: [{ content: 'Hello', role: 'user' as const }],
};

const machineRoleResponse = async () =>
  new Response(
    `<AssumeRoleWithWebIdentityResponse><AssumeRoleWithWebIdentityResult><Credentials>
      <AccessKeyId>MACHINE</AccessKeyId>
      <SecretAccessKey>fake-secret</SecretAccessKey>
      <Expiration>${EXPIRATION}</Expiration>
    </Credentials></AssumeRoleWithWebIdentityResult></AssumeRoleWithWebIdentityResponse>`,
  );

describe('a named profile on a machine that has its own role', () => {
  const originalEnv = process.env;
  let awsDir: string;
  let script: string;

  beforeEach(() => {
    awsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aws-profile-'));
    script = path.join(awsDir, 'credentials.cjs');
    const config = path.join(awsDir, 'config');
    fs.writeFileSync(config, `[profile app]\ncredential_process = "${process.execPath}" "${script}"\n`);
    const tokenFile = path.join(awsDir, 'token');
    fs.writeFileSync(tokenFile, 'fake-web-identity-token');
    process.env = {
      ...Object.fromEntries(Object.entries(originalEnv).filter(([name]) => !/^(AWS|ANTHROPIC)_/.test(name))),
      AWS_REGION: 'us-east-1',
      AWS_CONFIG_FILE: config,
      AWS_SHARED_CREDENTIALS_FILE: path.join(awsDir, 'credentials'),
      AWS_ROLE_ARN: 'arn:aws:iam::000000000000:role/machine',
      AWS_WEB_IDENTITY_TOKEN_FILE: tokenFile,
    };
    vi.stubGlobal('fetch', machineRoleResponse);
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
    fs.rmSync(awsDir, { recursive: true });
  });

  test.each([
    ['awsProfile', { awsProfile: 'app' }, {}],
    ['AWS_PROFILE', {}, { AWS_PROFILE: 'app' }],
  ])('%s is used again once its credential_process recovers', async (_, options, env) => {
    Object.assign(process.env, env);
    const signingKeys: string[] = [];
    const client = new AnthropicAws({
      ...options,
      workspaceId: 'test-workspace',
      logLevel: 'off',
      fetch: async (_url, init) => {
        signingKeys.push(/Credential=(\w+)\//.exec(new Headers(init!.headers).get('authorization')!)![1]!);
        return Response.json({});
      },
    });
    const output = { Version: 1, AccessKeyId: 'PROFILE', SecretAccessKey: 'fake', Expiration: EXPIRATION };

    fs.writeFileSync(script, 'process.exit(1);');
    await client.messages.create(createParams);
    fs.writeFileSync(script, `console.log('${JSON.stringify(output)}');`);
    await client.messages.create(createParams);

    expect(signingKeys).toEqual(['MACHINE', 'PROFILE']);
  });
});

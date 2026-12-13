import { Bedrock } from '@anthropic-ai/sdk/resources/beta/bedrock/bedrock';

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true', bedrock: 'true' },
});

describe('resource agents', () => {
  test('create: only required params', async () => {
    const responsePromise = new Bedrock(client).agents.create({
      execution_identity: { role_arn: 'arn:aws:iam::111122223333:role/ExampleAgentRole', type: 'aws_role' },
      model: 'us.anthropic.claude-sonnet-5-5',
      name: 'My First Agent',
    });
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('create: required and optional params', async () => {
    const response = await new Bedrock(client).agents.create({
      execution_identity: { role_arn: 'arn:aws:iam::111122223333:role/ExampleAgentRole', type: 'aws_role' },
      model: 'us.anthropic.claude-sonnet-5-5',
      name: 'My First Agent',
      description: 'A general-purpose starter agent.',
      mcp_servers: [
        {
          gateway_arn: 'arn:aws:bedrock-agentcore:us-east-1:111122223333:gateway/example-gateway-a1b2c3d4e5',
          name: 'example-mcp',
          type: 'aws_agentcore_gateway',
        },
      ],
      metadata: { foo: 'bar' },
      multiagent: { agents: ['agent_011CZkYqphY8vELVzwCUpqiQ', { type: 'self' }], type: 'coordinator' },
      skills: [{ path: '/workspace/skills', type: 'sandbox_path' }],
      system:
        "You are a general-purpose agent that can research, write code, run commands, and use connected tools to complete the user's task end to end.",
      tools: [
        {
          type: 'agent_toolset_20260401',
          configs: [
            {
              name: 'bash',
              enabled: true,
              permission_policy: { type: 'always_allow' },
              type: 'bash',
            },
          ],
          default_config: {
            enabled: true,
            permission_policy: { type: 'always_allow' },
          },
        },
      ],
      betas: ['computer-use-2024-10-22'],
    });
  });

  test('retrieve', async () => {
    const responsePromise = new Bedrock(client).agents.retrieve('agent_011CZkYpogX7uDKUyvBTophP');
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('retrieve: request options and params are passed correctly', async () => {
    // ensure the request options are being passed correctly by passing an invalid HTTP method in order to cause an error
    await expect(
      new Bedrock(client).agents.retrieve(
        'agent_011CZkYpogX7uDKUyvBTophP',
        { version: 0, betas: ['computer-use-2024-10-22'] },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('update', async () => {
    const responsePromise = new Bedrock(client).agents.update('agent_011CZkYpogX7uDKUyvBTophP', {});
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('list', async () => {
    const responsePromise = new Bedrock(client).agents.list();
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('list: request options and params are passed correctly', async () => {
    // ensure the request options are being passed correctly by passing an invalid HTTP method in order to cause an error
    await expect(
      new Bedrock(client).agents.list(
        {
          'created_at[gte]': '2019-12-27T18:11:19.117Z',
          'created_at[lte]': '2019-12-27T18:11:19.117Z',
          include_archived: true,
          limit: 0,
          page: 'page',
          betas: ['computer-use-2024-10-22'],
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('archive', async () => {
    const responsePromise = new Bedrock(client).agents.archive('agent_011CZkYpogX7uDKUyvBTophP');
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('archive: request options and params are passed correctly', async () => {
    // ensure the request options are being passed correctly by passing an invalid HTTP method in order to cause an error
    await expect(
      new Bedrock(client).agents.archive(
        'agent_011CZkYpogX7uDKUyvBTophP',
        { betas: ['computer-use-2024-10-22'] },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });
});

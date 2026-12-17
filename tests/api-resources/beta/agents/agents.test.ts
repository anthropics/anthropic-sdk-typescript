import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true' },
});

describe('resource agents', () => {
  test('create: only required params', async () => {
    const responsePromise = client.beta.agents.create({
      model: { id: 'claude-opus-5-5' },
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
    const response = await client.beta.agents.create({
      model: {
        id: 'claude-opus-5-5',
        effort: 'high',
        inference_geo: 'inference_geo',
        speed: 'standard',
      },
      name: 'My First Agent',
      description: 'A general-purpose starter agent.',
      execution_identity: { role_arn: 'arn:aws:iam::228601553692:role/T', type: 'aws_role' },
      mcp_servers: [
        {
          name: 'example-mcp',
          type: 'url',
          url: 'https://example-server.modelcontextprotocol.io/sse',
          skills: {
            type: 'enabled',
            default_config: { permission_policy: { type: 'always_allow' } },
          },
        },
      ],
      metadata: { foo: 'bar' },
      multiagent: {
        type: 'multiagent_20261001',
        advisor: { type: 'disabled' },
        subagents: {
          type: 'enabled',
          inline_agents: { type: 'disabled' },
          predefined_agents: ['agent_011CZkYqphY8vELVzwCUpqiQ'],
        },
        workflows: {
          type: 'enabled',
          inline_agents: { type: 'disabled' },
          predefined_agents: [
            {
              id: 'agent_011CZkYqphY8vELVzwCUpqiQ',
              type: 'agent',
              version: 1,
            },
          ],
        },
      },
      skills: [
        {
          skill_id: 'xlsx',
          type: 'anthropic',
          version: '1',
        },
      ],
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
      workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy',
    });
  });

  test('retrieve', async () => {
    const responsePromise = client.beta.agents.retrieve('agent_011CZkYpogX7uDKUyvBTophP');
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
      client.beta.agents.retrieve(
        'agent_011CZkYpogX7uDKUyvBTophP',
        {
          version: 0,
          betas: ['computer-use-2024-10-22'],
          workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy',
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('update', async () => {
    const responsePromise = client.beta.agents.update('agent_011CZkYpogX7uDKUyvBTophP', {});
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('list', async () => {
    const responsePromise = client.beta.agents.list();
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
      client.beta.agents.list(
        {
          'created_at[gte]': '2019-12-27T18:11:19.117Z',
          'created_at[lte]': '2019-12-27T18:11:19.117Z',
          include_archived: true,
          limit: 0,
          page: 'page',
          betas: ['computer-use-2024-10-22'],
          workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy',
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('archive', async () => {
    const responsePromise = client.beta.agents.archive('agent_011CZkYpogX7uDKUyvBTophP');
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
      client.beta.agents.archive(
        'agent_011CZkYpogX7uDKUyvBTophP',
        { betas: ['computer-use-2024-10-22'], workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy' },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });
});

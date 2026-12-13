import { Bedrock } from '@anthropic-ai/sdk/resources/beta/bedrock/bedrock';

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true', bedrock: 'true' },
});

describe('resource sessions', () => {
  test('create: only required params', async () => {
    const responsePromise = new Bedrock(client).sessions.create({
      agent: 'agent_011CZkYpogX7uDKUyvBTophP',
      environment_id: 'arn:aws:bedrock-agentcore:us-east-1:111122223333:runtime/example-sandbox-a1b2c3d4e5',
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
    const response = await new Bedrock(client).sessions.create({
      agent: 'agent_011CZkYpogX7uDKUyvBTophP',
      environment_id: 'arn:aws:bedrock-agentcore:us-east-1:111122223333:runtime/example-sandbox-a1b2c3d4e5',
      budget: {
        max_list_cost: { amount: '2500', currency: 'USD' },
        type: 'limit',
      },
      execution_identity: { role_arn: 'arn:aws:iam::111122223333:role/ExampleRole', type: 'aws_role' },
      initial_events: [{ content: [{ text: 'Summarize claim 2291.', type: 'text' }], type: 'user.message' }],
      metadata: { foo: 'string' },
      resources: [
        {
          mount_as: 'read_write',
          mount_path: '/mnt/outputs',
          region: 'us-east-1',
          s3_uri: 's3://acme-agents/outputs/{session_id}/',
          type: 's3_mount',
          description: 'The finished claim report',
          instructions: 'Cite the file and page for every fact you take from these.',
          is_output: true,
        },
      ],
      role_arn: 'arn:y:iam::i:role/y',
      title: 'Claim 2291',
      working_directory: '/',
      betas: ['computer-use-2024-10-22'],
    });
  });

  test('retrieve', async () => {
    const responsePromise = new Bedrock(client).sessions.retrieve('sesn_011CZkZAtmR3yMPDzynEDxu7');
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
      new Bedrock(client).sessions.retrieve(
        'sesn_011CZkZAtmR3yMPDzynEDxu7',
        { betas: ['computer-use-2024-10-22'] },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('update', async () => {
    const responsePromise = new Bedrock(client).sessions.update('sesn_011CZkZAtmR3yMPDzynEDxu7', {});
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('list', async () => {
    const responsePromise = new Bedrock(client).sessions.list();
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
      new Bedrock(client).sessions.list(
        {
          agent_id: 'agent_id',
          agent_version: 0,
          'created_at[gt]': '2019-12-27T18:11:19.117Z',
          'created_at[gte]': '2019-12-27T18:11:19.117Z',
          'created_at[lt]': '2019-12-27T18:11:19.117Z',
          'created_at[lte]': '2019-12-27T18:11:19.117Z',
          created_by_me: true,
          include_archived: true,
          limit: 0,
          memory_store_id: 'memory_store_id',
          order: 'asc',
          page: 'page',
          statuses: ['rescheduling'],
          betas: ['computer-use-2024-10-22'],
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('delete', async () => {
    const responsePromise = new Bedrock(client).sessions.delete('sesn_011CZkZAtmR3yMPDzynEDxu7');
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('delete: request options and params are passed correctly', async () => {
    // ensure the request options are being passed correctly by passing an invalid HTTP method in order to cause an error
    await expect(
      new Bedrock(client).sessions.delete(
        'sesn_011CZkZAtmR3yMPDzynEDxu7',
        { betas: ['computer-use-2024-10-22'] },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('archive', async () => {
    const responsePromise = new Bedrock(client).sessions.archive('sesn_011CZkZAtmR3yMPDzynEDxu7');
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
      new Bedrock(client).sessions.archive(
        'sesn_011CZkZAtmR3yMPDzynEDxu7',
        { betas: ['computer-use-2024-10-22'] },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });
});

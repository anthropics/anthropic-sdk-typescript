import { Bedrock } from '@anthropic-ai/sdk/resources/beta/bedrock/bedrock';

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true', bedrock: 'true' },
});

describe('resource memoryVersions', () => {
  test('retrieve: only required params', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memoryVersions.retrieve(
      'memver_011CZkZBJq5dWxk9fVLNcPht',
      { memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd' },
    );
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('retrieve: required and optional params', async () => {
    const response = await new Bedrock(client).memoryStores.memoryVersions.retrieve(
      'memver_011CZkZBJq5dWxk9fVLNcPht',
      {
        memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
        view: 'basic',
        betas: ['computer-use-2024-10-22'],
      },
    );
  });

  test('list', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memoryVersions.list(
      'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
    );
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
      new Bedrock(client).memoryStores.memoryVersions.list(
        'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
        {
          'created_at[gte]': '2019-12-27T18:11:19.117Z',
          'created_at[lte]': '2019-12-27T18:11:19.117Z',
          created_by_me: true,
          limit: 0,
          memory_id: 'memory_id',
          operation: 'created',
          page: 'page',
          session_id: 'session_id',
          session_thread_id: 'session_thread_id',
          tool_use_id: 'tool_use_id',
          view: 'basic',
          betas: ['computer-use-2024-10-22'],
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('redact: only required params', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memoryVersions.redact(
      'memver_011CZkZBJq5dWxk9fVLNcPht',
      { memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd' },
    );
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('redact: required and optional params', async () => {
    const response = await new Bedrock(client).memoryStores.memoryVersions.redact(
      'memver_011CZkZBJq5dWxk9fVLNcPht',
      { memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd', betas: ['computer-use-2024-10-22'] },
    );
  });
});

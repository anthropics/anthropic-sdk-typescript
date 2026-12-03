import { Bedrock } from '@anthropic-ai/sdk/resources/beta/bedrock/bedrock';

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true', bedrock: 'true' },
});

describe('resource memories', () => {
  test('create: only required params', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memories.create(
      'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
      { content: 'content', path: '/P' },
    );
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('create: required and optional params', async () => {
    const response = await new Bedrock(client).memoryStores.memories.create(
      'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
      {
        content: 'content',
        path: '/P',
        view: 'basic',
        betas: ['computer-use-2024-10-22'],
      },
    );
  });

  test('retrieve: only required params', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memories.retrieve(
      'mem_011CZkZ9X2dpNyB6YbtxvB6e',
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
    const response = await new Bedrock(client).memoryStores.memories.retrieve(
      'mem_011CZkZ9X2dpNyB6YbtxvB6e',
      {
        memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
        view: 'basic',
        betas: ['computer-use-2024-10-22'],
      },
    );
  });

  test('update: only required params', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memories.update('mem_011CZkZ9X2dpNyB6YbtxvB6e', {
      memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
    });
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('update: required and optional params', async () => {
    const response = await new Bedrock(client).memoryStores.memories.update('mem_011CZkZ9X2dpNyB6YbtxvB6e', {
      memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
      view: 'basic',
      content: 'content',
      path: '/P',
      precondition: {
        type: 'content_sha256',
        content_sha256: '210b9798eb53baa4e69d31c1071cf03d212b8ad0ca30cf321e0ea82e120aac26',
      },
      betas: ['computer-use-2024-10-22'],
    });
  });

  test('list', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memories.list(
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
      new Bedrock(client).memoryStores.memories.list(
        'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
        {
          depth: 0,
          limit: 0,
          page: 'page',
          path_prefix: 'path_prefix',
          view: 'basic',
          betas: ['computer-use-2024-10-22'],
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('delete: only required params', async () => {
    const responsePromise = new Bedrock(client).memoryStores.memories.delete('mem_011CZkZ9X2dpNyB6YbtxvB6e', {
      memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
    });
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('delete: required and optional params', async () => {
    const response = await new Bedrock(client).memoryStores.memories.delete('mem_011CZkZ9X2dpNyB6YbtxvB6e', {
      memory_store_id: 'memstore_01Wf3kQ8tZxB2mVr7HcJ4aNd',
      expected_content_sha256: 'expected_content_sha256',
      betas: ['computer-use-2024-10-22'],
    });
  });
});

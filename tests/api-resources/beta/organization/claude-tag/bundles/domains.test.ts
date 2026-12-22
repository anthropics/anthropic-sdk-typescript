import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true' },
});

describe('resource domains', () => {
  test('create: only required params', async () => {
    const responsePromise = client.beta.organization.claudeTag.bundles.domains.create(
      'capp_011CZkZjLP1cWxj5EtMmdgbq',
      {
        action: { type: 'allow' },
        match: { hosts: ['example.com'] },
      },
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
    const response = await client.beta.organization.claudeTag.bundles.domains.create(
      'capp_011CZkZjLP1cWxj5EtMmdgbq',
      {
        action: { type: 'allow' },
        match: {
          hosts: ['example.com'],
          methods: ['GET'],
          path_patterns: ['string'],
          ports: [0],
        },
        betas: ['computer-use-2024-10-22'],
      },
    );
  });

  test('retrieve: only required params', async () => {
    const responsePromise = client.beta.organization.claudeTag.bundles.domains.retrieve(
      'apr_01SvpyRQK3nN6eH9uhRA7n1q',
      { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq' },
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
    const response = await client.beta.organization.claudeTag.bundles.domains.retrieve(
      'apr_01SvpyRQK3nN6eH9uhRA7n1q',
      { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq', betas: ['computer-use-2024-10-22'] },
    );
  });

  test('update: only required params', async () => {
    const responsePromise = client.beta.organization.claudeTag.bundles.domains.update(
      'apr_01SvpyRQK3nN6eH9uhRA7n1q',
      { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq' },
    );
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('update: required and optional params', async () => {
    const response = await client.beta.organization.claudeTag.bundles.domains.update(
      'apr_01SvpyRQK3nN6eH9uhRA7n1q',
      {
        bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq',
        action: { type: 'allow' },
        match: {
          hosts: ['example.com', '*.example.com'],
          methods: ['GET'],
          path_patterns: ['string'],
          ports: [0],
        },
        betas: ['computer-use-2024-10-22'],
      },
    );
  });

  test('list', async () => {
    const responsePromise = client.beta.organization.claudeTag.bundles.domains.list(
      'capp_011CZkZjLP1cWxj5EtMmdgbq',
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
      client.beta.organization.claudeTag.bundles.domains.list(
        'capp_011CZkZjLP1cWxj5EtMmdgbq',
        {
          limit: 0,
          page: 'page',
          betas: ['computer-use-2024-10-22'],
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('delete: only required params', async () => {
    const responsePromise = client.beta.organization.claudeTag.bundles.domains.delete(
      'apr_01SvpyRQK3nN6eH9uhRA7n1q',
      { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq' },
    );
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('delete: required and optional params', async () => {
    const response = await client.beta.organization.claudeTag.bundles.domains.delete(
      'apr_01SvpyRQK3nN6eH9uhRA7n1q',
      { bundle_id: 'capp_011CZkZjLP1cWxj5EtMmdgbq', betas: ['computer-use-2024-10-22'] },
    );
  });
});

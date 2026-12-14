import Anthropic, { toFile } from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
});

describe('resource versions', () => {
  test('create: only required params', async () => {
    const responsePromise = client.organization.plugins.versions.create('plugin_id', {
      files: [await toFile(Buffer.from('Example data'), 'README.md')],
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
    const response = await client.organization.plugins.versions.create('plugin_id', {
      files: [await toFile(Buffer.from('Example data'), 'README.md')],
      release_notes: 'release_notes',
    });
  });

  test('retrieve: only required params', async () => {
    const responsePromise = client.organization.plugins.versions.retrieve('version', {
      plugin_id: 'plugin_id',
    });
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('retrieve: required and optional params', async () => {
    const response = await client.organization.plugins.versions.retrieve('version', {
      plugin_id: 'plugin_id',
      organization_id: 'organization_id',
    });
  });

  test('list', async () => {
    const responsePromise = client.organization.plugins.versions.list('plugin_id');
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
      client.organization.plugins.versions.list(
        'plugin_id',
        {
          limit: 1,
          organization_id: 'organization_id',
          page: 'page',
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('download: required and optional params', async () => {
    const response = await client.organization.plugins.versions.download('version', {
      plugin_id: 'plugin_id',
      organization_id: 'organization_id',
    });
  });
});

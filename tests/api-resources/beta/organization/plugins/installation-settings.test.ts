import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true' },
});

describe('resource installationSettings', () => {
  test('update: only required params', async () => {
    const responsePromise = client.beta.organization.plugins.installationSettings.update('target', {
      plugin_id: 'plugin_id',
      installation_preference: 'required',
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
    const response = await client.beta.organization.plugins.installationSettings.update('target', {
      plugin_id: 'plugin_id',
      installation_preference: 'required',
      betas: ['computer-use-2024-10-22'],
    });
  });

  test('list', async () => {
    const responsePromise = client.beta.organization.plugins.installationSettings.list('plugin_id');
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
      client.beta.organization.plugins.installationSettings.list(
        'plugin_id',
        {
          limit: 1,
          organization_id: 'organization_id',
          page: 'page',
          target_type: 'organization',
          betas: ['computer-use-2024-10-22'],
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('remove: only required params', async () => {
    const responsePromise = client.beta.organization.plugins.installationSettings.remove('target', {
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

  test('remove: required and optional params', async () => {
    const response = await client.beta.organization.plugins.installationSettings.remove('target', {
      plugin_id: 'plugin_id',
      betas: ['computer-use-2024-10-22'],
    });
  });
});

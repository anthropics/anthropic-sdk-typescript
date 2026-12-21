import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true' },
});

describe('resource enrollments', () => {
  test('list', async () => {
    const responsePromise = client.beta.organization.academy.enrollments.list();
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
      client.beta.organization.academy.enrollments.list(
        {
          limit: 1,
          order: 'asc',
          order_by: 'created_at',
          page: 'x',
          'updated_at[gt]': '2019-12-27T18:11:19.117Z',
          'updated_at[gte]': '2019-12-27T18:11:19.117Z',
          'updated_at[lt]': '2019-12-27T18:11:19.117Z',
          'updated_at[lte]': '2019-12-27T18:11:19.117Z',
          betas: ['computer-use-2024-10-22'],
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });
});

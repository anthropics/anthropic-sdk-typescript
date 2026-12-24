import { Bedrock } from '@anthropic-ai/sdk/resources/beta/bedrock/bedrock';

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true', bedrock: 'true' },
});

describe('resource events', () => {
  test('list: only required params', async () => {
    const responsePromise = new Bedrock(client).sessions.threads.events.list(
      'sthr_011CZkZVWa6oJjw1rgXZpnBt',
      { session_id: 'sesn_011CZkZAtmR3yMPDzynEDxu7' },
    );
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('list: required and optional params', async () => {
    const response = await new Bedrock(client).sessions.threads.events.list('sthr_011CZkZVWa6oJjw1rgXZpnBt', {
      session_id: 'sesn_011CZkZAtmR3yMPDzynEDxu7',
      limit: 0,
      page: 'page',
      betas: ['computer-use-2024-10-22'],
    });
  });

  test('stream: only required params', async () => {
    const responsePromise = new Bedrock(client).sessions.threads.events.stream(
      'sthr_011CZkZVWa6oJjw1rgXZpnBt',
      { session_id: 'sesn_011CZkZAtmR3yMPDzynEDxu7' },
    );
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('stream: required and optional params', async () => {
    const response = await new Bedrock(client).sessions.threads.events.stream(
      'sthr_011CZkZVWa6oJjw1rgXZpnBt',
      {
        session_id: 'sesn_011CZkZAtmR3yMPDzynEDxu7',
        event_deltas: ['agent.message'],
        betas: ['computer-use-2024-10-22'],
      },
    );
  });
});

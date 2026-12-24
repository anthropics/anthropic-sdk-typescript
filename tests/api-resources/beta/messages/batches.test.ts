import Anthropic from '@anthropic-ai/sdk';
import { mockFetch } from '../../../lib/mock-fetch';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true' },
});

describe('resource batches', () => {
  test('create: only required params', async () => {
    const responsePromise = client.beta.messages.batches.create({
      requests: [
        {
          custom_id: 'my-custom-id-1',
          params: {
            max_tokens: 1024,
            messages: [{ content: 'Hello, world', role: 'user' }],
            model: 'claude-opus-5-5',
          },
        },
      ],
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
    const response = await client.beta.messages.batches.create({
      requests: [
        {
          custom_id: 'my-custom-id-1',
          params: {
            max_tokens: 1024,
            messages: [{ content: 'Hello, world', role: 'user' }],
            model: 'claude-opus-5-5',
            billing_policy: { type: 'billing_policy', bill_to: 'self' },
            cache_control: { type: 'ephemeral', ttl: '5m' },
            compaction: { type: 'summarize', instructions: 'instructions' },
            container: {
              id: 'id',
              skills: [
                {
                  skill_id: 'pdf',
                  type: 'anthropic',
                  version: 'latest',
                },
              ],
            },
            context_management: {
              edits: [
                {
                  type: 'clear_tool_uses_20250919',
                  clear_at_least: { type: 'input_tokens', value: 0 },
                  clear_tool_inputs: true,
                  exclude_tools: ['string'],
                  keep: { type: 'tool_uses', value: 0 },
                  trigger: { type: 'input_tokens', value: 1 },
                },
              ],
            },
            diagnostics: { previous_message_id: 'previous_message_id' },
            fallback_credit_token: 'x',
            fallbacks: 'default',
            inference_geo: 'inference_geo',
            mcp_servers: [
              {
                name: 'name',
                type: 'url',
                url: 'url',
                authorization_token: 'authorization_token',
                tool_configuration: { allowed_tools: ['string'], enabled: true },
              },
            ],
            metadata: { user_id: '13803d75-b4b5-4c3e-b2a2-6f21399b021b' },
            output_config: {
              effort: 'low',
              format: {
                schema: { foo: 'bar' },
                type: 'json_schema',
              },
              task_budget: {
                total: 1024,
                type: 'tokens',
                remaining: 0,
              },
            },
            output_format: {
              schema: { foo: 'bar' },
              type: 'json_schema',
            },
            resumption: { type: 'enabled', token: 'token' },
            server_timeout_minutes: 15,
            service_tier: 'auto',
            speed: 'standard',
            stop_sequences: ['string'],
            stream: false,
            system: [
              {
                text: "Today's date is 2024-06-01.",
                type: 'text',
                cache_control: { type: 'ephemeral', ttl: '5m' },
                citations: [
                  {
                    cited_text: 'The grass is green. The sky is blue.',
                    document_index: 0,
                    document_title: 'x',
                    end_char_index: 0,
                    start_char_index: 0,
                    type: 'char_location',
                  },
                ],
              },
            ],
            thinking: {
              type: 'adaptive',
              block_binding: { prefix_mismatch_behavior: 'error' },
              display: 'summarized',
            },
            thread: { type: 'create' },
            tool_choice: { type: 'auto', disable_parallel_tool_use: true },
            tools: [
              {
                input_schema: {
                  type: 'object',
                  properties: {
                    location: { description: 'The city and state, e.g. San Francisco, CA', type: 'string' },
                    unit: {
                      description: 'Unit for the output - one of (celsius, fahrenheit)',
                      type: 'string',
                    },
                  },
                  required: ['location'],
                },
                name: 'name',
                allowed_callers: ['direct'],
                cache_control: { type: 'ephemeral', ttl: '5m' },
                defer_loading: true,
                description: 'Get the current weather in a given location',
                eager_input_streaming: true,
                input_examples: [{ foo: 'bar' }],
                strict: true,
                type: 'custom',
              },
            ],
          },
        },
      ],
      betas: ['computer-use-2024-10-22'],
      user_profile_id: 'anthropic-user-profile-id',
      workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy',
    });
  });

  test('retrieve', async () => {
    const responsePromise = client.beta.messages.batches.retrieve('message_batch_id');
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
      client.beta.messages.batches.retrieve(
        'message_batch_id',
        { betas: ['computer-use-2024-10-22'], workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy' },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('list', async () => {
    const responsePromise = client.beta.messages.batches.list();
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
      client.beta.messages.batches.list(
        {
          after_id: 'after_id',
          before_id: 'before_id',
          limit: 1,
          betas: ['computer-use-2024-10-22'],
          workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy',
        },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('delete', async () => {
    const responsePromise = client.beta.messages.batches.delete('message_batch_id');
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
      client.beta.messages.batches.delete(
        'message_batch_id',
        { betas: ['computer-use-2024-10-22'], workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy' },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('cancel', async () => {
    const responsePromise = client.beta.messages.batches.cancel('message_batch_id');
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('cancel: request options and params are passed correctly', async () => {
    // ensure the request options are being passed correctly by passing an invalid HTTP method in order to cause an error
    await expect(
      client.beta.messages.batches.cancel(
        'message_batch_id',
        { betas: ['computer-use-2024-10-22'], workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy' },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });

  test('results', async () => {
    // results() makes two calls: retrieve (to get results_url) then GET results_url.
    // The mock server returns results_url pointing to the real API, so we use mockFetch
    // to queue responses for both calls, mirroring the Python SDK's respx_mock approach.
    const { fetch, handleRequest } = mockFetch();
    const batchClient = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
      fetch,
    });

    handleRequest(
      async () =>
        new Response(
          JSON.stringify({ id: 'msgbatch_xyz', results_url: '/v1/messages/batches/msgbatch_xyz/results' }),
          {
            headers: { 'content-type': 'application/json' },
          },
        ),
    );
    handleRequest(
      async () =>
        new Response(
          JSON.stringify({ custom_id: 'req_1', result: { type: 'succeeded', message: null } }) + '\n',
          { headers: { 'content-type': 'application/x-jsonl' } },
        ),
    );

    const response = await batchClient.beta.messages.batches.results('message_batch_id');
    expect(response).not.toBeInstanceOf(Response);
  });

  test('results: request options and params are passed correctly', async () => {
    // ensure the request options are being passed correctly by passing an invalid HTTP method in order to cause an error
    await expect(
      client.beta.messages.batches.results(
        'message_batch_id',
        { betas: ['computer-use-2024-10-22'], workspace_id: 'wrkspc_011CZkZaBF1tNoB5wlCeusgy' },
        { path: '/_stainless_unknown_path' },
      ),
    ).rejects.toThrow(Anthropic.NotFoundError);
  });
});

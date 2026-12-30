import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: 'my-anthropic-api-key',
  baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
  defaultQuery: { beta: 'true' },
});

describe('resource usage', () => {
  test('list: only required params', async () => {
    const responsePromise = client.beta.organization.analytics.usage.list({
      starting_at: '2026-09-01T00:00:00Z',
    });
    const rawResponse = await responsePromise.asResponse();
    expect(rawResponse).toBeInstanceOf(Response);
    const response = await responsePromise;
    expect(response).not.toBeInstanceOf(Response);
    const dataAndResponse = await responsePromise.withResponse();
    expect(dataAndResponse.data).toBe(response);
    expect(dataAndResponse.response).toBe(rawResponse);
  });

  test('list: required and optional params', async () => {
    const response = await client.beta.organization.analytics.usage.list({
      starting_at: '2026-09-01T00:00:00Z',
      actor_ids: ['user_01WxYzAbCdEfGhJkMnPqRsTu'],
      actor_types: ['service_account_actor'],
      agent_ids: ['agent_01VHd3EAGJ6PLkP9LM7DDu3f'],
      api_key_ids: ['apikey_01BcDeFgHjKmNpQrStUvWxYz'],
      claude_project_ids: ['claude_proj_01Nm7PqRsTuVwXyZaBcDeFgH'],
      claude_tag_categories: ['engaged'],
      claude_tag_user_ids: ['U0123ABCDEF'],
      context_windows: ['0-200k'],
      deployment_ids: ['depl_01JFC6ihzZHtAuyHsaENdJhY'],
      ending_at: '2026-10-01T00:00:00Z',
      environment_ids: ['env_017oTjuGedHtjhJauVC5xGJD'],
      exclude_deleted_users: true,
      group_by: ['actor'],
      inference_geos: ['global'],
      limit: 1,
      models: ['string'],
      order: 'asc',
      order_by: 'output_tokens',
      organization_ids: ['12345678-1234-5678-1234-567812345678'],
      page: 'page',
      products: ['chat'],
      rbac_group_ids: ['rbac_group_012rppKaSVsmTo6NqRDXQXNF'],
      service_tiers: ['batch'],
      session_ids: ['sesn_0187kPDyNCwibNNvfaPEApCJ'],
      slack_channel_ids: ['C0123ABCDEF'],
      speeds: ['fast'],
      tags: {
        claude_apps: { foo: ['string'] },
        claude_project: { foo: ['string'] },
      },
      time_bucket_width: '1d',
      user_profile_ids: ['uprof_01M33NeYUQK2WV9PpYcsPHLi'],
      workspace_ids: ['wrkspc_01AbCdEfGhJkLmNpQrStUvWx'],
      betas: ['computer-use-2024-10-22'],
    });
  });
});

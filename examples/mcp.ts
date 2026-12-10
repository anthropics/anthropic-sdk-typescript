#!/usr/bin/env node

import Anthropic from '@anthropic-ai/sdk';

const main = async () => {
  const serverURL = process.env['MCP_SERVER_URL'];
  if (!serverURL || !URL.canParse(serverURL) || new URL(serverURL).protocol !== 'https:') {
    console.error('Set MCP_SERVER_URL to the HTTPS URL of your MCP server.');
    process.exitCode = 1;
    return;
  }

  const anthropic = new Anthropic();
  const stream = anthropic.beta.messages.stream({
    model: 'claude-sonnet-5-5',
    max_tokens: 1000,
    betas: ['mcp-client-2025-11-20'],
    mcp_servers: [
      {
        type: 'url',
        url: serverURL,
        name: 'example',
        authorization_token: process.env['MCP_SERVER_TOKEN'], // Only needed if the server requires it.
      },
    ],
    tools: [
      {
        type: 'mcp_toolset',
        mcp_server_name: 'example',
        default_config: { enabled: false },
        configs: { echo: { enabled: true }, add: { enabled: true } },
      },
    ],
    messages: [{ role: 'user', content: 'Calculate 1+2' }],
  });
  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      process.stdout.write(event.delta.text);
    }
  }
  process.stdout.write('\n');
};
main();

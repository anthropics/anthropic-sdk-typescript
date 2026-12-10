#!/usr/bin/env node

import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic(); // gets API Key from environment variable ANTHROPIC_API_KEY

async function main() {
  const userMessage: Anthropic.MessageParam = {
    role: 'user',
    content: 'What is the weather in SF?',
  };
  const tools: Anthropic.Tool[] = [
    {
      name: 'get_weather',
      description: 'Get the weather for a specific location',
      input_schema: {
        type: 'object',
        properties: { location: { type: 'string' } },
      },
    },
  ];

  const message = await client.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 1024,
    messages: [userMessage],
    tools,
  });
  console.log('Initial response:');
  console.dir(message, { depth: 4 });

  if (message.stop_reason !== 'tool_use') return;

  const toolCalls = message.content.filter((block) => block.type === 'tool_use');
  if (toolCalls.length === 0) return;

  const toolResults = toolCalls.map((tool): Anthropic.ToolResultBlockParam => {
    if (tool.name === 'get_weather') {
      return { type: 'tool_result', tool_use_id: tool.id, content: 'The weather is 73f' };
    }
    return {
      type: 'tool_result',
      tool_use_id: tool.id,
      content: `Unknown tool: ${tool.name}`,
      is_error: true,
    };
  });

  const result = await client.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 1024,
    messages: [
      userMessage,
      { role: message.role, content: message.content },
      { role: 'user', content: toolResults },
    ],
    tools,
  });
  console.log('\nFinal response');
  console.dir(result, { depth: 4 });
}

main();

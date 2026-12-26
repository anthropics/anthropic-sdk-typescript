#!/usr/bin/env node

import Anthropic, { betaAutoResumeMiddleware } from '@anthropic-ai/sdk';

async function main() {
  const client = new Anthropic({
    middleware: [
      betaAutoResumeMiddleware({
        maxResumes: 5,
        shouldResume: ({ message }) => message.usage.output_tokens < 200_000,
      }),
    ],
  });

  const stream = client.beta.messages
    .stream({
      model: 'claude-opus-5-5',
      max_tokens: 64_000,
      messages: [
        { role: 'user', content: 'Write a short story about a lighthouse keeper, in ten chapters.' },
      ],
    })
    .on('text', (text) => process.stdout.write(text));

  const message = await stream.finalMessage();
  console.log(
    `\n\nStopped at ${message.stop_reason} after ${message.usage.iterations?.length ?? 1} request(s).`,
  );
}

main();

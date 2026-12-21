#!/usr/bin/env node

import Anthropic from '@anthropic-ai/sdk';
import fs from 'fs';
import path from 'path';

const client = new Anthropic();

async function main() {
  // Create an environment
  const environment = await client.beta.environments.create({
    name: 'files-example-environment',
  });
  console.log('Created environment:', environment.id);

  // Create an agent with the built-in toolset and an always-allow permission policy
  const agent = await client.beta.agents.create({
    name: 'files-example-agent',
    model: 'claude-sonnet-5-5',
    tools: [
      {
        type: 'agent_toolset_20260401',
        default_config: {
          enabled: true,
          permission_policy: { type: 'always_allow' },
        },
      },
    ],
  });
  console.log('Created agent:', agent.id);

  // Upload a file
  const file = await client.files.upload({
    file: fs.createReadStream(path.join(path.dirname(process.argv[1]!), 'data.csv')),
  });
  console.log('Uploaded file:', file.id);

  // Create a session with the file mounted as a resource
  const session = await client.beta.sessions.create({
    environment_id: environment.id,
    agent: { type: 'agent', id: agent.id, version: agent.version },
    resources: [
      {
        type: 'file',
        file_id: file.id,
        mount_path: '/data.csv',
      },
    ],
  });
  console.log('Created session:', session.id);

  const resources = await client.beta.sessions.resources.list(session.id);
  console.log('Listed session resources:', resources.data);

  // Open the stream first: it only delivers events emitted after it opens.
  // A mount_path of /data.csv is readable at /mnt/session/uploads/data.csv.
  console.log('Streaming events:');
  const stream = await client.beta.sessions.events.stream(session.id);
  await client.beta.sessions.events.send(session.id, {
    events: [
      {
        type: 'user.message',
        content: [
          {
            type: 'text',
            text: 'Read /mnt/session/uploads/data.csv and tell me the column names.',
          },
        ],
      },
    ],
  });
  for await (const event of stream) {
    console.log(JSON.stringify(event, null, 2));
    if (event.type === 'session.status_idle') {
      break;
    }
  }
}

main();

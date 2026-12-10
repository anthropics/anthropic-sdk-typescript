import Anthropic from '@anthropic-ai/sdk/index';

const anthropic = new Anthropic();

async function main() {
  const batch_id = process.argv[2];
  if (!batch_id) {
    throw new Error('must specify a message batch ID, `node examples/batch-results.ts msgbatch_123`');
  }

  // Keep progress on stderr so stdout can be piped or redirected as JSONL.
  console.error(`fetching results for ${batch_id}`);

  const results = await anthropic.messages.batches.results(batch_id);

  for await (const result of results) {
    console.log(JSON.stringify(result));
  }
}

main();

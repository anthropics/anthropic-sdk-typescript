import Anthropic, { AnthropicError } from '@anthropic-ai/sdk';
import { mockFetch } from '../lib/mock-fetch';
import { loadFixture, parseSSEFixture, sseResponse } from '../lib/sse-helpers';

describe.each(['messages', 'beta.messages'])('%s with a paused reader', (api) => {
  it.each([false, true])('drains the full backlog in order before termination (error: %s)', async (fail) => {
    const { fetch, handleRequest } = mockFetch();
    const client = new Anthropic({ apiKey: 'test', fetch });
    const fixture = await parseSSEFixture(loadFixture('basic_response.txt'));
    const deltas = Array.from({ length: 4097 }, (_, index) => ({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text: String(index) },
    }));
    const events = [...fixture.slice(0, 2), ...deltas, ...(fail ? [] : fixture.slice(-3))];
    handleRequest(async () => sseResponse(events, fail ? new TypeError('terminated') : undefined));

    const params = {
      model: 'claude-opus-4-8',
      max_tokens: 8192,
      messages: [{ role: 'user' as const, content: 'Count' }],
    };
    const stream = api === 'messages' ? client.messages.stream(params) : client.beta.messages.stream(params);
    const iterator = stream[Symbol.asyncIterator]();
    if (fail) {
      await expect(stream.done()).rejects.toThrow(AnthropicError);
    } else {
      await stream.done();
    }

    const actual = [];
    for (let i = 0; i < events.length; i++) {
      actual.push((await iterator.next()).value);
    }
    expect(actual.slice(2, 2 + deltas.length)).toEqual(deltas);
    if (fail) await expect(iterator.next()).rejects.toThrow(AnthropicError);
    expect((await iterator.next()).done).toBe(true);
  });
});

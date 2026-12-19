import Anthropic from '@anthropic-ai/sdk';
import { Stream } from '@anthropic-ai/sdk/core/streaming';
import { MessageStream } from '@anthropic-ai/sdk/lib/MessageStream';
import { BetaMessageStream } from '@anthropic-ai/sdk/lib/BetaMessageStream';
import { mockFetch } from './mock-fetch';

const cases = [
  { label: 'GA', beta: false },
  { label: 'Beta', beta: true },
];

function messageEvents() {
  return [
    {
      type: 'message_start',
      message: {
        id: 'msg_test',
        type: 'message',
        role: 'assistant',
        model: 'model_test',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 11, output_tokens: 1, future_usage: { value: 'kept' } },
        container: { id: 'container_test', expires_at: '2026-12-31T00:00:00Z', future_value: 'initial' },
        future_message: { values: ['kept'] },
      },
    },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hello' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: ' there' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '!' } },
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: {
        stop_reason: 'end_turn',
        stop_sequence: null,
        container: { id: 'container_test', expires_at: '2027-01-01T00:00:00Z', future_value: 'final' },
      },
      usage: { output_tokens: 6 },
    },
    { type: 'message_stop' },
  ];
}

function startStream(beta: boolean, events: unknown[]) {
  const { fetch, handleStreamEvents } = mockFetch();
  handleStreamEvents(events);
  const client = new Anthropic({ apiKey: 'test-api-key', fetch, maxRetries: 0, openTelemetry: false });
  const params = {
    model: 'model_test',
    max_tokens: 32,
    messages: [{ role: 'user' as const, content: 'Say hello.' }],
  };
  return beta ? client.beta.messages.stream(params) : client.messages.stream(params);
}

function replayStream(beta: boolean, readable: ReadableStream) {
  return beta ? BetaMessageStream.fromReadableStream(readable) : MessageStream.fromReadableStream(readable);
}

function eventStream(events: unknown[]) {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(
        new TextEncoder().encode(events.map((event) => JSON.stringify(event) + '\n').join('')),
      );
      controller.close();
    },
  });
}

describe.each(cases)('$label message_start isolation', ({ beta }) => {
  test('retained public stream events preserve the initial wire message', async () => {
    const events = messageEvents();
    const source = startStream(beta, events);
    const captured: unknown[] = [];
    for await (const event of source) captured.push(event);

    expect(await source.finalText()).toBe('Hello there!');
    expect(await source.finalMessage()).toMatchObject({
      content: [{ type: 'text', text: 'Hello there!' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 11, output_tokens: 6, future_usage: { value: 'kept' } },
      container: { future_value: 'final' },
      future_message: { values: ['kept'] },
    });
    expect(captured).toEqual(events);
  });

  test('a buffered public iterator round-trips through the public Stream serializer', async () => {
    const source = startStream(beta, messageEvents());
    const iterator: AsyncIterator<unknown> = source[Symbol.asyncIterator]();
    await source.done();
    const expected = await source.finalMessage();

    const readable = new Stream(() => iterator, source.controller).toReadableStream();
    const replay = replayStream(beta, readable);
    expect(await replay.finalMessage()).toEqual(expected);
    expect(await replay.finalText()).toBe('Hello there!');
  });

  test('the helper serializer round-trips with a delayed reader', async () => {
    const source = startStream(beta, messageEvents());
    const readable = source.toReadableStream();
    await source.done();

    const replay = replayStream(beta, readable);
    expect(await replay.finalMessage()).toEqual(await source.finalMessage());
    expect(await replay.finalText()).toBe('Hello there!');
  });

  test('the public JSONL entry point preserves buffered event payloads', async () => {
    const events = messageEvents();
    const source = replayStream(beta, eventStream(events));
    const iterator: AsyncIterator<unknown> = source[Symbol.asyncIterator]();
    await source.done();
    const captured: unknown[] = [];
    let next = await iterator.next();
    while (!next.done) {
      captured.push(next.value);
      next = await iterator.next();
    }

    expect(await source.finalText()).toBe('Hello there!');
    expect(captured).toEqual(events);
  });
});

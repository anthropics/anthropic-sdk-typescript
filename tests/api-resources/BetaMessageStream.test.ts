import Anthropic, { APIConnectionError, APIUserAbortError } from '@anthropic-ai/sdk';
import { AnthropicError } from '@anthropic-ai/sdk/error';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { ParsedBetaMessage } from '@anthropic-ai/sdk/lib/beta-parser';
import { BetaMessageStream } from '@anthropic-ai/sdk/lib/BetaMessageStream';
import {
  BetaCompactionBlock,
  BetaCompactionContentBlockDelta,
  BetaIncompleteContentBlock,
  BetaMessage,
  BetaMessageDeltaUsage,
  BetaRawMessageDeltaEvent,
  BetaRawMessageStreamEvent,
} from '@anthropic-ai/sdk/resources/beta/messages';
import * as partialJsonParser from '@anthropic-ai/sdk/_vendor/partial-json-parser/parser';
import { z } from 'zod/v4';
import { mockFetch } from '../lib/mock-fetch';
import { loadFixture, parseSSEFixture, sseResponse } from '../lib/sse-helpers';
import { compareType } from '../utils/typing';

// Wrap the real `partialParse` in a `vi.fn` so tests can count calls.
vi.mock('@anthropic-ai/sdk/_vendor/partial-json-parser/parser', async () => {
  const actual = await vi.importActual<typeof import('@anthropic-ai/sdk/_vendor/partial-json-parser/parser')>(
    '@anthropic-ai/sdk/_vendor/partial-json-parser/parser',
  );
  return { ...actual, partialParse: vi.fn(actual.partialParse) };
});

// tripwire: a new BetaRawMessageDeltaEvent field must be handled in BetaMessageStream#accumulateMessage,
// then listed here (missing key -> required-property error, extra key -> excess-property error);
// enforced at compile time by tsc via ./scripts/lint, not by the test runner
const _accumulatedDeltaEventKeys: Record<keyof BetaRawMessageDeltaEvent, true> = {
  type: true,
  delta: true,
  usage: true,
  context_management: true,
  input_transformations: true,
};
const _accumulatedDeltaKeys: Record<keyof BetaRawMessageDeltaEvent.Delta, true> = {
  container: true,
  stop_details: true,
  stop_reason: true,
  stop_sequence: true,
};
const _accumulatedDeltaUsageKeys: Record<keyof BetaMessageDeltaUsage, true> = {
  cache_creation_input_tokens: true,
  cache_read_input_tokens: true,
  fallback_credit: true,
  input_tokens: true,
  iterations: true,
  output_tokens: true,
  output_tokens_details: true,
  server_tool_use: true,
};
void _accumulatedDeltaEventKeys;
void _accumulatedDeltaKeys;
void _accumulatedDeltaUsageKeys;

const EXPECTED_BASIC_MESSAGE = {
  id: 'msg_4QpJur2dWWDjF6C758FbBw5vm12BaVipnK',
  model: 'claude-opus-4-8',
  role: 'assistant',
  stop_reason: 'end_turn',
  stop_sequence: null,
  type: 'message',
  content: [{ type: 'text', text: 'Hello there!' }],
  usage: { input_tokens: 11, output_tokens: 6 },
};

const EXPECTED_BASIC_EVENT_TYPES = [
  'message_start',
  'content_block_start',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_stop',
  'message_delta',
  'message_stop',
];

const EXPECTED_TOOL_USE_MESSAGE = {
  id: 'msg_019Q1hrJbZG26Fb9BQhrkHEr',
  model: 'claude-opus-4-8',
  role: 'assistant',
  stop_reason: 'tool_use',
  stop_sequence: null,
  type: 'message',
  content: [
    { type: 'text', text: "I'll check the current weather in Paris for you." },
    {
      type: 'tool_use',
      id: 'toolu_01NRLabsLyVHZPKxbKvkfSMn',
      name: 'get_weather',
      input: { location: 'Paris' },
    },
  ],
  usage: {
    input_tokens: 377,
    output_tokens: 65,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    service_tier: 'standard',
  },
};

const EXPECTED_TOOL_USE_EVENT_TYPES = [
  'message_start',
  'content_block_start',
  'content_block_delta',
  'content_block_delta',
  'content_block_stop',
  'content_block_start',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_stop',
  'message_delta',
  'message_stop',
];

const EXPECTED_INCOMPLETE_MESSAGE = {
  id: 'msg_01UdjYBBipA9omjYhicnevgq',
  model: 'claude-sonnet-4-5',
  role: 'assistant',
  stop_reason: 'max_tokens',
  stop_sequence: null,
  type: 'message',
  content: [
    {
      type: 'text',
      text: "I'll create a comprehensive tax guide for someone with multiple W2s and save it in a file called taxes.txt. Let me do that for you now.",
    },
    {
      type: 'tool_use',
      id: 'toolu_01EKqbqmZrGRXy18eN7m9kvY',
      name: 'make_file',
      input: {
        filename: 'taxes.txt',
        lines_of_text: [
          '# COMPREHENSIVE TAX GUIDE FOR INDIVIDUALS WITH MULTIPLE W-2s',
          '',
          '## INTRODUCTION',
          '',
        ],
      },
    },
  ],
  usage: {
    input_tokens: 450,
    output_tokens: 124,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    service_tier: 'standard',
  },
  parsed_output: null,
};

const EXPECTED_INCOMPLETE_EVENT_TYPES = [
  'message_start',
  'content_block_start',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_stop',
  'content_block_start',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'content_block_delta',
  'message_delta',
  'message_stop',
];

const UNKNOWN_EVENT = { type: 'future_event', usage: { output_tokens: 1 } };

const OVERLOADED_EVENT = { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } };

function assertBasicResponse(events: BetaRawMessageStreamEvent[], message: BetaMessage) {
  expect(events.map((e) => e.type)).toEqual(EXPECTED_BASIC_EVENT_TYPES);
  expect(message).toMatchObject(EXPECTED_BASIC_MESSAGE);
}

function assertToolUseResponse(events: BetaRawMessageStreamEvent[], message: BetaMessage) {
  expect(events.map((e) => e.type)).toEqual(EXPECTED_TOOL_USE_EVENT_TYPES);
  expect(message).toMatchObject(EXPECTED_TOOL_USE_MESSAGE);
}

/** Reads `stream` with a loop body that takes until the stream has ended, so the rest of the stream is buffered. */
async function readWithBusyLoop(stream: BetaMessageStream) {
  const eventTypes: string[] = [];
  try {
    for await (const event of stream) {
      eventTypes.push(event.type);
      await stream.done().catch(() => {});
    }
  } catch (thrown) {
    return { eventTypes, thrown };
  }
  return { eventTypes, thrown: undefined };
}

describe('BetaMessageStream class', () => {
  it('handles partial JSON parsing errors in input_json_delta events', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    const streamEvents = [
      {
        type: 'message_start',
        message: {
          type: 'message',
          id: 'msg_test',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          usage: { output_tokens: 0, input_tokens: 10 },
        },
      },
      {
        type: 'content_block_start',
        content_block: {
          type: 'tool_use',
          id: 'toolu_test',
          name: 'test_tool',
          input: {},
        },
        index: 0,
      },
      {
        type: 'content_block_delta',
        delta: {
          type: 'input_json_delta',
          partial_json: '{"foo": "bar", "baz": ', // valid JSON but incomplete
        },
        index: 0,
      },
      {
        type: 'content_block_delta',
        delta: {
          type: 'input_json_delta',
          partial_json: '"qux": "quux"}', // valid JSON but not complete
        },
        index: 0,
      },
      {
        type: 'content_block_delta',
        delta: {
          type: 'input_json_delta',
          partial_json: 'invalid malformed json with syntax errors}', // Invalid JSON
        },
        index: 0,
      },
      {
        type: 'content_block_stop',
        index: 0,
      },
      {
        type: 'message_delta',
        usage: { output_tokens: 5 },
        delta: { stop_reason: 'end_turn', stop_sequence: null },
      },
      {
        type: 'message_stop',
      },
    ];

    handleStreamEvents(streamEvents);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Use the test tool' }],
    });

    const errors: AnthropicError[] = [];
    stream.on('error', (error) => {
      errors.push(error);
    });

    try {
      await stream.done();
    } catch (error) {
      // Stream processing may throw the error
    }

    // Verify that an error was caught and handled
    expect(errors.length).toBe(1);
    expect(errors[0]).toBeInstanceOf(AnthropicError);
    expect(errors[0]!.message).toContain('Unable to parse tool parameter JSON from model');
    expect(errors[0]!.message).toContain('{"foo": "bar", "baz": "qux": "quux"}');
  });

  it('handles incomplete partial JSON responses gracefully', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({
      apiKey: 'test-key',
      fetch,
      defaultHeaders: {
        'anthropic-beta': 'fine-grained-tool-streaming-2025-05-14',
      },
    });

    const fixtureContent = loadFixture('incomplete_partial_json_response.txt');
    const streamEvents = await parseSSEFixture(fixtureContent);
    handleStreamEvents(streamEvents);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-sonnet-5-5',
      messages: [{ role: 'user', content: 'Create a tax guide' }],
    });

    const events: any[] = [];
    const contentBlocks: any[] = [];

    stream.on('streamEvent', (event) => {
      events.push(event.type);
    });

    stream.on('contentBlock', (block) => {
      contentBlocks.push(block);
    });

    await stream.done();
    const finalMessage = await stream.finalMessage();

    expect(events).toEqual(EXPECTED_INCOMPLETE_EVENT_TYPES);

    const actualMessage = JSON.parse(JSON.stringify(finalMessage));
    expect(actualMessage).toEqual(EXPECTED_INCOMPLETE_MESSAGE);
  });

  it('handles basic response fixture', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({
      apiKey: 'test-key',
      fetch,
      defaultHeaders: {
        'anthropic-beta': 'fine-grained-tool-streaming-2025-05-14',
      },
    });

    const fixtureContent = loadFixture('basic_response.txt');
    const streamEvents = await parseSSEFixture(fixtureContent);
    handleStreamEvents(streamEvents);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Say hello there!' }],
    });

    const events: any[] = [];
    stream.on('streamEvent', (event) => {
      events.push(event);
    });

    await stream.done();
    const finalMessage = await stream.finalMessage();
    const finalText = await stream.finalText();

    assertBasicResponse(events, finalMessage);
    expect(finalText).toBe('Hello there!');
  });

  it('passes unknown events through with the current snapshot', async () => {
    const [messageStart, ...rest] = await parseSSEFixture(loadFixture('basic_response.txt'));
    const early = [UNKNOWN_EVENT, { type: 'content_block_stop', index: 0 }];
    const lines = [...early, messageStart, UNKNOWN_EVENT, ...rest, UNKNOWN_EVENT].map((event) =>
      JSON.stringify(event),
    );

    const stream = BetaMessageStream.fromReadableStream(new Response(lines.join('\n')).body!);

    const events: BetaRawMessageStreamEvent[] = [];
    const snapshotIDs: string[] = [];
    stream.on('streamEvent', (event, snapshot) => {
      events.push(event);
      snapshotIDs.push(snapshot?.id);
    });
    const afterMessageStart: BetaRawMessageStreamEvent[] = [];
    const loopEnded = new Promise<void>((resolve) =>
      stream.once('streamEvent', async () => {
        for await (const event of stream) {
          afterMessageStart.push(event);
        }
        resolve();
      }),
    );
    const iterated: BetaRawMessageStreamEvent[] = [];
    for await (const event of BetaMessageStream.fromReadableStream(stream.toReadableStream())) {
      iterated.push(event);
    }

    expect(await stream.finalMessage()).toMatchObject(EXPECTED_BASIC_MESSAGE);
    expect(iterated.slice(0, early.length)).toEqual(early);
    expect(iterated.slice(early.length).map((e) => e.type)).toEqual(events.map((e) => e.type));
    await loopEnded;
    expect(afterMessageStart).toEqual(events.slice(1));
    expect(snapshotIDs).toEqual(events.map(() => EXPECTED_BASIC_MESSAGE.id));
    expect(events.map((e) => e.type)).toEqual([
      'message_start',
      UNKNOWN_EVENT.type,
      ...EXPECTED_BASIC_EVENT_TYPES.slice(1),
      UNKNOWN_EVENT.type,
    ]);
  });

  it('handles tool use response fixture', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({
      apiKey: 'test-key',
      fetch,
      defaultHeaders: {
        'anthropic-beta': 'fine-grained-tool-streaming-2025-05-14',
      },
    });

    const fixtureContent = loadFixture('tool_use_response.txt');
    const streamEvents = await parseSSEFixture(fixtureContent);
    handleStreamEvents(streamEvents);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'What is the weather in Paris?' }],
    });

    const events: any[] = [];
    stream.on('streamEvent', (event) => {
      events.push(event);
    });

    await stream.done();
    const finalMessage = await stream.finalMessage();
    const finalText = await stream.finalText();

    assertToolUseResponse(events, finalMessage);
    expect(finalText).toBe("I'll check the current weather in Paris for you.");
  });

  it('parses tool input lazily — once per block, not per delta', async () => {
    const partialParse = vi.mocked(partialJsonParser.partialParse);
    partialParse.mockClear();
    const { fetch, handleStreamEvents } = mockFetch();
    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents(await parseSSEFixture(loadFixture('tool_use_response.txt')));

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'What is the weather in Paris?' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.content[1]).toEqual({
      type: 'tool_use',
      id: 'toolu_01NRLabsLyVHZPKxbKvkfSMn',
      name: 'get_weather',
      input: { location: 'Paris' },
    });
    expect(Object.getOwnPropertyDescriptor(finalMessage.content[1], 'input')?.get).toBeUndefined();
    // Fixture has five input_json_delta events; only the content_block_stop parse runs.
    expect(partialParse).toHaveBeenCalledTimes(1);
  });

  it('aborts on break', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({
      apiKey: 'test-key',
      fetch,
      defaultHeaders: {
        'anthropic-beta': 'fine-grained-tool-streaming-2025-05-14',
      },
    });

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Say hello there!' }],
    });

    const fixtureContent = loadFixture('basic_response.txt');
    const streamEvents = await parseSSEFixture(fixtureContent);
    handleStreamEvents(streamEvents);

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type == 'text_delta' &&
        event.delta.text.includes('He')
      ) {
        break;
      }
    }

    await expect(async () => stream.done()).rejects.toThrow(APIUserAbortError);

    expect(stream.aborted).toBe(true);
  });

  it.each<[string, (stream: BetaMessageStream) => void, object]>([
    [
      'ends normally, after the buffered events, if its body is busy',
      (stream) => stream.once('streamEvent', () => stream.abort()),
      { eventTypes: EXPECTED_BASIC_EVENT_TYPES, thrown: undefined },
    ],
    [
      'throws an APIUserAbortError if it is waiting for an event',
      (stream) => stream.abort(),
      { eventTypes: [], thrown: expect.any(APIUserAbortError) },
    ],
  ])('a `for await` loop over a stream that is aborted %s', async (_, abort, outcome) => {
    const { fetch, handleStreamEvents } = mockFetch();
    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });
    handleStreamEvents(await parseSSEFixture(loadFixture('basic_response.txt')));

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Say hello there!' }],
    });
    const read = readWithBusyLoop(stream);
    abort(stream);

    expect(await read).toEqual(outcome);
    expect(stream.aborted).toBe(true);
  });

  describe('a `for await` loop whose body is busy when the stream ends', () => {
    it.each([
      ['an error event', (events: unknown[]) => sseResponse([...events, OVERLOADED_EVENT])],
      ['a dropped connection', (events: unknown[]) => sseResponse(events, new TypeError('terminated'))],
    ])('gets the buffered events, then the error of %s', async (_, respond) => {
      const { fetch, handleRequest } = mockFetch();
      const anthropic = new Anthropic({ apiKey: 'test-key', fetch });
      const streamEvents = await parseSSEFixture(loadFixture('basic_response.txt'));
      handleRequest(async () => respond(streamEvents.slice(0, 4)));

      const stream = anthropic.beta.messages.stream({
        max_tokens: 1024,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'Say hello there!' }],
      });
      const { eventTypes, thrown } = await readWithBusyLoop(stream);

      expect(eventTypes).toEqual(EXPECTED_BASIC_EVENT_TYPES.slice(0, 4));
      expect(thrown).toBeInstanceOf(AnthropicError);
      await expect(stream.finalMessage()).rejects.toBe(thrown);
    });

    it('gets the error of a stream that is passed on with toReadableStream()', async () => {
      const { fetch, handleRequest } = mockFetch();
      const anthropic = new Anthropic({ apiKey: 'test-key', fetch });
      const streamEvents = await parseSSEFixture(loadFixture('basic_response.txt'));
      handleRequest(async () => sseResponse([...streamEvents.slice(0, 4), OVERLOADED_EVENT]));

      const sender = anthropic.beta.messages.stream({
        max_tokens: 1024,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'Say hello there!' }],
      });
      const readable = sender.toReadableStream();
      const error = await sender.emitted('error');
      const { eventTypes, thrown } = await readWithBusyLoop(BetaMessageStream.fromReadableStream(readable));

      expect(eventTypes).toEqual(EXPECTED_BASIC_EVENT_TYPES.slice(0, 4));
      expect(thrown).toBe(error);
    });

    it('ends normally when an aborted stream is passed on with toReadableStream()', async () => {
      const { fetch, handleStreamEvents } = mockFetch();
      const anthropic = new Anthropic({ apiKey: 'test-key', fetch });
      handleStreamEvents(await parseSSEFixture(loadFixture('basic_response.txt')));

      const sender = anthropic.beta.messages.stream({
        max_tokens: 1024,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'Say hello there!' }],
      });
      const readable = sender.toReadableStream();
      sender.once('streamEvent', () => sender.abort());
      await sender.emitted('abort');
      const { eventTypes, thrown } = await readWithBusyLoop(BetaMessageStream.fromReadableStream(readable));

      expect(eventTypes).toEqual(EXPECTED_BASIC_EVENT_TYPES);
      expect(thrown).toBeUndefined();
    });

    it('is done after the error', async () => {
      const { fetch, handleRequest } = mockFetch();
      const anthropic = new Anthropic({ apiKey: 'test-key', fetch });
      handleRequest(async () => sseResponse([OVERLOADED_EVENT]));

      const stream = anthropic.beta.messages.stream({
        max_tokens: 1024,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'Say hello there!' }],
      });
      const iterator = stream[Symbol.asyncIterator]();
      const error = await stream.emitted('error');

      await expect(iterator.next()).rejects.toBe(error);
      await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
    });
  });

  it('handles network errors', async () => {
    const { fetch, handleRequest } = mockFetch();

    const anthropic = new Anthropic({
      apiKey: 'test-key',
      fetch,
      defaultHeaders: {
        'anthropic-beta': 'fine-grained-tool-streaming-2025-05-14',
      },
    });

    const stream = anthropic.beta.messages.stream(
      {
        max_tokens: 1024,
        model: 'claude-sonnet-5-5',
        messages: [{ role: 'user', content: 'Say hello there!' }],
      },
      { maxRetries: 0 },
    );

    handleRequest(async () => {
      throw new Error('mock request error');
    });

    async function runStream() {
      await stream.done();
    }

    await expect(runStream).rejects.toThrow(APIConnectionError);
  });

  it('handles network errors on async iterator', async () => {
    const { fetch, handleRequest } = mockFetch();

    const anthropic = new Anthropic({
      apiKey: 'test-key',
      fetch,
      defaultHeaders: {
        'anthropic-beta': 'fine-grained-tool-streaming-2025-05-14',
      },
    });

    const stream = anthropic.beta.messages.stream(
      {
        max_tokens: 1024,
        model: 'claude-sonnet-5-5',
        messages: [{ role: 'user', content: 'Say hello there!' }],
      },
      { maxRetries: 0 },
    );

    handleRequest(async () => {
      throw new Error('mock request error');
    });

    async function runStream() {
      for await (const event of stream) {
        if (
          event.type === 'content_block_delta' &&
          event.delta.type === 'text_delta' &&
          event.delta.text.includes('He')
        ) {
          break;
        }
      }
    }

    await expect(runStream).rejects.toThrow(APIConnectionError);
  });

  it('carries stop_details from message_delta into the final message', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_refusal_01',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 15, output_tokens: 1 },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'I cannot help' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        delta: {
          stop_reason: 'refusal',
          stop_sequence: null,
          stop_details: {
            type: 'refusal',
            category: 'cyber',
            explanation: 'Declined by a streaming policy classifier.',
          },
        },
        usage: { output_tokens: 8 },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Do something disallowed.' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.stop_reason).toBe('refusal');
    expect(finalMessage.stop_details).toEqual({
      type: 'refusal',
      category: 'cyber',
      explanation: 'Declined by a streaming policy classifier.',
    });
  });

  it('carries usage.fallback_credit from message_delta into the final message', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_credit_01',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-sonnet-4-5',
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 12, output_tokens: 1 },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hello again!' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null },
        usage: { output_tokens: 7, fallback_credit: { status: { type: 'redeemed' } } },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-sonnet-5-5',
      messages: [{ role: 'user', content: 'Say hello again!' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.usage.output_tokens).toBe(7);
    expect(finalMessage.usage.fallback_credit).toEqual({ status: { type: 'redeemed' } });
  });

  it('applies container, context_management and every usage field from message_delta', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_beta_delta_01',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          container: null,
          context_management: null,
          usage: {
            input_tokens: 10,
            output_tokens: 1,
            cache_creation_input_tokens: 2,
            cache_read_input_tokens: 3,
            cache_creation: { ephemeral_5m_input_tokens: 2, ephemeral_1h_input_tokens: 0 },
            service_tier: 'standard',
          },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        context_management: {
          applied_edits: [
            { type: 'clear_tool_uses_20250919', cleared_input_tokens: 100, cleared_tool_uses: 2 },
          ],
        },
        delta: {
          stop_reason: 'end_turn',
          stop_sequence: null,
          stop_details: null,
          container: { id: 'container_01', expires_at: '2026-01-01T00:00:00Z', skills: null },
        },
        usage: {
          input_tokens: 42,
          output_tokens: 99,
          cache_creation_input_tokens: 7,
          cache_read_input_tokens: 8,
          server_tool_use: { web_search_requests: 1, web_fetch_requests: 2 },
          output_tokens_details: { thinking_tokens: 30 },
        },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Run some code.' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.container).toEqual({
      id: 'container_01',
      expires_at: '2026-01-01T00:00:00Z',
      skills: null,
    });
    expect(finalMessage.context_management).toEqual({
      applied_edits: [{ type: 'clear_tool_uses_20250919', cleared_input_tokens: 100, cleared_tool_uses: 2 }],
    });
    expect(finalMessage.usage).toMatchObject({
      input_tokens: 42,
      output_tokens: 99,
      cache_creation_input_tokens: 7,
      cache_read_input_tokens: 8,
      server_tool_use: { web_search_requests: 1, web_fetch_requests: 2 },
      output_tokens_details: { thinking_tokens: 30 },
      // never re-sent on message_delta
      cache_creation: { ephemeral_5m_input_tokens: 2, ephemeral_1h_input_tokens: 0 },
      service_tier: 'standard',
    });
  });

  it('keeps accumulated container and context_management when a later message_delta omits them', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_beta_delta_02',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          container: null,
          context_management: null,
          usage: { input_tokens: 10, output_tokens: 1, service_tier: 'standard' },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        context_management: { applied_edits: [] },
        delta: {
          stop_reason: null,
          stop_sequence: null,
          stop_details: null,
          container: { id: 'container_01', expires_at: '2026-01-01T00:00:00Z', skills: null },
        },
        usage: { output_tokens: 50 },
      },
      {
        type: 'message_delta',
        context_management: null,
        delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null, container: null },
        usage: { output_tokens: 99 },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Run some code.' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.container).toEqual({
      id: 'container_01',
      expires_at: '2026-01-01T00:00:00Z',
      skills: null,
    });
    expect(finalMessage.context_management).toEqual({ applied_edits: [] });
    expect(finalMessage.usage).toMatchObject({
      input_tokens: 10,
      output_tokens: 99,
      service_tier: 'standard',
    });
  });

  it('replaces input_transformations with the list from message_delta', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_beta_delta_03',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          input_transformations: [
            { type: 'thinking_dropped', path: 'messages.2.content.0', reason: 'prefix_binding_mismatch' },
          ],
          usage: { input_tokens: 10, output_tokens: 1 },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        input_transformations: [
          { type: 'thinking_dropped', path: 'messages.1.content.0', reason: 'model_binding_mismatch' },
        ],
        delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null },
        usage: { output_tokens: 5 },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Hello.' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.input_transformations).toEqual([
      { type: 'thinking_dropped', path: 'messages.1.content.0', reason: 'model_binding_mismatch' },
    ]);
  });

  it('clears input_transformations when message_delta sends an empty list', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_beta_delta_05',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          input_transformations: [
            { type: 'thinking_dropped', path: 'messages.1.content.0', reason: 'prefix_binding_mismatch' },
          ],
          usage: { input_tokens: 10, output_tokens: 1 },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        input_transformations: [],
        delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null },
        usage: { output_tokens: 5 },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Hello.' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.input_transformations).toEqual([]);
  });

  it('keeps input_transformations from message_start when message_delta omits them', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_beta_delta_04',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          input_transformations: [
            { type: 'thinking_dropped', path: 'messages.1.content.0', reason: 'prefix_binding_mismatch' },
          ],
          usage: { input_tokens: 10, output_tokens: 1 },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null },
        usage: { output_tokens: 5 },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Hello.' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.input_transformations).toEqual([
      { type: 'thinking_dropped', path: 'messages.1.content.0', reason: 'prefix_binding_mismatch' },
    ]);
  });

  it('relabels the snapshot model from fallback content blocks', async () => {
    const { fetch, handleStreamEvents } = mockFetch();

    const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

    handleStreamEvents([
      {
        type: 'message_start',
        message: {
          id: 'msg_fallback_01',
          type: 'message',
          role: 'assistant',
          content: [],
          model: 'claude-opus-4-8',
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 1 },
        },
      },
      {
        type: 'content_block_start',
        index: 0,
        content_block: {
          type: 'fallback',
          from: { model: 'claude-opus-4-8' },
          to: { model: 'claude-sonnet-4-5' },
          trigger: { type: 'refusal', category: null },
        },
      },
      { type: 'content_block_stop', index: 0 },
      { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Hello there!' } },
      { type: 'content_block_stop', index: 1 },
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null },
        usage: { output_tokens: 6 },
      },
      { type: 'message_stop' },
    ]);

    const stream = anthropic.beta.messages.stream({
      max_tokens: 1024,
      model: 'claude-opus-4-8',
      messages: [{ role: 'user', content: 'Say hello there!' }],
    });

    const finalMessage = await stream.finalMessage();

    expect(finalMessage.model).toBe('claude-sonnet-4-5');
    expect(finalMessage.content).toMatchObject([
      {
        type: 'fallback',
        from: { model: 'claude-opus-4-8' },
        to: { model: 'claude-sonnet-4-5' },
      },
      { type: 'text', text: 'Hello there!' },
    ]);
  });

  describe('compaction_delta', () => {
    // Mirrors the wire: the server opens a compaction block with null content, then sends one
    // compaction_delta carrying the block's final values (`content: null` when compaction failed).
    function streamCompaction(
      contentBlock: Partial<BetaCompactionBlock>,
      deltas: Array<Partial<BetaCompactionContentBlockDelta>>,
    ) {
      const { fetch, handleStreamEvents } = mockFetch();
      const anthropic = new Anthropic({ apiKey: 'test-key', fetch });

      handleStreamEvents([
        {
          type: 'message_start',
          message: {
            id: 'msg_compaction_01',
            type: 'message',
            role: 'assistant',
            content: [],
            model: 'claude-opus-4-8',
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 10, output_tokens: 1 },
          },
        },
        { type: 'content_block_start', index: 0, content_block: contentBlock },
        ...deltas.map((delta) => ({
          type: 'content_block_delta',
          index: 0,
          delta: { type: 'compaction_delta', ...delta },
        })),
        { type: 'content_block_stop', index: 0 },
        {
          type: 'message_delta',
          delta: { stop_reason: 'compaction', stop_sequence: null },
          usage: { output_tokens: 5 },
        },
        { type: 'message_stop' },
      ]);

      const stream = anthropic.beta.messages.stream({
        max_tokens: 1024,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'test' }],
      });
      const compactions: string[] = [];
      stream.on('compaction', (content) => compactions.push(content));
      return { stream, compactions };
    }

    it('accumulates the summary and checkpoint', async () => {
      const { stream, compactions } = streamCompaction(
        { type: 'compaction', content: null, encrypted_content: null },
        [{ content: 'Summary of the conversation so far', encrypted_content: 'checkpoint_1' }],
      );

      const message = await stream.finalMessage();

      expect(message.content).toStrictEqual([
        {
          type: 'compaction',
          content: 'Summary of the conversation so far',
          encrypted_content: 'checkpoint_1',
        },
      ]);
      expect(compactions).toEqual(['Summary of the conversation so far']);
    });

    it('keeps a failed compaction null rather than coercing it to "null"', async () => {
      // encrypted_content is beta-gated, so the server can omit the key entirely
      const { stream, compactions } = streamCompaction({ type: 'compaction', content: null }, [
        { content: null },
      ]);

      const message = await stream.finalMessage();

      // strict: no `encrypted_content: undefined` key is materialized either
      expect(message.content).toStrictEqual([{ type: 'compaction', content: null }]);
      expect(compactions).toEqual([]);
    });

    it('takes the latest delta as the whole value rather than appending', async () => {
      // not a sequence the server sends today; pins last-write-wins, as in the other SDKs
      const { stream, compactions } = streamCompaction(
        { type: 'compaction', content: null, encrypted_content: null },
        [
          { content: 'Summary v1', encrypted_content: 'checkpoint_1' },
          { content: 'Summary v2', encrypted_content: null },
        ],
      );

      const message = await stream.finalMessage();

      expect(message.content).toStrictEqual([
        { type: 'compaction', content: 'Summary v2', encrypted_content: null },
      ]);
      expect(compactions).toEqual(['Summary v1', 'Summary v2']);
    });
  });

  describe('resumption', () => {
    type Block = { start: object; replayed?: object[]; deltas?: object[]; incomplete?: boolean };

    const CITATION = { type: 'char_location', cited_text: 'a', document_index: 0 };
    const FALLBACK = {
      type: 'fallback',
      from: { model: 'claude-opus-4-8' },
      to: { model: 'claude-sonnet-4-5' },
      trigger: { type: 'refusal', category: null },
    };
    const json = (partial_json: string) => ({ type: 'input_json_delta', partial_json });
    const text = (value: string): Block => ({
      start: { type: 'text', text: '' },
      deltas: [{ type: 'text_delta', text: value }],
    });
    const thinking = (value: string): Block => ({
      start: { type: 'thinking', thinking: '', signature: '' },
      deltas: [{ type: 'thinking_delta', thinking: value }],
    });
    const call = (id: string, ...parts: string[]): Block => ({
      start: { type: 'tool_use', id, name: 'get_weather', input: {} },
      deltas: parts.map(json),
    });
    const cut = (block: Block): Block => ({ ...block, incomplete: true });

    function streamBlocks(blocks: Block[]) {
      const { fetch, handleStreamEvents } = mockFetch();
      let nextIndex = 0;
      handleStreamEvents([
        {
          type: 'message_start',
          message: {
            id: 'msg_resumption_01',
            type: 'message',
            role: 'assistant',
            content: [],
            incomplete_content: [],
            model: 'claude-opus-4-8',
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 10, output_tokens: 1 },
          },
        },
        ...blocks.flatMap(({ start, replayed = [], deltas = [], incomplete = false }) => {
          const index = incomplete ? nextIndex : nextIndex++;
          return [
            { type: 'content_block_start', index, content_block: start },
            ...replayed.map((delta) => ({ type: 'content_block_delta', index, replayed: true, delta })),
            ...deltas.map((delta) => ({ type: 'content_block_delta', index, replayed: false, delta })),
            { type: 'content_block_stop', index, incomplete },
          ];
        }),
        {
          type: 'message_delta',
          delta: { stop_reason: blocks.at(-1)?.incomplete ? 'max_tokens' : 'end_turn', stop_sequence: null },
          usage: { output_tokens: 5 },
        },
        { type: 'message_stop' },
      ]);
      return new Anthropic({ apiKey: 'test-key', fetch }).beta.messages.stream({
        max_tokens: 8192,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'test' }],
        betas: ['resumption-2026-10-08'],
        resumption: { type: 'enabled' },
      });
    }

    // tripwire: a new type must be handled in `toIncompleteContent` in src/lib/internal/incomplete-content.ts, then listed here
    const incompleteForms: Record<BetaIncompleteContentBlock['type'], Array<[Block, object]>> = {
      incomplete_text: [
        [text('Hel'), { text: 'Hel', citations: null }],
        [{ start: { type: 'text', text: '', citations: [] } }, { text: '', citations: null }],
        [
          { ...text(''), deltas: [{ type: 'citations_delta', citation: CITATION }] },
          { text: '', citations: [CITATION] },
        ],
      ],
      incomplete_thinking: [[thinking('hm'), { thinking: 'hm' }]],
      incomplete_tool_use: [
        [
          call('toolu_cut', '{"city": ', '"Ber'),
          {
            tool_use_id: 'toolu_cut',
            name: 'get_weather',
            toolset_name: null,
            partial_json: '{"city": "Ber',
          },
        ],
        [
          { start: { ...call('toolu_cut').start, toolset_name: 'browser', caller: { type: 'direct' } } },
          {
            tool_use_id: 'toolu_cut',
            name: 'get_weather',
            toolset_name: 'browser',
            caller: { type: 'direct' },
            partial_json: '',
          },
        ],
      ],
      incomplete_server_tool_use: [
        [
          {
            start: { type: 'server_tool_use', id: 'srv', name: 'web_search', input: {} },
            deltas: [json('{')],
          },
          { tool_use_id: 'srv', name: 'web_search', partial_json: '{' },
        ],
      ],
      incomplete_mcp_tool_use: [
        [
          {
            start: { type: 'mcp_tool_use', id: 'mcp', name: 'echo', server_name: 's', input: {} },
            deltas: [json('{')],
          },
          { tool_use_id: 'mcp', name: 'echo', server_name: 's', partial_json: '{' },
        ],
      ],
    };

    it.each<[string, Block, object[]]>([
      ...Object.entries(incompleteForms).flatMap(([type, cases]) =>
        cases.map(([block, fields]): [string, Block, object[]] => [type, block, [{ type, ...fields }]]),
      ),
      ['nothing for redacted_thinking', { start: { type: 'redacted_thinking', data: 'abc' } }, []],
    ])('moves a block that was cut off to incomplete_content: %s', async (_, block, expected) => {
      const stream = streamBlocks([text('Hi.'), cut(block)]);
      const complete: unknown[] = [];
      const incomplete: unknown[] = [];
      stream.on('contentBlock', (content) => complete.push(content));
      stream.on('incompleteContentBlock', (content) => incomplete.push(content));

      const message = await stream.finalMessage();

      expect(message.content).toEqual([{ type: 'text', text: 'Hi.' }]);
      expect(message.incomplete_content).toStrictEqual(expected);
      expect(complete).toEqual(message.content);
      expect(incomplete).toEqual(expected);
    });

    it('drops a tool call that a fallback cut off', async () => {
      const message = await streamBlocks([
        text('Hi.'),
        cut(call('toolu_cut', '{"city": "Ber')),
        { start: FALLBACK },
        call('toolu_a', '{"city": ', '"Paris"}'),
        call('toolu_b', '{"city": ', '"Rome"}'),
      ]).finalMessage();

      expect(message.content).toEqual([
        { type: 'text', text: 'Hi.' },
        FALLBACK,
        { type: 'tool_use', id: 'toolu_a', name: 'get_weather', input: { city: 'Paris' } },
        { type: 'tool_use', id: 'toolu_b', name: 'get_weather', input: { city: 'Rome' } },
      ]);
      expect(message.incomplete_content).toEqual([]);
    });

    it.each([
      ['text', text('Hel'), text('lo'), ['lo', 'Hello']],
      ['thinking', thinking('h'), thinking('m'), ['m', 'hm']],
      ['inputJson', call('toolu_a', '{"a": '), call('toolu_a', '1}'), ['1}', { a: 1 }]],
      [
        'citation',
        { ...text(''), deltas: [{ type: 'citations_delta', citation: CITATION }] },
        { ...text(''), deltas: [{ type: 'citations_delta', citation: CITATION }] },
        [CITATION, [CITATION, CITATION]],
      ],
    ] as const)('fires %s for new output only, with the whole snapshot', async (event, shown, rest, args) => {
      const listener = vi.fn();
      await streamBlocks([{ ...rest, replayed: [...shown.deltas!], deltas: [...rest.deltas!] }])
        .on(event, listener)
        .done();

      expect(listener.mock.calls).toEqual([args]);
    });
  });

  describe('parsed output in message events', () => {
    function mockTextStream(text: string) {
      const { fetch, handleStreamEvents } = mockFetch();
      handleStreamEvents([
        {
          type: 'message_start',
          message: {
            type: 'message',
            id: 'msg_test',
            role: 'assistant',
            content: [],
            model: 'claude-opus-4-8',
            stop_reason: null,
            stop_sequence: null,
            usage: { output_tokens: 0, input_tokens: 10 },
          },
        },
        { type: 'content_block_start', content_block: { type: 'text', text: '' }, index: 0 },
        { type: 'content_block_delta', delta: { type: 'text_delta', text }, index: 0 },
        { type: 'content_block_stop', index: 0 },
        {
          type: 'message_delta',
          usage: { output_tokens: 5 },
          delta: { stop_reason: 'end_turn', stop_sequence: null },
        },
        { type: 'message_stop' },
      ]);
      return new Anthropic({ apiKey: 'test-key', fetch });
    }

    it('passes the parsed message to listeners when structured outputs are used', async () => {
      type Order = { id: string; quantity: number };
      const stream = mockTextStream('{"id":"order_1","quantity":2}').beta.messages.stream({
        max_tokens: 1024,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'Extract the order' }],
        output_config: { format: betaZodOutputFormat(z.object({ id: z.string(), quantity: z.number() })) },
      });

      const widened: BetaMessageStream<unknown> = stream;
      expect(widened).toBe(stream);

      const outputs: (Order | null)[] = [];
      stream.on('message', (message) => {
        compareType<typeof message, ParsedBetaMessage<Order>>(true);
        outputs.push(message.parsed_output);
      });
      stream.once('finalMessage', (message) => {
        compareType<typeof message, ParsedBetaMessage<Order>>(true);
        outputs.push(message.parsed_output);
      });
      const emitted = stream.emitted('finalMessage');
      compareType<Awaited<typeof emitted>, ParsedBetaMessage<Order>>(true);

      outputs.push((await emitted).parsed_output);

      const order = { id: 'order_1', quantity: 2 };
      expect(outputs).toEqual([order, order, order]);
    });

    it('passes a null parsed_output to listeners by default', async () => {
      const stream = mockTextStream('Hello').beta.messages.stream({
        max_tokens: 1024,
        model: 'claude-opus-4-8',
        messages: [{ role: 'user', content: 'Say hello' }],
      });

      const outputs: null[] = [];
      stream.on('message', (message) => {
        compareType<typeof message, ParsedBetaMessage<null>>(true);
        outputs.push(message.parsed_output);
      });
      stream.on('finalMessage', (message) => {
        compareType<typeof message, ParsedBetaMessage<null>>(true);
        outputs.push(message.parsed_output);
      });
      const messages: BetaMessage[] = [];
      const onMessage = (message: BetaMessage) => messages.push(message);
      stream.on('message', onMessage);

      await stream.done();

      expect(outputs).toEqual([null, null]);
      expect(messages).toMatchObject([{ id: 'msg_test', content: [{ type: 'text', text: 'Hello' }] }]);
    });
  });
});

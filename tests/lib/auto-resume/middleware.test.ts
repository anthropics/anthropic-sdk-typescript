import { AsyncLocalStorage } from 'node:async_hooks';
import v8 from 'node:v8';
import vm from 'node:vm';
import Anthropic, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIUserAbortError,
  betaAutoResumeMiddleware,
  betaRefusalFallbackMiddleware,
  type BetaAutoResumeContext,
  type Middleware,
} from '@anthropic-ai/sdk';
import { Stream } from '@anthropic-ai/sdk/core/streaming';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages';
import {
  A,
  B,
  BETA,
  LONG,
  Reply,
  SEARCH,
  Server,
  THINKING,
  USER,
  apiError,
  assistant,
  done,
  text,
  timeout,
  toSSE,
  tokenOf,
  type JSONObject,
} from './helpers';

const PARAMS = { model: 'm', max_tokens: 8000, messages: [USER] };
const autoResume = betaAutoResumeMiddleware({ maxResumes: 3 });

const create = (server: Server, params: JSONObject = {}, middleware = autoResume): Promise<BetaMessage> =>
  server.client(middleware).beta.messages.create({ ...PARAMS, ...params, stream: false });

const stream = (server: Server, params: JSONObject = {}, middleware = autoResume): Promise<BetaMessage> =>
  server
    .client(middleware)
    .beta.messages.stream({ ...PARAMS, ...params })
    .finalMessage();

describe.each([
  ['create', create],
  ['stream', stream],
])('%s', (_name, call) => {
  test('joins text that is cut twice', async () => {
    const server = new Server(
      timeout('T1', [THINKING, LONG], { cut: 6 }),
      new Reply('max_tokens', [LONG], { token: 'T2', cut: 12, replayed: 6 }),
      done([LONG], { replayed: 12 }),
    );
    const seen: BetaAutoResumeContext[] = [];
    const middleware = betaAutoResumeMiddleware({ shouldResume: (context) => !!seen.push(context) });
    const message = await call(server, {}, middleware);
    expect(message.content).toEqual([THINKING, LONG]);
    expect(message.usage).toMatchObject({ input_tokens: 30, output_tokens: 15 });
    expect(message.usage.iterations).toHaveLength(3);
    expect(server.resumes).toEqual([
      ['T1', assistant(THINKING)],
      ['T2', assistant(THINKING)],
    ]);
    expect(
      seen.map(({ message, requestID, resumesTaken }) => [
        message.incomplete_content,
        message.usage.output_tokens,
        requestID,
        resumesTaken,
      ]),
    ).toMatchObject([
      [[{ text: 'Take t' }], 5, 'r1', { server_timeout: 0 }],
      [[{ text: 'Take three s' }], 10, 'r2', { server_timeout: 1, max_tokens: 0 }],
    ]);
    expect(seen[0]!.request.body).toMatchObject(PARAMS);
  });

  test('names the model of each response in usage.iterations', async () => {
    const iterations = [
      { type: 'message', model: null },
      { type: 'compaction', model: null },
    ];
    const fellBack = [
      { type: 'message', model: null },
      { type: 'message', model: 'm' },
      { type: 'fallback_message', model: 'other' },
    ];
    const server = new Server(
      timeout('T1', [text('a')], { iterations }),
      done([text('b')], { iterations: fellBack, model: 'other' }),
    );
    const { usage } = await call(server);
    expect(usage.iterations).toEqual([
      { type: 'message', model: 'm' },
      iterations[1],
      { type: 'message', model: 'm' },
      ...fellBack.slice(1),
    ]);
  });

  test('returns the turn when shouldResume declines', async () => {
    const server = new Server(timeout('T1', [A, B], { cut: 5 }));
    const declines = betaAutoResumeMiddleware({ shouldResume: async () => false });
    const message = await call(server, {}, declines);
    expect(message.content).toEqual([A]);
    expect(message.incomplete_content).toMatchObject([{ tool_use_id: 'b', partial_json: '{"pat' }]);
    expect(tokenOf(message)).toBe('T1');
  });
});

test.each([
  [{ messages: [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a' }] }] }, 'enabled'],
  [{ messages: [USER, ...assistant(SEARCH)] }, undefined],
  [{ resumption: { type: 'disabled' } }, 'disabled'],
])('with %j, resumption is %s', async (params, expected) => {
  const server = new Server(done());
  await create(server, params);
  expect(server.bodies[0]!['resumption']?.type).toBe(expected);
});

test('a block that follows a cut block in the same response replaces it', async () => {
  const cutThinking = done([THINKING], { cut: 2 }).events(1, 'm').slice(0, -2);
  const server = new Server(new Response(toSSE([...cutThinking, ...done([LONG]).events(1, 'm').slice(1)])));
  expect((await stream(server)).content).toEqual([LONG]);
});

test('a turn keeps what an earlier message_delta of a response sent', async () => {
  const container = { id: 'c1', expires_at: '' };
  const context_management = { applied_edits: [] };
  const replies = [timeout('T1'), done()].map((reply, n) => {
    const events = reply.events(n, 'm');
    const delta = { stop_reason: null, container: n === 0 ? container : null };
    events.splice(-2, 0, { type: 'message_delta', delta, context_management, usage: { output_tokens: 1 } });
    return new Response(toSSE(events));
  });
  const server = new Server(...replies);
  expect(await stream(server)).toMatchObject({ container, context_management });
  expect(server.bodies[1]!['container']).toBe('c1');
});

test('stable messages and count_tokens pass through', async () => {
  const server = new Server(done(), Response.json({ input_tokens: 1 }));
  const client = server.client(autoResume);
  await client.messages.create(PARAMS);
  await client.beta.messages.countTokens({ model: 'm', messages: [USER] });
  expect(server.bodies[0]).not.toHaveProperty('resumption');
  expect(server.headers.map((headers) => headers.get('anthropic-beta') ?? '').join()).not.toContain(BETA);
});

test('a resume adds the blocks to the last message of a prefill', async () => {
  const server = new Server(timeout('T1', [text('4.')]), done());
  const prefill = ['The sum', 'is'].map((content) => ({ role: 'assistant', content }));
  await create(server, { messages: [USER, ...prefill] });
  expect(server.resumes).toEqual([['T1', [prefill[0], ...assistant(text('is'), text('4.'))]]]);
});

test('a resume keeps the skills of the container', async () => {
  const container = { id: 'c1', expires_at: '2026-01-01T00:00:00Z', skills: null };
  const server = new Server(Response.json({ ...timeout('T1').message(1, 'm'), container }), done());
  const skills = [{ type: 'anthropic', skill_id: 'pdf' }];
  await create(server, { container: { skills } });
  expect(server.bodies[1]!['container']).toEqual({ skills, id: 'c1' });
});

test.each([
  ['GatewayTimeoutError', () => apiError(504, 'timeout_error')],
  ['APIConnectionError', () => new TypeError('fetch failed')],
])('each resume has all the retries of the client, then throws %s', async (name, failure) => {
  const server = new Server(timeout('T1'), failure(), timeout('T2'), failure(), failure());
  server.maxRetries = 1;
  expect(await create(server).catch((error) => error)).toMatchObject({ name });
  const retries = server.headers.map((headers) => headers.get('x-stainless-retry-count'));
  expect(retries).toEqual(['0', '0', '1', '0', '1']);
});

test('a first response whose body stalls times out and is sent again', async () => {
  const server = new Server(new Response(new ReadableStream()), new Response(new ReadableStream()));
  const request = server.client(autoResume).beta.messages.create(PARAMS, { timeout: 20, maxRetries: 1 });
  await expect(request).rejects.toThrow(APIConnectionTimeoutError);
  expect(server.signals.map((signal) => signal.aborted)).toEqual([true, true]);
});

test('a resume that times out is sent again', async () => {
  const server = new Server(timeout('T1'), done());
  let requests = 0;
  const client = new Anthropic({
    apiKey: 'k',
    timeout: 20,
    middleware: [autoResume],
    fetch: async (url, init) => {
      if (++requests !== 2) return server.fetch(url, init);
      return new Promise((_resolve, reject) =>
        init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason)),
      );
    },
  });
  const message = await client.beta.messages.create(PARAMS);
  expect(message.content).toEqual([text('a'), text('end')]);
  expect(requests).toBe(3);
});

test('a resume has the credential of its own time', async () => {
  const server = new Server(timeout('T1'), done());
  let keys = 0;
  const client = new Anthropic({
    apiKey: async () => `key-${++keys}`,
    middleware: [autoResume],
    fetch: server.fetch,
  });
  await client.beta.messages.create(PARAMS);
  expect(server.headers.map((headers) => headers.get('authorization'))).toEqual([
    'Bearer key-1',
    'Bearer key-2',
  ]);
});

test.each([1, 2])('closing the stream closes response %i while it is read', async (count) => {
  const cancel = vi.fn();
  const server = new Server(...[timeout('T1'), new Response(new ReadableStream({ cancel }))].slice(-count));
  const replacesSignal: Middleware = (request, next) =>
    next({ ...request, signal: AbortSignal.any([request.signal!]) });
  const request = server.client(replacesSignal, autoResume).beta.messages.create({ ...PARAMS, stream: true });
  const reader = (await request.asResponse()).body!.getReader();
  const read = async () => {
    while (!(await reader.read()).done) {}
  };
  const reading = read();
  await vi.waitFor(() => expect(server.bodies).toHaveLength(count));
  await reader.cancel();
  await reading;
  expect(cancel).toHaveBeenCalled();
});

test.each([0, 1])('a break at block %i does not keep the request', { timeout: 30_000 }, async (index) => {
  v8.setFlagsFromString('--expose-gc');
  const gc: () => void = vm.runInNewContext('gc');
  v8.setFlagsFromString('--no-expose-gc');
  const read = async () => {
    const messages = [...PARAMS.messages];
    const client = new Server(timeout('T1', [LONG]), done([LONG])).client(autoResume);
    for await (const event of await client.beta.messages.create({ ...PARAMS, messages, stream: true })) {
      await new Promise(setImmediate);
      if (event.type === 'content_block_start' && event.index === index) break;
    }
    return new WeakRef(messages);
  };
  const messages = await read();
  await expect.poll(() => (gc(), messages.deref() === undefined), { timeout: 20_000 }).toBe(true);
});

test('aborting during a resumed response fails the raw body', async () => {
  const aborter = new AbortController();
  const pull = (body: ReadableStreamDefaultController) => {
    aborter.abort();
    body.error(aborter.signal.reason);
  };
  const server = new Server(timeout('T1'), new Response(new ReadableStream({ pull }, { highWaterMark: 0 })));
  const response = await server
    .client(autoResume)
    .beta.messages.create({ ...PARAMS, stream: true }, { signal: aborter.signal })
    .asResponse();
  await expect(response.text()).rejects.toMatchObject({ name: 'AbortError' });
});

const resumedMetadata = {
  context_management: { applied_edits: [] },
  input_transformations: [
    { type: 'thinking_dropped', reason: 'model_binding_mismatch', path: 'messages.0.content.0' },
  ],
};

test('keeps omitted and null raw delta metadata when the resumed reply has none to supply', async () => {
  const events = done().events(2, 'm');
  const last = events.at(-2)!;
  events.splice(-2, 0, { ...last, delta: { stop_reason: null } });
  last['context_management'] = null;
  const client = new Server(timeout('T'), new Response(toSSE(events))).client(autoResume);
  const deltas = [];
  for await (const event of await client.beta.messages.create({ ...PARAMS, stream: true })) {
    if (event.type === 'message_delta') deltas.push(event);
  }
  expect(deltas).toHaveLength(2);
  expect(deltas[0]).not.toHaveProperty('context_management');
  expect(deltas[1]).toHaveProperty('context_management', null);
  for (const delta of deltas) expect(delta).not.toHaveProperty('input_transformations');
});

test.each([{ changes: undefined }, { changes: null }, { changes: [] }])(
  'keeps metadata from an incremental resumed reply with final input_transformations=$changes',
  async ({ changes }) => {
    const events = done().events(2, 'm');
    Object.assign(events[0]!['message'], resumedMetadata);
    Object.assign(events.at(-2)!, { context_management: null, input_transformations: changes });
    const server = new Server(timeout('T'), new Response(toSSE(events)));
    expect(await stream(server)).toMatchObject({
      ...resumedMetadata,
      input_transformations: changes ?? resumedMetadata.input_transformations,
    });
  },
);

test.each([
  ['without', -1],
  ['with', -2],
])('joins a resumed reply that is whole in message_start, %s a message_delta', async (_name, tail) => {
  const reply = new Reply('tool_use', [A]);
  const message = { ...reply.message(2, 'm'), ...resumedMetadata, container: { id: 'c' } };
  const events = [{ type: 'message_start', message }, ...reply.events(2, 'm').slice(tail)];
  const server = new Server(new Reply('pause_turn', [SEARCH], { token: 'T' }), new Response(toSSE(events)));
  expect(await stream(server)).toMatchObject({
    ...resumedMetadata,
    content: [SEARCH, A],
    stop_reason: 'tool_use',
    container: { id: 'c' },
    usage: { input_tokens: 20, output_tokens: 10 },
  });
});

test.each([LONG, B])(
  'keeps the complete $type when the resumed block arrives whole in message_start',
  async (block) => {
    const reply = done([block]);
    const whole = [{ type: 'message_start', message: reply.message(2, 'm') }, { type: 'message_stop' }];
    const server = new Server(timeout('T', [A, block], { cut: 5 }), new Response(toSSE(whole)));
    const message = await stream(server);
    expect(message.content).toEqual([A, block]);
    expect(server.resumes).toEqual([['T', assistant(A)]]);
  },
);

test('aborting the stream aborts a resume', async () => {
  const server = new Server(timeout('T1'));
  let stream: ReturnType<Anthropic['beta']['messages']['stream']>;
  const inner: Middleware = (request, next) => {
    if (server.bodies.length) stream.abort();
    return next(request);
  };
  stream = server.client(autoResume, inner).beta.messages.stream(PARAMS);
  await expect(stream.finalMessage()).rejects.toThrow(APIUserAbortError);
});

test.each([
  'event: ping',
  'data: [DONE]',
  'event: error\ndata: {"error":{"message":"x"}}',
  'event: error\ndata: x',
])('a stream with %j reads as it does without the middleware', async (extra) => {
  const read = (...middleware: Middleware[]) =>
    new Server(new Response(toSSE(done().events(1, 'm')) + extra + '\n\n'))
      .client(...middleware)
      .beta.messages.stream(PARAMS)
      .finalText()
      .catch((error) => error.name);
  expect(await read(autoResume)).toBe(await read());
});

test('a resumed response keeps its pings, and its request ID in an error', async () => {
  const events = [{ type: 'ping' }, { type: 'error', error: { type: 'overloaded_error', message: 'x' } }];
  const server = new Server(timeout('T1'), new Response(toSSE(events), { headers: { 'request-id': 'r2' } }));
  const request = server.client(autoResume).beta.messages.create({ ...PARAMS, stream: true });
  const seen: unknown[] = [];
  const read = async () => {
    for await (const { event } of Stream.rawEvents(await request.asResponse())) seen.push(event);
  };
  await expect(read()).rejects.toMatchObject({ type: 'overloaded_error', requestID: 'r2' });
  expect(seen).toContain('ping');
});

test('an error event has the path that the request was sent to', async () => {
  const response = new Response(toSSE([{ type: 'error', error: { message: 'x' } }]));
  Object.defineProperty(response, 'url', { value: 'https://example.com/models/m:streamRawPredict' });
  await expect(stream(new Server(response))).rejects.toThrow('path: /models/m:streamRawPredict');
});

describe('streamIdleTimeout', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const slowResponse = (chunks: string[], { ends }: { ends: boolean }) =>
    new Response(
      new ReadableStream({
        async pull(body) {
          await sleep(600);
          if (chunks.length) body.enqueue(new TextEncoder().encode(chunks.shift()));
          else if (ends) body.close();
        },
      }),
    );

  const read = async (server: Server, { thread = false } = {}) => {
    const { messages } = server.client(autoResume).withOptions({ streamIdleTimeout: 1000 }).beta;
    const stream = thread ? messages.thread(PARAMS).stream() : messages.stream(PARAMS);
    const error = stream.done().catch((error) => error);
    await vi.runAllTimersAsync();
    return { content: stream.receivedMessages[0]?.content, error: await error };
  };

  test('does not end a response that sends only comments', async () => {
    const response = slowResponse([':\n\n', ':\n\n', toSSE(done().events(1, 'm'))], { ends: true });
    expect(await read(new Server(response))).toEqual({ content: [text('end')] });
  });

  test('does not count the wait for a resume', async () => {
    const rateLimited = new Response(null, { status: 429, headers: { 'retry-after': '2' } });
    const server = new Server(timeout('T1'), rateLimited, done());
    expect(await read(server)).toEqual({ content: [text('a'), text('end')] });
  });

  test.each([false, true])('keeps a turn left open after message_stop (thread: %s)', async (thread) => {
    const responses = [timeout('T1'), done()].map((reply, n) =>
      slowResponse([toSSE(reply.events(n, 'm'))], { ends: false }),
    );
    expect(await read(new Server(...responses), { thread })).toEqual({
      content: [text('a'), text('end')],
      error: expect.any(APIConnectionTimeoutError),
    });
  });
});

test('a stream is resumed in the async context of the call', async () => {
  const storage = new AsyncLocalStorage<string>();
  const seen: unknown[] = [];
  const client = new Server(timeout('T1', [LONG]), done()).client(autoResume, (request, next) => {
    seen.push(storage.getStore());
    return next(request);
  });
  const events = await storage.run('call', () => client.beta.messages.create({ ...PARAMS, stream: true }));
  for await (const _ of events) await new Promise(setImmediate);
  expect(seen).toEqual(['call', 'call']);
});

test('cancelling toReadableStream() stops a turn that sends no events', async () => {
  const server = new Server(timeout('T1', []), new Response(new ReadableStream()));
  const events = await server.client(autoResume).beta.messages.create({ ...PARAMS, stream: true });
  const reader = events.toReadableStream().getReader();
  await reader.read();
  await vi.waitFor(() => expect(server.bodies).toHaveLength(2));
  await reader.cancel();
  expect(server.signals[1]!.aborted).toBe(true);
});

const fallback = betaRefusalFallbackMiddleware([{ model: 'fallback' }]);

test.each([
  ['before', [fallback, autoResume]],
  ['after', [autoResume, fallback]],
])('throws with the fallback middleware %s it', async (_name, middleware) => {
  const server = new Server(done());
  const request = server.client(...middleware).beta.messages.create(PARAMS);
  await expect(request).rejects.toThrow('`betaRefusalFallbackMiddleware` does not support `resumption`');
  expect(server.bodies).toEqual([]);
});

test('an error from shouldResume does not start the call over', async () => {
  const server = new Server(timeout('T1'), done());
  const shouldResume = () => Promise.reject(new APIConnectionError({ message: 'x' }));
  const middleware = betaAutoResumeMiddleware({ shouldResume });
  await expect(create(server, {}, middleware)).rejects.toThrow(APIConnectionError);
  expect(server.bodies).toHaveLength(1);
});

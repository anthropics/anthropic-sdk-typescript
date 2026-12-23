import assert from 'assert';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import vm from 'node:vm';
import Anthropic from '@anthropic-ai/sdk';
import { Stream, _iterSSEMessages, type ServerSentEvent } from '@anthropic-ai/sdk/core/streaming';
import { APIConnectionError, APIError } from '@anthropic-ai/sdk/core/error';
import { ReadableStreamFrom } from '@anthropic-ai/sdk/internal/shims';

async function decode(body: AsyncGenerator<Buffer>): Promise<ServerSentEvent[]> {
  const events = [];
  for await (const event of _iterSSEMessages(new Response(ReadableStreamFrom(body)), new AbortController())) {
    events.push(event);
  }
  return events;
}

describe('streaming decoding', () => {
  test('basic', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: completion\n');
      yield Buffer.from('data: {"foo":true}\n');
      yield Buffer.from('\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(JSON.parse(event.value.data)).toEqual({ foo: true });

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('data without event', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('data: {"foo":true}\n');
      yield Buffer.from('\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toBeNull();
    expect(JSON.parse(event.value.data)).toEqual({ foo: true });

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('event without data', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: foo\n');
      yield Buffer.from('\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('foo');
    expect(event.value.data).toEqual('');

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('multiple events', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: foo\n');
      yield Buffer.from('\n');
      yield Buffer.from('event: ping\n');
      yield Buffer.from('\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('foo');
    expect(event.value.data).toEqual('');

    event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('ping');
    expect(event.value.data).toEqual('');

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('multiple events with data', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: foo\n');
      yield Buffer.from('data: {"foo":true}\n');
      yield Buffer.from('\n');
      yield Buffer.from('event: ping\n');
      yield Buffer.from('data: {"bar":false}\n');
      yield Buffer.from('\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('foo');
    expect(JSON.parse(event.value.data)).toEqual({ foo: true });

    event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('ping');
    expect(JSON.parse(event.value.data)).toEqual({ bar: false });

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('multiple events in one chunk', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: a\ndata: {"i":1}\n\nevent: b\ndata: {"i":2}\n\nevent: c\n');
      yield Buffer.from('data: {"i":3}\n\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('a');
    expect(JSON.parse(event.value.data)).toEqual({ i: 1 });

    event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('b');
    expect(JSON.parse(event.value.data)).toEqual({ i: 2 });

    event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('c');
    expect(JSON.parse(event.value.data)).toEqual({ i: 3 });

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('multiple data lines with empty line', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: ping\n');
      yield Buffer.from('data: {\n');
      yield Buffer.from('data: "foo":\n');
      yield Buffer.from('data: \n');
      yield Buffer.from('data:\n');
      yield Buffer.from('data: true}\n');
      yield Buffer.from('\n\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('ping');
    expect(JSON.parse(event.value.data)).toEqual({ foo: true });
    expect(event.value.data).toEqual('{\n"foo":\n\n\ntrue}');

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('data json escaped double new line', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: ping\n');
      yield Buffer.from('data: {"foo": "my long\\n\\ncontent"}');
      yield Buffer.from('\n\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('ping');
    expect(JSON.parse(event.value.data)).toEqual({ foo: 'my long\n\ncontent' });

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('special new line characters', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('data: {"content": "culpa "}\n');
      yield Buffer.from('\n');
      yield Buffer.from('data: {"content": "');
      yield Buffer.from([0xe2, 0x80, 0xa8]);
      yield Buffer.from('"}\n');
      yield Buffer.from('\n');
      yield Buffer.from('data: {"content": "foo"}\n');
      yield Buffer.from('\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(JSON.parse(event.value.data)).toEqual({ content: 'culpa ' });

    event = await stream.next();
    assert(event.value);
    expect(JSON.parse(event.value.data)).toEqual({ content: Buffer.from([0xe2, 0x80, 0xa8]).toString() });

    event = await stream.next();
    assert(event.value);
    expect(JSON.parse(event.value.data)).toEqual({ content: 'foo' });

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test('multi-byte characters across chunks', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('event: completion\n');
      yield Buffer.from('data: {"content": "');
      // bytes taken from the string 'известни' and arbitrarily split
      // so that some multi-byte characters span multiple chunks
      yield Buffer.from([0xd0]);
      yield Buffer.from([0xb8, 0xd0, 0xb7, 0xd0]);
      yield Buffer.from([0xb2, 0xd0, 0xb5, 0xd1, 0x81, 0xd1, 0x82, 0xd0, 0xbd, 0xd0, 0xb8]);
      yield Buffer.from('"}\n');
      yield Buffer.from('\n');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.event).toEqual('completion');
    expect(JSON.parse(event.value.data)).toEqual({ content: 'известни' });

    event = await stream.next();
    expect(event.done).toBeTruthy();
  });

  test.each<{ name: string; chunks: string[]; events: ServerSentEvent[] }>([
    {
      name: 'carriage return line ends',
      chunks: ['event: a\rdata: 1\r\r'],
      events: [{ event: 'a', data: '1', raw: ['event: a', 'data: 1'] }],
    },
    {
      name: 'a line end split across chunks',
      chunks: ['event: a\r', '\ndata: 1\r', '\n\r', '\n'],
      events: [{ event: 'a', data: '1', raw: ['event: a', 'data: 1'] }],
    },
    {
      name: 'mixed line ends',
      chunks: ['event: a\r\ndata: 1\rdata: 2\n\r\nevent: b\ndata: 3\n\r'],
      events: [
        { event: 'a', data: '1\n2', raw: ['event: a', 'data: 1', 'data: 2'] },
        { event: 'b', data: '3', raw: ['event: b', 'data: 3'] },
      ],
    },
    {
      name: 'a byte order mark at the start of a line',
      chunks: ['\ufeffdata: 1\n\ufeffdata: 2\n\n'],
      events: [{ event: null, data: '1\n2', raw: ['data: 1', 'data: 2'] }],
    },
    {
      name: 'a field without a colon',
      chunks: ['data\ndata: 1\n\n'],
      events: [{ event: null, data: '\n1', raw: ['data', 'data: 1'] }],
    },
    {
      name: 'a comment before an event',
      chunks: [': keepalive\n\n', 'data: 1\n\n'],
      events: [{ event: null, data: '1', raw: [': keepalive', 'data: 1'] }],
    },
    {
      name: 'unknown fields',
      chunks: ['id: 7\nretry: 10\ndata: 1\n\n'],
      events: [{ event: null, data: '1', raw: ['id: 7', 'retry: 10', 'data: 1'] }],
    },
    {
      name: 'only one leading space is dropped',
      chunks: ['data:  1\ndata:2\n\n'],
      events: [{ event: null, data: ' 1\n2', raw: ['data:  1', 'data:2'] }],
    },
    {
      name: 'an event with no blank line after it',
      chunks: ['data: 1\n\ndata: 2\n'],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
    {
      name: 'a last line with no line end',
      chunks: ['data: 1\n\ndata: 2'],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
  ])('$name', async ({ chunks, events }) => {
    async function* body(): AsyncGenerator<Buffer> {
      for (const chunk of chunks) yield Buffer.from(chunk);
    }

    expect(await decode(body())).toEqual(events);
  });

  test('one byte per chunk', async () => {
    async function* body(): AsyncGenerator<Buffer> {
      const bytes = Buffer.from(
        ': известни\r\nevent: a\rdata: {"content": "известни"}\ndata: 2\r\n\r\ndata: 3\n\n',
      );
      for (const byte of bytes) yield Buffer.from([byte]);
    }

    expect(await decode(body())).toEqual([
      {
        event: 'a',
        data: '{"content": "известни"}\n2',
        raw: [': известни', 'event: a', 'data: {"content": "известни"}', 'data: 2'],
      },
      { event: null, data: '3', raw: ['data: 3'] },
    ]);
  });

  test('an event ended by a carriage return does not wait for the next line end', async () => {
    let unblock = () => {};
    const blocked = new Promise<void>((resolve) => (unblock = resolve));
    async function* body(): AsyncGenerator<Buffer> {
      yield Buffer.from('data: 1\r\r');
      yield Buffer.from('data: 2');
      await blocked;
      yield Buffer.from('\r\r');
    }

    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();

    let event = await stream.next();
    assert(event.value);
    expect(event.value.data).toEqual('1');

    unblock();
    event = await stream.next();
    assert(event.value);
    expect(event.value.data).toEqual('2');
  });
});

test('rawEvents() yields the events of a response as they were sent', async () => {
  const events = [];
  for await (const event of Stream.rawEvents(new Response('event: ping\ndata: not JSON\n\n'))) {
    events.push(event);
  }

  expect(events).toEqual([{ event: 'ping', data: 'not JSON', raw: ['event: ping', 'data: not JSON'] }]);
});

test('cancelling toReadableStream() aborts the request, unless it reads half of a tee()', async () => {
  const controller = new AbortController();
  const [half] = Stream.fromReadableStream(new ReadableStream(), controller).tee();
  void half.toReadableStream().cancel();
  expect(controller.signal.aborted).toBe(false);

  const reader = Stream.fromReadableStream(new ReadableStream(), controller).toReadableStream().getReader();
  void reader.read();
  await new Promise(setImmediate);
  void reader.cancel();
  expect(controller.signal.aborted).toBe(true);
});

describe('streaming decoding of split and invalid input', () => {
  // Chunks are latin1, so each character is one byte: '\xd0' is the byte 0xd0.
  test.each<{ name: string; chunks: string[]; events: ServerSentEvent[] }>([
    {
      name: 'invalid bytes before a line end',
      chunks: ['data: a\xffb\xff\n\n'],
      events: [{ event: null, data: 'a\ufffdb\ufffd', raw: ['data: a\ufffdb\ufffd'] }],
    },
    {
      name: 'truncated character before a line end',
      chunks: ['data: a\xe2\x80\ndata: b\n\n'],
      events: [{ event: null, data: 'a\ufffd\nb', raw: ['data: a\ufffd', 'data: b'] }],
    },
    {
      name: 'truncated character at a chunk end',
      chunks: ['data: a\xe2\x80', '\ndata: b\n\n'],
      events: [{ event: null, data: 'a\ufffd\nb', raw: ['data: a\ufffd', 'data: b'] }],
    },
    {
      name: 'truncated character before a carriage return',
      chunks: ['data: a\xe2\x80', '\rdata: b\n\n'],
      events: [{ event: null, data: 'a\ufffd\nb', raw: ['data: a\ufffd', 'data: b'] }],
    },
    {
      name: 'truncated character in an unfinished event',
      chunks: ['data: 1\n\n', 'data: 2\xe2\x80'],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
    {
      name: 'truncated character after the last event',
      chunks: ['data: 1\r\r', '\xe2\x80'],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
    {
      name: 'byte order mark and truncated character are not a blank line',
      chunks: ['data: 1\n', '\xef\xbb\xbf\xe2\x80'],
      events: [],
    },
    {
      name: 'byte order mark across chunks',
      chunks: ['\xef', '\xbb', '\xbfdata: 1\n\n'],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
    {
      // The server-sent events spec drops a byte order mark only at the start of the stream, but this
      // decoder drops one at the start of any line.
      name: 'later byte order mark across chunks',
      chunks: ['data: 1\n\xef\xbb', '\xbfdata: 2\n\n'],
      events: [{ event: null, data: '1\n2', raw: ['data: 1', 'data: 2'] }],
    },
    {
      name: 'empty chunks around line ends',
      chunks: ['', 'data: 1', '', '\n', '', '\n', ''],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
    {
      name: 'empty chunk inside a character',
      chunks: ['data: \xd0', '', '\xb8\n\n'],
      events: [{ event: null, data: 'и', raw: ['data: и'] }],
    },
    {
      name: 'empty chunk inside a two-byte line end',
      chunks: ['data: 1\r', '', '\ndata: 2\n\n'],
      events: [{ event: null, data: '1\n2', raw: ['data: 1', 'data: 2'] }],
    },
    {
      name: 'carriage returns around a chunk end',
      chunks: ['data: 1\r', '\rdata: 2\n\n'],
      events: [
        { event: null, data: '1', raw: ['data: 1'] },
        { event: null, data: '2', raw: ['data: 2'] },
      ],
    },
    {
      name: 'last chunk is only a carriage return',
      chunks: ['data: 1\r', '\r'],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
    {
      name: 'last line ended by a carriage return',
      chunks: ['data: 1\n\n', 'data: 2\r'],
      events: [{ event: null, data: '1', raw: ['data: 1'] }],
    },
  ])('$name', async ({ chunks, events }) => {
    async function* body(): AsyncGenerator<Buffer> {
      for (const chunk of chunks) yield Buffer.from(chunk, 'latin1');
    }

    expect(await decode(body())).toEqual(events);
  });

  test('a long line over many chunks', async () => {
    const line = 'data: ' + 'известни '.repeat(1000);
    const bytes = Buffer.from(line + '\n\n');

    async function* body(): AsyncGenerator<Buffer> {
      for (let i = 0; i < bytes.length; i += 7) yield bytes.subarray(i, i + 7);
    }

    expect(await decode(body())).toEqual([{ event: null, data: line.slice(6), raw: [line] }]);
  });
});

// A \r at the end of a chunk may be half of a \r\n, so an event ending that way is held until
// more input or the end of the stream. No case here ends that way.
test.each<{ name: string; chunk: string; events: ServerSentEvent[] }>([
  {
    name: 'line feeds',
    chunk: 'data: 1\n\ndata: 2\n\n',
    events: [
      { event: null, data: '1', raw: ['data: 1'] },
      { event: null, data: '2', raw: ['data: 2'] },
    ],
  },
  {
    name: 'carriage return line feeds',
    chunk: 'data: 1\r\n\r\ndata: 2\r\n\r\n',
    events: [
      { event: null, data: '1', raw: ['data: 1'] },
      { event: null, data: '2', raw: ['data: 2'] },
    ],
  },
  {
    name: 'a carriage return inside the event',
    chunk: 'event: a\rdata: 1\n\n',
    events: [{ event: 'a', data: '1', raw: ['event: a', 'data: 1'] }],
  },
  {
    name: 'part of a character after the event',
    chunk: 'data: 1\n\n\xd0',
    events: [{ event: null, data: '1', raw: ['data: 1'] }],
  },
])('events are yielded before the next chunk arrives: $name', async ({ chunk, events }) => {
  async function* body(): AsyncGenerator<Buffer> {
    yield Buffer.from(chunk, 'latin1');
    await new Promise(() => {});
  }

  const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
    Symbol.asyncIterator
  ]();

  // The next chunk never arrives, so a decoder that waits for it fails this test by timing out.
  for (const event of events) {
    expect((await stream.next()).value).toEqual(event);
  }
});

describe('a stream whose connection is cut', () => {
  let server: http.Server;
  let url: string;
  let open: http.ServerResponse;

  beforeEach(async () => {
    server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('event: completion\ndata: {"foo":true}\n\n');
      open = res;
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    url = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterEach(() => {
    server.closeAllConnections();
    server.close();
  });

  test('raises an APIConnectionError when the server drops it', async () => {
    const events = _iterSSEMessages(await fetch(url), new AbortController());
    expect((await events.next()).value).toMatchObject({ event: 'completion' });

    open.destroy();

    const error = await events.next().catch((err) => err);
    expect(error).toBeInstanceOf(APIConnectionError);
    expect(error.cause).toBeInstanceOf(TypeError);
  });

  test('raises the abort as it is when the caller aborts it', async () => {
    const controller = new AbortController();
    const events = _iterSSEMessages(await fetch(url, { signal: controller.signal }), controller);
    expect((await events.next()).value).toMatchObject({ event: 'completion' });

    controller.abort();

    const error = await events.next().catch((err) => err);
    expect(error).toMatchObject({ name: 'AbortError' });
    expect(error).not.toBeInstanceOf(APIConnectionError);
  });

  test('raises an APIConnectionError when the error comes from another realm', async () => {
    const error = vm.runInNewContext('new TypeError("terminated")');
    const body = new ReadableStream({ pull: (controller) => controller.error(error) });
    const events = _iterSSEMessages(new Response(body), new AbortController());

    const raised = await events.next().catch((err) => err);
    expect(raised).toBeInstanceOf(APIConnectionError);
    expect(raised.cause).toMatchObject({ name: 'TypeError' });
  });

  test.each([
    ['Bun before 1.4', Object.assign(new Error('The socket connection was closed.'), { code: 'ECONNRESET' })],
    ['Cloudflare Workers', new Error('Network connection lost.')],
  ])('raises an APIConnectionError when the error is that of %s', async (_, error) => {
    const body = new ReadableStream({ pull: (controller) => controller.error(error) });
    const events = _iterSSEMessages(new Response(body), new AbortController());

    const raised = await events.next().catch((err) => err);
    expect(raised).toBeInstanceOf(APIConnectionError);
    expect(raised.cause).toBe(error);
  });

  test('fromReadableStream() raises an APIConnectionError when the connection drops', async () => {
    const error = new TypeError('terminated');
    const body = new ReadableStream({ pull: (controller) => controller.error(error) });
    const events = Stream.fromReadableStream(body, new AbortController())[Symbol.asyncIterator]();

    const raised = await events.next().catch((err) => err);
    expect(raised).toBeInstanceOf(APIConnectionError);
    expect(raised.cause).toBe(error);
  });

  test('a body that is already locked fails with its own error', async () => {
    const response = new Response('event: completion\ndata: {"foo":true}\n\n');
    response.body!.getReader();
    const events = _iterSSEMessages(response, new AbortController());

    const raised = await events.next().catch((err) => err);
    expect(raised).toBeInstanceOf(TypeError);
    expect(raised).not.toBeInstanceOf(APIConnectionError);
  });
});

test('skips events without data', async () => {
  async function* body(): AsyncGenerator<Buffer> {
    yield Buffer.from('event: foo\n');
    yield Buffer.from('data: {"foo":true}\n');
    yield Buffer.from('\n');
    yield Buffer.from('event: foo\n');
    yield Buffer.from('\n');
    yield Buffer.from('event: foo\n');
    yield Buffer.from('data:\n');
    yield Buffer.from('\n');
    yield Buffer.from('event: foo\n');
    yield Buffer.from('data: {"bar":false}\n');
    yield Buffer.from('\n');
  }

  const stream = Stream.fromSSEResponse(
    new Response(await ReadableStreamFrom(body())),
    new AbortController(),
  );

  const events: unknown[] = [];
  for await (const event of stream) {
    events.push(event);
  }

  expect(events).toEqual([{ foo: true }, { bar: false }]);
});

test.each([
  [
    '',
    'http://localhost:5000/foo?bar=baz',
    'Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_header, path: /foo, type: example_type_in_body)\n\n{\n  "error_code": "example_error_code_in_body",\n  "retry_after": 3\n}',
  ],
  [
    'https://example.com:8443/qux?token=my-fake-token',
    'https://example.com:8443/qux?bar=baz',
    'Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_header, path: /qux, type: example_type_in_body)\n\n{\n  "error_code": "example_error_code_in_body",\n  "retry_after": 3\n}',
  ],
  [
    '/qux?token=my-fake-token',
    'http://localhost:5000/qux?bar=baz',
    'Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_header, path: /qux, type: example_type_in_body)\n\n{\n  "error_code": "example_error_code_in_body",\n  "retry_after": 3\n}',
  ],
])('error handling for a request whose response has the URL %j', async (responseURL, requestURL, message) => {
  async function* body(): AsyncGenerator<Buffer> {
    yield Buffer.from('event: error\n');
    yield Buffer.from(
      'data: {"error":{"message":"Something went wrong.","details":{"error_code":"example_error_code_in_body","retry_after":3},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
    );
    yield Buffer.from('\n\n');
  }

  const response = new Response(await ReadableStreamFrom(body()), {
    headers: { 'request-id': 'example_request_id_in_header' },
  });
  Object.defineProperty(response, 'url', { value: responseURL });
  const client = new Anthropic({
    baseURL: 'http://localhost:5000/',
    apiKey: 'my-anthropic-api-key',
    maxRetries: 0,
    fetch: async () => response,
  });
  const stream = await client.post<Stream<unknown>>('/foo', { query: { bar: 'baz' }, stream: true });

  const err = expect(
    (async () => {
      for await (const _event of stream) {
      }
    })(),
  ).rejects;

  await err.toHaveProperty('message', message);
  await err.toHaveProperty('request', { method: 'post', url: requestURL });
});

test('error handling', async () => {
  async function* body(): AsyncGenerator<Buffer> {
    yield Buffer.from('event: error\n');
    yield Buffer.from(
      'data: {"error":{"message":"Something went wrong.","details":{"error_code":"example_error_code_in_body","retry_after":3},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
    );
    yield Buffer.from('\n\n');
  }

  const stream = Stream.fromSSEResponse(
    new Response(await ReadableStreamFrom(body()), {
      headers: { 'request-id': 'example_request_id_in_header' },
    }),
    new AbortController(),
  );

  const err = expect(
    (async () => {
      for await (const _event of stream) {
      }
    })(),
  ).rejects;

  await err.toHaveProperty(
    'message',
    'Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_header, type: example_type_in_body)\n\n{\n  "error_code": "example_error_code_in_body",\n  "retry_after": 3\n}',
  );
  await err.toBeInstanceOf(APIError);
});

test('APIError.generate() exposes error type', () => {
  const error = APIError.generate(
    400,
    { type: 'error', error: { type: 'invalid_request_error', message: 'Bad request' } },
    undefined,
    new Headers({ 'request-id': 'req_123' }),
  );
  expect(error.type).toBe('invalid_request_error');
  expect(error.status).toBe(400);
});

test('APIError.generate() sets type to null when absent', () => {
  const error = APIError.generate(500, { message: 'Internal error' }, undefined, new Headers());
  expect(error.type).toBeNull();
});

test('error event exposes error type', async () => {
  async function* body(): AsyncGenerator<Buffer> {
    yield Buffer.from('event: error\n');
    yield Buffer.from('data: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}');
    yield Buffer.from('\n\n');
  }

  const stream = Stream.fromSSEResponse(
    new Response(await ReadableStreamFrom(body())),
    new AbortController(),
  );

  try {
    for await (const _event of stream) {
    }
    throw new Error('Expected stream to throw');
  } catch (err) {
    expect(err).toBeInstanceOf(APIError);
    if (err instanceof APIError) {
      expect(err.type).toBe('overloaded_error');
    }
  }
});

test('breaking out of both tee branches leaves the request open and the branches readable', async () => {
  async function* body(): AsyncGenerator<Buffer> {
    yield Buffer.from('event: completion\ndata: {"n":1}\n\n');
    yield Buffer.from('event: completion\ndata: {"n":2}\n\n');
  }

  const controller = new AbortController();
  const [left, right] = Stream.fromSSEResponse<{ n: number }>(
    new Response(await ReadableStreamFrom(body())),
    controller,
  ).tee();
  for await (const _item of left) {
    break;
  }
  for await (const _item of right) {
    break;
  }
  expect(controller.signal.aborted).toBe(false);

  const rest: Array<{ n: number }> = [];
  for await (const item of left) {
    rest.push(item);
  }
  expect(rest).toEqual([{ n: 2 }]);
});

// A \r at the end of a chunk is a line ending on its own (the SSE grammar allows CR, LF or CRLF), so an
// event that ends with CR CR must be delivered even if the stream stays open. A following LF is the
// second half of a CRLF and must not end another line.
describe('events ending with a carriage return are yielded before the next chunk arrives', () => {
  const openStreams: Array<() => void> = [];
  afterEach(() => {
    while (openStreams.length) openStreams.pop()!();
  });

  function openBody(chunks: string[]) {
    let release!: () => void;
    let push!: (chunk: string) => void;
    const queue: string[] = [...chunks];
    let notify: (() => void) | null = null;
    let closed = false;
    openStreams.push(() => {
      closed = true;
      notify?.();
    });
    async function* body(): AsyncGenerator<Buffer> {
      while (true) {
        if (queue.length) {
          yield Buffer.from(queue.shift()!, 'latin1');
          continue;
        }
        if (closed) return;
        await new Promise<void>((resolve) => {
          notify = resolve;
        });
        notify = null;
      }
    }
    release = () => {
      closed = true;
      notify?.();
    };
    push = (chunk: string) => {
      queue.push(chunk);
      notify?.();
    };
    const stream = _iterSSEMessages(new Response(ReadableStreamFrom(body())), new AbortController())[
      Symbol.asyncIterator
    ]();
    return { stream, push, release };
  }

  const withTimeout = <T>(p: Promise<T>) =>
    Promise.race([
      p,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timed out waiting for event')), 1000),
      ),
    ]);

  test.each([
    { name: 'CR CR', chunk: 'event: message_stop\rdata: {"type":"message_stop"}\r\r' },
    { name: 'CR LF then CR', chunk: 'event: message_stop\r\ndata: {"type":"message_stop"}\r\r' },
    { name: 'LF then CR CR', chunk: 'event: message_stop\ndata: {"type":"message_stop"}\r\r' },
  ])('$name', async ({ chunk }) => {
    const { stream } = openBody([chunk]);
    expect((await withTimeout(stream.next())).value).toEqual({
      event: 'message_stop',
      data: '{"type":"message_stop"}',
      raw: ['event: message_stop', 'data: {"type":"message_stop"}'],
    });
  });

  test('a CRLF split after the CR does not end an extra line', async () => {
    const { stream, push, release } = openBody(['data: 1\r']);
    push('\n\r\ndata: 2\r\n\r\n');
    expect((await withTimeout(stream.next())).value).toEqual({ event: null, data: '1', raw: ['data: 1'] });
    expect((await withTimeout(stream.next())).value).toEqual({ event: null, data: '2', raw: ['data: 2'] });
    release();
    expect((await stream.next()).done).toBe(true);
  });

  test('a CRLF split after the CR that ends the event does not dispatch it twice', async () => {
    const { stream, push, release } = openBody(['data: 1\r\n\r']);
    push('\ndata: 2\n\n');
    expect((await withTimeout(stream.next())).value).toEqual({ event: null, data: '1', raw: ['data: 1'] });
    expect((await withTimeout(stream.next())).value).toEqual({ event: null, data: '2', raw: ['data: 2'] });
    release();
    expect((await stream.next()).done).toBe(true);
  });
});

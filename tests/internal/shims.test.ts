import http from 'node:http';
import type { AddressInfo } from 'node:net';
import v8 from 'node:v8';
import vm from 'node:vm';
import Anthropic from '@anthropic-ai/sdk';
import type { APIPromise } from '@anthropic-ai/sdk/core/api-promise';
import { Stream } from '@anthropic-ai/sdk/core/streaming';
import { JSONLDecoder } from '@anthropic-ai/sdk/internal/decoders/jsonl';

type Item = { n: number };

type Streamed = AsyncIterable<Item> & { controller: AbortController };

// The server's end of a response: it sends item 0 right away, then stays open.
type Connection = { closed: boolean; send: () => void; ping: () => void };

type Options = { streamIdleTimeout?: number | null };

v8.setFlagsFromString('--expose-gc');
const gc: () => void = vm.runInNewContext('gc');

describe('dropped streams', { timeout: 60_000 }, () => {
  const rejections: unknown[] = [];
  const onRejection = (reason: unknown) => rejections.push(reason);
  let server: http.Server;
  let client: Anthropic;
  let lastConnection: Connection;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let n = 0;
      const connection: Connection = {
        closed: false,
        send: () => {
          const item = JSON.stringify({ n: n++ });
          res.write(req.url === '/jsonl' ? item + '\n' : 'event: unhandled\ndata: ' + item + '\n\n');
        },
        ping: () => void res.write(':\n\n'),
      };
      res.on('close', () => (connection.closed = true));
      lastConnection = connection;
      connection.send();
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    client = new Anthropic({
      baseURL: `http://localhost:${(server.address() as AddressInfo).port}`,
      apiKey: 'my-anthropic-api-key',
    });
    process.on('unhandledRejection', onRejection);
  });

  afterAll(() => {
    process.off('unhandledRejection', onRejection);
    server.closeAllConnections();
    server.close();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    expect(rejections.splice(0)).toEqual([]);
  });

  const requestStream = (from = client, options: Options = {}) =>
    from.get('/sse', { ...options, stream: true }) as APIPromise<Stream<Item>>;

  const requestJSONL = (from = client, options: Options = {}) =>
    from
      .get('/jsonl', { ...options, stream: true, __binaryResponse: true })
      ._thenUnwrap((_, props) =>
        JSONLDecoder.fromResponse<Item>(props.response, props.controller, props.streamIdleTimeout),
      );

  const text = (chunk: { value?: Uint8Array | undefined }) => new TextDecoder().decode(chunk.value);

  // Opens the stream itself so that no caller's frame can keep it alive.
  async function readOneThenDrop(open: () => PromiseLike<AsyncIterable<Item>>): Promise<void> {
    expect(await (await open())[Symbol.asyncIterator]().next()).toEqual({ done: false, value: { n: 0 } });
  }

  const expectClosedAfterGC = (connection: Connection) =>
    expect.poll(() => (gc(), connection.closed), { timeout: 20_000, interval: 10 }).toBe(true);

  // Once a stream that was dropped here is closed, whatever was dropped earlier has been collected too.
  async function collectGarbage(): Promise<void> {
    await readOneThenDrop(requestStream);
    await expectClosedAfterGC(lastConnection);
  }

  test('can be read where there is no FinalizationRegistry', async () => {
    // Made first: Node 20 loads its fetch at the first use, which needs the global.
    const { body } = new Response('body');
    vi.stubGlobal('FinalizationRegistry', undefined);
    vi.resetModules();
    const { ReadableStreamToAsyncIterable } = await import('@anthropic-ai/sdk/internal/shims');

    const chunks = ReadableStreamToAsyncIterable<Uint8Array>(body);
    expect(text(await chunks.next())).toBe('body');
    expect(await chunks.next()).toEqual({ done: true, value: undefined });
  });

  test('an error response is read to the end, and left alone once its error is dropped', async () => {
    let pulls = 0;
    let cancels = 0;
    const body = new ReadableStream({
      pull: (controller) =>
        pulls++ ? controller.close() : controller.enqueue(new TextEncoder().encode('{}')),
      cancel: () => void cancels++,
    });
    const failing = client.withOptions({
      fetch: async (url, init) =>
        String(url).includes('/error') ? new Response(body, { status: 400 }) : fetch(url, init),
    });
    await expect(failing.get('/error', { stream: true })).rejects.toThrow(Anthropic.BadRequestError);
    expect([pulls, cancels]).toEqual([2, 0]);

    await collectGarbage();
    expect([pulls, cancels]).toEqual([2, 0]);
  });

  describe.each<
    [
      string,
      (from?: Anthropic, options?: Options) => APIPromise<Streamed>,
      (body: ReadableStream) => Streamed,
      object,
    ]
  >([
    [
      'Stream',
      requestStream,
      (body) => Stream.fromReadableStream(body, new AbortController()),
      { done: true },
    ],
    [
      'JSONLDecoder',
      requestJSONL,
      (body) => JSONLDecoder.fromResponse({ body } as Response, new AbortController()),
      { name: 'AbortError' },
    ],
  ])('%s', (_, request, fromBody, abortedRead) => {
    test.each<[string, () => Promise<void>]>([
      ['before it is read', async () => void (await request())],
      ['as a raw response, before it is read', async () => void (await request().asResponse())],
      ['part-way', () => readOneThenDrop(request)],
      [
        'part-way, if its body is not async iterable',
        () =>
          readOneThenDrop(async () => {
            const { body } = await fetch(`${client.baseURL}/jsonl`);
            return fromBody(Object.assign(body!, { [Symbol.asyncIterator]: undefined }));
          }),
      ],
    ])('is closed once it is dropped %s', async (_, drop) => {
      await drop();
      await expectClosedAfterGC(lastConnection);
    });

    test('is closed once its iterator is dropped, and cannot be iterated again', async () => {
      const stream = await request();
      await readOneThenDrop(async () => stream);
      await expectClosedAfterGC(lastConnection);
      expect(stream.controller.signal.aborted).toBe(false);

      const again = stream[Symbol.asyncIterator]().next();
      await expect(again).rejects.toThrow(Anthropic.AnthropicError);
      await expect(again).rejects.toThrow('Cannot iterate over a consumed stream');
    });

    test('is closed by the next item if it is dropped while a read is pending', async () => {
      await (async () => {
        const iterator = (await request())[Symbol.asyncIterator]();
        await iterator.next();
        void iterator.next();
      })();
      const connection = lastConnection;
      await collectGarbage();

      connection.send();
      await expectClosedAfterGC(connection);
    });

    test('stays open while it is held, before it is read', async () => {
      const stream = await request();
      const connection = lastConnection;
      await collectGarbage();

      connection.send();
      const iterator = stream[Symbol.asyncIterator]();
      expect(await iterator.next()).toEqual({ done: false, value: { n: 0 } });
      expect(await iterator.next()).toEqual({ done: false, value: { n: 1 } });
    });

    test('stays open while its iterator is held', async () => {
      const iterator = (await request())[Symbol.asyncIterator]();
      const connection = lastConnection;
      await iterator.next();
      await collectGarbage();

      connection.send();
      expect(await iterator.next()).toEqual({ done: false, value: { n: 1 } });
    });

    test('stays open while a read is pending', async () => {
      const { read } = await (async () => {
        const iterator = (await request())[Symbol.asyncIterator]();
        await iterator.next();
        return { read: iterator.next() };
      })();
      const connection = lastConnection;
      await collectGarbage();

      connection.send();
      expect(await read).toEqual({ done: false, value: { n: 1 } });
    });

    test('leaves the body to a caller that kept only the response', async () => {
      const { response } = await request().withResponse();
      const connection = lastConnection;
      await collectGarbage();

      const reader = response.body!.getReader();
      expect(text(await reader.read())).toContain('{"n":0}');
      await collectGarbage();

      connection.send();
      expect(text(await reader.read())).toContain('{"n":1}');
    });

    test('is closed at once by an abort, and left alone once it is dropped', async () => {
      const stream = await request();
      await readOneThenDrop(async () => stream);
      stream.controller.abort();
      await expect.poll(() => lastConnection.closed, { timeout: 20_000 }).toBe(true);
      await collectGarbage();
    });

    test.each<[string, (iterator: AsyncIterator<Item>, controller: AbortController) => Promise<unknown>]>([
      ['before it is read', (iterator, controller) => (controller.abort(), iterator.next())],
      [
        'between reads',
        async (iterator, controller) => {
          await iterator.next();
          controller.abort();
          return iterator.next();
        },
      ],
      [
        'while a read is pending',
        async (iterator, controller) => {
          await iterator.next();
          const read = iterator.next();
          await new Promise(setImmediate);
          controller.abort();
          return read;
        },
      ],
      [
        'with a custom reason',
        async (iterator, controller) => {
          await iterator.next();
          controller.abort(new Error('custom'));
          return iterator.next();
        },
      ],
    ])('ends when it is aborted %s, even if fetch leaves its body open', async (_, abortAndRead) => {
      const stream = await request(
        client.withOptions({ fetch: (url, init) => fetch(url, { ...init, signal: null }) }),
      );

      const read = abortAndRead(stream[Symbol.asyncIterator](), stream.controller);
      expect(await read.catch((error) => error)).toMatchObject(abortedRead);
      await expect.poll(() => lastConnection.closed, { timeout: 20_000 }).toBe(true);
    });

    test('fails and is closed once no data has arrived for `streamIdleTimeout`', async () => {
      const stream = await request(client.withOptions({ streamIdleTimeout: 100 }));

      const read = (async () => {
        for await (const _ of stream);
      })();
      await expect(read).rejects.toBeInstanceOf(Anthropic.APIConnectionTimeoutError);
      await expect.poll(() => lastConnection.closed, { timeout: 20_000 }).toBe(true);
    });

    test('stays open when the caller takes longer than `streamIdleTimeout` between reads', async () => {
      const iterator = (await request(client, { streamIdleTimeout: 1000 }))[Symbol.asyncIterator]();
      await iterator.next();

      await new Promise((resolve) => setTimeout(resolve, 1500));
      lastConnection.send();
      expect(await iterator.next()).toEqual({ done: false, value: { n: 1 } });
    });

    test('stays open while a read is pending if the request sets `streamIdleTimeout` to null', async () => {
      const limited = client.withOptions({ streamIdleTimeout: 100 });
      const iterator = (await request(limited, { streamIdleTimeout: null }))[Symbol.asyncIterator]();
      await iterator.next();

      const read = iterator.next();
      await new Promise((resolve) => setTimeout(resolve, 300));
      lastConnection.send();
      expect(await read).toEqual({ done: false, value: { n: 1 } });
    });

    test.each([
      ['it is read to the end', 0, '{"n":0}\n', false],
      ['the loop is left', 1, '{"n":0}\n', true],
      ['an item is malformed', 1, '{\n', false],
    ])(
      'when %s, its body has been cancelled %i times, and is not cancelled again',
      async (_, expected, chunk, leave) => {
        let cancels = 0;
        const chunks = [chunk].values();
        const body: AsyncIterable<string> = {
          [Symbol.asyncIterator]: () => ({
            next: async () => chunks.next(),
            return: async () => {
              cancels++;
              return { done: true, value: undefined };
            },
          }),
        };
        try {
          for await (const _ of fromBody(body as ReadableStream)) if (leave) break;
        } catch {}
        expect(cancels).toBe(expected);

        await collectGarbage();
        expect(cancels).toBe(expected);
      },
    );
  });

  test('a JSONLDecoder ends without an error when it is aborted after its whole body was read', async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue('{"n":0}\n{"n":1}\n');
        controller.close();
      },
    });
    const stream = JSONLDecoder.fromResponse<Item>({ body } as Response, new AbortController());
    const items: Item[] = [];
    for await (const item of stream) {
      items.push(item);
      stream.controller.abort();
    }
    expect(items).toEqual([{ n: 0 }, { n: 1 }]);
  });

  test('a Stream stays open while bytes arrive, even if they hold no event', async () => {
    const iterator = (await requestStream(client, { streamIdleTimeout: 1000 }))[Symbol.asyncIterator]();
    await iterator.next();

    const read = iterator.next();
    for (let i = 0; i < 15; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      lastConnection.ping();
    }
    lastConnection.send();
    expect(await read).toEqual({ done: false, value: { n: 1 } });
  });

  describe('Stream methods', () => {
    test('replays buffered items in order when only the tee() iterators are held', async () => {
      const [left, right] = (await requestStream()).tee().map((half) => half[Symbol.asyncIterator]());
      const connection = lastConnection;
      const first = await left!.next();
      connection.send();
      const second = await left!.next();
      await collectGarbage();

      expect(first).toEqual({ done: false, value: { n: 0 } });
      expect(second).toEqual({ done: false, value: { n: 1 } });
      expect((await right!.next()).value).toBe(first.value);
      expect((await right!.next()).value).toBe(second.value);

      connection.send();
      const [a, b] = await Promise.all([left!.next(), right!.next()]);
      expect(a).toEqual({ done: false, value: { n: 2 } });
      expect(b.value).toBe(a.value);
    });

    test('stays open while one half of tee() is held', async () => {
      const right = await (async () => {
        const [left, right] = (await requestStream()).tee();
        await readOneThenDrop(async () => left);
        return right;
      })();
      const connection = lastConnection;
      await collectGarbage();

      connection.send();
      const iterator = right[Symbol.asyncIterator]();
      expect(await iterator.next()).toEqual({ done: false, value: { n: 0 } });
      expect(await iterator.next()).toEqual({ done: false, value: { n: 1 } });
    });

    test('releases buffered items when one half of tee() is dropped', async () => {
      const iterator = (await requestStream()).tee()[0][Symbol.asyncIterator]();
      const connection = lastConnection;
      const first = new WeakRef<Item>((await iterator.next()).value);
      connection.send();
      expect(await iterator.next()).toEqual({ done: false, value: { n: 1 } });

      await expect
        .poll(() => (gc(), first.deref() === undefined), { timeout: 20_000, interval: 10 })
        .toBe(true);
      connection.send();
      expect(await iterator.next()).toEqual({ done: false, value: { n: 2 } });
    });

    test('keeps both halves of tee() readable without WeakRef', async () => {
      const stream = await requestStream();
      vi.stubGlobal('WeakRef', undefined);
      const [left, right] = stream.tee();
      expect(await left[Symbol.asyncIterator]().next()).toEqual({ done: false, value: { n: 0 } });
      expect(await right[Symbol.asyncIterator]().next()).toEqual({ done: false, value: { n: 0 } });
    });

    test('is closed once both halves of tee() are dropped', async () => {
      await readOneThenDrop(async () => (await requestStream()).tee()[0]);
      await expectClosedAfterGC(lastConnection);
    });

    test('stays open while its toReadableStream() is held', async () => {
      const reader = (await requestStream()).toReadableStream().getReader();
      const connection = lastConnection;
      expect(text(await reader.read())).toBe('{"n":0}\n');
      await collectGarbage();

      connection.send();
      expect(text(await reader.read())).toBe('{"n":1}\n');
    });

    test('is closed by the next item once its toReadableStream() is dropped, as that reads ahead', async () => {
      await (async () => {
        const reader = (await requestStream()).toReadableStream().getReader();
        expect(text(await reader.read())).toBe('{"n":0}\n');
      })();
      const connection = lastConnection;
      await collectGarbage();

      connection.send();
      await expectClosedAfterGC(connection);
    });
  });
});

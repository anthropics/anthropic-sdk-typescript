import { APIPromise } from '@anthropic-ai/sdk/core/api-promise';
import { APIError } from '@anthropic-ai/sdk/core/error';

import util from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import {
  APIConnectionError,
  APIUserAbortError,
  InternalServerError,
  RetryableError,
} from '@anthropic-ai/sdk';
import type { Middleware } from '@anthropic-ai/sdk';
import { buildHeaders } from '@anthropic-ai/sdk/internal/headers';
import { continuedCalls } from '@anthropic-ai/sdk/internal/request-state';
import { AsyncLocalStorage } from 'node:async_hooks';
import { getEventListeners } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import vm from 'node:vm';
const defaultFetch = fetch;

// For tests of whether a request is retried, not of how long the client waits before it is.
const skipBackoff = () => {
  const prototype = Anthropic.prototype as any;
  vi.spyOn(prototype, 'calculateDefaultRetryTimeoutMillis').mockReturnValue(0);
};

describe('instantiate client', () => {
  const env = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  describe('defaultHeaders', () => {
    const client = new Anthropic({
      baseURL: 'http://localhost:5000/',
      defaultHeaders: { 'X-My-Default-Header': '2' },
      apiKey: 'my-anthropic-api-key',
    });

    test('they are used in the request', async () => {
      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.get('x-my-default-header')).toEqual('2');
    });

    test('can ignore `undefined` and leave the default', async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        headers: { 'X-My-Default-Header': undefined },
      });
      expect(req.headers.get('x-my-default-header')).toEqual('2');
    });

    test('can be removed with `null`', async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        headers: { 'X-My-Default-Header': null },
      });
      expect(req.headers.has('x-my-default-header')).toBe(false);
    });
  });

  describe('ANTHROPIC_CUSTOM_HEADERS', () => {
    test.each([
      ['a plain object', () => ({ 'X-My-Default-Header': '2' })],
      ['a Headers object', () => new Headers({ 'X-My-Default-Header': '2' })],
      ['an array of pairs', () => [['X-My-Default-Header', '2']]],
    ])('is merged with defaultHeaders given as %s, and defaultHeaders win', async (_, makeDefaultHeaders) => {
      process.env['ANTHROPIC_CUSTOM_HEADERS'] = 'X-My-Env-Header: 1\nX-My-Default-Header: env';
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        defaultHeaders: makeDefaultHeaders(),
        apiKey: 'my-anthropic-api-key',
      });

      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.get('x-my-env-header')).toEqual('1');
      expect(req.headers.get('x-my-default-header')).toEqual('2');
    });

    test('can have a header removed by a `null` in defaultHeaders', async () => {
      process.env['ANTHROPIC_CUSTOM_HEADERS'] = 'X-My-Env-Header: 1';
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        defaultHeaders: [['X-My-Env-Header', null]],
        apiKey: 'my-anthropic-api-key',
      });

      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.has('x-my-env-header')).toBe(false);
    });

    test('is not added to a buildHeaders() result', async () => {
      process.env['ANTHROPIC_CUSTOM_HEADERS'] = 'X-My-Env-Header: 1';
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        defaultHeaders: buildHeaders([{ 'X-My-Default-Header': '2' }]),
        apiKey: 'my-anthropic-api-key',
      });

      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.has('x-my-env-header')).toBe(false);
      expect(req.headers.get('x-my-default-header')).toEqual('2');
    });
  });
  describe('logging', () => {
    const env = process.env;

    beforeEach(() => {
      process.env = { ...env };
      process.env['ANTHROPIC_LOG'] = undefined;
    });

    afterEach(() => {
      process.env = env;
    });

    const forceAPIResponseForClient = async (client: Anthropic) => {
      await new APIPromise(
        client,
        Promise.resolve({
          response: new Response(),
          controller: new AbortController(),
          requestLogID: 'log_000000',
          retryOfRequestLogID: undefined,
          startTime: Date.now(),
          options: {
            method: 'get',
            path: '/',
          },
        }),
      );
    };

    test('debug logs when log level is debug', async () => {
      const debugMock = vi.fn();
      const logger = {
        debug: debugMock,
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };

      const client = new Anthropic({
        logger: logger,
        logLevel: 'debug',
        apiKey: 'my-anthropic-api-key',
      });

      await forceAPIResponseForClient(client);
      expect(debugMock).toHaveBeenCalled();
    });

    test('debug logs include redacted request and response details', async () => {
      const debugMock = vi.fn();
      const client = new Anthropic({
        logger: { debug: debugMock, info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        logLevel: 'debug',
        apiKey: 'my-anthropic-api-key',
        fetch: async () =>
          new Response('{}', {
            headers: { 'content-type': 'application/json', 'set-cookie': 'session=1' },
          }),
      });

      await client.get('/foo');

      const sending = debugMock.mock.calls.find(([message]) => message.endsWith('sending request'));
      expect(sending?.[1]).toMatchObject({
        url: new URL('https://api.anthropic.com/foo').toString(),
        options: { method: 'get', path: '/foo' },
        headers: expect.objectContaining({ authorization: '***' }),
      });
      expect(sending?.[1].options).not.toHaveProperty('headers');
      expect(sending?.[1]).not.toHaveProperty('retryOfRequestLogID');

      const started = debugMock.mock.calls.find(([message]) => message.endsWith('response start'));
      expect(started?.[1]).toMatchObject({
        status: 200,
        headers: expect.objectContaining({ 'set-cookie': '***' }),
      });
    });

    test.each([
      ['JSON', '{"error":{"message":"bad"}}', { error: { message: 'bad' } }],
      ['not JSON', 'bad gateway', 'bad gateway'],
    ])('debug logs include the body of a failed response that is %s', async (_, responseBody, loggedBody) => {
      const debugMock = vi.fn();
      const client = new Anthropic({
        logger: { debug: debugMock, info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        logLevel: 'debug',
        apiKey: 'my-anthropic-api-key',
        fetch: async () => new Response(responseBody, { status: 400 }),
      });

      await expect(client.get('/foo')).rejects.toThrow();

      const failed = debugMock.mock.calls.find(([message]) => message.includes('response error'));
      expect(failed?.[1]).toMatchObject({ body: loggedBody });
    });

    test('default logLevel is warn', async () => {
      const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
      expect(client.logLevel).toBe('warn');
    });

    test('debug logs are skipped when log level is info', async () => {
      const debugMock = vi.fn();
      const logger = {
        debug: debugMock,
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };

      const client = new Anthropic({
        logger: logger,
        logLevel: 'info',
        apiKey: 'my-anthropic-api-key',
      });

      await forceAPIResponseForClient(client);
      expect(debugMock).not.toHaveBeenCalled();
    });

    test('debug logs happen with debug env var', async () => {
      const debugMock = vi.fn();
      const logger = {
        debug: debugMock,
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };

      process.env['ANTHROPIC_LOG'] = 'debug';
      const client = new Anthropic({ logger: logger, apiKey: 'my-anthropic-api-key' });
      expect(client.logLevel).toBe('debug');

      await forceAPIResponseForClient(client);
      expect(debugMock).toHaveBeenCalled();
    });

    test('warn when env var level is invalid', async () => {
      const warnMock = vi.fn();
      const logger = {
        debug: vi.fn(),
        info: vi.fn(),
        warn: warnMock,
        error: vi.fn(),
      };

      process.env['ANTHROPIC_LOG'] = 'not a log level';
      const client = new Anthropic({ logger: logger, apiKey: 'my-anthropic-api-key' });
      expect(client.logLevel).toBe('warn');
      expect(warnMock).toHaveBeenCalledWith(
        'process.env[\'ANTHROPIC_LOG\'] was set to "not a log level", expected one of ["off","error","warn","info","debug"]',
      );
    });

    test('client log level overrides env var', async () => {
      const debugMock = vi.fn();
      const logger = {
        debug: debugMock,
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };

      process.env['ANTHROPIC_LOG'] = 'debug';
      const client = new Anthropic({
        logger: logger,
        logLevel: 'off',
        apiKey: 'my-anthropic-api-key',
      });

      await forceAPIResponseForClient(client);
      expect(debugMock).not.toHaveBeenCalled();
    });

    test('no warning logged for invalid env var level + valid client level', async () => {
      const warnMock = vi.fn();
      const logger = {
        debug: vi.fn(),
        info: vi.fn(),
        warn: warnMock,
        error: vi.fn(),
      };

      process.env['ANTHROPIC_LOG'] = 'not a log level';
      const client = new Anthropic({
        logger: logger,
        logLevel: 'debug',
        apiKey: 'my-anthropic-api-key',
      });
      expect(client.logLevel).toBe('debug');
      expect(warnMock).not.toHaveBeenCalled();
    });

    test('stream parse errors are logged through the custom logger', async () => {
      const errorMock = vi.fn();
      const client = new Anthropic({
        logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: errorMock },
        apiKey: 'my-anthropic-api-key',
        fetch: async () =>
          new Response('event: message_start\ndata: {malformed\n\n', {
            headers: { 'Content-Type': 'text/event-stream' },
          }),
      });

      const stream = await client.messages.create({
        model: 'claude-opus-4-8',
        max_tokens: 1024,
        messages: [{ role: 'user', content: 'hi' }],
        stream: true,
      });
      await expect(
        (async () => {
          for await (const _event of stream) {
          }
        })(),
      ).rejects.toThrow();
      expect(errorMock).toHaveBeenCalledWith('Could not parse message into JSON:', '{malformed');
    });
  });

  describe('defaultQuery', () => {
    test('with null query params given', () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        defaultQuery: { apiVersion: 'foo' },
        apiKey: 'my-anthropic-api-key',
      });
      expect(client.buildURL('/foo', null)).toEqual('http://localhost:5000/foo?apiVersion=foo');
    });

    test('multiple default query params', () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        defaultQuery: { apiVersion: 'foo', hello: 'world' },
        apiKey: 'my-anthropic-api-key',
      });
      expect(client.buildURL('/foo', null)).toEqual('http://localhost:5000/foo?apiVersion=foo&hello=world');
    });

    test('overriding with `undefined`', () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        defaultQuery: { hello: 'world' },
        apiKey: 'my-anthropic-api-key',
      });
      expect(client.buildURL('/foo', { hello: undefined })).toEqual('http://localhost:5000/foo');
    });
  });

  test('custom fetch', async () => {
    const client = new Anthropic({
      baseURL: 'http://localhost:5000/',
      apiKey: 'my-anthropic-api-key',
      fetch: (url) => {
        return Promise.resolve(
          new Response(JSON.stringify({ url, custom: true }), {
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      },
    });

    const response = await client.get('/foo');
    expect(response).toEqual({ url: 'http://localhost:5000/foo', custom: true });
  });

  test('explicit global fetch', async () => {
    // make sure the global fetch type is assignable to our Fetch type
    const client = new Anthropic({
      baseURL: 'http://localhost:5000/',
      apiKey: 'my-anthropic-api-key',
      fetch: defaultFetch,
    });
  });

  test('custom signal', async () => {
    const client = new Anthropic({
      baseURL: process.env['TEST_API_BASE_URL'] ?? 'http://127.0.0.1:4010',
      apiKey: 'my-anthropic-api-key',
      fetch: (...args) => {
        return new Promise((resolve, reject) =>
          setTimeout(
            () =>
              defaultFetch(...args)
                .then(resolve)
                .catch(reject),
            300,
          ),
        );
      },
    });

    const controller = new AbortController();
    setTimeout(() => controller.abort(), 200);

    const spy = vi.spyOn(client, 'request');

    await expect(client.get('/foo', { signal: controller.signal })).rejects.toThrowError(APIUserAbortError);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test('normalized method', async () => {
    let capturedRequest: RequestInit | undefined;
    const testFetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
      capturedRequest = init;
      return new Response(JSON.stringify({}), { headers: { 'Content-Type': 'application/json' } });
    };

    const client = new Anthropic({
      baseURL: 'http://localhost:5000/',
      apiKey: 'my-anthropic-api-key',
      fetch: testFetch,
    });

    await client.patch('/foo');
    expect(capturedRequest?.method).toEqual('PATCH');
  });

  describe('baseUrl', () => {
    test('trailing slash', () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/custom/path/',
        apiKey: 'my-anthropic-api-key',
      });
      expect(client.buildURL('/foo', null)).toEqual('http://localhost:5000/custom/path/foo');
    });

    test('no trailing slash', () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/custom/path',
        apiKey: 'my-anthropic-api-key',
      });
      expect(client.buildURL('/foo', null)).toEqual('http://localhost:5000/custom/path/foo');
    });

    afterEach(() => {
      process.env['ANTHROPIC_BASE_URL'] = undefined;
    });

    test('explicit option', () => {
      const client = new Anthropic({ baseURL: 'https://example.com', apiKey: 'my-anthropic-api-key' });
      expect(client.baseURL).toEqual('https://example.com');
    });

    test('env variable', () => {
      process.env['ANTHROPIC_BASE_URL'] = 'https://example.com/from_env';
      const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
      expect(client.baseURL).toEqual('https://example.com/from_env');
    });

    test('empty env variable', () => {
      process.env['ANTHROPIC_BASE_URL'] = '';
      const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
      expect(client.baseURL).toEqual('https://api.anthropic.com');
    });

    test('blank env variable', () => {
      process.env['ANTHROPIC_BASE_URL'] = '  ';
      const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
      expect(client.baseURL).toEqual('https://api.anthropic.com');
    });

    test('in request options', () => {
      const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
      expect(client.buildURL('/foo', null, 'http://localhost:5000/option')).toEqual(
        'http://localhost:5000/option/foo',
      );
    });

    test('in request options overridden by client options', () => {
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: 'http://localhost:5000/client',
      });
      expect(client.buildURL('/foo', null, 'http://localhost:5000/option')).toEqual(
        'http://localhost:5000/client/foo',
      );
    });

    test('in request options overridden by env variable', () => {
      process.env['ANTHROPIC_BASE_URL'] = 'http://localhost:5000/env';
      const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
      expect(client.buildURL('/foo', null, 'http://localhost:5000/option')).toEqual(
        'http://localhost:5000/env/foo',
      );
    });
  });

  test('maxRetries option is correctly set', () => {
    const client = new Anthropic({ maxRetries: 4, apiKey: 'my-anthropic-api-key' });
    expect(client.maxRetries).toEqual(4);

    // default
    const client2 = new Anthropic({ apiKey: 'my-anthropic-api-key' });
    expect(client2.maxRetries).toEqual(2);
  });

  describe('withOptions', () => {
    test('creates a new client with overridden options', async () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        maxRetries: 3,
        apiKey: 'my-anthropic-api-key',
      });

      const newClient = client.withOptions({
        maxRetries: 5,
        baseURL: 'http://localhost:5001/',
      });

      // Verify the new client has updated options
      expect(newClient.maxRetries).toEqual(5);
      expect(newClient.baseURL).toEqual('http://localhost:5001/');

      // Verify the original client is unchanged
      expect(client.maxRetries).toEqual(3);
      expect(client.baseURL).toEqual('http://localhost:5000/');

      // Verify it's a different instance
      expect(newClient).not.toBe(client);
      expect(newClient.constructor).toBe(client.constructor);
    });

    test('inherits options from the parent client', async () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        defaultHeaders: { 'X-Test-Header': 'test-value' },
        defaultQuery: { 'test-param': 'test-value' },
        apiKey: 'my-anthropic-api-key',
      });

      const newClient = client.withOptions({
        baseURL: 'http://localhost:5001/',
      });

      // Test inherited options remain the same
      expect(newClient.buildURL('/foo', null)).toEqual('http://localhost:5001/foo?test-param=test-value');

      const { req } = await newClient.buildRequest({ path: '/foo', method: 'get' });
      expect(req.headers.get('x-test-header')).toEqual('test-value');
    });

    test('respects runtime property changes when creating new client', () => {
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        timeout: 1000,
        apiKey: 'my-anthropic-api-key',
      });

      // Modify the client properties directly after creation
      client.baseURL = 'http://localhost:6000/';
      client.timeout = 2000;

      // Create a new client with withOptions
      const newClient = client.withOptions({
        maxRetries: 10,
      });

      // Verify the new client uses the updated properties, not the original ones
      expect(newClient.baseURL).toEqual('http://localhost:6000/');
      expect(newClient.timeout).toEqual(2000);
      expect(newClient.maxRetries).toEqual(10);

      // Original client should still have its modified properties
      expect(client.baseURL).toEqual('http://localhost:6000/');
      expect(client.timeout).toEqual(2000);
      expect(client.maxRetries).not.toEqual(10);

      // Verify URL building uses the updated baseURL
      expect(newClient.buildURL('/bar', null)).toEqual('http://localhost:6000/bar');
    });
  });

  test('with environment variable arguments', () => {
    // set options via env var
    process.env['ANTHROPIC_API_KEY'] = 'my-anthropic-api-key';
    const client = new Anthropic();
    expect(client.apiKey).toBe('my-anthropic-api-key');
  });

  test('with overridden environment variable arguments', () => {
    // set options via env var
    process.env['ANTHROPIC_API_KEY'] = 'another my-anthropic-api-key';
    const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
    expect(client.apiKey).toBe('my-anthropic-api-key');
  });

  test('ignoreEnvironment disables all ANTHROPIC_* env vars and calls apiKey function per attempt', async () => {
    const prevEnv = { ...process.env };
    try {
      process.env['ANTHROPIC_API_KEY'] = 'env-api-key';
      process.env['ANTHROPIC_AUTH_TOKEN'] = 'env-auth-token';
      process.env['ANTHROPIC_BASE_URL'] = 'https://env.example.com';
      process.env['ANTHROPIC_WEBHOOK_SIGNING_KEY'] = 'env-webhook-key';
      process.env['ANTHROPIC_LOG'] = 'debug';
      process.env['ANTHROPIC_CUSTOM_HEADERS'] = 'X-From-Env: bad';
      process.env['ANTHROPIC_OPEN_TELEMETRY'] = 'false';
      process.env['ANTHROPIC_PROFILE'] = 'nonexistent-profile';

      let calls = 0;
      const seenHeaders: Headers[] = [];
      const seenUrls: string[] = [];
      const mockFetch: typeof fetch = async (url, init) => {
        seenUrls.push(String(url));
        seenHeaders.push(new Headers(init?.headers));
        if (seenUrls.length === 1) {
          return new Response(JSON.stringify({ error: { message: 'retry' } }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      };

      const client = new Anthropic({
        apiKey: async () => `dynamic-token-${++calls}`,
        baseURL: 'https://explicit.example.com',
        ignoreEnvironment: true,
        maxRetries: 1,
        fetch: mockFetch,
      });

      expect(client.baseURL).toBe('https://explicit.example.com');
      expect(client.webhookKey).toBeNull();
      expect(client.logLevel).toBe('warn');

      await client.post('/v1/messages', { body: {} });
      expect(calls).toBe(2);
      expect(seenUrls).toEqual([
        'https://explicit.example.com/v1/messages',
        'https://explicit.example.com/v1/messages',
      ]);
      expect(seenHeaders[0]?.get('authorization')).toBe('Bearer dynamic-token-1');
      expect(seenHeaders[1]?.get('authorization')).toBe('Bearer dynamic-token-2');
      expect(seenHeaders[0]?.get('x-from-env')).toBeNull();
      expect(seenHeaders[0]?.get('x-api-key')).toBeNull();
    } finally {
      for (const key of Object.keys(process.env)) {
        if (!(key in prevEnv)) delete process.env[key];
      }
      Object.assign(process.env, prevEnv);
    }
  });

  test('sending a key in a different header with apiKey: null and defaultHeaders', async () => {
    const client = new Anthropic({
      apiKey: null,
      ignoreEnvironment: true,
      defaultHeaders: { 'X-Custom-Api-Key': 'custom-secret', Authorization: null },
    });
    const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
    expect(req.headers.get('x-custom-api-key')).toBe('custom-secret');
    expect(req.headers.get('x-api-key')).toBeNull();
    expect(req.headers.get('authorization')).toBeNull();
  });
});

describe('request building', () => {
  const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });

  describe('custom headers', () => {
    test('handles undefined', async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        body: { value: 'hello' },
        headers: { 'X-Foo': 'baz', 'x-foo': 'bar', 'x-Foo': undefined, 'x-baz': 'bam', 'X-Baz': null },
      });
      expect(req.headers.get('x-foo')).toEqual('bar');
      expect(req.headers.get('x-Foo')).toEqual('bar');
      expect(req.headers.get('X-Foo')).toEqual('bar');
      expect(req.headers.get('x-baz')).toEqual(null);
    });
  });

  test('a request with no credentials throws CredentialsError', async () => {
    const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });
    client.apiKey = null;
    client.authToken = null;

    await expect(client.buildRequest({ path: '/foo', method: 'post' })).rejects.toThrow(
      Anthropic.CredentialsError,
    );
  });
});

describe('default encoder', () => {
  const client = new Anthropic({ apiKey: 'my-anthropic-api-key' });

  class Serializable {
    toJSON() {
      return { $type: 'Serializable' };
    }
  }
  class Collection<T> {
    #things: T[];
    constructor(things: T[]) {
      this.#things = Array.from(things);
    }
    toJSON() {
      return Array.from(this.#things);
    }
    [Symbol.iterator]() {
      return this.#things[Symbol.iterator];
    }
  }
  for (const jsonValue of [{}, [], { __proto__: null }, new Serializable(), new Collection(['item'])]) {
    test(`serializes ${util.inspect(jsonValue)} as json`, async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        body: jsonValue,
      });
      expect(req.headers).toBeInstanceOf(Headers);
      expect(req.headers.get('content-type')).toEqual('application/json');
      expect(req.body).toBe(JSON.stringify(jsonValue));
    });
  }

  const encoder = new TextEncoder();
  const asyncIterable = (async function* () {
    yield encoder.encode('a\n');
    yield encoder.encode('b\n');
    yield encoder.encode('c\n');
  })();
  for (const streamValue of [
    [encoder.encode('a\nb\nc\n')][Symbol.iterator](),
    new Response('a\nb\nc\n').body,
    asyncIterable,
  ]) {
    test(`converts ${util.inspect(streamValue)} to ReadableStream`, async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        body: streamValue,
      });
      expect(req.headers).toBeInstanceOf(Headers);
      expect(req.headers.get('content-type')).toEqual(null);
      expect(req.body).toBeInstanceOf(ReadableStream);
      expect(await new Response(req.body).text()).toBe('a\nb\nc\n');
    });
  }

  test(`can set content-type for ReadableStream`, async () => {
    const { req } = await client.buildRequest({
      path: '/foo',
      method: 'post',
      body: new Response('a\nb\nc\n').body,
      headers: { 'Content-Type': 'text/plain' },
    });
    expect(req.headers).toBeInstanceOf(Headers);
    expect(req.headers.get('content-type')).toEqual('text/plain');
    expect(req.body).toBeInstanceOf(ReadableStream);
    expect(await new Response(req.body).text()).toBe('a\nb\nc\n');
  });
});

describe('middleware', () => {
  let requests: { url: string; headers: Headers }[];
  const testFetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    requests.push({ url: String(url), headers: new Headers(init.headers) });
    return Response.json({ a: 1 });
  };

  beforeEach(() => {
    requests = [];
    skipBackoff();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('runs from the client to the request to the backend', async () => {
    const order: string[] = [];
    const record =
      (name: string): Middleware =>
      async (request, next) => {
        order.push(name);
        const response = await next(request);
        order.push(name);
        return response;
      };
    class BackendClient extends Anthropic {
      protected override backendMiddleware() {
        return [record('backend')];
      }
    }
    const client = new BackendClient({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      fetch: testFetch,
      middleware: [record('client 1'), record('client 2')],
    });

    await client.get('/foo', { middleware: [record('request')] });

    const names = ['client 1', 'client 2', 'request', 'backend'];
    expect(order).toEqual([...names, ...names.reverse()]);
  });

  test('can change the request and replace the response', async () => {
    const middleware: Middleware = async (request, next) => {
      request.headers.set('x-my-header', '1');
      const response = await next({ ...request, url: request.url.replace('/foo', '/bar') });
      return Response.json({ replaced: await response.json() });
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      fetch: testFetch,
      middleware: [middleware],
    });

    expect(await client.get('/foo')).toEqual({ replaced: { a: 1 } });
    expect(requests.map(({ url, headers }) => [url, headers.get('x-my-header')])).toEqual([
      ['http://localhost:5000/bar', '1'],
    ]);
  });

  const retryable = new RetryableError('try again');

  test.each([
    ['an error is not retried', new Error('failed'), 1],
    ['an error that mentions a timeout is not retried', new Error('timed out'), 1],
    ['a RetryableError is retried', retryable, 2],
    ['an error caused by a RetryableError is retried', new Error('failed', { cause: retryable }), 2],
  ])('%s, and reaches the caller as it is', async (_, thrown, expected) => {
    let attempts = 0;
    const middleware: Middleware = async () => {
      attempts++;
      throw thrown;
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 1,
      middleware: [middleware],
    });

    expect(await client.get('/foo').catch((err) => err)).toBe(thrown);
    expect(attempts).toBe(expected);
  });

  test('an error of fetch is still retried as a connection error', async () => {
    const failingFetch = vi.fn(() => Promise.reject(new TypeError('fetch failed')));
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 1,
      fetch: failingFetch,
      middleware: [(request, next) => next(request)],
    });

    await expect(client.get('/foo')).rejects.toBeInstanceOf(APIConnectionError);
    expect(failingFetch).toHaveBeenCalledTimes(2);
  });

  test('the timeout covers fetch alone', async () => {
    const middleware: Middleware = async (request, next) => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return next(request);
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      timeout: 100,
      maxRetries: 0,
      fetch: testFetch,
      middleware: [middleware],
    });

    expect(await client.get('/foo')).toEqual({ a: 1 });
  });

  test('can call next() again after a timeout', async () => {
    const hangsOnce = (url: string | URL | Request, init?: RequestInit) =>
      requests.length ?
        testFetch(url, init)
      : new Promise<Response>((_resolve, reject) => {
          requests.push({ url: String(url), headers: new Headers() });
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        });
    const aborted: (boolean | undefined)[] = [];
    const middleware: Middleware = (request, next) =>
      next(request).catch(() => {
        aborted.push(request.signal?.aborted);
        return next(request);
      });
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      timeout: 100,
      maxRetries: 0,
      fetch: hangsOnce,
      middleware: [middleware],
    });

    expect(await client.get('/foo')).toEqual({ a: 1 });
    expect(aborted).toEqual([false]);
  });

  test('can send another request through next(), which has a timeout and retries of its own', async () => {
    const hangsOnSecond = (url: string | URL | Request, init?: RequestInit) =>
      requests.length !== 1 ?
        testFetch(url, init)
      : new Promise<Response>((_resolve, reject) => {
          requests.push({ url: String(url), headers: new Headers() });
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        });
    let calls = 0;
    const middleware: Middleware = async (request, next, ctx) => {
      calls++;
      await next(request);
      return ctx._request!(request, next).asResponse();
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      timeout: 100,
      maxRetries: 1,
      fetch: hangsOnSecond,
      middleware: [middleware],
    });

    expect(await client.get('/foo')).toEqual({ a: 1 });
    expect(requests).toHaveLength(3);
    expect(calls).toBe(1);
  });

  test.each([
    ['an error', () => Promise.reject(new RetryableError('failed'))],
    ['an error response', async () => new Response('failed', { status: 503 })],
  ])('a call that it continues is not started over after %s', async (_, fail) => {
    let attempts = 0;
    const middleware: Middleware = async (_request, _next, ctx) => {
      attempts++;
      continuedCalls.add(ctx.options!);
      return fail();
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 1,
      middleware: [middleware],
    });

    await expect(client.get('/foo')).rejects.toThrow('failed');
    expect(attempts).toBe(1);
  });

  test('a later call with the same options as one that it continued is still retried', async () => {
    let attempts = 0;
    const middleware: Middleware = async (request, next, ctx) => {
      attempts++;
      if (attempts === 1) continuedCalls.add(ctx.options!);
      if (attempts === 2) throw retryable;
      return next(request);
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 1,
      fetch: testFetch,
      middleware: [middleware],
    });
    const options = { path: '/foo', method: 'get' } as const;

    await client.request(options);

    expect(await client.request(options)).toEqual({ a: 1 });
    expect(attempts).toBe(3);
  });

  test('a call that it continues is not started over after another call with the same options', async () => {
    const backup = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 0,
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });
    let attempts = 0;
    const middleware: Middleware = async (_request, _next, ctx) => {
      attempts++;
      continuedCalls.add(ctx.options!);
      return backup.request(ctx.options!).asResponse();
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 1,
      middleware: [middleware],
    });

    await expect(client.get('/foo')).rejects.toBeInstanceOf(APIConnectionError);
    expect(attempts).toBe(1);
  });

  test('can give next() a signal of its own, with a reason', async () => {
    const reason = new Error('too slow');
    const errors: unknown[] = [];
    const middleware: Middleware = (request, next) =>
      next({ ...request, signal: AbortSignal.abort(reason) }).catch((err) => {
        errors.push(err);
        throw err;
      });
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 0,
      fetch: (_url, init) => Promise.reject(init!.signal!.reason),
      middleware: [middleware],
    });

    await expect(client.get('/foo')).rejects.toBeInstanceOf(APIConnectionError);
    expect(errors).toEqual([reason]);
  });

  test('can give every next() the same signal, which keeps no listeners', async () => {
    const { signal } = new AbortController();
    let attempts = 0;
    const failsEveryOther = (url: string | URL | Request, init?: RequestInit) =>
      ++attempts % 2 ? Promise.reject(new TypeError('fetch failed')) : testFetch(url, init);
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      maxRetries: 1,
      fetch: failsEveryOther,
      middleware: [(request, next) => next({ ...request, signal })],
    });

    for (let i = 0; i < 3; i++) await client.get('/foo');

    expect(attempts).toBe(6);
    expect(getEventListeners(signal, 'abort')).toEqual([]);
  });

  test('a response whose body it read is an error', async () => {
    const middleware: Middleware = async (request, next) => {
      const response = await next(request);
      await response.text();
      return response;
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      fetch: testFetch,
      middleware: [middleware],
    });

    await expect(client.get('/foo')).rejects.toBeInstanceOf(Anthropic.AnthropicError);
    expect(requests).toHaveLength(1);
  });

  test('withOptions() keeps it unless it is given another', async () => {
    const tag =
      (value: string): Middleware =>
      (request, next) => {
        request.headers.append('x-tag', value);
        return next(request);
      };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      fetch: testFetch,
      middleware: [tag('parent')],
    });

    await client.withOptions({ maxRetries: 0 }).get('/foo');
    await client.withOptions({ middleware: [tag('copy')] }).get('/foo');
    await client.withOptions({ middleware: [] }).get('/foo');

    expect(requests.map(({ headers }) => headers.get('x-tag'))).toEqual(['parent', 'copy', null]);
  });

  test('prepareRequest() runs for each next(), on the request that is sent', async () => {
    const prepared: string[] = [];
    class SigningClient extends Anthropic {
      protected override async prepareRequest(
        _request: RequestInit,
        { url }: { url: string },
      ): Promise<void> {
        prepared.push(url);
      }
    }
    const middleware: Middleware = async (request, next) => {
      await next(request);
      return next({ ...request, url: request.url.replace('/foo', '/bar') });
    };
    const client = new SigningClient({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      fetch: testFetch,
      middleware: [middleware],
    });

    await client.get('/foo');

    expect(prepared).toEqual(['http://localhost:5000/foo', 'http://localhost:5000/bar']);
    expect(requests.map(({ url }) => url)).toEqual(prepared);
  });

  test.each([
    ['without middleware', []],
    ['with middleware', [(request, next) => next(request)]],
  ] satisfies [string, Middleware[]][])(
    'an error of prepareRequest() reaches the caller as it is %s',
    async (_, middleware) => {
      const thrown = new Error('cannot sign');
      let attempts = 0;
      class SigningClient extends Anthropic {
        protected override async prepareRequest(): Promise<void> {
          attempts++;
          throw thrown;
        }
      }
      const client = new SigningClient({
        apiKey: 'my-anthropic-api-key',
        baseURL: 'http://localhost:5000/',
        maxRetries: 1,
        fetch: testFetch,
        middleware: middleware,
      });

      expect(await client.get('/foo').catch((err) => err)).toBe(thrown);
      expect(attempts).toBe(1);
    },
  );

  test('ctx has the logger of the client', async () => {
    const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const middleware: Middleware = async (request, next, ctx) => {
      ctx.logger.info('too detailed');
      ctx.logger.warn('from middleware');
      return next(request);
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      logger: logger,
      logLevel: 'warn',
      fetch: testFetch,
      middleware: [middleware],
    });

    await client.get('/foo');

    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.warn.mock.calls).toEqual([['from middleware']]);
  });

  test.each([
    ['JSON', () => Response.json({ a: 1 }), { a: 1 }],
    ['text', () => new Response('hello', { headers: { 'content-type': 'text/plain' } }), 'hello'],
    ['nothing', () => new Response(null, { status: 204 }), null],
  ])('ctx.parse() reads %s and leaves the response readable', async (_, respond, expected) => {
    const parsed: unknown[] = [];
    const middleware: Middleware = async (_request, _next, ctx) => {
      const response = respond();
      parsed.push(await ctx.parse(response));
      return response;
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      middleware: [middleware],
    });

    expect(await client.get('/foo')).toEqual(expected);
    expect(parsed).toEqual([expected]);
  });

  test('ctx.parse() of a binary response gives the response, even if the request streams', async () => {
    const parsed: unknown[] = [];
    const response = new Response('{"n":1}\n', { headers: { 'content-type': 'application/x-jsonl' } });
    const middleware: Middleware = async (_request, _next, ctx) => {
      parsed.push(await ctx.parse(response));
      return response;
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      middleware: [middleware],
    });

    await client.get('/foo', { stream: true, __binaryResponse: true }).asResponse();

    expect(parsed[0]).toBe(response);
  });

  test('ctx.parse() of a stream reads its own copy', async () => {
    const collect = async (stream: AsyncIterable<unknown>) => {
      const items = [];
      for await (const item of stream) items.push(item);
      return items;
    };
    const parsed: unknown[] = [];
    const middleware: Middleware = async (_request, _next, ctx) => {
      const event = 'event: unhandled\ndata: {"n":1}\n\n';
      const response = new Response(event, {
        headers: { 'content-type': 'text/event-stream' },
      });
      parsed.push(await collect(await ctx.parse(response)));
      return response;
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://localhost:5000/',
      middleware: [middleware],
    });

    const items = await collect(await client.get<AsyncIterable<unknown>>('/foo', { stream: true }));

    expect(items).toHaveLength(1);
    expect(parsed).toEqual([items]);
  });

  test.each([
    ['stops reading', '{"n":1}'],
    ['fails to read', 'not JSON'],
  ])(
    'a call finishes when its middleware %s a parsed stream',
    async (_, data) => {
      const body = 'event: unhandled\ndata: ' + data + '\n\n';
      const middleware: Middleware = async (_request, _next, ctx) => {
        const response = new Response(body, { headers: { 'content-type': 'text/event-stream' } });
        const read = async () => {
          for await (const _item of await ctx.parse<AsyncIterable<unknown>>(response)) break;
        };
        await read().catch(() => {});
        return response;
      };
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: 'http://localhost:5000/',
        logLevel: 'off',
        middleware: [middleware],
      });

      const response = await client.get('/foo', { stream: true }).asResponse();

      expect(await response.text()).toBe(body);
    },
    5000,
  );

  test.each(['', 'https://example.com:8443/qux?token=my-fake-token'])(
    'ctx.parse() of a stream throws the same error as the client for a response with the URL %j',
    async (responseURL) => {
      const failure = async (stream: AsyncIterable<unknown>) => {
        const read = (async () => {
          for await (const _ of stream);
        })();
        const { message, request } = await read.catch((err) => err);
        return { message, request };
      };
      const errorFetch = async () => {
        const response = new Response('event: error\ndata: {"message":"failed"}\n\n');
        Object.defineProperty(response, 'url', { value: responseURL });
        return response;
      };
      let parsed: Promise<unknown> | undefined;
      const middleware: Middleware = async (request, next, ctx) => {
        const response = await next({ ...request, url: request.url.replace('/foo', '/bar') });
        parsed = failure(await ctx.parse(response));
        return response;
      };
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: 'http://localhost:5000/',
        fetch: errorFetch,
        middleware: [middleware],
      });

      const stream = await client.post<AsyncIterable<unknown>>('/foo', {
        query: { bar: 'baz' },
        stream: true,
      });
      const thrown = await failure(stream);

      expect(await parsed).toEqual(thrown);
    },
  );
});

describe('retries', () => {
  test('maxRetries must be a non-negative integer', async () => {
    const construct = (maxRetries: number) =>
      new Anthropic({
        apiKey: 'my-anthropic-api-key',
        maxRetries,
      });
    expect(() => construct(-1)).toThrow('maxRetries must be');
    expect(() => construct(1.5)).toThrow('maxRetries must be');

    const testFetch = async (): Promise<Response> =>
      new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    const client = new Anthropic({ apiKey: 'my-anthropic-api-key', fetch: testFetch });
    await expect(client.request({ path: '/foo', method: 'get', maxRetries: -1 })).rejects.toThrow(
      'maxRetries must be',
    );
  });

  test.each([
    ['a ReadableStream', () => new Response('hello').body],
    [
      'an async iterator',
      () =>
        (async function* () {
          yield new TextEncoder().encode('hello');
        })(),
    ],
  ])('%s body is sent once, so a retryable error is thrown rather than retried', async (_, makeBody) => {
    let count = 0;
    const testFetch = async (): Promise<Response> => {
      count++;
      return new Response(JSON.stringify({ message: 'unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      fetch: testFetch,
      maxRetries: 3,
    });

    await expect(client.post('/foo', { body: makeBody() })).rejects.toThrow(InternalServerError);
    expect(count).toEqual(1);
  });

  describe('a connection that drops part-way through a response body', () => {
    let drops: number;
    let server: http.Server;
    let baseURL: string;
    let requests: number;

    beforeEach(async () => {
      skipBackoff();
      requests = 0;
      const noRetryURL = '/no-retry';
      server = http.createServer((req, res) => {
        res.writeHead(200, {
          'content-type': 'application/json',
          'x-attempt': String(++requests),
          ...(req.url === noRetryURL ? { 'x-should-retry': 'false' } : {}),
        });
        if (requests <= drops) res.write('{"a":', () => res.destroy());
        else res.end('{"a":1}');
      });
      await new Promise<void>((resolve) => server.listen(0, resolve));
      baseURL = `http://localhost:${(server.address() as AddressInfo).port}`;
    });

    afterEach(() => {
      vi.restoreAllMocks();
      server.closeAllConnections();
      server.close();
    });

    test.each([
      ['the promise', (promise: APIPromise<{ a: number }>) => promise],
      ['a derived promise', (promise: APIPromise<{ a: number }>) => promise._thenUnwrap((data) => data)],
    ])('is retried when %s is awaited', async (_, view) => {
      drops = 1;
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 2,
      });

      expect(await view(client.request({ path: '/foo', method: 'get' }))).toEqual({ a: 1 });
      expect(requests).toEqual(2);
    });

    test('is retried for withResponse(), which returns the response that was parsed', async () => {
      drops = 1;
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 2,
      });

      const { data, response } = await client.request({ path: '/foo', method: 'get' }).withResponse();
      expect(data).toEqual({ a: 1 });
      expect(response.headers.get('x-attempt')).toEqual('2');
    });

    test.each([
      ['the promise', (promise: APIPromise<{ a: number }>) => promise],
      ['a derived promise', (promise: APIPromise<{ a: number }>) => promise._thenUnwrap((data) => data)],
    ])(
      'is retried for asResponse() after %s is awaited, which returns the response that was parsed',
      async (_, view) => {
        drops = 1;
        const client = new Anthropic({
          apiKey: 'my-anthropic-api-key',
          baseURL: baseURL,
          maxRetries: 2,
        });

        const promise = client.request<{ a: number }>({ path: '/foo', method: 'get' });
        await view(promise);
        expect((await promise.asResponse()).headers.get('x-attempt')).toEqual('2');
        expect(requests).toEqual(2);
      },
    );

    test('is not retried when the response says not to retry', async () => {
      drops = Infinity;
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 2,
      });

      const error = await client.request({ path: '/no-retry', method: 'get' }).catch((err) => err);
      expect(error).toBeInstanceOf(APIConnectionError);
      expect(requests).toEqual(1);
    });

    test('raises an APIConnectionError once retries run out', async () => {
      drops = Infinity;
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 1,
      });

      const error = await client.request({ path: '/foo', method: 'get' }).catch((err) => err);
      expect(error).toBeInstanceOf(APIConnectionError);
      expect((error as APIConnectionError).cause).toBeInstanceOf(TypeError);
      expect(requests).toEqual(2);
    });

    test('is retried when the error comes from another realm', async () => {
      let count = 0;
      const testFetch = async (): Promise<Response> => {
        if (count++ > 0) return Response.json({ a: 1 });
        const error = vm.runInNewContext('new TypeError("terminated")');
        const body = new ReadableStream({ pull: (controller) => controller.error(error) });
        return new Response(body, { headers: { 'content-type': 'application/json' } });
      };
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        fetch: testFetch,
        maxRetries: 2,
      });

      expect(await client.request({ path: '/foo', method: 'get' })).toEqual({ a: 1 });
      expect(count).toEqual(2);
    });

    test('is retried in the async context of the call, not of the await', async () => {
      drops = 1;
      const context = new AsyncLocalStorage<string>();
      const contexts: (string | undefined)[] = [];
      const testFetch = (...args: Parameters<typeof fetch>) => {
        contexts.push(context.getStore());
        return fetch(...args);
      };
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        fetch: testFetch,
        maxRetries: 2,
      });

      const promise = context.run('call', () => client.request({ path: '/foo', method: 'get' }));
      expect(await context.run('await', async () => await promise)).toEqual({ a: 1 });
      expect(contexts).toEqual(['call', 'call']);
    });

    test.each([
      ['the promise itself', 'promise', 'promise'],
      ['its parent', 'promise', 'derived'],
      ['a promise derived from it', 'derived', 'promise'],
    ] as const)('is not retried once %s has handed out the raw response', async (_, taker, awaited) => {
      drops = Infinity;
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 2,
      });

      const promise = client.request<{ a: number }>({ path: '/foo', method: 'get' });
      const views = { promise, derived: promise._thenUnwrap((data) => data.a) };
      expect((await views[taker].asResponse()).headers.get('x-attempt')).toEqual('1');
      const error = await views[awaited].catch((err) => err);
      expect(error).toBeInstanceOf(APIConnectionError);
      expect(requests).toEqual(1);
    });

    test('is not retried when the caller has already read the body', async () => {
      drops = 0;
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 2,
      });

      const promise = client.request({ path: '/foo', method: 'get' });
      await (await promise.asResponse()).json();
      const error = await promise.catch((err) => err);
      expect(error).toBeInstanceOf(TypeError);
      expect(requests).toEqual(1);
    });
  });

  test('a body has what its headers left of `timeout`', async () => {
    vi.useFakeTimers();
    try {
      const testFetch = async () => {
        await new Promise((resolve) => setTimeout(resolve, 80));
        return new Response(new ReadableStream(), { headers: { 'content-type': 'application/json' } });
      };
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        fetch: testFetch,
        maxRetries: 0,
        timeout: 100,
      });

      const onError = vi.fn();
      client.get('/foo').catch(onError);
      await vi.advanceTimersByTimeAsync(99);
      expect(onError).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(onError).toHaveBeenCalledWith(expect.any(Anthropic.APIConnectionTimeoutError));
    } finally {
      vi.useRealTimers();
    }
  });

  describe.concurrent('a response whose body is still being sent', () => {
    let server: http.Server;
    let baseURL: string;
    const requests: Record<string, number> = {};

    beforeAll(async () => {
      server = http.createServer((req, res) => {
        const path = req.url!.split('?')[0]!;
        requests[path] = (requests[path] ?? 0) + 1;
        res.writeHead(path === '/error' ? 400 : 200, { 'content-type': req.headers['accept'] });
        // The rest of the body never comes.
        res.write('data: 1\n\n');
        if (path === '/ends-when-retried' && requests[path] > 1) res.end();
      });
      await new Promise<void>((resolve) => server.listen(0, resolve));
      baseURL = `http://localhost:${(server.address() as AddressInfo).port}`;
    });

    afterAll(() => {
      server.closeAllConnections();
      server.close();
    });

    test.each(['text/event-stream', 'application/octet-stream', 'application/json'])(
      'is returned raw as soon as the headers arrive (%s)',
      async (accept) => {
        const client = new Anthropic({
          apiKey: 'my-anthropic-api-key',
          baseURL: baseURL,
          maxRetries: 2,
        });

        const response = await client
          .post('/foo', { body: { stream: true }, headers: { accept } })
          .asResponse();
        expect(response.bodyUsed).toEqual(false);
        const { value } = await response.body!.getReader().read();
        expect(new TextDecoder().decode(value)).toEqual('data: 1\n\n');
      },
    );

    test.each(['text/plain', 'application/json'])('throws once `timeout` is over (%s)', async (accept) => {
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 0,
      });

      const error = await client.get('/foo', { timeout: 500, headers: { accept } }).catch((err) => err);
      expect(error).toBeInstanceOf(Anthropic.APIConnectionTimeoutError);
    });

    test('throws the error for its status once `timeout` is over', async () => {
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 0,
      });

      const error = await client.get('/error', { timeout: 500 }).catch((err) => err);
      expect(error).toBeInstanceOf(Anthropic.BadRequestError);
    });

    test('is requested again once `timeout` is over', async () => {
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 2,
      });

      const headers = { accept: 'text/plain' };
      expect(await client.get('/ends-when-retried', { timeout: 500, headers })).toEqual('data: 1\n\n');
      expect(requests['/ends-when-retried']).toEqual(2);
    });

    test('is not limited by `timeout` when the caller reads it', async () => {
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 0,
        timeout: 500,
      });

      const options = { headers: { accept: 'application/octet-stream' } };
      const responses = await Promise.all([
        client.get('/foo', options).asResponse(),
        client.get<Response>('/foo', { ...options, __binaryResponse: true }),
      ]);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      for (const { body } of responses) {
        const reader = body!.getReader();
        await reader.read();
        const ended = reader.read().catch((err) => err);
        const pending = new Promise((resolve) => setTimeout(resolve, 100, 'pending'));
        expect(await Promise.race([ended, pending])).toEqual('pending');
      }
    });

    test('is not requested again when the caller aborts', async () => {
      const controller = new AbortController();
      const client = new Anthropic({
        apiKey: 'my-anthropic-api-key',
        baseURL: baseURL,
        maxRetries: 2,
      });

      const promise = client.request({ path: '/aborted', method: 'get', signal: controller.signal });
      await promise.asResponse();
      controller.abort();
      const error = await promise.catch((err) => err);
      expect(error).toMatchObject({ name: 'AbortError' });
      expect(requests['/aborted']).toEqual(1);
    });
  });

  test('retry on timeout', async () => {
    let count = 0;
    const testFetch = async (
      url: string | URL | Request,
      { signal }: RequestInit = {},
    ): Promise<Response> => {
      if (count++ === 0) {
        return new Promise(
          (resolve, reject) => signal?.addEventListener('abort', () => reject(new Error('timed out'))),
        );
      }
      return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    };

    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      timeout: 10,
      fetch: testFetch,
    });

    expect(await client.request({ path: '/foo', method: 'get' })).toEqual({ a: 1 });
    expect(count).toEqual(2);
    expect(
      await client
        .request({ path: '/foo', method: 'get' })
        .asResponse()
        .then((r) => r.text()),
    ).toEqual(JSON.stringify({ a: 1 }));
    expect(count).toEqual(3);
  });

  test.concurrent('every attempt has the qualifiers', async () => {
    const debugMock = vi.fn();
    let count = 0;
    const testFetch = async (): Promise<Response> =>
      count++ === 0 ?
        new Response(undefined, { status: 429, headers: { 'Retry-After-Ms': '1' } })
      : new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    const client = new Anthropic({
      logger: { debug: debugMock, info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      logLevel: 'debug',
      apiKey: 'my-anthropic-api-key',
      fetch: testFetch,
      maxRetries: 1,
    });

    await client.get('/foo', { __qualifiers: { variant: 'b' } });

    const sent = debugMock.mock.calls.filter(([message]) => message.endsWith('sending request'));
    expect(sent.map(([, details]) => details.options.__qualifiers)).toEqual([
      { variant: 'b' },
      { variant: 'b' },
    ]);
  });

  test.concurrent('retry count header', async () => {
    let count = 0;
    let capturedRequest: RequestInit | undefined;
    const testFetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
      count++;
      if (count <= 2) {
        return new Response(undefined, {
          status: 429,
          headers: {
            'Retry-After': '0.1',
          },
        });
      }
      capturedRequest = init;
      return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    };

    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      fetch: testFetch,
      maxRetries: 4,
    });

    expect(await client.request({ path: '/foo', method: 'get' })).toEqual({ a: 1 });

    expect((capturedRequest!.headers as Headers).get('x-stainless-retry-count')).toEqual('2');
    expect(count).toEqual(3);
  });

  test.concurrent('omit retry count header', async () => {
    let count = 0;
    let capturedRequest: RequestInit | undefined;
    const testFetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
      count++;
      if (count <= 2) {
        return new Response(undefined, {
          status: 429,
          headers: {
            'Retry-After': '0.1',
          },
        });
      }
      capturedRequest = init;
      return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      fetch: testFetch,
      maxRetries: 4,
    });

    expect(
      await client.request({
        path: '/foo',
        method: 'get',
        headers: { 'X-Stainless-Retry-Count': null },
      }),
    ).toEqual({ a: 1 });

    expect((capturedRequest!.headers as Headers).has('x-stainless-retry-count')).toBe(false);
  });

  test.concurrent('omit retry count header by default', async () => {
    let count = 0;
    let capturedRequest: RequestInit | undefined;
    const testFetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
      count++;
      if (count <= 2) {
        return new Response(undefined, {
          status: 429,
          headers: {
            'Retry-After': '0.1',
          },
        });
      }
      capturedRequest = init;
      return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      fetch: testFetch,
      maxRetries: 4,
      defaultHeaders: { 'X-Stainless-Retry-Count': null },
    });

    expect(
      await client.request({
        path: '/foo',
        method: 'get',
      }),
    ).toEqual({ a: 1 });

    expect((capturedRequest!.headers as Headers).has('x-stainless-retry-count')).toBe(false);
  });

  test.concurrent('overwrite retry count header', async () => {
    let count = 0;
    let capturedRequest: RequestInit | undefined;
    const testFetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
      count++;
      if (count <= 2) {
        return new Response(undefined, {
          status: 429,
          headers: {
            'Retry-After': '0.1',
          },
        });
      }
      capturedRequest = init;
      return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    };
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      fetch: testFetch,
      maxRetries: 4,
    });

    expect(
      await client.request({
        path: '/foo',
        method: 'get',
        headers: { 'X-Stainless-Retry-Count': '42' },
      }),
    ).toEqual({ a: 1 });

    expect((capturedRequest!.headers as Headers).get('x-stainless-retry-count')).toEqual('42');
  });

  test.concurrent('retry on 429 with retry-after', async () => {
    let count = 0;
    const testFetch = async (
      url: string | URL | Request,
      { signal }: RequestInit = {},
    ): Promise<Response> => {
      if (count++ === 0) {
        return new Response(undefined, {
          status: 429,
          headers: {
            'Retry-After': '0.1',
          },
        });
      }
      return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    };

    const client = new Anthropic({ apiKey: 'my-anthropic-api-key', fetch: testFetch });

    expect(await client.request({ path: '/foo', method: 'get' })).toEqual({ a: 1 });
    expect(count).toEqual(2);
    expect(
      await client
        .request({ path: '/foo', method: 'get' })
        .asResponse()
        .then((r) => r.text()),
    ).toEqual(JSON.stringify({ a: 1 }));
    expect(count).toEqual(3);
  });

  test.concurrent.each(['junk', '0', '-1', 'Thu, 01 Jan 1970 00:00:00 GMT', '2147484'])(
    'retry-after of %j falls back to the default backoff',
    async (retryAfter) => {
      const attempts: number[] = [];
      const testFetch = async (): Promise<Response> => {
        attempts.push(Date.now());
        if (attempts.length === 1) {
          return new Response(undefined, { status: 429, headers: { 'Retry-After': retryAfter } });
        }
        return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
      };

      const client = new Anthropic({ apiKey: 'my-anthropic-api-key', fetch: testFetch });

      expect(await client.request({ path: '/foo', method: 'get' })).toEqual({ a: 1 });
      expect(attempts.length).toEqual(2);
      // An unusable Retry-After (including one too large for a single timer) must not shorten the wait
      // below the default first-retry backoff: 75% of the 0.5s initial delay, less 20ms slack.
      expect(attempts[1]! - attempts[0]!).toBeGreaterThanOrEqual(0.5 * 1000 * 0.75 - 20);
    },
  );

  test.concurrent('aborting the request interrupts the retry backoff', async () => {
    const controller = new AbortController();
    let count = 0;
    const testFetch = async (): Promise<Response> => {
      count++;
      // Abort while the client is waiting out the 60 s the server asked for.
      setTimeout(() => controller.abort(), 50);
      return new Response(undefined, { status: 429, headers: { 'Retry-After': '60' } });
    };
    const client = new Anthropic({ apiKey: 'my-anthropic-api-key', fetch: testFetch });

    const started = Date.now();
    await expect(client.request({ path: '/foo', method: 'get', signal: controller.signal })).rejects.toThrow(
      APIUserAbortError,
    );
    expect(Date.now() - started).toBeLessThan(5000);
    expect(count).toEqual(1);
  });

  test.concurrent('retry on 429 with retry-after-ms', async () => {
    let count = 0;
    const testFetch = async (
      url: string | URL | Request,
      { signal }: RequestInit = {},
    ): Promise<Response> => {
      if (count++ === 0) {
        return new Response(undefined, {
          status: 429,
          headers: {
            'Retry-After-Ms': '10',
          },
        });
      }
      return new Response(JSON.stringify({ a: 1 }), { headers: { 'Content-Type': 'application/json' } });
    };

    const client = new Anthropic({ apiKey: 'my-anthropic-api-key', fetch: testFetch });

    expect(await client.request({ path: '/foo', method: 'get' })).toEqual({ a: 1 });
    expect(count).toEqual(2);
    expect(
      await client
        .request({ path: '/foo', method: 'get' })
        .asResponse()
        .then((r) => r.text()),
    ).toEqual(JSON.stringify({ a: 1 }));
    expect(count).toEqual(3);
  });

  test('HTTP error response exposes error type', async () => {
    const client = new Anthropic({
      apiKey: 'test-key',
      fetch: () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              type: 'error',
              error: { type: 'invalid_request_error', message: 'Bad request' },
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
    });

    try {
      await client.messages.create({
        model: 'claude-sonnet-5-5',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'hi' }],
      });
      throw new Error('Expected request to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(APIError);
      if (err instanceof APIError) {
        expect(err.type).toBe('invalid_request_error');
        expect(err.status).toBe(400);
      }
    }
  });
});

describe('connection errors', () => {
  const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5000'), { code: 'ECONNREFUSED' });
  const fetchFailed = new TypeError('fetch failed', { cause: refused });

  const reset = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });
  const looping = new TypeError('fetch failed', { cause: reset });
  let reads = 0;
  // a walk that never ends would hang the test run, so the loop throws after enough reads
  Object.defineProperty(reset, 'cause', {
    get() {
      if (++reads > 100) throw new Error('the walk of the causes did not end');
      return looping;
    },
  });

  test.each([
    ['the code of the error', refused, 'ECONNREFUSED'],
    ['the code of the innermost cause', new Error('failed', { cause: fetchFailed }), 'ECONNREFUSED'],
    ['the code of the last error before its causes loop', looping, 'ECONNRESET'],
    [
      'the name of an error that has no code',
      new TypeError('"secret" is an invalid header value'),
      'TypeError',
    ],
    [
      'the name of an error whose code is a number',
      new DOMException('failed', 'NotReadableError'),
      'NotReadableError',
    ],
    [
      '"Error" for a cause that has no name',
      new TypeError('Failed to fetch', { cause: Response.error() }),
      'Error',
    ],
  ])('the message names only the host and %s', async (_, thrown, reason) => {
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://user:password@localhost:5000/v1',
      maxRetries: 0,
      fetch: () => Promise.reject(thrown),
    });

    const request = client.get('/foo');

    await expect(request).rejects.toBeInstanceOf(Anthropic.APIConnectionError);
    await expect(request).rejects.toHaveProperty('message', `Connection to localhost:5000 failed: ${reason}`);
    await expect(request).rejects.toHaveProperty('cause', thrown);
  });

  const untilAborted = (_url: unknown, { signal }: RequestInit = {}): Promise<Response> =>
    new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason)));
  const connectTimeout = () =>
    Promise.reject(new TypeError('fetch failed', { cause: new Error('Connect Timeout Error') }));

  test.each([
    [
      'of the client says how long the client waited',
      untilAborted,
      'Request to localhost:5000 timed out after 0.01s',
    ],
    ['that the runtime reports gives no duration', connectTimeout, 'Request to localhost:5000 timed out'],
  ])('a timeout %s', async (_, testFetch, message) => {
    const client = new Anthropic({
      apiKey: 'my-anthropic-api-key',
      baseURL: 'http://user:password@localhost:5000/v1',
      maxRetries: 0,
      timeout: 10,
      fetch: testFetch,
    });

    const request = client.get('/foo');

    await expect(request).rejects.toBeInstanceOf(Anthropic.APIConnectionTimeoutError);
    await expect(request).rejects.toHaveProperty('message', message);
  });
});

describe('sensitive properties of a response', () => {
  const body = {
    secret: 'FAKE_secret',
    unset: null,
    auth: { type: 'bearer', token: 'FAKE_token' },
    data: [{ id: 'a', auth: { token: 'FAKE_token_of_a' } }, { id: 'b' }, 'c', null],
  };
  const testFetch = async (): Promise<Response> =>
    new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  const client = new Anthropic({ apiKey: 'my-anthropic-api-key', fetch: testFetch });
  const request = () =>
    client.get<typeof body>('/foo', {
      __sensitiveProperties: [['secret'], ['unset'], ['none'], ['auth', 'token'], ['data', 'auth', 'token']],
    });
  const print = (value: unknown) => util.inspect(value, { breakLength: Infinity, depth: null });

  test('print as REDACTED in the body and in each item of an array in it', async () => {
    const item = "{ id: 'a', auth: { token: 'REDACTED' } }";
    const { data: response } = await request().withResponse();

    expect(print(response)).toEqual(
      "{ secret: 'REDACTED', unset: 'REDACTED', auth: { type: 'bearer', token: 'REDACTED' }, " +
        `data: [ ${item}, { id: 'b' }, 'c', null ] }`,
    );
    expect(print(response.data[0])).toEqual(item);
  });

  test('show in an object further down that is printed by itself', async () => {
    expect(print((await request()).auth)).toEqual("{ type: 'bearer', token: 'FAKE_token' }");
  });

  test('print as REDACTED in an edited copy that keeps the property descriptors', async () => {
    const copy = Object.defineProperties({}, Object.getOwnPropertyDescriptors(await request()));
    Object.assign(copy, { auth: null, data: [] });

    expect(print(copy)).toEqual("{ secret: 'REDACTED', unset: 'REDACTED', auth: null, data: [] }");
  });

  test('keep their values', async () => {
    const response = await request();

    expect(response).toStrictEqual(body);
    expect(JSON.stringify(response)).toEqual(JSON.stringify(body));
  });

  test('print as REDACTED when a stub fetch gives the same object twice', async () => {
    const stubFetch = async (): Promise<Response> =>
      Object.assign(await testFetch(), { json: async () => body });
    const client = new Anthropic({ apiKey: 'my-anthropic-api-key', fetch: stubFetch });
    const request = () => client.get('/foo', { __sensitiveProperties: [['secret']] });

    await request();
    expect(print(await request())).toContain("secret: 'REDACTED'");
  });
});

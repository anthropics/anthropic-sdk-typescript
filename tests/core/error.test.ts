import { inspect } from 'node:util';
import * as Errors from '@anthropic-ai/sdk/core/error';
import { ERROR_CODE_CLASSES } from '@anthropic-ai/sdk/core/error-classes';
import Anthropic from '@anthropic-ai/sdk';

describe('name', () => {
  const errorClasses = [...Object.values(Errors), ...ERROR_CODE_CLASSES.values()];

  // A class that fails here needs a `static override readonly _errorName` of its own.
  test.each(errorClasses.map((ErrorClass) => [ErrorClass.name, ErrorClass] as const))(
    '%s declares its own',
    (className, ErrorClass) => {
      expect(ErrorClass._errorName).toBe(className);
    },
  );

  test('is the class name of the error for a response status', () => {
    const error = Errors.APIError.generate(400, undefined, undefined, new Headers());

    expect(error.name).toBe('BadRequestError');
  });

  test('is not enumerable', () => {
    const error = new Errors.APIConnectionError({ message: 'boom' });

    expect(Object.keys(error)).not.toContain('name');
  });

  test('takes the value that a hand-written subclass assigns', () => {
    class CustomError extends Errors.APIConnectionError {
      constructor() {
        super({ message: 'boom' });
        this.name = 'CustomError';
      }
    }

    const error = new CustomError();

    expect(error.name).toBe('CustomError');
  });
});

describe('message', () => {
  test.each([
    [
      'message',
      '{"error":{"message":"Something went wrong.","details":{"error_code":"example_error_code_in_body","retry_after":3},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
      { 'request-id': 'example_request_id_in_header' },
      '400 Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_header, path: /foo, type: example_type_in_body)\n\n{\n  "error_code": "example_error_code_in_body",\n  "retry_after": 3\n}',
    ],
    [
      'message alone',
      '{"error":{"message":"Something went wrong."}}',
      {},
      '400 Something went wrong. (path: /foo)',
    ],
    [
      'message with values only in the body',
      '{"error":{"message":"Something went wrong.","details":{"error_code":"example_error_code_in_body"},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
      {},
      '400 Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_body, path: /foo, type: example_type_in_body)',
    ],
    [
      'message with values only in headers',
      '{"error":{"message":"Something went wrong."}}',
      { 'request-id': 'example_request_id_in_header' },
      '400 Something went wrong. (request_id: example_request_id_in_header, path: /foo)',
    ],
    [
      'message with values that are numbers',
      '{"error":{"message":"Something went wrong.","details":{"error_code":5},"type":5},"request_id":5}',
      {},
      '400 Something went wrong. (path: /foo)',
    ],
    [
      'message with empty values',
      '{"error":{"message":"Something went wrong.","details":{"error_code":""},"type":""},"request_id":""}',
      {},
      '400 Something went wrong. (path: /foo)',
    ],
    [
      'message that is a number',
      '{"error":{"message":5,"details":{"error_code":"example_error_code_in_body","retry_after":3},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
      { 'request-id': 'example_request_id_in_header' },
      '400 {"error":{"message":5,"details":{"error_code":"example_error_code_in_body","retry_after":3},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"} (error_code: example_error_code_in_body, request_id: example_request_id_in_header, path: /foo, type: example_type_in_body)',
    ],
    [
      'empty message',
      '{"error":{"message":"","details":{"error_code":"example_error_code_in_body"},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
      { 'request-id': 'example_request_id_in_header' },
      '400 {"error":{"message":"","details":{"error_code":"example_error_code_in_body"},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"} (error_code: example_error_code_in_body, request_id: example_request_id_in_header, path: /foo, type: example_type_in_body)',
    ],
    [
      'details with the code last',
      '{"error":{"message":"Something went wrong.","details":{"retry_after":3,"error_code":"example_error_code_in_body"},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
      {},
      '400 Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_body, path: /foo, type: example_type_in_body)\n\n{\n  "retry_after": 3,\n  "error_code": "example_error_code_in_body"\n}',
    ],
    [
      'details with nested values',
      '{"error":{"message":"Something went wrong.","details":{"error_code":"example_error_code_in_body","docs":"https://example.com/docs?a=1&b=2","limits":[{"max":3,"strict":true},null]},"type":"example_type_in_body"},"request_id":"example_request_id_in_body"}',
      {},
      '400 Something went wrong. (error_code: example_error_code_in_body, request_id: example_request_id_in_body, path: /foo, type: example_type_in_body)\n\n{\n  "error_code": "example_error_code_in_body",\n  "docs": "https://example.com/docs?a=1&b=2",\n  "limits": [\n    {\n      "max": 3,\n      "strict": true\n    },\n    null\n  ]\n}',
    ],
    [
      'details without the code',
      '{"error":{"message":"Something went wrong.","details":{"retry_after":3}}}',
      {},
      '400 Something went wrong. (path: /foo)\n\n{\n  "retry_after": 3\n}',
    ],
    [
      'empty details',
      '{"error":{"message":"Something went wrong.","details":{}}}',
      {},
      '400 Something went wrong. (path: /foo)',
    ],
    [
      'details that are null',
      '{"error":{"message":"Something went wrong.","details":null}}',
      {},
      '400 Something went wrong. (path: /foo)',
    ],
    [
      'details that are a string',
      '{"error":{"message":"Something went wrong.","details":"oops"}}',
      {},
      '400 Something went wrong. (path: /foo)\n\n"oops"',
    ],
    [
      'details that are an array',
      '{"error":{"message":"Something went wrong.","details":[{"@type":"type.googleapis.com/google.rpc.ErrorInfo","reason":"IAM_PERMISSION_DENIED"}]}}',
      {},
      '400 Something went wrong. (path: /foo)\n\n[\n  {\n    "@type": "type.googleapis.com/google.rpc.ErrorInfo",\n    "reason": "IAM_PERMISSION_DENIED"\n  }\n]',
    ],
    [
      'array of errors',
      '[{"error":{"message":"Something went wrong."}}]',
      { 'request-id': 'example_request_id_in_header' },
      '400 [{"error":{"message":"Something went wrong."}}] (request_id: example_request_id_in_header, path: /foo)',
    ],
    [
      'top-level message',
      '{"message":"Something went wrong."}',
      { 'request-id': 'example_request_id_in_header' },
      '400 Something went wrong. (request_id: example_request_id_in_header, path: /foo)',
    ],
    [
      'capitalized Message',
      '{"Message":"Something went wrong."}',
      { 'request-id': 'example_request_id_in_header' },
      '400 {"Message":"Something went wrong."} (request_id: example_request_id_in_header, path: /foo)',
    ],
    [
      'plain text',
      'Something went wrong.',
      { 'request-id': 'example_request_id_in_header' },
      '400 Something went wrong. (request_id: example_request_id_in_header, path: /foo)',
    ],
    [
      'JSON null',
      'null',
      { 'request-id': 'example_request_id_in_header' },
      '400 null (request_id: example_request_id_in_header, path: /foo)',
    ],
    [
      'empty body',
      null,
      { 'request-id': 'example_request_id_in_header' },
      '400 status code (no body) (request_id: example_request_id_in_header, path: /foo)',
    ],
  ])('for %s', async (_, body, headers, message) => {
    const client = new Anthropic({
      baseURL: 'http://localhost:5000/',
      apiKey: 'my-anthropic-api-key',
      maxRetries: 0,
      fetch: async () => new Response(body, { status: 400, headers }),
    });

    await expect(client.get('/foo')).rejects.toHaveProperty('message', message);
  });

  test('has only the path of the URL of the request', async () => {
    const client = new Anthropic({
      baseURL: 'http://localhost:5000/',
      apiKey: 'my-anthropic-api-key',
      maxRetries: 0,
      fetch: async () => new Response(null, { status: 400 }),
    });

    await expect(client.get('/foo', { query: { bar: 'baz' } })).rejects.toHaveProperty(
      'message',
      '400 status code (no body) (path: /foo)',
    );
  });
});

describe('request', () => {
  const request = { method: 'get', url: 'http://localhost:5000/foo?bar=baz' };

  test.each([
    [400, null],
    [418, null],
    [500, null],
    [400, '{"error":{"details":{"error_code":"already_member"}}}'],
  ])('is the method and URL of the request for a %i with the body %j', async (status, body) => {
    const client = new Anthropic({
      baseURL: 'http://localhost:5000/',
      apiKey: 'my-anthropic-api-key',
      maxRetries: 0,
      fetch: async () => new Response(body, { status }),
    });

    await expect(client.get('/foo', { query: { bar: 'baz' } })).rejects.toHaveProperty('request', request);
  });

  test.each([
    ['https://example.com:8443/qux?token=my-fake-token', 'https://example.com:8443/qux?bar=baz'],
    ['/qux?token=my-fake-token', 'http://localhost:5000/qux?bar=baz'],
  ])(
    'has the origin and path of the URL %j of the response, and so does the message',
    async (responseURL, url) => {
      const response = new Response(null, { status: 400 });
      Object.defineProperty(response, 'url', { value: responseURL });
      const client = new Anthropic({
        baseURL: 'http://localhost:5000/',
        apiKey: 'my-anthropic-api-key',
        maxRetries: 0,
        fetch: async () => response,
      });

      const err = expect(client.get('/foo', { query: { bar: 'baz' } })).rejects;

      await err.toHaveProperty('request', { method: 'get', url });
      await err.toHaveProperty('message', '400 status code (no body) (path: /qux)');
    },
  );

  test('has no username or password', () => {
    const error = Errors.APIError.generate(400, undefined, undefined, new Headers(), {
      request: { method: 'get', url: 'http://user:pass@localhost:5000/foo?bar=baz' },
    });

    expect(error.request).toEqual(request);
  });

  test('is undefined, and the message has no path, in an error that was given no options', () => {
    const error = new Errors.APIError(400, undefined, undefined, new Headers());

    expect(error.request).toBeUndefined();
    expect(error.message).toBe('400 status code (no body)');
  });

  test.each(['/foo', ''])('is undefined, and the message has no path, for the URL %j', (url) => {
    const error = Errors.APIError.generate(400, undefined, undefined, new Headers(), {
      request: { method: 'get', url },
    });

    expect(error.request).toBeUndefined();
    expect(error.message).toBe('400 status code (no body)');
  });

  test.each<[string, (error: Errors.APIError) => string]>([
    ['inspect', inspect],
    ['JSON.stringify', JSON.stringify],
  ])('is left out by %s', (_, print) => {
    const error = Errors.APIError.generate(400, undefined, undefined, new Headers(), { request });

    expect(print(error)).not.toContain('bar=baz');
  });
});

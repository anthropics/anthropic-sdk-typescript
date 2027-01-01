import Anthropic from '@anthropic-ai/sdk';
import type { Fetch } from '@anthropic-ai/sdk/internal/builtin-types';
import { buildHeaders, type HeadersLike } from '@anthropic-ai/sdk/internal/headers';
import { loadFixture } from '../lib/sse-helpers';

const params = {
  model: 'claude-opus-4-8',
  max_tokens: 32,
  messages: [{ role: 'user' as const, content: 'Hello' }],
};

describe.each(['messages', 'beta.messages'] as const)('%s.stream request headers', (resource) => {
  function start(client: Anthropic, headers: HeadersLike) {
    return resource === 'messages' ?
        client.messages.stream(params, { headers })
      : client.beta.messages.stream(params, { headers });
  }

  it.each<[string, HeadersLike, string | null]>([
    ['Headers', new Headers({ 'x-run-id': 'example' }), 'stream'],
    ['tuples', [['x-run-id', 'example']], 'stream'],
    ['a record', { 'x-run-id': 'example' }, 'stream'],
    ['prebuilt headers', buildHeaders([{ 'x-run-id': 'example' }]), 'stream'],
    ['a custom marker', { 'x-run-id': 'example', 'x-stainless-helper-method': 'custom' }, 'custom'],
    ['a removed marker', { 'x-run-id': 'example', 'x-stainless-helper-method': null }, null],
  ])('forwards %s and respects the method header', async (_, headers, marker) => {
    const fetch = vi.fn<Fetch>(
      async () =>
        new Response(loadFixture('basic_response.txt'), { headers: { 'content-type': 'text/event-stream' } }),
    );
    const client = new Anthropic({ apiKey: 'test-key', fetch, defaultHeaders: { 'x-run-id': 'default' } });

    await start(client, headers).finalMessage();

    const request = new Request(...fetch.mock.calls[0]!);
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toBe('/v1/messages');
    expect(await request.json()).toEqual({ ...params, stream: true });
    expect(request.headers.get('x-run-id')).toBe('example');
    expect(request.headers.has('0')).toBe(false);
    expect(request.headers.get('x-stainless-helper-method')).toBe(marker);
  });

  it('reports invalid headers through the stream', async () => {
    const fetch = vi.fn<Fetch>();
    const client = new Anthropic({ apiKey: 'test-key', fetch });

    const stream = start(client, { 'x-run-id': 'bad\nvalue' });

    await expect(stream.finalMessage()).rejects.toThrow('x-run-id');
    expect(fetch).not.toHaveBeenCalled();
  });
});

import Anthropic from '@anthropic-ai/sdk';

describe('query parameters in request URLs', () => {
  const cases: Array<{
    name: string;
    base: string;
    path: string;
    expected: string;
    hash?: string;
    defaults?: Record<string, string | undefined>;
    query?: Record<string, unknown>;
  }> = [
    { name: 'root', base: '', path: '/v1/messages', expected: '/v1/messages' },
    { name: 'mount', base: '/proxy', path: '/v1/messages', expected: '/proxy/v1/messages' },
    { name: 'trailing slash', base: '/proxy/', path: '/v1/messages', expected: '/proxy/v1/messages' },
    { name: 'version root', base: '/proxy/v1', path: '/messages', expected: '/proxy/v1/messages' },
    {
      name: 'singleton',
      base: '/proxy?tenant=a%2Fb',
      path: '/v1/messages',
      expected: '/proxy/v1/messages?tenant=a%2Fb',
    },
    {
      name: 'repeated names',
      base: '/proxy?tenant=a%2Fb&tenant=c',
      path: '/v1/messages',
      expected: '/proxy/v1/messages?tenant=a%2Fb&tenant=c',
    },
    {
      name: 'empty values and missing equals',
      base: '/proxy?tenant=&tenant=&flag',
      path: '/v1/messages',
      expected: '/proxy/v1/messages?tenant=&tenant=&flag',
    },
    {
      name: 'raw encoding and order',
      base: '/proxy?te%6Eant=a%2fb&tenant=c&space=a%20b&plus=a+b',
      path: '/v1/messages',
      expected: '/proxy/v1/messages?te%6Eant=a%2fb&tenant=c&space=a%20b&plus=a+b',
    },
    {
      name: 'custom mount',
      base: '/custom/antigravity?tenant=a&tenant=b',
      path: '/v1/messages',
      expected: '/custom/antigravity/v1/messages?tenant=a&tenant=b',
    },
    {
      name: 'encoded separators',
      base: '/proxy?q=a%3Fb%26c%3Dd',
      path: '/v1/messages',
      expected: '/proxy/v1/messages?q=a%3Fb%26c%3Dd',
    },
    {
      name: 'path query',
      base: '/proxy?tenant=a&tenant=b',
      path: '/v1/messages?beta=true',
      expected: '/proxy/v1/messages?tenant=a&tenant=b&beta=true',
    },
    {
      name: 'path query overrides base',
      base: '/proxy?beta=false&tenant=a&tenant=b',
      path: '/v1/messages?beta=true',
      expected: '/proxy/v1/messages?tenant=a&tenant=b&beta=true',
    },
    {
      name: 'defaults override path query',
      base: '/proxy?tenant=a&tenant=b&beta=true',
      path: '/v1/messages?beta=true',
      defaults: { region: 'cn', beta: 'false' },
      expected: '/proxy/v1/messages?tenant=a&tenant=b&region=cn&beta=false',
    },
    {
      name: 'request query overrides defaults',
      base: '/proxy?tenant=a&tenant=b&space=a%20b',
      path: '/v1/messages',
      defaults: { tenant: 'default' },
      query: { tenant: 'request' },
      expected: '/proxy/v1/messages?space=a%20b&tenant=request',
    },
    {
      name: 'unrelated query preserves duplicates',
      base: '/proxy?tenant=a&tenant=b',
      path: '/v1/messages',
      defaults: { limit: '2' },
      query: { after_id: 'x/y' },
      expected: '/proxy/v1/messages?tenant=a&tenant=b&limit=2&after_id=x%2Fy',
    },
    {
      name: 'absolute request URL',
      base: '/proxy?tenant=a',
      path: 'http://127.0.0.1:4010/other/messages?native=yes',
      expected: '/other/messages?native=yes',
    },
    {
      name: 'explicit removal',
      base: '/proxy?tenant=a&tenant=b&keep=a%20b',
      path: '/v1/messages',
      query: { tenant: undefined },
      expected: '/proxy/v1/messages?keep=a%20b',
    },
    {
      name: 'encoded names are matched for overrides',
      base: '/proxy?te%6Eant=a&tenant=b&keep=%2f',
      path: '/v1/messages',
      query: { tenant: 'new' },
      expected: '/proxy/v1/messages?keep=%2f&tenant=new',
    },
    {
      name: 'literal question mark names remain distinct from plain names',
      base: '/proxy?keep=yes&?tenant=keep&tenant=old',
      path: '/v1/messages',
      query: { tenant: 'new' },
      expected: '/proxy/v1/messages?keep=yes&?tenant=keep&tenant=new',
    },
    {
      name: 'literal question mark names are replaced only by the same name',
      base: '/proxy?keep=yes&?tenant=old&tenant=keep',
      path: '/v1/messages',
      query: { '?tenant': 'new' },
      expected: '/proxy/v1/messages?keep=yes&tenant=keep&%3Ftenant=new',
    },
    {
      name: 'a first literal question mark name retains its prefix',
      base: '/proxy??tenant=keep&tenant=old',
      path: '/v1/messages',
      query: { tenant: 'new' },
      expected: '/proxy/v1/messages??tenant=keep&tenant=new',
    },
    {
      name: 'path query overrides a literal question mark name without replacing a plain name',
      base: '/proxy?tenant=keep&?tenant=old',
      path: '/v1/messages??tenant=new&beta=true',
      expected: '/proxy/v1/messages?tenant=keep&?tenant=new&beta=true',
    },
    {
      name: 'path fragment stays out of the query and is kept',
      base: '/proxy?tenant=a&tenant=b',
      path: '/v1/messages?beta=true#section',
      hash: '#section',
      expected: '/proxy/v1/messages?tenant=a&tenant=b&beta=true',
    },
    {
      name: 'absolute request query retains a distinct question mark name',
      base: '/ignored',
      path: 'http://127.0.0.1:4010/messages?keep=yes&?tenant=keep&tenant=old',
      query: { tenant: 'new' },
      expected: '/messages?keep=yes&?tenant=keep&tenant=new',
    },
    {
      name: 'absolute request query replaces only the question mark name',
      base: '/ignored',
      path: 'http://127.0.0.1:4010/messages?keep=yes&?tenant=old&tenant=keep',
      query: { '?tenant': 'new' },
      expected: '/messages?keep=yes&tenant=keep&%3Ftenant=new',
    },
    {
      name: 'explicit query arrays retain native serialization',
      base: '/proxy?tenant=a&tenant=b',
      path: '/v1/messages',
      query: { values: ['x', 'y'] },
      expected: '/proxy/v1/messages?tenant=a&tenant=b&values%5B%5D=x&values%5B%5D=y',
    },
  ];

  test.each(cases)('$name', async ({ base, path, expected, hash, defaults, query }) => {
    const apiKey = 'sk-Query-Aa+Bb/Cc-SYNTHETIC';
    const model = 'Original-Model';
    const inputQuery = query ? { ...query } : undefined;
    let calls = 0;
    let capturedURL: URL | undefined;
    let capturedInit: RequestInit | undefined;
    const client = new Anthropic({
      baseURL: `http://127.0.0.1:4010${base}`,
      apiKey,
      defaultQuery: defaults,
      maxRetries: 0,
      fetch: async (input, init) => {
        calls++;
        capturedURL = new URL(input.toString());
        capturedInit = init;
        return new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });

    await expect(
      client.post(path, { body: { model, messages: [{ role: 'user', content: 'test' }] }, query }),
    ).resolves.toEqual({ ok: true });

    expect(calls).toEqual(1);
    expect(capturedURL?.origin).toEqual('http://127.0.0.1:4010');
    expect((capturedURL?.pathname ?? '') + (capturedURL?.search ?? '') + (capturedURL?.hash ?? '')).toEqual(
      expected + (hash ?? ''),
    );
    expect(capturedInit?.method).toEqual('POST');
    const headers = new Headers(capturedInit?.headers);
    expect(headers.get('authorization')).toEqual(`Bearer ${apiKey}`);
    expect(headers.get('anthropic-version')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      model,
      messages: [{ role: 'user', content: 'test' }],
    });
    expect(query).toEqual(inputQuery);
  });
});

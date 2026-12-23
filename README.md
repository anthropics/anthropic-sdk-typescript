# <img src=".github/logo.svg" alt="" width="32"> Anthropic SDK for TypeScript

[![NPM version](https://img.shields.io/npm/v/@anthropic-ai/sdk.svg)](https://npmjs.org/package/@anthropic-ai/sdk)

The Anthropic SDK for TypeScript provides access to the [Claude API](https://docs.anthropic.com/en/api/) from server-side TypeScript or JavaScript applications.

## Documentation

Full documentation is available at **[platform.claude.com/docs/en/api/sdks/typescript](https://platform.claude.com/docs/en/api/sdks/typescript)**.

## Installation

```sh
npm install @anthropic-ai/sdk
```

## Getting started

```js
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env['ANTHROPIC_API_KEY'], // This is the default and can be omitted
});

const message = await client.messages.create({
  max_tokens: 1024,
  messages: [{ role: 'user', content: 'Hello, Claude' }],
  model: 'claude-opus-5-6',
});

console.log(message.content);
```

## Credentials from another system

Pass at most one credential option (`apiKey`, `authToken`, `credentials`, `config`, or `profile`). Passing any of them skips reading `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` from the environment:

| Option | Header sent | Notes |
| --- | --- | --- |
| `apiKey` (string) | `X-Api-Key: <key>` | Static API key. |
| `apiKey` (function) | `Authorization: Bearer <token>` | Called once per HTTP attempt, including retries. |
| `authToken` | `Authorization: Bearer <token>` | Static bearer token. |
| `credentials` | `Authorization: Bearer <token>` | Wrapped in `TokenCache` (refreshes near expiry, retries once on `401`) and adds `anthropic-beta: oauth-2025-04-20`. |
| `config` / `profile` | `Authorization: Bearer <token>` | Resolves credentials and optional `baseURL` from SDK config/profile. |

Headers are merged in increasing priority order: client `authHeaders` / credential `extraHeaders`, `defaultHeaders` (and `ANTHROPIC_CUSTOM_HEADERS` unless `ignoreEnvironment: true`), then per-request `headers`. Setting a header value to `null` omits it. Requests are sent to `baseURL` (default `https://api.anthropic.com`) using the configured `fetch` implementation (standard `fetch` redirect behavior applies).

To send an API key in a different header instead of `X-Api-Key` or `Authorization`, explicitly omit `Authorization` with `null`:

```ts
const client = new Anthropic({
  apiKey: null,
  defaultHeaders: { 'X-Custom-Api-Key': 'my-key', Authorization: null },
});
```

To prevent the client from reading any `ANTHROPIC_*` environment variables (such as `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `ANTHROPIC_WEBHOOK_SIGNING_KEY`, `ANTHROPIC_LOG`, `ANTHROPIC_CUSTOM_HEADERS`, `ANTHROPIC_OPEN_TELEMETRY*`, or `ANTHROPIC_PROFILE`), set `ignoreEnvironment: true`:

```ts
const client = new Anthropic({
  apiKey: async () => getExternalBearerToken(),
  baseURL: 'https://example.com/v1',
  ignoreEnvironment: true,
});
```

## Requirements

TypeScript >= 5.0 is supported.

The following runtimes are supported:

- Node.js 20 LTS or later ([non-EOL](https://endoflife.date/nodejs)) versions.
- Deno v1.28.0 or higher.
- Bun 1.0 or later.
- Cloudflare Workers.
- Vercel Edge Runtime.
- Jest 28 or greater with the `"node"` environment (`"jsdom"` is not supported at this time).
- Nitro v2.6 or greater.
- Web browsers: disabled by default to avoid exposing your secret API credentials (see [API key best practices](https://support.anthropic.com/en/articles/9767949-api-key-best-practices-keeping-your-keys-safe-and-secure)). Enable browser support by explicitly setting `dangerouslyAllowBrowser` to `true`.

Note that React Native is not supported at this time.

If you are interested in other runtime environments, please open or upvote an issue.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

This project is licensed under the Apache License, Version 2.0. See the [LICENSE](LICENSE) file for details. Versions released before the change from the MIT License, and third-party contributions merged before it, remain under the MIT License. See [LICENSE-MIT](LICENSE-MIT).

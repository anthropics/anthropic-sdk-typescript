import Anthropic, { type Middleware } from '@anthropic-ai/sdk';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages';

export type JSONObject = Record<string, any>;

export const BETA = 'resumption-2026-10-08';
export const USER = { role: 'user' as const, content: 'hi' };

export const text = (value: string): JSONObject => ({ type: 'text', text: value });
const read = (id: string, path: string): JSONObject => ({
  type: 'tool_use',
  id,
  name: 'read',
  input: { path },
});

export const SEARCH = {
  type: 'server_tool_use',
  id: 'srvtoolu_1',
  name: 'web_search',
  input: { query: 'q' },
};
export const THINKING = { type: 'thinking', thinking: 'plan', signature: 'S' };
export const A = read('a', 'one');
export const B = read('b', 'two-two');
export const LONG = text('Take three steps.');

type ReplyOptions = {
  token?: string;
  /** Cuts the last block off after this many characters */
  cut?: number;
  /** How many characters of the first block repeat earlier output */
  replayed?: number;
  model?: string;
  iterations?: JSONObject[];
  container?: { id: string };
};

/** One scripted response, as JSON or as a stream. */
export class Reply {
  #stop: JSONObject;
  #blocks: JSONObject[];
  #options: ReplyOptions;

  constructor(stopReason: string, blocks: JSONObject[], options: ReplyOptions = {}) {
    this.#blocks = blocks;
    this.#options = options;
    const resumption = options.token ? { type: 'available', token: options.token } : null;
    this.#stop = {
      stop_reason: stopReason,
      stop_sequence: null,
      stop_details: { type: stopReason, resumption },
      container: options.container,
    };
  }

  message(n: number, model: string): JSONObject {
    const { cut } = this.#options;
    const content = [...this.#blocks];
    const incomplete_content: JSONObject[] = [];
    if (cut !== undefined) {
      const block = content.pop()!;
      const { id, input, signature, ...rest } = block;
      incomplete_content.push({
        ...rest,
        ...(id && { tool_use_id: id }),
        type: `incomplete_${block['type']}`,
        [deltaField(block)]: streamedText(block).slice(0, cut),
      });
    }
    const usage = { input_tokens: 10, output_tokens: 5, iterations: this.#options.iterations };
    return {
      ...envelope(n, this.#options.model ?? model),
      ...this.#stop,
      content,
      incomplete_content,
      usage,
    };
  }

  events(n: number, model: string): JSONObject[] {
    const { cut, replayed = 0, iterations } = this.#options;
    return [
      { type: 'message_start', message: envelope(n, this.#options.model ?? model) },
      ...this.#blocks.flatMap((block, index) => {
        const isCut = cut !== undefined && index === this.#blocks.length - 1;
        const value = streamedText(block).slice(0, isCut ? cut : undefined);
        const split = index === 0 ? replayed : 0;
        const parts: Parts = [
          [value.slice(0, split), true],
          [value.slice(split), false],
        ];
        return blockEvents(index, block, parts, { incomplete: isCut });
      }),
      { type: 'message_delta', delta: this.#stop, usage: { output_tokens: 5, iterations } },
      { type: 'message_stop' },
    ];
  }
}

export const timeout = (token: string, blocks = [text('a')], options: ReplyOptions = {}) =>
  new Reply('server_timeout', blocks, { token, ...options });

export const done = (blocks = [text('end')], options: ReplyOptions = {}) =>
  new Reply('end_turn', blocks, options);

export const assistant = (...content: JSONObject[]) => [{ role: 'assistant', content }];

const envelope = (n: number, model: string): JSONObject => ({
  id: `m${n}`,
  type: 'message',
  role: 'assistant',
  model,
  content: [],
  incomplete_content: [],
  stop_reason: null,
  stop_sequence: null,
  stop_details: null,
  usage: { input_tokens: 10, output_tokens: 1 },
});

const deltaField = (block: JSONObject): string => ('input' in block ? 'partial_json' : block['type']);

const streamedText = (block: JSONObject): string =>
  'input' in block ? JSON.stringify(block['input']) : block[block['type']] ?? '';

type Parts = Array<[value: string, replayed: boolean]>;

function blockEvents(
  index: number,
  block: JSONObject,
  parts: Parts,
  { incomplete = false } = {},
): JSONObject[] {
  const field = deltaField(block);
  const start = { ...block };
  if ('input' in block) start['input'] = {};
  else if (field in block) start[field] = '';
  if ('signature' in block) start['signature'] = '';
  const delta = (delta: JSONObject, replayed = false) => ({
    type: 'content_block_delta',
    index,
    replayed,
    delta,
  });
  return [
    { type: 'content_block_start', index, content_block: start },
    ...parts.flatMap(([value, replayed]) =>
      (value.match(/.{1,4}/g) ?? []).map((chunk) =>
        delta({ type: 'input' in block ? 'input_json_delta' : `${field}_delta`, [field]: chunk }, replayed),
      ),
    ),
    ...('signature' in block && !incomplete ?
      [delta({ type: 'signature_delta', signature: block['signature'] })]
    : []),
    { type: 'content_block_stop', index, incomplete },
  ];
}

export const apiError = (status: number, type = 'api_error') =>
  Response.json(
    { type: 'error', error: { type, message: 'x' } },
    { status, headers: { 'retry-after-ms': '1' } },
  );

export const toSSE = (events: JSONObject[]) =>
  events.map((event) => `event: ${event['type']}\ndata: ${JSON.stringify(event)}\n\n`).join('');

type Step = Reply | Response | Error;

/** Answers each request with the next of `steps`. */
export class Server {
  readonly bodies: JSONObject[] = [];
  readonly headers: Headers[] = [];
  readonly signals: AbortSignal[] = [];
  #steps: Step[];
  maxRetries = 2;

  constructor(...steps: Step[]) {
    this.#steps = steps;
  }

  client(...middleware: Middleware[]): Anthropic {
    return new Anthropic({ apiKey: 'k', middleware, maxRetries: this.maxRetries, fetch: this.fetch });
  }

  fetch = async (_url: unknown, init?: any): Promise<Response> => {
    const body = JSON.parse(init.body);
    const n = this.bodies.push(body);
    this.headers.push(new Headers(init.headers));
    this.signals.push(init.signal);
    init.signal.throwIfAborted();
    const step = this.#steps.shift()!;
    if (step instanceof Error) throw step;
    if (step instanceof Response) return step;
    const headers = { 'request-id': `r${n}` };
    if (!body.stream) return Response.json(step.message(n, body.model), { headers });
    return new Response(toSSE(step.events(n, body.model)), {
      headers: { ...headers, 'content-type': 'text/event-stream' },
    });
  };

  /** The token and the messages after the first of each request but the first. */
  get resumes(): Array<[token: string | undefined, messages: JSONObject[]]> {
    return this.bodies.slice(1).map((body) => [body['resumption'].token, body['messages'].slice(1)]);
  }
}

export const tokenOf = (message: BetaMessage) => (message.stop_details as JSONObject)['resumption']?.token;

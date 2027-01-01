import {
  APIUserAbortError,
  AuthenticationError,
  betaAutoResumeMiddleware,
  type Middleware,
} from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import type {
  BetaMessageThread,
  BetaMessageThreadSendParams,
} from '@anthropic-ai/sdk/lib/threads/BetaMessageThread';
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages';
import {
  A,
  B,
  BETA,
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
  tokenOf,
  type JSONObject,
} from './helpers';

const WITH_TOKEN = { messages: [USER], resumption: { type: 'enabled', token: 'T0' } };
const BY_HAND = { betas: [BETA], resumption: { type: 'enabled' } };
const autoResume = (maxResumes: number) => betaAutoResumeMiddleware({ maxResumes });

const newThread = (server: Server, params: JSONObject, ...middleware: Middleware[]): BetaMessageThread =>
  server.client(...middleware).beta.messages.thread({ model: 'm', max_tokens: 8000, ...params });

const readTool = (ran: string[]) =>
  betaTool({
    name: 'read',
    description: '',
    inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    run: ({ path }) => {
      ran.push(path);
      return 'ok';
    },
  });

/** Runs a tool runner with a `read` tool to its end, and returns the paths that were read. */
async function runTools(server: Server, params: JSONObject, ...middleware: Middleware[]): Promise<string[]> {
  const ran: string[] = [];
  const read = readTool(ran);
  await server
    .client(...middleware)
    .beta.messages.toolRunner({ model: 'm', max_tokens: 8000, messages: [USER], tools: [read], ...params })
    .runUntilDone();
  return ran;
}

describe.each([
  ['send', false],
  ['stream', true],
])('%s', (_name, stream) => {
  const send = (
    thread: BetaMessageThread,
    message?: typeof USER,
    params: JSONObject = {},
  ): Promise<BetaMessage> =>
    stream ? thread.stream(message, params).finalMessage() : thread.send(message, params);

  test('an empty send continues past the cap', async () => {
    const server = new Server(timeout('T1'), timeout('T2', [text('b')]), timeout('T3', [text('c')]), done());
    const thread = newThread(server, {}, autoResume(1));
    const first = await send(thread, USER, { speed: 'fast' });
    expect([first.id, tokenOf(first)]).toEqual(['m2', 'T2']);
    expect((await send(thread)).content).toEqual([text('c'), text('end')]);
    expect(server.bodies.map((body) => [body['speed'], body['thread'].previous_message_id])).toEqual([
      ['fast', undefined],
      ['fast', 'm1'],
      ['fast', 'm2'],
      ['fast', 'm3'],
    ]);
  });

  test('a call starts over after an automatic resume fails', async () => {
    const stop = timeout('T1', [A, B], { cut: 5, container: { id: 'c' } });
    const server = new Server(stop, apiError(401), done());
    const thread = newThread(server, {}, autoResume(3));
    await expect(send(thread, USER, { system: 'A' })).rejects.toThrow(AuthenticationError);
    expect(thread.messages).toHaveLength(stream ? 2 : 0);
    await send(thread, stream ? undefined : USER);
    expect(server.bodies[2]).toEqual({ ...server.bodies[0], container: 'c' });
  });

  test.each([
    ['is sent with a retry', undefined, undefined, 'T0'],
    ['is not sent with a new message', undefined, USER, undefined],
    ['is not sent again if the call had a message', USER, USER, undefined],
  ])("after an automatic resume fails, the thread's token %s", async (_name, first, second, token) => {
    const server = new Server(timeout('T1'), apiError(401), done());
    const thread = newThread(server, WITH_TOKEN, autoResume(3));
    await expect(send(thread, first)).rejects.toThrow(AuthenticationError);
    await send(thread, second);
    expect(server.bodies.map((body) => body['resumption'].token)).toEqual(['T0', 'T1', token]);
  });

  test('a thread that is lost again on a resume stops threading', async () => {
    const error = { type: 'not_found_error', message: 'x', details: { error_code: 'thread_not_found' } };
    const lost = () => Response.json({ type: 'error', error }, { status: 404 });
    const server = new Server(timeout('T1'), lost(), timeout('T2'), lost(), done());
    const thread = newThread(server, { ...BY_HAND, unsupportedRequestBehavior: 'continue_unthreaded' });
    await send(thread, USER);
    await send(thread);
    await send(thread);
    expect(server.bodies[4]).not.toHaveProperty('thread');
    expect(server.bodies[4]).toHaveProperty('resumption.token', 'T2');
  });

  test('a tool runner runs the calls of the whole turn', async () => {
    const server = new Server(
      timeout('T1', [A, B], { cut: 5 }),
      new Reply('tool_use', [B], { replayed: 5 }),
      done(),
    );
    expect(await runTools(server, { stream }, autoResume(3))).toEqual(['one', 'two-two']);
  });

  test('a tool runner given a token runs the calls of the paused turn', async () => {
    const server = new Server(new Reply('tool_use', [B]), done());
    const messages = [USER, ...assistant(A)];
    const resumption = { type: 'enabled', token: 'T' };
    expect(await runTools(server, { ...BY_HAND, messages, resumption, stream })).toEqual(['one', 'two-two']);
  });
});

test('a thread stream left after a resume keeps the text so far', async () => {
  const server = new Server(timeout('T1'), done([text('b'), text('c')]), done());
  const thread = newThread(server, {}, autoResume(3));
  for await (const event of thread.stream(USER)) {
    if (event.type === 'content_block_delta' && 'text' in event.delta && event.delta.text === 'b') break;
  }
  await thread.send(USER);
  expect(server.bodies[2]).toMatchObject({
    thread: { type: 'create' },
    messages: [USER, ...assistant(text('a'), text('b')), USER],
  });
});

test('a message after a stream that was left early goes without the token', async () => {
  const server = new Server(done(), done(), done());
  const thread = newThread(server, { resumption: { type: 'enabled', token: 'T' } });
  for await (const event of thread.stream(USER)) if (event.type === 'content_block_delta') break;
  for await (const event of thread.stream()) if (event.type === 'content_block_delta') break;
  await thread.send(USER);
  expect(server.bodies.map((body) => body['resumption'].token)).toEqual(['T', 'T', undefined]);
});

test.each([
  ['is sent with a new message', [USER], undefined, 'system'],
  ['waits for the resume', [], 'T', 'assistant'],
])('a tool change after a stream that was left early %s', async (_name, appended, token, lastRole) => {
  const server = new Server(done(), done());
  const messages = [USER, ...assistant(text('a'))];
  const thread = newThread(server, { messages, resumption: { type: 'enabled', token: 'T' } });
  for await (const event of thread.stream()) if (event.type === 'content_block_delta') break;
  for (const message of appended) thread.append(message);
  const runner = thread.toolRunner();
  runner.addTools(readTool([]));
  await runner;
  expect(server.bodies[1]!['resumption'].token).toBe(token);
  expect(server.bodies[1]!['messages'].at(-1).role).toBe(lastRole);
});

test('a resumed reply that is appended with the id of its first response is not sent again', async () => {
  const server = new Server(timeout('T1'), done(), done());
  const thread = newThread(server, {}, autoResume(3));
  const reply = await thread.stream(USER).finalMessage();
  thread.append({ ...reply, id: 'm1' });
  await thread.send(USER);
  expect(server.bodies[2]!['messages']).toEqual([USER]);
});

test('a message with the content of the last reply and another id is sent', async () => {
  const server = new Server(done(), done());
  const thread = newThread(server, {});
  const reply = await thread.send(USER);
  thread.append({ ...reply, id: 'other' });
  await thread.send(USER);
  expect(server.bodies[1]!['messages']).toHaveLength(2);
});

test('a resumption set during an automatic resume is kept when the stream is left', async () => {
  const thread = newThread(new Server(timeout('T1', [A]), done()), WITH_TOKEN, autoResume(3));
  const stream = thread.stream().on('text', () => {
    thread.update({ resumption: { type: 'disabled' } });
    stream.abort();
  });
  await stream.emitted('abort');
  expect(thread.params.resumption).toEqual({ type: 'disabled' });
});

test("a fork with a new message compacts and drops the thread's token after a failed resume", async () => {
  const summary = new Reply('compaction', [{ type: 'compaction', content: 's' }]);
  const server = new Server(timeout('T1'), apiError(401), summary, done());
  const thread = newThread(server, WITH_TOKEN, autoResume(3));
  await expect(thread.send()).rejects.toThrow(AuthenticationError);
  thread.append(USER);
  const runner = thread.fork().toolRunner();
  runner.compactBeforeNextTurn();
  await runner;
  expect(server.bodies[2]).toHaveProperty('compaction');
  expect(server.bodies.map((body) => body['resumption'].token)).toEqual(['T0', 'T1', undefined, undefined]);
});

test.each([
  ['drops', 'enabled', BY_HAND, [], []],
  ['drops', 'automatic', {}, [autoResume(3)], []],
  ['keeps', 'not set', {}, [], assistant(text('a'))],
  ['keeps', 'disabled', { resumption: { type: 'disabled' } }, [autoResume(3)], assistant(text('a'))],
  ['keeps', 'null', { resumption: null }, [autoResume(3)], assistant(text('a'))],
])('a tool change %s a partial reply if resumption is %s', async (_does, _is, params, middleware, kept) => {
  const server = new Server(done([text('a')]), done());
  const thread = newThread(server, params, ...middleware);
  const stream = thread.stream(USER).on('text', () => stream.abort());
  await stream.emitted('abort');
  const runner = thread.toolRunner();
  runner.addTools(readTool([]));
  await runner;
  expect(server.bodies[1]!['messages']).toMatchObject([USER, ...kept, { role: 'system' }]);
});

test('a pause with no token keeps the betas of its request', async () => {
  const server = new Server(new Reply('pause_turn', [SEARCH]), done());
  const thread = newThread(server, {});
  await thread.send(USER, BY_HAND as JSONObject);
  await thread.send();
  expect(server.bodies[1]!['resumption']).toEqual({ type: 'disabled' });
  expect(server.headers[1]!.get('anthropic-beta')).toContain(BETA);
});

const EAGER = { stream: true, runToolsEagerly: true };

test.each([EAGER, {}])('a call that ran eagerly is not run again by a new runner with %j', async (params) => {
  const server = new Server(timeout('T', [A, B], { cut: 5 }), new Reply('tool_use', [B]), done());
  const ran: string[] = [];
  const thread = newThread(server, { messages: [USER], tools: [readTool(ran)] }, autoResume(0));
  await thread.toolRunner(EAGER);
  expect(ran).toEqual(['one']);
  await thread.toolRunner(params);
  expect(ran).toEqual(['one', 'two-two']);
});

test('a call that ran eagerly is not run again by a fork', async () => {
  const server = new Server(timeout('T', [A, B]), new Reply('tool_use', []), done());
  const ran: string[] = [];
  const thread = newThread(server, { ...BY_HAND, messages: [USER], tools: [readTool(ran)] });
  await thread.toolRunner(EAGER);
  await thread.fork().toolRunner();
  expect(ran).toEqual(['one', 'two-two']);
});

test('a stream aborted between responses throws APIUserAbortError', async () => {
  const abort = new AbortController();
  const shouldResume = async () => {
    abort.abort();
    return true;
  };
  const thread = newThread(new Server(timeout('T')), {}, betaAutoResumeMiddleware({ shouldResume }));
  await expect(thread.stream(USER, {}, { signal: abort.signal }).done()).rejects.toThrow(APIUserAbortError);
});

const NOT_RUN = { content: 'The tool call was not run.', is_error: true };

test.each([
  ['a break', NOT_RUN, []],
  ['an abort', NOT_RUN, []],
  ['a failed stream', NOT_RUN, []],
  ['the end of the loop body', { content: 'ok' }, ['one']],
])('a new runner answers a held call after %s', async (ending, result, expected) => {
  const resumed = ending === 'a failed stream' ? apiError(401) : timeout('T2');
  const server = new Server(timeout('T1', [A]), resumed, new Reply('tool_use', []), done());
  const ran: string[] = [];
  const thread = newThread(server, { ...BY_HAND, tools: [readTool(ran)] });
  await thread.send(USER);
  try {
    for await (const stream of thread.toolRunner({ stream: true, runToolsEagerly: true })) {
      if (ending === 'an abort') stream.on('text', () => stream.abort());
      await stream.done();
      if (ending === 'a break') break;
    }
  } catch {}
  await thread.toolRunner();
  expect(server.bodies[3]!['messages'][0].content).toEqual([
    { type: 'tool_result', tool_use_id: 'a', ...result },
  ]);
  expect(ran).toEqual(expected);
});

test('a held call is not run when the resume that was left is sent again and repeats it', async () => {
  const resumed = new Reply('tool_use', [A, text('a')], { replayed: 5 });
  const server = new Server(timeout('T', [A], { cut: 5 }), resumed, resumed, done());
  const ran: string[] = [];
  const thread = newThread(server, { ...BY_HAND, tools: [readTool(ran)] });
  await thread.send(USER);
  const runner = thread.toolRunner({ stream: true, runToolsEagerly: true });
  for await (const stream of runner) {
    runner.deferToolCall('a');
    for await (const event of stream) if (event.type === 'content_block_stop') break;
    break;
  }
  await thread.toolRunner(EAGER);
  expect(server.bodies[3]!['messages'].at(-1)).toMatchObject({ content: [NOT_RUN] });
  expect(ran).toEqual([]);
});

test("a new runner's generateToolResponse() knows a stopped turn's calls after another request failed", async () => {
  const server = new Server(timeout('T', [A, B]), apiError(401));
  const ran: string[] = [];
  const thread = newThread(server, { ...BY_HAND, messages: [USER], tools: [readTool(ran)] });
  const runner = thread.toolRunner({ stream: true, runToolsEagerly: true });
  for await (const stream of runner) {
    runner.deferToolCall('b');
    await stream.done();
    break;
  }
  await expect(thread.send(USER)).rejects.toThrow(AuthenticationError);
  expect(await thread.toolRunner().generateToolResponse()).toMatchObject({
    content: [{ content: 'ok' }, NOT_RUN],
  });
  expect(ran).toEqual(['one']);
});

test('a call run by generateToolResponse() is not run again once the turn is resumed', async () => {
  const server = new Server(timeout('T', [A, B], { cut: 5 }), new Reply('tool_use', [B]), done());
  const ran: string[] = [];
  const thread = newThread(server, { ...BY_HAND, messages: [USER], tools: [readTool(ran)] });
  const runner = thread.toolRunner();
  for await (const _ of runner) await runner.generateToolResponse();
  await thread.toolRunner();
  expect(ran).toEqual(['one', 'two-two']);
});

test.each([EAGER, {}])(
  'a toolset call aborted with %j runs again once the turn is resumed',
  async (params) => {
    const call = { ...A, name: 'navigate', toolset_name: 'browser' };
    const server = new Server(timeout('T', [call, text('a')]), new Reply('tool_use', [B]), done());
    const abort = new AbortController();
    const run = vi
      .fn(async () => 'ok')
      .mockImplementationOnce(async () => {
        await vi.waitFor(() => expect(thread.messages).toHaveLength(2));
        abort.abort();
        throw new Error();
      });
    const tools = [readTool([]), { type: 'browser_toolset_20260801', run }];
    const thread = newThread(server, { ...BY_HAND, messages: [USER], tools });
    const runner = thread.toolRunner(params, { signal: abort.signal });
    for await (const _ of runner) if (params !== EAGER) await runner.generateToolResponse().catch(() => {});
    await thread.toolRunner();
    expect(run).toHaveBeenCalledTimes(2);
  },
);

test("a new runner's generateToolResponse() runs an aborted toolset call again", async () => {
  const server = new Server(new Reply('tool_use', [{ ...A, name: 'navigate', toolset_name: 'browser' }]));
  const abort = new AbortController();
  const run = vi
    .fn(async () => 'ok')
    .mockImplementationOnce(async () => {
      abort.abort();
      throw new Error();
    });
  const tools = [{ type: 'browser_toolset_20260801', run }];
  const thread = newThread(server, { ...BY_HAND, messages: [USER], tools });
  await expect(thread.toolRunner({}, { signal: abort.signal }).runUntilDone()).rejects.toThrow('aborted');
  await thread.toolRunner().generateToolResponse();
  expect(run).toHaveBeenCalledTimes(2);
});

test.each([
  ['skips the calls before a fallback', [text('a')], [A, { type: 'fallback' }, B], ['two-two']],
  ['runs the calls from before a resume', [A], [B], ['one', 'two-two']],
])('a tool runner whose loop pushes the reply %s', async (_name, paused, resumed, expected) => {
  const server = new Server(timeout('T', paused), new Reply('tool_use', resumed), done());
  const ran: string[] = [];
  const thread = newThread(server, { ...BY_HAND, tools: [readTool(ran)] });
  await thread.send(USER);
  const runner = thread.toolRunner();
  for await (const { role, content, stop_reason } of runner) {
    if (stop_reason === 'tool_use') runner.pushMessages({ role, content });
  }
  expect(ran).toEqual(expected);
});

test('an update during a turn does not change the request that resumes it', async () => {
  const server = new Server(timeout('T'), done(), done());
  const thread = newThread(server, {}, autoResume(3));
  const reply = thread.send(USER);
  thread.update({ model: 'other' });
  await reply;
  await thread.send(USER);
  expect(server.bodies.map((body) => body['model'])).toEqual(['m', 'm', 'other']);
});

describe.each<[string, (thread: BetaMessageThread) => PromiseLike<BetaMessage>]>([
  ['send()', (thread) => thread.send()],
  ['a fork', (thread) => thread.fork().send()],
  ['a tool runner', (thread) => thread.toolRunner()],
])('a turn resumed by %s', (_name, resume) => {
  test("takes only a later update() over the earlier call's params", async () => {
    const server = new Server(timeout('T'), done());
    const thread = newThread(server, { ...BY_HAND, max_tokens: 8000 });
    thread.update({ speed: 'standard' });
    await thread.send(USER, { max_tokens: 9000, speed: 'fast' });

    thread.update({ max_tokens: 8000 });
    await resume(thread);

    expect(server.bodies[1]).toMatchObject({ max_tokens: 8000, speed: 'fast', resumption: { token: 'T' } });
  });

  test('keeps a container id that was set after the stop', async () => {
    const server = new Server(timeout('T', [], { container: { id: 'stopped' } }), done());
    const thread = newThread(server, BY_HAND);
    await thread.send(USER);

    thread.update({ container: 'named' });
    await resume(thread);

    expect(server.bodies[1]).toMatchObject({ container: 'named', resumption: { token: 'T' } });
  });
});

describe.each<[string, (thread: BetaMessageThread, options?: JSONObject) => PromiseLike<BetaMessage>]>([
  ['send()', (thread, options) => thread.send(undefined, {}, options)],
  ['stream()', (thread, options) => thread.stream(undefined, {}, options).finalMessage()],
  ['a tool runner', (thread, options) => thread.toolRunner({}, options)],
])('the headers of %s', (_name, call) => {
  const as = (user: string) => ({ headers: { 'x-user': user } });
  const users = (server: Server) => server.headers.map((headers) => headers.get('x-user'));

  test('carry over to a resume, without the signal, but not to a new message', async () => {
    const server = new Server(timeout('T1'), timeout('T2'), timeout('T3'), timeout('T4'), done());
    const thread = newThread(server, { messages: [USER] }, autoResume(1));
    thread.update({}, as('thread'));
    const controller = new AbortController();
    await call(thread, { ...as('call'), signal: controller.signal });
    controller.abort();

    await call(thread);
    await thread.send(USER);

    expect(users(server)).toEqual(['call', 'call', 'call', 'call', 'thread']);
    expect(server.bodies.filter((body) => 'headers' in body)).toEqual([]);
  });

  test("follow an in-place edit of the thread's when the call passed none", async () => {
    const server = new Server(timeout('T'), done());
    const thread = newThread(server, { ...BY_HAND, messages: [USER] });
    const options = as('old');
    thread.update({}, options);
    await call(thread);

    options.headers['x-user'] = 'new';
    await call(thread);

    expect(users(server)).toEqual(['old', 'new']);
  });

  test('are replaced by those of the resuming call or a later update()', async () => {
    const server = new Server(timeout('T1'), timeout('T2'), done());
    const thread = newThread(server, { ...BY_HAND, messages: [USER] });
    await call(thread, as('call'));

    await call(thread, as('resume'));
    thread.update({}, as('update'));
    await call(thread);

    expect(users(server)).toEqual(['call', 'resume', 'update']);
  });
});

test('a tool runner resends a request with the headers it first had', async () => {
  const error = { details: { error_code: 'thread_unsupported_request' } };
  const server = new Server(Response.json({ error }, { status: 400 }), done());
  const headers = { 'x-user': 'first' };

  await server
    .client((request, next) => {
      headers['x-user'] = 'second';
      return next(request);
    })
    .beta.messages.toolRunner({ model: 'm', max_tokens: 8000, messages: [USER], tools: [] }, { headers });

  expect(server.headers.map((sent) => sent.get('x-user'))).toEqual(['first', 'first']);
});

test("a call's mcp_servers carry over to a resume but not to a new message", async () => {
  const server = new Server(timeout('T1'), timeout('T2'), done());
  const thread = newThread(server, BY_HAND);
  const mcp_servers = [
    { type: 'url' as const, name: 'docs', url: 'https://example.com', authorization_token: 'secret' },
  ];
  await thread.send(USER, { mcp_servers });

  await thread.send();
  await thread.send(USER);

  expect(server.bodies.map((body) => body['mcp_servers'])).toEqual([mcp_servers, mcp_servers, undefined]);
});

test("a pause with no token is resumed without the earlier call's fallback credit token", async () => {
  const server = new Server(new Reply('pause_turn', [SEARCH]), done());
  const thread = newThread(server, { betas: [BETA] });
  await thread.send(USER, { fallback_credit_token: 'credit' });

  await thread.send();

  expect(server.bodies.map((body) => body['fallback_credit_token'])).toEqual(['credit', undefined]);
});

test("a resume takes what setMessagesParams() changed over the earlier call's params", async () => {
  const server = new Server(timeout('T'), done());
  const thread = newThread(server, BY_HAND);
  await thread.send(USER, { max_tokens: 9000, model: 'other' });
  const runner = thread.toolRunner();

  runner.setMessagesParams((params) => ({ ...params, max_tokens: 10000 }));
  await runner;

  expect(server.bodies[1]).toMatchObject({ max_tokens: 10000, model: 'other', resumption: { token: 'T' } });
});

test('a resume leaves out a param that setMessagesParams() removed', async () => {
  const server = new Server(timeout('T'), done());
  const thread = newThread(server, { ...BY_HAND, service_tier: 'auto' });
  await thread.send(USER, { service_tier: 'standard_only' });
  const runner = thread.toolRunner();

  runner.setMessagesParams(({ service_tier, ...params }) => params);
  await runner;

  expect(server.bodies.map((body) => body['service_tier'])).toEqual(['standard_only', undefined]);
});

test.each(['update', 'setMessagesParams'])('a resume takes the tools that %s() changed', async (method) => {
  const server = new Server(timeout('T'), done());
  const thread = newThread(server, { ...BY_HAND, messages: [USER], tools: [readTool([])] });
  await thread.toolRunner();
  const fork = thread.fork();
  const tools = [{ ...readTool([]), cache_control: { type: 'ephemeral' as const } }];

  if (method === 'update') fork.update({ tools });
  else fork.toolRunner().setMessagesParams((params) => ({ ...params, tools }));
  await fork.send();

  expect(server.bodies[1]).toMatchObject({
    tools: [{ cache_control: { type: 'ephemeral' } }],
    resumption: { token: 'T' },
  });
});

test("send() resumes a tool runner's turn after an update() to equal tools", async () => {
  const server = new Server(timeout('T'), done());
  const tool = { ...readTool([]), calls: 0 };
  const thread = newThread(server, { ...BY_HAND, messages: [USER], tools: [tool] });
  await thread.toolRunner();

  thread.update({ tools: [tool] });
  await thread.send();

  expect(server.resumes).toEqual([['T', []]]);
});

const SKILLS = [{ type: 'anthropic' as const, skill_id: 'pdf' }];

test.each([
  ['stopped', SKILLS],
  [{ id: 'stopped' }, SKILLS],
  [{ id: 'stopped', skills: [] }, []],
])('a resume after an update() to the container %j sends the skills %j', async (container, skills) => {
  const server = new Server(timeout('T', [], { container: { id: 'stopped' } }), done());
  const thread = newThread(server, BY_HAND);
  await thread.send(USER, { container: { skills: SKILLS } });

  thread.update({ container });
  await thread.send();

  expect(server.bodies[1]!['container']).toEqual({ skills, id: 'stopped' });
});

test.each<
  [BetaMessageThreadSendParams, BetaMessageThreadSendParams, BetaMessageThreadSendParams['container']]
>([
  [{}, {}, { skills: SKILLS, id: 'stopped' }],
  [{ container: { skills: [] } }, { container: { skills: [] } }, { skills: SKILLS, id: 'stopped' }],
  [{ container: 'earlier' }, { container: { id: 'earlier', skills: [] } }, { skills: SKILLS, id: 'stopped' }],
  [{}, { container: 'named' }, 'named'],
])('setMessagesParams() from %j to %j resumes with the container %j', async (before, after, expected) => {
  const server = new Server(timeout('T', [], { container: { id: 'stopped' } }), done());
  const thread = newThread(server, { ...BY_HAND, ...before });
  await thread.send(USER, { container: { skills: SKILLS } });
  const runner = thread.toolRunner();

  runner.setMessagesParams(({ container, ...params }) => ({ ...params, ...after }));
  await runner;

  expect(server.bodies[1]!['container']).toEqual(expected);
});

test("a resume keeps the earlier call's params that setMessagesParams() only copied", async () => {
  const server = new Server(timeout('T1'), timeout('T2'), done());
  const tool = { ...readTool([]), calls: BigInt(0) };
  const thread = newThread(server, { ...BY_HAND, messages: [USER], tools: [tool], metadata: {} });
  const runner = thread.toolRunner();
  await runner;
  await thread.send(undefined, { metadata: { user_id: 'a' } });

  runner.setMessagesParams((params) => ({ ...params, tools: [{ ...tool }], metadata: {} }));
  await thread.send();

  expect(server.bodies[2]).toMatchObject({ metadata: { user_id: 'a' }, resumption: { token: 'T2' } });
});

test('an update() of a fork changes only the resume of the fork', async () => {
  const server = new Server(timeout('T'), done(), done());
  const thread = newThread(server, BY_HAND);
  await thread.send(USER, { max_tokens: 9000 });
  const fork = thread.fork();

  fork.update({ max_tokens: 10000 });
  await fork.send();
  await thread.send();

  expect(server.bodies.slice(1)).toMatchObject([{ max_tokens: 10000 }, { max_tokens: 9000 }]);
});

test('an update() during a call applies once a later call resumes the turn', async () => {
  const server = new Server(timeout('T1'), timeout('T2'), done());
  const thread = newThread(server, {}, autoResume(1));
  const reply = thread.send(USER, { max_tokens: 9000 });

  thread.update({ max_tokens: 10000 });
  await reply;
  await thread.send();

  expect(server.bodies.slice(1)).toMatchObject([{ max_tokens: 9000 }, { max_tokens: 10000 }]);
});

test.each<[BetaMessageThreadSendParams, BetaMessageThreadSendParams['container']]>([
  [{ container: 'named' }, 'named'],
  [{ container: { id: 'named' } }, { id: 'named' }],
  [{ container: { skills: [] } }, { skills: [], id: 'stopped' }],
  [{}, 'stopped'],
])('a resume with %j sends the container %j', async (params, expected) => {
  const server = new Server(timeout('T', [], { container: { id: 'stopped' } }), done());
  const thread = newThread(server, { ...BY_HAND, container: 'earlier' });
  await thread.send(USER);

  await thread.send(undefined, params);

  expect(server.bodies[1]!['container']).toEqual(expected);
});

test.each([{}, { stream: true }, EAGER])(
  'a thread keeps its runnable tools when send() resumes the turn of a tool runner with %j',
  async (settings) => {
    const server = new Server(timeout('T'), done());
    const tools = [{ ...readTool([]), calls: 0 }];
    const thread = newThread(server, { ...BY_HAND, messages: [USER], tools });
    await thread.toolRunner(settings);
    const fork = thread.fork();
    await fork.send();
    expect(fork.params.tools).toEqual(tools);
    expect(server.bodies[1]!['tools']).toEqual(server.bodies[0]!['tools']);
  },
);

test.each([
  ['with a token', timeout('T'), { token: 'T' }],
  ['with no token', new Reply('pause_turn', [SEARCH]), { type: 'disabled' }],
])('a tool change waits until a new tool runner has resumed a turn %s', async (_name, paused, resumption) => {
  const server = new Server(paused, new Reply('tool_use', [A]), done());
  const thread = newThread(server, BY_HAND);
  await thread.send(USER);
  const runner = thread.toolRunner();
  runner.addTools(readTool([]));
  await runner;
  expect(server.bodies.slice(1)).toMatchObject([
    { resumption, messages: [] },
    { messages: [{ role: 'user' }, { role: 'system' }] },
  ]);
});

test.each([
  ['tool change', { messages: [{ role: 'user' }, { role: 'system' }] }],
  ['compaction', { compaction: { type: 'summarize' } }],
])('a %s waits for a paused turn that the loop body pushes', async (change, expected) => {
  const server = new Server(new Reply('pause_turn', [SEARCH]), new Reply('tool_use', [A]), done(), done());
  const runner = newThread(server, { messages: [USER] }).toolRunner();
  for await (const { role, content, stop_reason } of runner) {
    if (stop_reason !== 'pause_turn') continue;
    runner.pushMessages({ role, content });
    if (change === 'compaction') runner.compactBeforeNextTurn();
    else runner.addTools(readTool([]));
  }
  expect(server.bodies.slice(1, 3)).toMatchObject([{ messages: [] }, expected]);
});

test.each([
  ['retries a resume sends its token again', false, [], 'enabled', ['T1', 'T1'], []],
  ['retries a resume at the limit sends it again', false, [autoResume(0)], 'enabled', ['T1', 'T1'], []],
  ['pushes a stopped reply sends its token', true, [], 'enabled', ['T1', 'T2'], []],
  ['pushes a reply at the limit stops', true, [autoResume(0)], 'enabled', ['T1'], []],
  ['disables resumption answers the calls', false, [], 'disabled', ['T1', undefined], ['one']],
] as const)('a tool runner whose loop %s', async (_name, pushes, middleware, type, tokens, expected) => {
  const server = new Server(timeout('T1', [A]), timeout('T2', [B]), timeout('T3'));
  const ran: string[] = [];
  const thread = newThread(server, { ...BY_HAND, tools: [readTool(ran)] }, ...middleware);
  await thread.send(USER);
  const runner = thread.toolRunner();
  for await (const message of runner) {
    if (tokenOf(message) !== 'T2') continue;
    if (pushes) runner.pushMessages({ role: message.role, content: message.content });
    else runner.setMessagesParams({ ...runner.params, resumption: { type } });
  }
  expect(server.resumes.map(([token]) => token)).toEqual(tokens);
  expect(ran).toEqual(expected);
});

test('a resume that sends the full history keeps the cache markers of its own turn', async () => {
  const server = new Server(done(), timeout('T'), done());
  const thread = newThread(server, BY_HAND);
  const marked = { type: 'text', text: 'a', cache_control: { type: 'ephemeral' } } as const;
  await thread.send({ role: 'user', content: [marked] });
  await thread.send({ role: 'user', content: [marked] });
  await thread.fork().send();
  const [earlier, , own] = server.bodies[2]!['messages'];
  expect([earlier.content, own.content]).toEqual([[text('a')], [marked]]);
});

test.each([
  ['ends', timeout('T'), done(), ['T', 'compaction']],
  ['had no token', new Reply('pause_turn', [SEARCH]), done(), [undefined, 'compaction']],
  ['stops again', timeout('T'), timeout('T2'), ['T']],
  ['stops again with a call waiting', timeout('T', [A]), timeout('T2'), ['T']],
  ['is cut after thinking', timeout('T', [THINKING]), new Reply('max_tokens', [A], { cut: 1 }), ['T']],
  ['is cut after a server tool', timeout('T'), new Reply('max_tokens', [SEARCH, A], { cut: 1 }), ['T']],
  ['is cut after text', timeout('T'), new Reply('max_tokens', [A], { cut: 1 }), ['T', 'compaction']],
])('a compaction waits for a resumed turn that %s', async (_name, paused, resumed, expected) => {
  const server = new Server(paused, resumed, done());
  const thread = newThread(server, BY_HAND);
  await thread.send(USER);
  const runner = thread.toolRunner();
  runner.compactBeforeNextTurn();
  await runner;
  const sent = server.bodies.map((body) => (body['compaction'] ? 'compaction' : body['resumption'].token));
  expect(sent.slice(1)).toEqual(expected);
});

test.each<[string, (runner: ReturnType<BetaMessageThread['toolRunner']>) => void]>([
  ['compacts', (runner) => runner.compactBeforeNextTurn()],
  ['adds tools', (runner) => runner.addTools(readTool([]))],
])('a new tool runner resumes before it %s after the stream of a resume was left', async (_name, change) => {
  const server = new Server(timeout('T'), done(), done(), done());
  const thread = newThread(server, BY_HAND);
  await thread.send(USER);
  for await (const event of thread.stream()) if (event.type === 'content_block_stop') break;
  const runner = thread.toolRunner();
  change(runner);
  await runner;
  expect(server.bodies[2]).toMatchObject({ resumption: { token: 'T' } });
});

test('pushMessages() does not serialize the state of a tool', () => {
  const runner = newThread(new Server(), { messages: [USER] }).toolRunner();
  const tool = { type: 'tool_definition' as const, definition: { ...readTool([]), calls: BigInt(0) } };
  runner.pushMessages({ role: 'system', content: [{ type: 'tool_addition', tool }] });
  expect(runner.params.messages).toHaveLength(2);
});

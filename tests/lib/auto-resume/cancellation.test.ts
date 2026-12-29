import { APIUserAbortError, betaAutoResumeMiddleware } from '@anthropic-ai/sdk';
import { promiseWithResolvers } from '@anthropic-ai/sdk/internal/utils/promise';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import { Server, USER, done, timeout } from './helpers';

test.each(['create', 'stream', 'thread.send', 'thread.stream'])(
  '%s stops waiting for shouldResume when aborted',
  async (method) => {
    const entered = promiseWithResolvers<void>();
    const decision = promiseWithResolvers<boolean>();
    const server = new Server(timeout('T1'), done());
    const client = server.client(
      betaAutoResumeMiddleware({
        shouldResume: () => {
          entered.resolve();
          return decision.promise;
        },
      }),
    );
    const { messages } = client.beta;
    const params = { model: 'm', max_tokens: 8000, messages: [USER] };
    const thread = messages.thread(params);
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const reply =
      method === 'create' ? messages.create(params, options)
      : method === 'stream' ? messages.stream(params, options).finalMessage()
      : method === 'thread.send' ? thread.send(undefined, {}, options)
      : thread.stream(undefined, {}, options).finalMessage();

    const aborted = expect(reply).rejects.toThrow(APIUserAbortError);
    await entered.promise;
    controller.abort();
    await aborted;
    if (method === 'thread.send') decision.reject(new Error('late decision'));
    else decision.resolve(true);
    await sleep(0);
    expect(server.bodies).toHaveLength(1);
  },
);

test('shouldResume errors propagate while the signal is active', async () => {
  const error = new Error('decision failed');
  const server = new Server(timeout('T1'), done());
  const { messages } = server.client(
    betaAutoResumeMiddleware({ shouldResume: () => Promise.reject(error) }),
  ).beta;
  const params = { model: 'm', max_tokens: 8000, messages: [USER] };
  await expect(messages.create(params, { signal: new AbortController().signal })).rejects.toBe(error);
  expect(server.bodies).toHaveLength(1);
});

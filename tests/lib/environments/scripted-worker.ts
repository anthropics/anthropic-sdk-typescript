import { APIError, type Anthropic } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool';
import { ENVIRONMENT, ENVIRONMENT_KEY, SESSION } from './fake-work-api';
import { failing, type Step, type WorkerOptions } from './schedules';

export type ScriptedAction = [name: string, arg?: unknown];

export const POLL: ScriptedAction = ['poll'];
export const ACK: ScriptedAction = ['ack'];
export const HEARTBEAT: ScriptedAction = ['heartbeat'];
export const STOP: ScriptedAction = ['stop'];
export const READ: ScriptedAction = ['read'];
export const CALL: ScriptedAction = ['call'];
export const CLAIM = [POLL, ACK, HEARTBEAT];

export function sleeping(seconds: number): ScriptedAction {
  return ['sleep', seconds * 1000];
}

export function scripted(...script: ScriptedAction[]) {
  return async (client: Anthropic, { tools, signal }: WorkerOptions) => {
    const as = (authToken: string) =>
      client.withOptions({ apiKey: null, authToken, maxRetries: 0, timeout: 600_000 }).beta;
    const [polling, item] = [as(ENVIRONMENT_KEY), as('token_0')];
    const params = { environment_id: ENVIRONMENT };
    let lastHeartbeat = 'NO_HEARTBEAT';
    const actions: Record<string, (arg: any) => unknown> = {
      poll: () => polling.environments.work.poll(ENVIRONMENT),
      ack: () => polling.environments.work.ack(SESSION, params),
      heartbeat: async (expected = lastHeartbeat) => {
        const expecting = { ...params, expected_last_heartbeat: expected };
        ({ last_heartbeat: lastHeartbeat } = await item.environments.work.heartbeat(SESSION, expecting));
      },
      heartbeatUnconditionally: () => item.environments.work.heartbeat(SESSION, params),
      stop: (force = true) => item.environments.work.stop(SESSION, { ...params, force }),
      read: () => item.sessions.retrieve(SESSION),
      readWithKey: () => polling.sessions.retrieve(SESSION),
      call: () => (tools as BetaRunnableTool[])[0]!.run({ id: 'a' }),
      sleep: (ms) => sleep(ms, signal),
      do: (action) => action(),
    };

    for (const [name, arg] of script) {
      try {
        await actions[name]!(arg);
      } catch (e) {
        if (!(e instanceof APIError)) throw e;
      }
    }
  };
}

export const REQUEUED: Step[] = [
  [5_000, 'stopFromOutside', true],
  [5_000, 'message'],
];
export const FIRST_RESPONSE_LOST = failing('heartbeat', 'reset', { applied: true });
export const SECOND_RESPONSE_LOST = failing('heartbeat', 'reset', { after: 1, applied: true });

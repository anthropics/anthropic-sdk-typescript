/**
 * `run` applies a schedule of API actions against real workers and `runPoller` against a real poller, through real
 * clients and on a virtual clock. A schedule is a list of steps `[ms, action, ...args]`, where `action` names a
 * method of `FakeApi` or of `FakeSession`. Steps at time 0 happen before the clients start.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { vi } from 'vitest';
import Anthropic, { type ClientOptions } from '@anthropic-ai/sdk';
import { sleep } from '@anthropic-ai/sdk/internal/utils/sleep';
import type {
  EnvironmentWorkerOptions,
  HandleItemOptions,
  WorkPoller,
  WorkPollerOptions,
} from '@anthropic-ai/sdk/lib/environments';
// The worker imports this when it needs it, and the clock does not wait for a first import.
import '@anthropic-ai/sdk/tools/agent-toolset/node';
import type { AgentToolContext } from '@anthropic-ai/sdk/tools/agent-toolset/node';
import {
  defaultTools,
  onVirtualClock,
  requiringAction as sessionRequiringAction,
} from '../tools/fake-sessions-api';
import {
  BUG_HEADER,
  ENVIRONMENT,
  ENVIRONMENT_KEY,
  FakeApi,
  SESSION,
  ifEnabled,
  type Action,
  type Fault,
  type Trace,
  type Variant,
} from './fake-work-api';

/** The first of the candidate actions that the API can take is applied. */
export type Step = [number, ...Action] | [number, (api: FakeApi) => Iterable<Action>];

export const requiringAction = sessionRequiringAction as (
  ...args: Parameters<typeof sessionRequiringAction>
) => Step[];

export const ENDED_TURN: Step[] = [
  [0, 'startTurn'],
  [0, 'endTurn'],
];
export const DISPATCHED: Step = [0, 'dispatch'];
export const NO_CLIENT_RETRIES = { clientOptions: { maxRetries: 0 } };
export const IDS = { workId: SESSION, environmentId: ENVIRONMENT, sessionId: SESSION };

export function failing(
  kind: string,
  fault: Fault,
  { at = 0, after = 0, times = 1, applied = false } = {},
): Step[] {
  return [
    [at, 'fail', 'a', kind, null, after],
    [at, 'fail', 'a', kind, fault, times, applied],
  ];
}

export function requeuedAndClaimed(at: number): Step[] {
  return [
    [at, 'stopFromOutside', true],
    [at, 'message'],
    [at, 'otherWorkerClaims'],
  ];
}

export function capturing(contexts: AgentToolContext[]) {
  return (ctx: AgentToolContext) => {
    contexts.push(ctx);
    return [];
  };
}

type Optional<T> = { [K in keyof T]?: T[K] | undefined };

interface ScheduleOptions {
  until?: number;
  latency?: number;
  random?: number;
  skipDisabled?: boolean;
  clientOptions?: ClientOptions;
}

export type WorkerOptions = Omit<EnvironmentWorkerOptions, 'client' | 'unrestrictedPaths'>;

export interface RunOptions extends ScheduleOptions, Optional<WorkerOptions> {
  workers?: string[];
  variant?: Partial<Variant>;
  handleItem?: Optional<HandleItemOptions>;
  work?: (client: Anthropic, options: WorkerOptions) => Promise<unknown>;
}

export async function run(steps: Step[] = [], options: RunOptions = {}): Promise<Trace> {
  const { workers = ['a'], until = 200_000, handleItem } = options;
  const runWorker = async (client: Anthropic, workerOptions: WorkerOptions) => {
    const worker = client.beta.environments.work.worker(workerOptions);
    await (handleItem ? worker.handleItem(handleItem as HandleItemOptions) : worker.run());
  };
  const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-'));
  try {
    return await applying(steps, { ...options, until, clients: workers }, (api, name, client, signal) =>
      (options.work ?? runWorker)(client, {
        environmentId: ENVIRONMENT,
        environmentKey: ENVIRONMENT_KEY,
        workdir: path.join(workdir, name),
        tools: defaultTools(api.session, {
          toolStarted: (_, id) => api.trace.starts.push({ at: api.now(), worker: name, id }),
        }),
        signal,
        ...(options as WorkerOptions),
      }),
    );
  } finally {
    fs.rmSync(workdir, { recursive: true, force: true });
  }
}

export interface RunPollerOptions extends ScheduleOptions, Partial<Omit<WorkPollerOptions, 'client'>> {
  items?: string[];
  body?: (poller: WorkPoller) => unknown;
  bodyMs?: number;
}

export function runPoller(steps: Step[] = [], options: RunPollerOptions = {}): Promise<Trace> {
  const { until = 100_000, body, bodyMs = 0 } = options;
  return applying(steps, { ...options, until, clients: ['a'] }, async (api, _, client, signal) => {
    const poller = client.beta.environments.work.poller({
      environmentId: ENVIRONMENT,
      environmentKey: ENVIRONMENT_KEY,
      signal,
      ...options,
    });
    for await (const item of poller) {
      api.trace.items.push(item);
      if ((await body?.(poller)) === 'break') break;
      await sleep(bodyMs, signal);
    }
  });
}

async function applying(
  steps: Step[],
  options: ScheduleOptions & ConstructorParameters<typeof FakeApi>[0] & { until: number; clients: string[] },
  work: (api: FakeApi, name: string, client: Anthropic, signal: AbortSignal) => Promise<unknown>,
): Promise<Trace> {
  const main = async () => {
    const api = new FakeApi(options);
    const { trace } = api;
    const controllers = new Map(options.clients.map((name) => [name, new AbortController()]));
    const allExited = new AbortController();

    const apply = ([name, ...args]: Action) => {
      if (name !== 'cancel') return ((name in api ? api : api.session) as any)[name](...args);
      trace.cancelledAt[args[0] as string] ??= api.now();
      controllers.get(args[0] as string)!.abort();
    };

    const applyStep = ([at, ...step]: Step) => {
      for (const action of typeof step[0] === 'function' ? step[0](api) : [step as Action]) {
        if (!options.skipDisabled) apply(action);
        else if (!ifEnabled(() => apply(action))) continue;
        trace.steps.push([at, ...action]);
        return;
      }
    };

    const applyLaterSteps = async () => {
      const cancellations = options.clients.map((name): Step => [options.until, 'cancel', name]);
      for (const step of [...steps, ...cancellations].filter(([at]) => at > 0).sort(([a], [b]) => a - b)) {
        const blockedFor = trace.blocked.reduce((sum, { start, end }) => sum + end - start, 0);
        const delay = step[0] + blockedFor - api.now();
        if (delay > 0) await sleep(delay, allExited.signal);
        if (allExited.signal.aborted) return;
        applyStep(step);
      }
    };

    const workAndRecordExit = async ([name, { signal }]: [string, AbortController]) => {
      try {
        await work(api, name, clientOf(api, name, options.clientOptions), signal);
      } catch (e) {
        trace.errors[name] = e;
      }
      trace.exited[name] = api.now();
    };

    steps.filter(([at]) => at === 0).forEach(applyStep);
    const working = Promise.all([...controllers].map(workAndRecordExit)).then(() => allExited.abort());
    await Promise.all([applyLaterSteps(), working]);
    // A tool can outlive a worker that stopped waiting for it.
    while (api.session.trace.returned.length < api.session.trace.starts.length) await sleep(1_000);
    if (api.bugs.length) throw api.bugs[0];
    if (api.session.streams.size) throw new Error('A worker left an event stream open');
    return trace;
  };

  const random = vi.spyOn(Math, 'random').mockReturnValue(options.random ?? 0);
  try {
    return await onVirtualClock(main);
  } finally {
    random.mockRestore();
  }
}

function clientOf(api: FakeApi, name: string, options: ClientOptions | undefined): Anthropic {
  const log = (message: string, ...rest: unknown[]) =>
    api.trace.logs.push([message, ...rest.map((value) => JSON.stringify(value))].join(' '));
  return new Anthropic({
    baseURL: 'http://api.test',
    apiKey: 'api_key',
    fetch: api.fetchFor(name),
    logger: { error: log, warn: log, info: log, debug: log },
    logLevel: 'warn',
    middleware: [
      async (request, next) => {
        const response = await next(request);
        if (response.headers.has(BUG_HEADER)) throw new Error('bug');
        return response;
      },
    ],
    ...options,
  });
}

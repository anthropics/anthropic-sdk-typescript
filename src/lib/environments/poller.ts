import type { Span } from '@opentelemetry/api';
import { AnthropicError, AuthenticationError } from '../../core/error';
import type { Anthropic } from '../../client';
import type { BetaSelfHostedWork } from '../../resources/beta/environments/work';
import { loggerFor, type Logger } from '../../internal/utils/log';
import { sleep } from '../../internal/utils/sleep';
import { readEnv } from '../../internal/utils/env';
import { uuid4 } from '../../internal/utils/uuid';
import { linkAbort } from '../../internal/utils/abort';
import { contextManager, guardTracing } from '../../internal/tracing';
import type { BetaToolRunnerRequestOptions } from '../tools/BetaToolRunner';
import { backoff as expBackoff, isFatal4xx, jitter } from '../../internal/utils/backoff';
import { copyClientForHelper } from '../helper-client';
import { checkJSON } from '../internal/check-json';
import { sessionsTokenFromSecret } from '../internal/environments/sessions-token';
import { stop, WORK_REQUEST_TIMEOUT_MS } from '../internal/environments/stop';
import {
  endEnvironmentWorkSpan,
  failEnvironmentWorkSpan,
  inEnvironmentWorkSpan,
  startEnvironmentWorkSpan,
} from '../internal/tracing';

export { is4xx, isFatal4xx, isStatus, jitter } from '../../internal/utils/backoff';

// API caps block_ms at 999; rely on client-side jitter between empty polls.
export const POLL_BLOCK_MS = 999;
const POLL_BACKOFF_BASE_MS = 1000;
const POLL_BACKOFF_CAP_MS = 60_000;
const IDLE_REPORT_INTERVAL_MS = 300_000;

export interface WorkPollerOptions {
  client: Anthropic;
  environmentId: string;
  /** The environment key authorizes polling, and the calls for an item whose secret has no sessions token. */
  environmentKey: string;
  workerId?: string;
  /** External abort signal. Aborting it ends the iteration. */
  signal?: AbortSignal;
  /**
   * Whether the poller force-stops the item itself after the consumer's loop body
   * returns. Defaults to `true`. Set `false` when the consumer already owns the
   * stop (e.g. {@link EnvironmentWorker} force-stops every item) so the work
   * item is not stopped twice.
   *
   * Orthogonal to {@link WorkPollerOptions.drain}: `autoStop` is a per-item
   * lifecycle flag (does the poller `work.stop` each item), `drain` controls
   * loop termination (does the poller return when the queue is empty). They are
   * not two names for the same thing — `EnvironmentWorker.run` uses
   * `autoStop: false` with `drain` defaulting `false`.
   */
  autoStop?: boolean;
  /**
   * When `true`, the poller returns (ends iteration) as soon as the work queue
   * is empty instead of long-polling forever. Defaults to `false` (long-poll
   * until aborted). Pair with `blockMs: null` for a single non-blocking pass
   * over whatever is already queued.
   */
  drain?: boolean;
  /**
   * Block timeout in milliseconds passed through to `work.poll` — the server
   * long-polls up to this long for an item before returning empty. Defaults to
   * {@link POLL_BLOCK_MS} (the API cap, 999). Pass `null` to omit it entirely
   * for a non-blocking single poll (useful with {@link WorkPollerOptions.drain}).
   */
  blockMs?: number | null;
  /**
   * Reclaim unacknowledged work items older than this many milliseconds, passed
   * through to `work.poll`'s `reclaim_older_than_ms`. Defaults to `undefined`
   * (omitted — the server applies its own default).
   */
  reclaimOlderThanMs?: number | null;
  /**
   * Extra per-request options merged into the poll/ack/stop calls. Custom
   * `headers` (e.g. a proxy's auth/routing headers) are layered on top of the
   * auth + helper telemetry headers; the poller owns the abort
   * signal, so a `signal` here is ignored.
   */
  requestOptions?: BetaToolRunnerRequestOptions;
}

/**
 * Async-iterable that long-polls a self-hosted environment for work, ack's
 * each item, yields the {@link BetaSelfHostedWork} item, and force-stops it after
 * the consumer's loop body returns (or when the consumer `break`s).
 *
 * A yielded item may carry a per-item `secret` payload (populated only by the
 * poll response); the poller passes it through untouched — consumers such as
 * {@link EnvironmentWorker} extract the sessions token it carries and prefer
 * that over the environment key for the item's downstream calls, as `autoStop`
 * does. Treat it as opaque and never log it.
 *
 * @example
 * ```ts
 * for await (const work of client.beta.environments.work.poller({
 *   environmentId,
 *   environmentKey,
 * })) {
 *   // ...service the work...
 * }
 * ```
 */
export class WorkPoller implements AsyncIterable<BetaSelfHostedWork> {
  readonly client: Anthropic;
  readonly environmentId: string;
  readonly environmentKey: string;
  readonly workerId: string;

  /** Scoped to the environment key, so that the parent's API key is never sent. */
  readonly #runnerClient: Anthropic;
  #consumed = false;
  readonly #controller: AbortController;
  readonly #detachExternal: () => void;
  readonly #autoStop: boolean;
  readonly #drain: boolean;
  readonly #blockMs: number | null;
  readonly #reclaimOlderThanMs: number | null;
  readonly #requestOpts: BetaToolRunnerRequestOptions | undefined;

  /**
   * The span of the item that the last poll returned. `EnvironmentWorker` handles the item inside
   * it and ends it; the poller ends it otherwise.
   * @internal
   */
  _workSpan: Span | undefined;

  constructor(opts: WorkPollerOptions) {
    this.client = opts.client;
    this.environmentId = opts.environmentId;
    this.environmentKey = opts.environmentKey;
    this.workerId = opts.workerId || defaultWorkerId();
    this.#runnerClient = copyClientForHelper(opts.client, {
      authToken: opts.environmentKey,
      helper: 'environments-work-poller',
    });
    this.#autoStop = opts.autoStop ?? true;
    this.#drain = opts.drain ?? false;
    // `undefined` => default to the API cap; an explicit `null` => omit
    // `block_ms` for a non-blocking poll.
    this.#blockMs = opts.blockMs === undefined ? POLL_BLOCK_MS : opts.blockMs;
    this.#reclaimOlderThanMs = opts.reclaimOlderThanMs ?? null;
    this.#requestOpts = opts.requestOptions;
    this.#controller = new AbortController();
    this.#detachExternal = linkAbort(opts.signal, this.#controller);
  }

  /** Read-only view of this iterator's abort signal. */
  get signal(): AbortSignal {
    return this.#controller.signal;
  }

  /** Abort the iterator. The current `for await` will exit cleanly. */
  abort(): void {
    this.#controller.abort();
  }

  async *[Symbol.asyncIterator](): AsyncIterator<BetaSelfHostedWork> {
    if (this.#consumed) {
      throw new AnthropicError('Cannot iterate over a consumed WorkPoller');
    }
    this.#consumed = true;
    // The context of whoever asks for the next item. Read where that caller resumes the generator:
    // a context manager that does not follow promises has lost it after the next `await`.
    let callerOtelContext = contextManager().active();
    const log = loggerFor(this.client);
    log.info('poller starting', {
      component: 'work-poller',
      environment_id: this.environmentId,
      drain: this.#drain,
      auto_stop: this.#autoStop,
    });
    const delays = new PollDelays(log, this.environmentId);

    try {
      while (!this.#controller.signal.aborted) {
        let work: BetaSelfHostedWork | null;
        try {
          work = checkJSON(await this.#poll());
        } catch (e) {
          if (this.#controller.signal.aborted) return;
          await sleep(delays.afterFailedPoll(e), this.#controller.signal);
          continue;
        }
        if (work == null) {
          if (this.#drain) {
            log.info('queue drained', { component: 'work-poller', environment_id: this.environmentId });
            return;
          }
          await sleep(delays.afterEmptyPoll(), this.#controller.signal);
          continue;
        }

        this._workSpan = guardTracing(this.client, () =>
          startEnvironmentWorkSpan(this.client, work, callerOtelContext),
        );
        try {
          checkJSON(await inEnvironmentWorkSpan(this._workSpan, () => this.#ack(work)));
        } catch (e) {
          if (!this.#controller.signal.aborted) {
            log.warn('ack failed', { work_id: work.id, error: String(e) });
          }
          guardTracing(this.client, () =>
            failEnvironmentWorkSpan(this._workSpan, this.#controller.signal, e),
          );
          await sleep(delays.afterFailure(), this.#controller.signal);
          continue;
        }

        delays.reset();
        log.info('claimed work', {
          component: 'work-poller',
          environment_id: this.environmentId,
          work_id: work.id,
          work_type: work.data.type,
        });
        try {
          yield work;
          callerOtelContext = contextManager().active();
        } finally {
          const error =
            this.#autoStop ? await inEnvironmentWorkSpan(this._workSpan, () => this.#stop(work)) : undefined;
          guardTracing(this.client, () => {
            if (error !== undefined) failEnvironmentWorkSpan(this._workSpan, this.#controller.signal, error);
            else endEnvironmentWorkSpan(this._workSpan, this.#controller.signal);
          });
        }
      }
    } finally {
      this.#detachExternal();
    }
  }

  #poll(): PromiseLike<BetaSelfHostedWork | null> {
    return this.#runnerClient.beta.environments.work.poll(
      this.environmentId,
      {
        'Anthropic-Worker-ID': this.workerId,
        ...(this.#blockMs !== null ? { block_ms: this.#blockMs } : {}),
        ...(this.#reclaimOlderThanMs !== null ? { reclaim_older_than_ms: this.#reclaimOlderThanMs } : {}),
      },
      { headers: this.#requestOpts?.headers, signal: this.#controller.signal },
    );
  }

  #ack(work: BetaSelfHostedWork): PromiseLike<unknown> {
    return this.#runnerClient.beta.environments.work.ack(
      work.id,
      { environment_id: work.environment_id },
      {
        headers: this.#requestOpts?.headers,
        timeout: WORK_REQUEST_TIMEOUT_MS,
        signal: this.#controller.signal,
      },
    );
  }

  async #stop(work: BetaSelfHostedWork): Promise<unknown> {
    const itemClient = copyClientForHelper(this.client, {
      authToken: sessionsTokenFromSecret(work.secret) ?? this.environmentKey,
      helper: 'environments-work-poller',
    });
    const options = { headers: this.#requestOpts?.headers };
    const error = await stop(itemClient, work, options, { force: true });
    // Not forced, because another worker may be serving the item by now.
    if (error instanceof AuthenticationError)
      return stop(this.#runnerClient, work, options, { force: false });
    return error;
  }
}

/** Exponential poll backoff: 1s, 2s, 4s … clamped to a 60s cap. */
export function backoff(attempt: number): number {
  return expBackoff(attempt, POLL_BACKOFF_BASE_MS, POLL_BACKOFF_CAP_MS);
}

class PollDelays {
  readonly #log: Logger;
  readonly #environmentId: string;
  #failures = 0;
  #idle: { since: number; reportedAt: number } | undefined;

  constructor(log: Logger, environmentId: string) {
    this.#log = log;
    this.#environmentId = environmentId;
  }

  afterFailedPoll(error: unknown): number {
    if (isFatal4xx(error)) {
      this.#log.error('poll failed permanently', { error: String(error) });
      throw error;
    }

    const delayMs = this.afterFailure();
    this.#log.warn('poll failed, backing off', { error: String(error), backoff_ms: delayMs });
    return delayMs;
  }

  afterFailure(): number {
    return backoff(++this.#failures) + jitter(0, 1000);
  }

  afterEmptyPoll(): number {
    this.#failures = 0;
    const now = performance.now();
    const fields = { component: 'work-poller', environment_id: this.#environmentId };
    if (!this.#idle) {
      this.#idle = { since: now, reportedAt: now };
      this.#log.info('idle; polling for work', fields);
    } else if (now - this.#idle.reportedAt >= IDLE_REPORT_INTERVAL_MS) {
      this.#idle.reportedAt = now;
      this.#log.info(`still polling; idle for ${Math.round((now - this.#idle.since) / 1000)}s`, fields);
    } else {
      this.#log.debug('poll returned no work', fields);
    }
    return jitter(1000, 3000);
  }

  reset(): void {
    this.#failures = 0;
    this.#idle = undefined;
  }
}

function defaultWorkerId(): string {
  const host = readEnv('HOSTNAME');
  // Workers can share a host, and the ID must be unique.
  return host ? `${host}-${uuid4()}` : uuid4();
}

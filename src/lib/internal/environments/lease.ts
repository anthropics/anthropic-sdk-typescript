import type { Anthropic } from '../../../client';
import { AuthenticationError } from '../../../core/error';
import type { RequestOptions } from '../../../internal/request-options';
import { linkAbort, withDeadline } from '../../../internal/utils/abort';
import { backoff, isFatal4xx, jitter } from '../../../internal/utils/backoff';
import { loggerFor, type Logger } from '../../../internal/utils/log';
import { sleep } from '../../../internal/utils/sleep';
import {
  BetaHeartbeatPreconditionFailedError,
  type BetaSelfHostedWorkHeartbeatResponse,
} from '../../../resources/beta/environments/work';
import { checkJSON } from '../check-json';
import { stop, WORK_REQUEST_TIMEOUT_MS, type WorkItemID } from './stop';

const NO_HEARTBEAT = 'NO_HEARTBEAT';
const HEARTBEAT_INTERVAL_MS = 30_000;
const HEARTBEAT_BACKOFF_START_MS = 1_000;
/** The API's default lease TTL. */
const CLAIM_TIMEOUT_MS = 300_000;
/** The response to a heartbeat in flight can show that the item is not ours to stop. */
const LAST_HEARTBEAT_TIMEOUT_MS = 5_000;

export class Lease {
  readonly #client: Anthropic;
  readonly #work: WorkItemID;
  readonly #requestOptions: RequestOptions | undefined;
  readonly #logger: Logger;
  readonly #lost = new AbortController();
  /** Aborted once another worker may hold the item. */
  readonly lost = this.#lost.signal;
  readonly #heartbeats = new AbortController();
  #expiry: ReturnType<typeof setTimeout> | undefined;
  #shutdown = false;
  #lastHeartbeat = NO_HEARTBEAT;
  #ttlMs = CLAIM_TIMEOUT_MS;
  #heartbeatDueAt = performance.now();
  #expiresAt = this.#heartbeatDueAt + this.#ttlMs;

  constructor(client: Anthropic, work: WorkItemID, requestOptions: RequestOptions | undefined) {
    this.#client = client;
    this.#work = work;
    this.#requestOptions = requestOptions;
    this.#logger = loggerFor(client);
  }

  get ttlMs(): number {
    return this.#ttlMs;
  }

  /** The signal that `serve` gets is aborted when the lease ends or `signal` is aborted. */
  async holdDuring(
    serve: (signal: AbortSignal) => Promise<void>,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    const serving = new AbortController();
    const endGrace = linkAbort(serving.signal, this.#heartbeats, LAST_HEARTBEAT_TIMEOUT_MS);
    const detach = linkAbort(signal, serving);
    let failure: PromiseRejectedResult | undefined;
    try {
      await this.#extendWhenDue(serving.signal);
      if (this.#shutdown || this.lost.aborted || serving.signal.aborted) return;

      const running = [this.#heartbeatUntilEnd(serving.signal), serve(serving.signal)].map((promise) =>
        promise.finally(() => serving.abort()),
      );
      failure = (await Promise.allSettled(running)).find((result) => result.status === 'rejected');
    } finally {
      detach();
      endGrace();
      clearTimeout(this.#expiry);
      await this.#stopIfHeld();
    }
    if (failure && this.lost.aborted) {
      const fields = { work_id: this.#work.id, error: String(failure.reason) };
      this.#logger.error('work item failed after its lease was lost', fields);
    } else if (failure) {
      throw failure.reason;
    }
  }

  async #heartbeatUntilEnd(signal: AbortSignal): Promise<void> {
    while (!this.#shutdown && !this.lost.aborted && !signal.aborted) await this.#extendWhenDue(signal);
    // A tool that ignores its signal can outlive the last heartbeat.
    const ttlLeft = Math.max(0, this.#expiresAt - performance.now());
    if (!this.#shutdown) this.#expiry = setTimeout(() => this.#lost.abort(), ttlLeft);
  }

  async #extendWhenDue(signal: AbortSignal): Promise<void> {
    await sleep(Math.max(0, this.#heartbeatDueAt - performance.now()), signal);
    if (!signal.aborted) await this.#extend(signal);
  }

  async #stopIfHeld(): Promise<void> {
    if (this.lost.aborted) {
      this.#logger.info('lease lost; not stopping the work item', { work_id: this.#work.id });
      return;
    }
    const error = await stop(this.#client, this.#work, this.#requestOptions, { force: true });
    if (error instanceof AuthenticationError) this.#lost.abort();
  }

  async #extend(signal: AbortSignal): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.#sendHeartbeat();
      } catch (e) {
        const fields = { work_id: this.#work.id, error: String(e) };
        if (e instanceof BetaHeartbeatPreconditionFailedError) {
          // API ISSUE: our heartbeat whose response was lost causes the same 412 as another worker's.
          this.#logger.error('lease lost: heartbeat precondition failed', fields);
          this.#lost.abort();
          return;
        }
        if (isFatal4xx(e)) {
          this.#logger.error('permanent heartbeat failure', fields);
          this.#lost.abort();
          if (this.#lastHeartbeat === NO_HEARTBEAT) throw e;
          return;
        }
        this.#logger.warn('transient heartbeat failure', fields);
      }

      const delayMs = backoff(attempt, HEARTBEAT_BACKOFF_START_MS, HEARTBEAT_INTERVAL_MS);
      const retryAt = performance.now() + jitter(delayMs / 2, delayMs);
      await sleep(Math.max(0, Math.min(retryAt, this.#expiresAt) - performance.now()), signal);
      if (signal.aborted) return;
      if (retryAt >= this.#expiresAt) {
        this.#logger.error('lease assumed lost: no heartbeat succeeded in time', { work_id: this.#work.id });
        this.#lost.abort();
        return;
      }
    }
  }

  async #sendHeartbeat(): Promise<void> {
    const sentAt = performance.now();
    // The response decides whether to stop the item. A late one still extends a lease that nothing has ended.
    const send = (signal: AbortSignal) =>
      this.#client.beta.environments.work.heartbeat(
        this.#work.id,
        {
          environment_id: this.#work.environment_id,
          expected_last_heartbeat: this.#lastHeartbeat,
        },
        { ...this.#requestOptions, maxRetries: 0, signal },
      );
    const heartbeat = await withDeadline(WORK_REQUEST_TIMEOUT_MS, send, this.#heartbeats.signal);
    this.#recordResponse(checkJSON(heartbeat), sentAt);
  }

  #recordResponse(heartbeat: BetaSelfHostedWorkHeartbeatResponse, sentAt: number): void {
    if (!heartbeat.lease_extended) {
      this.#logger.info('heartbeat signals shutdown', { work_id: this.#work.id, state: heartbeat.state });
      this.#shutdown = true;
      return;
    }

    this.#ttlMs = heartbeat.ttl_seconds * 1000;
    this.#heartbeatDueAt = sentAt + Math.min(this.#ttlMs / 2, HEARTBEAT_INTERVAL_MS);
    this.#expiresAt = sentAt + this.#ttlMs;
    this.#lastHeartbeat = heartbeat.last_heartbeat;
  }
}

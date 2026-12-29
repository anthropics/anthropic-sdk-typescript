import { APIUserAbortError } from '../../../core/error';
import type { FinalRequestOptions } from '../../../internal/request-options';
import { continuedCalls } from '../../../internal/request-state';
import { settledOrAborted } from '../../../internal/utils/abort';
import { isObj } from '../../../internal/utils/values';
import type {
  BetaContentBlock,
  BetaContentBlockParam,
  BetaMessage,
  BetaStopReason,
  BetaUsage,
  MessageCreateParams,
} from '../../../resources/beta/messages/messages';
import { toIterationUsage } from '../middleware-utils';
import { joinLastTurn, resumptionToken, withContainerID } from '../resumption';

/** The limits of `betaAutoResumeMiddleware()`. */
export type BetaAutoResumeOptions = AutoResumeLimits &
  ({ maxResumes: number } | { shouldResume: NonNullable<AutoResumeLimits['shouldResume']> });

interface AutoResumeLimits {
  /** The most times to resume one turn. Required unless you pass `shouldResume`, and then unlimited by default. */
  maxResumes?: number | undefined;

  /**
   * Decides whether to resume a turn that stopped early. Return `true` to resume it, or `false` to get it as it is.
   * Required unless you pass `maxResumes`.
   */
  shouldResume?: ((context: BetaAutoResumeContext) => boolean | Promise<boolean>) | undefined;
}

/** Describes a turn that stopped early, for `shouldResume` to decide whether to resume it. */
export interface BetaAutoResumeContext {
  /** The turn so far, with its `stop_reason` and `usage`. */
  message: BetaMessage;

  /** The request that started the turn, with its params in `body`. */
  request: FinalRequestOptions;

  /** The `request-id` of the last response. */
  requestID: string | null;

  /** How many times the turn was resumed after each stop reason. The current stop reason always has a key. */
  resumesTaken: Readonly<Partial<Record<BetaStopReason, number>>>;
}

/** Joins the responses of one turn and decides whether to resume it. Sends nothing itself. */
export class ResumedTurn {
  /** The turn so far, up to where it last stopped */
  message!: BetaMessage;
  readonly #limits: BetaAutoResumeOptions;
  readonly #request: FinalRequestOptions;
  #content: BetaContentBlock[] = [];
  #container: BetaMessage['container'] = null;
  #iterations: NonNullable<BetaUsage['iterations']> = [];
  #usageByModel = new Map<string, Record<string, unknown>>();
  #resumesTaken: Partial<Record<BetaStopReason, number>> = {};

  constructor(limits: BetaAutoResumeOptions, request: FinalRequestOptions) {
    this.#limits = limits;
    this.#request = request;
  }

  get blockCount(): number {
    return this.#content.length;
  }

  get resumes(): number {
    return Object.values(this.#resumesTaken).reduce((sum, count) => sum + count, 0);
  }

  join(message: BetaMessage): void {
    const { model, usage } = message;
    this.#content = [...this.#content, ...message.content];
    this.#container = message.container ?? this.#container;
    const iterations = [...(usage.iterations ?? [toIterationUsage('message', model, usage)])];
    let current = model;
    for (const [i, item] of [...iterations.entries()].reverse()) {
      if (item.type !== 'message' && item.type !== 'fallback_message') continue;
      current = item.model ?? current;
      if (item.type === 'message') iterations[i] = { ...item, model: current };
    }
    this.#iterations = [...this.#iterations, ...iterations];
    const total = addCounts(this.#usageByModel.get(model) ?? {}, { ...usage });
    this.#usageByModel.set(model, total);
    this.message = {
      ...message,
      content: this.#content,
      container: this.#container,
      usage: { ...(total as unknown as BetaUsage), iterations: this.#iterations },
    };
  }

  /** Whether to resume the turn, which stopped early in `response`. Counts the resume. */
  async startResume(response: Response): Promise<boolean> {
    const { message } = this;
    const { maxResumes = Infinity, shouldResume } = this.#limits;
    if (resumptionToken(message) === undefined || this.resumes >= maxResumes) return false;

    const stopReason = message.stop_reason!;
    const taken = (this.#resumesTaken[stopReason] ??= 0);
    const context: BetaAutoResumeContext = {
      message,
      request: this.#request,
      requestID: response.headers.get('request-id'),
      resumesTaken: { ...this.#resumesTaken },
    };
    continuedCalls.add(this.#request);
    if (shouldResume) {
      const { signal } = this.#request;
      const decision = Promise.resolve(shouldResume(context));
      if (signal) {
        await settledOrAborted(decision, signal);
        if (signal.aborted) throw new APIUserAbortError();
      }
      if (!(await decision)) return false;
    }

    this.#resumesTaken[stopReason] = taken + 1;
    return true;
  }

  /** The body of the request that resumes a turn started with `body`. */
  nextBody(body: MessageCreateParams): MessageCreateParams {
    const next: MessageCreateParams = {
      ...body,
      resumption: { ...body.resumption, type: 'enabled', token: resumptionToken(this.message)! },
    };
    if (this.#content.length) {
      const content = this.#content as BetaContentBlockParam[];
      const end = joinLastTurn([...body.messages.slice(-1), { role: 'assistant', content }]);
      next.messages = [...body.messages.slice(0, -1), ...end];
    }
    if (this.#container) next.container = withContainerID(body.container, this.#container.id);
    return next;
  }
}

function addCounts(total: Record<string, unknown>, usage: Record<string, unknown>): Record<string, unknown> {
  const summed = { ...total };
  for (const [key, value] of Object.entries(usage)) {
    const previous = total[key];
    if (isObj(value)) {
      summed[key] = addCounts(isObj(previous) ? previous : {}, value);
    } else if (typeof value === 'number') {
      summed[key] = (typeof previous === 'number' ? previous : 0) + value;
    } else {
      summed[key] = value ?? previous ?? null;
    }
  }
  return summed;
}

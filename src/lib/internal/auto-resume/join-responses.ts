import { withLazyInput } from '../../../internal/message-stream-utils';
import type {
  BetaIncompleteContentBlock,
  BetaMessage,
  BetaRawContentBlockStartEvent,
  BetaRawContentBlockStopEvent,
  BetaRawMessageDeltaEvent,
  BetaRawMessageStreamEvent,
  BetaUsage,
} from '../../../resources/beta/messages/messages';
import { toIncompleteContent } from '../incomplete-content';
import { applyDelta, backfill, toPrefillBlocks } from '../middleware-utils';
import type { ResumedTurn } from './ResumedTurn';

export interface MessageResponse {
  response: Response;
  data: BetaMessage;
}

/** The last response of a turn with the whole turn as its message. */
export async function joinMessages<T extends MessageResponse>(
  turn: ResumedTurn,
  first: T,
  resume: () => Promise<T>,
): Promise<T> {
  let last = first;
  turn.join(first.data);
  while (await turn.startResume(last.response)) {
    last = await resume();
    turn.join(last.data);
  }
  return last === first ? first : { ...last, data: turn.message };
}

export interface StreamedResponse {
  response: Response;
  events: AsyncIterable<BetaRawMessageStreamEvent>;
}

/** Streams a whole turn, from its `first` response on. */
export async function* joinStreams(
  turn: ResumedTurn,
  first: StreamedResponse,
  resume: () => Promise<StreamedResponse>,
): AsyncGenerator<BetaRawMessageStreamEvent, void, undefined> {
  let part = new StreamPart(turn, undefined);
  let streamed = first;
  for (;;) {
    let resuming = false;
    try {
      for await (const event of streamed.events) {
        yield* part.feed(event);
        if (event.type !== 'message_stop') continue;
        resuming = await part.startResume(streamed.response);
        if (!resuming) yield* part.ending();
      }
    } catch (error) {
      if (!resuming) throw error;
    }
    if (!resuming) break;
    part = new StreamPart(turn, part.held);
    streamed = await resume();
  }
  yield* part.ending();
}

/** One response of a turn. Holds back the end of a block that was cut off, because the next response may continue it. */
class StreamPart {
  held: BetaRawContentBlockStopEvent | undefined;
  readonly #turn: ResumedTurn;
  readonly #indexOffset: number;
  #message: BetaMessage | undefined;
  #content: any[] = [];
  #incomplete: BetaIncompleteContentBlock[] = [];
  #block: any;
  #tail: BetaRawMessageStreamEvent[] = [];

  constructor(turn: ResumedTurn, held: BetaRawContentBlockStopEvent | undefined) {
    this.held = held;
    this.#turn = turn;
    this.#indexOffset = turn.blockCount;
  }

  feed(event: BetaRawMessageStreamEvent): BetaRawMessageStreamEvent[] {
    switch (event.type) {
      case 'message_start':
        this.#message = { ...event.message };
        if (!this.#turn.resumes) return [event];
        if (!event.message.stop_reason || !event.message.content.length) return [];
        // A whole block replaces the partial one at the same index. There are no deltas to extend it.
        return [
          ...this.release(),
          ...event.message.content.flatMap((content_block, index) => [
            ...this.#startBlock({ type: 'content_block_start', index, content_block }),
            ...this.#stopBlock({ type: 'content_block_stop', index, incomplete: false }),
          ]),
        ];
      case 'message_delta':
        this.#applyMessageDelta(event);
        this.#tail.push(event);
        return [];
      case 'message_stop':
        if (this.#turn.resumes && this.#message?.stop_reason && !this.#tail.length) {
          const { container, context_management, stop_details, stop_reason, stop_sequence, usage } =
            this.#message;
          const delta = { container, stop_details, stop_reason, stop_sequence };
          this.#tail.push({ type: 'message_delta', context_management, delta, usage });
        }
        this.#tail.push(event);
        return [];
      case 'content_block_start':
        return this.#startBlock(event);
      case 'content_block_delta':
        applyDelta(this.#block, event.delta);
        return this.held && event.replayed ? [] : [this.#shift(event)];
      case 'content_block_stop':
        return this.#stopBlock(event);
      default:
        return [event];
    }
  }

  #startBlock(event: BetaRawContentBlockStartEvent): BetaRawMessageStreamEvent[] {
    const isFirst = !this.#block;
    this.#block = { ...event.content_block };
    this.#incomplete = [];
    if (event.content_block.type === 'fallback') {
      this.#message!.model = event.content_block.to.model;
    } else if (this.held && isFirst) {
      return [];
    }
    return [...this.release(), this.#shift(event)];
  }

  #stopBlock(event: BetaRawContentBlockStopEvent): BetaRawMessageStreamEvent[] {
    const stop = this.#shift(event);
    if (!event.incomplete) {
      this.held = undefined;
      this.#content.push(...toPrefillBlocks([this.#block]));
      return [stop];
    }
    this.held = stop;
    const { _partial_json, ...block } = this.#block;
    this.#incomplete = toIncompleteContent(
      'input' in block ? withLazyInput(block, _partial_json ?? '') : block,
    );
    return [];
  }

  #shift<T extends { index: number }>(event: T): T {
    return { ...event, index: event.index + this.#indexOffset };
  }

  release(): BetaRawMessageStreamEvent[] {
    const { held } = this;
    this.held = undefined;
    return held ? [held] : [];
  }

  async startResume(response: Response): Promise<boolean> {
    if (!this.#lastDelta) return false;
    this.#turn.join({ ...this.#message!, content: this.#content, incomplete_content: this.#incomplete });
    return this.#turn.startResume(response);
  }

  get #lastDelta(): BetaRawMessageDeltaEvent | undefined {
    const [delta, stop] = this.#tail.slice(-2);
    return delta?.type === 'message_delta' && stop?.type === 'message_stop' ? delta : undefined;
  }

  #applyMessageDelta({ type, delta, usage, ...fields }: BetaRawMessageDeltaEvent): void {
    const message = this.#message!;
    const { container, ...stop } = delta;
    this.#message = {
      ...message,
      ...Object.fromEntries(Object.entries({ ...fields, container }).filter(([, value]) => value != null)),
      ...stop,
      usage: backfill(usage, message.usage) as BetaUsage,
    };
  }

  ending(): BetaRawMessageStreamEvent[] {
    const delta = this.#lastDelta;
    const tail = this.#tail.splice(0);
    if (!this.#turn.resumes || !delta) return [...this.release(), ...tail];

    // The resumed message_start is hidden. Forward its metadata with any updates from later deltas.
    const { container, usage, context_management, input_transformations } = this.#turn.message;
    const metadata = { context_management, input_transformations } satisfies Record<
      Exclude<keyof BetaRawMessageDeltaEvent, 'type' | 'delta' | 'usage'>,
      unknown
    >;
    const last = {
      ...delta,
      ...Object.fromEntries(Object.entries(metadata).filter(([, value]) => value != null)),
      delta: { ...delta.delta, container },
      usage,
    };
    return [...this.release(), ...tail.slice(0, -2), last, tail.at(-1)!];
  }
}

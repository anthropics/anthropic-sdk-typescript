import type { Anthropic } from '../../client';
import type {
  BetaMessage,
  BetaRawMessageStreamEvent,
  BetaToolUseBlock,
  MessageCreateParamsBase,
} from '../../resources/beta/messages/messages';
import { BetaMessageStream } from '../BetaMessageStream';

/**
 * The stream a tool runner yields. It hands each `tool_use` call to `onToolCall` once the model has moved on
 * from it, and the caller's listeners and `for await` loops over the stream have handled the event that shows it.
 */
export class BetaToolRunnerStream extends BetaMessageStream {
  #onToolCall: (toolUse: BetaToolUseBlock) => void;
  /** The number of stream events emitted so far */
  #emitted = 0;
  /** The `for await` loops over the stream that are still reading it */
  #readers: Reader[] = [];
  /** Reserve each call's place when its block starts, even if later calls close first. */
  #toolCalls = new Map<string, BetaToolUseBlock | undefined>();
  /** Calls the model hasn't moved on from yet, in block order. */
  #pending = new Set<BetaToolUseBlock>();
  #closedSinceLastMove = false;
  /** The calls the model has moved on from, in its order, until every reader has caught up with them */
  #ready: ReadyCall[] = [];
  /** Whether calls still start early. They stop once a refusal has handed the reply to a fallback model. */
  #startsCalls = true;

  constructor(
    params: MessageCreateParamsBase,
    onToolCall: (toolUse: BetaToolUseBlock) => void,
    client: Anthropic,
  ) {
    super(params, { client });
    this.#onToolCall = onToolCall;
  }

  /** The `tool_use` blocks that have finished streaming, in the model's order */
  get toolCalls(): readonly BetaToolUseBlock[] {
    return [...this.#toolCalls.values()].filter((call) => call !== undefined);
  }

  /** Adds the calls of the turn that the reply resumes. The reply's own calls wait with them. */
  addWaitingCalls(toolUses: readonly BetaToolUseBlock[]): void {
    for (const call of toolUses) this.#toolCalls.set(call.id, call);
    if (toolUses.length) this.#startsCalls = false;
  }

  protected override _deliverEvent(event: BetaRawMessageStreamEvent, snapshot: BetaMessage | undefined) {
    // Counted first, so that a reader created by a listener of this event starts after it.
    this.#emitted++;
    if (event.type === 'content_block_start' && event.content_block.type === 'tool_use') {
      this.#toolCalls.set(event.content_block.id, undefined);
      if (this.#startsCalls) this.#pending.add(event.content_block);
    }
    if (event.type === 'content_block_stop' && !event.incomplete) {
      const block = snapshot?.content[event.index];
      if (block?.type === 'tool_use') {
        this.#toolCalls.set(block.id, block);
        this.#closedSinceLastMove = true;
      }
    }
    super._deliverEvent(event, snapshot);
    this.#track(event);
    this.#release();
  }

  override [Symbol.asyncIterator](): AsyncIterator<BetaRawMessageStreamEvent> {
    const iterator = super[Symbol.asyncIterator]();
    const reader: Reader = { handled: this.#emitted };
    this.#readers.push(reader);
    let holdsEvent = false;

    return {
      next: async () => {
        // Asking for the next event is how a `for await` loop says it is done with the one it holds.
        if (holdsEvent) {
          holdsEvent = false;
          reader.handled++;
          this.#release();
        }
        try {
          const result = await iterator.next();
          holdsEvent = !result.done;
          if (result.done) {
            this.#removeReader(reader);
          }
          return result;
        } catch (error) {
          this.#removeReader(reader);
          throw error;
        }
      },
      return: async () => {
        // Leaving the loop aborts the stream, which has to come first so that no call starts after it.
        const result = iterator.return?.();
        this.#removeReader(reader);
        return (await result) ?? { value: undefined, done: true };
      },
    };
  }

  #track(event: BetaRawMessageStreamEvent): void {
    if (!this.#startsCalls) {
      return;
    }
    if (event.type === 'content_block_start' && event.content_block.type === 'fallback') {
      // The refusal that led to the fallback may have cut the call before it off.
      this.#startsCalls = false;
      this.#pending.clear();
      return;
    }
    // A call's own `content_block_stop` isn't enough, because a reply that is cut off closes its last call too.
    const movedOn =
      event.type === 'content_block_start' ||
      (event.type === 'message_delta' && event.delta.stop_reason === 'tool_use');
    if (!movedOn || !this.#closedSinceLastMove) return;
    this.#closedSinceLastMove = false;

    // A toolset runs its members in order. Other tools can start while an earlier block is still open.
    const waiting = new Set<string>();
    for (const block of this.#pending) {
      const toolUse = this.#toolCalls.get(block.id);
      if (!toolUse) {
        waiting.add(block.toolset_name ?? block.name);
        continue;
      }
      if (toolUse.toolset_name && waiting.has(toolUse.toolset_name)) continue;
      this.#ready.push({ toolUse, event: this.#emitted });
      this.#pending.delete(block);
    }
  }

  /** Hands over the calls that the listeners and every reader are done with. */
  #release(): void {
    // Events that were already read still arrive after the stream has failed or been aborted.
    if (this.errored || this.controller.signal.aborted) {
      return;
    }
    const handled = Math.min(this.#emitted, ...this.#readers.map((reader) => reader.handled));
    while (this.#ready[0] && this.#ready[0].event <= handled) {
      this.#onToolCall(this.#ready.shift()!.toolUse);
    }
  }

  #removeReader(reader: Reader): void {
    const index = this.#readers.indexOf(reader);
    if (index >= 0) {
      this.#readers.splice(index, 1);
      this.#release();
    }
  }
}

type Reader = {
  /** The number of stream events the loop is done with, counting the ones emitted before it started */
  handled: number;
};

type ReadyCall = {
  toolUse: BetaToolUseBlock;
  /** The number of the event that showed the model had moved on from the call */
  event: number;
};

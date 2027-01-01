import { AnthropicError, APIError } from '../../../core/error';
import type { Logger } from '../../../client';
import { type HeadersLike, appendHeaderValue, buildHeaders } from '../../../internal/headers';
import { STAINLESS_HELPER_METHOD_HEADER, helperHeader } from '../../../internal/stainless-helper-header';
import type { RequestOptions } from '../../../internal/request-options';
import { isObj, isReadonlyArray } from '../../../internal/utils/values';
import type {
  BetaContentBlock,
  BetaMessage,
  BetaMessageParam,
  BetaStopReason,
  BetaToolResultBlockParam,
  BetaToolUseBlock,
  MessageCreateParamsBase,
} from '../../../resources/beta/messages/messages';
import type {
  UnsupportedRequestBehavior,
  BetaMessageThreadFields,
  BetaMessageThreadCreateParams,
  BetaMessageThreadRequestOptions,
  BetaMessageThreadSendParams,
  BetaMessageThreadInput,
} from '../../threads/params';
import { joinLastTurn, resumptionToken, sendsToken, withContainerID } from '../resumption';
import { toolDefinition } from './tool-runner-params';

/** The `create()` arguments of one turn, except `stream`. */
type CreateArguments = { params: MessageCreateParamsBase; options: RequestOptions };

/**
 * One message of the history: the reply it records if the thread received it from the server rather than from the
 * caller, whether that reply's stream ended before `message_stop`, and the overrides and `resumption` a resume reuses.
 */
type Entry =
  | { param: BetaMessageParam; reply: null }
  | {
      param: BetaMessageParam;
      reply: BetaMessage;
      partial: boolean;
      sentWith: Overrides;
      turnNumber: number;
    };

type Field = keyof BetaMessageThreadSendParams;

type Overrides = BetaMessageThreadSendParams & { headers?: HeadersLike };

export type TurnOptions = BetaMessageThreadRequestOptions & {
  resolveHeaders?: (headers: HeadersLike) => HeadersLike;
};

export type ToolCallState =
  | { status: 'held' }
  | { status: 'skipped'; result: BetaToolResultBlockParam }
  | { status: 'started'; result: Promise<BetaToolResultBlockParam> };

/**
 * What the next turn builds on: no `thread` field (in a state that never threads, or on a thread that has stopped), a
 * new thread it creates with the full history, or the stored reply it continues from. `replacesLostThread` says that
 * the thread stands in for one the server no longer had. Until a turn has continued such a thread, `replayedWith` holds
 * the `otherFields` of the turn that created it.
 */
type Anchor =
  | { type: 'never_threaded' }
  | { type: 'unthreaded' }
  | { type: 'create'; replacesLostThread: boolean }
  | { type: 'continue'; previousMessageId: string; createdWith: CreateOnlyJSON; replayedWith: string | null };

/**
 * A turn in flight: the request fields it sends and which of them are overrides, the messages its call staged, the
 * create-only fields its call gave, and the history edits to apply once it ends.
 */
class Turn {
  deferredMessages: Array<BetaMessageParam | BetaMessage> = [];
  replacementHistory: BetaMessageParam[] | null = null;
  /** The length of the stored history before `recordStop()`, until the next reply takes the place of that stop */
  storedBeforeStop: number | null = null;
  clearedToken: { token: string; replacedWith: BetaMessageThreadFields['resumption'] } | null = null;
  // As JSON: a copy, because the caller can still edit the values they gave.
  readonly createOnly: CreateOnlyJSON | null;
  readonly otherFields: string;

  constructor(
    public fields: BetaMessageThreadFields,
    public sentWith: Overrides,
    readonly ownMessages: readonly Entry[],
    // Less the ones set on the thread since the call, because the later value stands.
    public ownCreateOnly: CreateOnlyFields,
    threading: boolean,
  ) {
    this.createOnly = threading ? createOnlyJSON(fields) : null;
    const { system, tools, resumption, ...otherFields } = fields;
    // Sorted, so that equal fields give the same JSON whatever the order of their keys.
    this.otherFields = JSON.stringify(
      Object.entries(definedEntries(otherFields)).sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  }
}

export type { Turn };

/**
 * A thread's local view of the conversation: the full history, which part of it the server holds and which
 * reply the next turn continues from, the request fields for the next turn, and the turn in flight, if any.
 *
 * Sends nothing itself: it assembles each turn's `create()` arguments and records what the reply changes.
 */
export class ThreadState {
  options: BetaMessageThreadRequestOptions;
  readonly unsupportedRequestBehavior: UnsupportedRequestBehavior;
  #fields: BetaMessageThreadFields;
  #stored: Entry[] = [];
  #staged: Entry[] = [];
  #cutOffResume: { token: string; messageCount: number } | null = null;
  #anchor: Anchor;
  #turn: Turn | null = null;
  #turnNumber = 0;
  #updatedAtTurn = new Map<keyof Overrides, number>();
  hasResumptionBeta = false;
  toolCalls = new Map<string, ToolCallState>();
  readonly #logger: Logger;

  constructor({
    params,
    options,
    threading,
    logger,
  }: {
    params: BetaMessageThreadCreateParams;
    options: BetaMessageThreadRequestOptions;
    threading: boolean;
    logger: Logger;
  }) {
    const { messages, unsupportedRequestBehavior, ...fields } = params;
    rejectThreadField(fields);
    this.options = options;
    this.unsupportedRequestBehavior = unsupportedRequestBehavior ?? 'error';
    this.#fields = fields;
    this.#anchor = threading ? { type: 'create', replacesLostThread: false } : { type: 'never_threaded' };
    this.#logger = logger;
    this.push(messages ?? []);
  }

  /** Whether the conversation started as a thread, even if it has stopped threading. */
  get isThread(): boolean {
    return this.#anchor.type !== 'never_threaded';
  }

  /** Whether turns send a `thread` field at all. */
  get threading(): boolean {
    return this.#anchor.type === 'create' || this.#anchor.type === 'continue';
  }

  /** The `id` of the stored reply the next turn continues from, or `null` when it starts a new thread. */
  get previousMessageId(): string | null {
    return this.#anchor.type === 'continue' ? this.#anchor.previousMessageId : null;
  }

  /**
   * Every message the server holds plus those staged for the next turn, with any edits deferred by a turn in flight
   * already applied.
   */
  get messages(): BetaMessageParam[] {
    const messages =
      this.#turn?.replacementHistory?.slice() ??
      [...this.#stored, ...this.#staged].map((entry) => entry.param);
    if (this.#turn) messages.push(...this.#turn.deferredMessages.map(toMessageParam));
    return messages;
  }

  /**
   * The thread as the params of one call for the whole conversation: its request fields and full history. A new
   * object on each access. While a turn that creates the thread is in flight, it shows that turn's create-only fields.
   */
  get params(): BetaMessageThreadFields & { messages: BetaMessageParam[] } {
    const ownCreateOnly = this.#anchor.type === 'create' ? this.#turn?.ownCreateOnly : undefined;
    return { ...this.#fields, ...ownCreateOnly, messages: this.messages };
  }

  /** Stage messages for the next turn, skipping the reply just recorded and deferring while a turn is in flight. */
  push(messages: Iterable<BetaMessageParam | BetaMessage>): void {
    if (this.#turn) {
      this.#turn.deferredMessages.push(...messages);
      return;
    }
    for (const message of messages) {
      if (this.#repeatsLastReply(message)) continue;
      this.#staged.push({ param: toMessageParam(message), reply: null });
    }
  }

  /** The most recent reply the history records. */
  get #lastReply(): BetaMessage | null {
    for (const entries of [this.#staged, this.#stored]) {
      for (let i = entries.length - 1; i >= 0; i--) {
        if (entries[i]!.reply) return entries[i]!.reply;
      }
    }
    return null;
  }

  /** Whether `message` is the reply just recorded, pushed again right after it. */
  #repeatsLastReply(message: BetaMessageParam | BetaMessage): boolean {
    if ('id' in message && message.id === this.#lastReply?.id) return true;
    const last = this.#staged.at(-1) ?? this.#stored.at(-1);
    if (!last?.reply || ('id' in message && !sendsToken(last.sentWith))) return false;
    return sameMessage(message, last.param);
  }

  /** Apply the given request fields and request options to all later turns. */
  update(fields: BetaMessageThreadSendParams = {}, options: BetaMessageThreadRequestOptions = {}): void {
    rejectThreadField(fields);
    for (const field of Object.keys(definedEntries(fields)) as Field[]) {
      if (field === 'tools' && !this.#isChanged(field, fields)) continue;
      this.#updatedAtTurn.set(field, this.#turnNumber);
    }
    if (options.headers !== undefined) this.#updatedAtTurn.set('headers', this.#turnNumber);
    this.#fields = { ...this.#fields, ...definedEntries(fields) };
    this.options = { ...this.options, ...definedEntries(options) };
    for (const field of CREATE_ONLY_FIELDS) {
      if (fields[field] !== undefined) delete this.#turn?.ownCreateOnly[field];
    }
  }

  #isChanged(field: Field, fields: BetaMessageThreadSendParams): boolean {
    if (field === 'container') {
      const id = containerID(fields.container);
      return id != null && id !== containerID(this.#fields.container);
    }
    const json = (from: BetaMessageThreadSendParams) =>
      JSON.stringify(field === 'tools' ? from.tools?.map(toolDefinition) : from[field]);
    return fields[field] !== this.#fields[field] && json(fields) !== json(this.#fields);
  }

  /**
   * A copy with the same history and options that continues from no stored reply and has no turn in flight. Its request
   * fields are the same too, unless `fields` takes their place.
   */
  fork(fields: BetaMessageThreadFields = this.#fields): ThreadState {
    const fork = new ThreadState({
      params: { ...fields, unsupportedRequestBehavior: this.unsupportedRequestBehavior },
      options: this.options,
      threading: this.#anchor.type !== 'never_threaded',
      logger: this.#logger,
    });
    if (!this.threading) fork.stopThreading();
    fork.#cutOffResume = this.#cutOffResume;
    fork.hasResumptionBeta = this.hasResumptionBeta;
    fork.toolCalls = new Map(this.toolCalls);
    fork.#turnNumber = this.#turnNumber;
    fork.#updatedAtTurn = new Map(this.#updatedAtTurn);
    if (this.#turn?.replacementHistory) {
      fork.#staged = this.#turn.replacementHistory.map((param) => ({ param, reply: null }));
    } else {
      fork.#stored = [...this.#stored];
      fork.#staged = [...this.#staged];
    }
    if (this.#turn) fork.push(this.#turn.deferredMessages);
    return fork;
  }

  /** Replace the request fields with those of `params`, so a field it leaves out is gone, then `setMessages()`. */
  setParams({ messages, ...fields }: BetaMessageThreadFields & { messages: BetaMessageParam[] }): void {
    for (const field of Object.keys({ ...this.#fields, ...fields }) as Field[]) {
      if (this.#isChanged(field, fields)) this.#updatedAtTurn.set(field, this.#turnNumber);
    }
    this.#fields = fields;
    if (this.#turn) this.#turn.ownCreateOnly = {};
    this.setMessages(messages);
  }

  /**
   * Take the history from `messages`: additions to the current history are staged, and any other list replaces it
   * and starts a new thread.
   */
  setMessages(messages: BetaMessageParam[]): void {
    const entries = [...this.#stored, ...this.#staged];
    if (this.#turn) {
      // A turn in flight has already sent what is staged: an edit that only appends to it is deferred like
      // `push()`, and a rewritten history replaces the thread (and anything deferred so far) once the turn ends.
      const sent = entries.map((entry) => entry.param);
      if (startsWith(messages, sent)) {
        this.#turn.replacementHistory = null;
        this.#turn.deferredMessages = messages.slice(sent.length);
      } else {
        this.#turn.replacementHistory = messages;
        this.#turn.deferredMessages = [];
      }
      return;
    }
    if (
      !startsWith(
        messages,
        this.#stored.map((entry) => entry.param),
      )
    ) {
      this.#stored = [];
      if (this.threading) this.#anchor = { type: 'create', replacesLostThread: false };
    }
    this.#staged = [];
    // A message that is a recorded reply keeps that record, so a history copied from `messages` or `params` and
    // edited still knows which of its messages the thread received rather than was given.
    const key = ({ role, content }: BetaMessageParam) => JSON.stringify([role, content]);
    let replies: Map<string, Entry> | undefined;
    for (const message of messages.slice(this.#stored.length)) {
      if (this.#repeatsLastReply(message)) continue;
      let recorded: Entry | undefined;
      if (message.role === 'assistant') {
        replies ??= new Map(entries.filter((entry) => entry.reply).map((entry) => [key(entry.param), entry]));
        recorded = replies.get(key(message));
      }
      this.#staged.push({
        ...(recorded ?? { reply: null }),
        param: toMessageParam(message),
      });
    }
  }

  /** Whether the next turn has something to send: staged messages, or an unfinished reply to resume. */
  get hasTurnToSend(): boolean {
    return this.#staged.length > 0 || isUnfinishedStopReason(this.#stored.at(-1)?.reply?.stop_reason);
  }

  /** Stage `messages` and start the turn that sends them with the overrides `fields`, in flight until `endTurn()`. */
  startTurn(messages: Iterable<BetaMessageParam | BetaMessage>, fields: Overrides): Turn {
    if (this.#turn) {
      throw new AnthropicError(
        'Another `send()`, `parse()` or `stream()` is already in progress on this thread',
      );
    }
    rejectThreadField(fields);
    const alreadyStaged = this.#staged.length;
    this.push(messages);
    const ownMessages = this.#staged.slice(alreadyStaged);
    this.#retryPartialTurn();
    const overrides = this.#withResumption(definedEntries(fields));
    if (overrides.resumption === undefined && this.#isTokenStale) overrides.resumption = { type: 'enabled' };
    const ownCreateOnly: CreateOnlyFields = {};
    if (fields.system !== undefined) ownCreateOnly.system = fields.system;
    if (fields.tools !== undefined) ownCreateOnly.tools = fields.tools;
    const { headers, ...sent } = { ...this.#fields, ...overrides };
    const lastComplete = this.#stored.filter((entry) => entry.reply && !entry.partial).at(-1)?.reply;
    if (!sendsToken(sent) && !(lastComplete && resumptionToken(lastComplete))) this.toolCalls = new Map();
    const { fallback_credit_token, ...carried } = overrides;
    this.#turnNumber++;
    return (this.#turn = new Turn(
      sent,
      { ...carried, resumption: sent.resumption ?? null },
      ownMessages,
      ownCreateOnly,
      this.threading,
    ));
  }

  /**
   * Mark `turn` finished, take back the messages its call staged if no reply to them was kept, and apply the history
   * edits deferred during it.
   */
  endTurn(turn: Turn): void {
    if (turn.storedBeforeStop !== null) {
      this.#takeBackStop(turn);
      if (!turn.ownMessages.length) this.#restoreToken(turn);
      if (this.previousMessageId !== null) this.#startNewThread('resume_failed');
    }
    this.#turn = null;
    // A reply that was kept has moved everything staged into the stored history.
    this.#staged = this.#staged.filter((entry) => !turn.ownMessages.includes(entry));
    if (turn.replacementHistory) this.setMessages(turn.replacementHistory);
    this.push(turn.deferredMessages);
  }

  /**
   * Whether the turn should be sent again because `error` is a thread rejection this state has now adjusted for. With
   * `'continue_unthreaded'` a replay that finds the new thread lost as well stops threading, because the server may be
   * unable to store the conversation. That applies only if `turn` sends the request fields the replay did, because a
   * change to them may be what lost the thread.
   */
  recoversFrom(turn: Turn, error: unknown): boolean {
    if (!(error instanceof APIError)) return false;
    const continuesUnthreaded = this.unsupportedRequestBehavior === 'continue_unthreaded';
    const reason = replayReason(error);
    if (reason !== null && this.#anchor.type === 'continue') {
      const { replayedWith } = this.#anchor;
      if (reason === 'thread_not_found' && continuesUnthreaded && replayedWith === turn.otherFields) {
        this.#logger.info(
          `The server lost the thread again right after a replay; continuing without a thread: previous_message_id=${this.#anchor.previousMessageId}`,
        );
        this.stopThreading();
      } else {
        this.#startNewThread(reason);
      }
      return true;
    }
    const unsupported = unsupportedFeatures(error);
    if (unsupported !== null && this.threading && continuesUnthreaded) {
      this.#logger.info(
        `The server cannot thread this request; continuing without a thread: unsupported=${unsupported.join(
          ',',
        )}`,
      );
      this.stopThreading();
      return true;
    }
    return false;
  }

  /** Stop continuing from the stored reply so the turn re-sends the full history under a new thread. */
  #startNewThread(reason: NewThreadReason): void {
    this.#logger.info(
      `Replaying the full message history under a new thread: reason=${reason} previous_message_id=${this.previousMessageId}`,
    );
    this.#anchor = { type: 'create', replacesLostThread: reason === 'thread_not_found' };
  }

  /** Drop the `thread` field from this turn and every later one. */
  stopThreading(): void {
    if (this.threading) this.#anchor = { type: 'unthreaded' };
  }

  /**
   * Record a turn whose stream ended after `message_start` and before `message_stop`. The next turn starts a new
   * thread because the server holds either the whole reply or none of it.
   */
  recordPartialReply(
    turn: Turn,
    snapshot: BetaMessage,
    completedBlocks: ReadonlySet<BetaContentBlock>,
  ): void {
    this.#takeBackStop(turn);
    const token = sentToken(turn.fields);
    if (token && token === sentToken(this.#fields)) {
      this.#cutOffResume = { token, messageCount: this.#stored.length + this.#staged.length };
    }
    if (this.#dropsRefusedTurn(snapshot)) return;
    this.#restoreToken(turn);
    if (turn.fields.resumption === null) turn.sentWith.resumption = { type: 'disabled' };
    this.#storeTurn(turn, partialReply(snapshot, completedBlocks), { partial: true });
    if (this.previousMessageId !== null) {
      this.#startNewThread('stream_ended_before_message_stop');
    }
  }

  #restoreToken({ clearedToken }: Turn): void {
    if (!clearedToken || clearedToken.replacedWith !== this.#fields.resumption) return;
    const { token } = clearedToken;
    this.#fields = { ...this.#fields, resumption: { type: 'enabled', token } };
    this.#cutOffResume = { token, messageCount: this.#stored.length + this.#staged.length };
  }

  retryResumableTurn({ autoResumes }: { autoResumes: boolean }): void {
    const last = this.#stored.at(-1);
    if (!last?.reply) return;
    const { resumption } = last.sentWith;
    if (resumption ? resumption.type === 'enabled' : autoResumes) this.#retryPartialTurn();
  }

  dropStaleToken(): void {
    if (this.#isTokenStale) this.#fields = { ...this.#fields, resumption: { type: 'enabled' } };
  }

  /**
   * If nothing is staged and the history ends with a turn whose stream ended early (its messages, then its partial
   * reply if any content arrived), drop the partial reply and stage those messages again so the next turn re-sends
   * them.
   */
  #retryPartialTurn(): void {
    const tail = this.#stored.at(-1);
    if (this.#staged.length || !tail || (tail.reply && !tail.partial)) return;
    if (tail.reply) this.#stored.pop();
    let turnStart = this.#stored.length;
    while (turnStart > 0 && !this.#stored[turnStart - 1]!.reply) turnStart -= 1;
    this.#staged = this.#stored.splice(turnStart);
    this.#logger.info(
      `Re-sending the turn whose reply ended before \`message_stop\`: partial_reply_id=${
        tail.reply?.id ?? null
      }`,
    );
  }

  /**
   * Whether `reply` is a refusal on a thread, which records nothing of a turn the model refused, so the turn ends like
   * one that failed. The server may hold the refused turn all the same, so the next turn starts a new thread.
   */
  #dropsRefusedTurn(reply: BetaMessage): boolean {
    if (reply.stop_reason !== 'refusal' || !this.isThread) return false;
    if (this.previousMessageId !== null) this.#startNewThread('refusal');
    return true;
  }

  /** Move what was staged into the stored history, followed by `reply` if there is one. */
  #storeTurn({ sentWith }: Turn, reply: BetaMessage | null, { partial }: { partial: boolean }): void {
    this.#stored.push(...this.#staged);
    this.#staged = [];
    const turnNumber = this.#turnNumber;
    if (reply) this.#stored.push({ param: toMessageParam(reply), reply, partial, sentWith, turnNumber });
  }

  /**
   * Record `message` as the reply of `turn`, for the next turn to continue from. The server does not store a reply
   * that a fallback model wrote, so the turn after one starts a new thread.
   */
  recordReply(turn: Turn, message: BetaMessage): void {
    this.hasResumptionBeta = message.incomplete_content != null;
    // The caller's token continues an earlier reply than this one.
    if (sendsToken(this.#fields)) this.#fields = { ...this.#fields, resumption: { type: 'enabled' } };
    this.#takeBackStop(turn);
    if (this.#dropsRefusedTurn(message)) return;
    this.#storeTurn(turn, message, { partial: false });
    if (this.#anchor.type === 'create') {
      this.#fields = { ...this.#fields, ...turn.ownCreateOnly };
    }
    if (this.threading && turn.createOnly) {
      this.#anchor = {
        type: 'continue',
        previousMessageId: message.id,
        createdWith: turn.createOnly,
        replayedWith:
          this.#anchor.type === 'create' && this.#anchor.replacesLostThread ? turn.otherFields : null,
      };
      if (message.usage.iterations?.some((iteration) => iteration.type === 'fallback_message')) {
        this.#startNewThread('fallback_message');
      }
    }
    if (message.container) {
      this.#adoptContainer(message.container.id);
    }
  }

  /** Record `message`, the turn so far, for `turn` to resume from a token. The next reply replaces it. */
  recordStop(turn: Turn, message: BetaMessage): void {
    this.#takeBackStop(turn);
    const storedBeforeStop = this.#stored.length;
    const token = sentToken(this.#fields);
    this.recordReply(turn, message);
    if (token && token === sentToken(turn.fields)) {
      turn.clearedToken = { token, replacedWith: this.#fields.resumption };
    }
    turn.storedBeforeStop = storedBeforeStop;
    turn.sentWith = this.#withResumption({ resumption: { type: 'enabled' }, headers: turn.sentWith.headers });
    const { headers, ...fields } = turn.sentWith;
    turn.fields = { ...turn.fields, ...fields };
  }

  /** Undo `recordStop()`: drop the stop, and stage the messages of its turn again. */
  #takeBackStop(turn: Turn): void {
    if (turn.storedBeforeStop === null) return;
    this.#staged = this.#stored.splice(turn.storedBeforeStop).slice(0, -1);
    turn.storedBeforeStop = null;
  }

  get #isTokenStale(): boolean {
    const cutOff = this.#cutOffResume;
    return !!cutOff && cutOff.token === sentToken(this.#fields) && this.messages.length > cutOff.messageCount;
  }

  get hasToken(): boolean {
    return this.nextToken !== undefined || sendsToken(this.#fields);
  }

  get isPaused(): boolean {
    return this.hasToken || this.endingReply?.stop_reason === 'pause_turn';
  }

  get nextTurnSendsToken(): boolean {
    return sendsToken({ ...this.#fields, ...this.#withResumption({}) });
  }

  get nextTurnDropsToken(): boolean {
    return this.#staged.length > 0 && this.#isTokenStale;
  }

  get nextToken(): string | undefined {
    return this.endingReply ? resumptionToken(this.endingReply) : undefined;
  }

  get endingReply(): BetaMessage | null {
    const last = this.#staged.at(-1) ?? this.#stored.at(-1);
    const isDropped = !this.#staged.length && last?.reply && last.partial;
    return (isDropped ? this.#stored.at(-2) : last)?.reply ?? null;
  }

  /**
   * The tool calls of the turn that `message` ends, with those from before a resume. With the resumption beta, the API
   * skips the calls before a `fallback` block, and rejects results for them.
   */
  callsToAnswer(message: BetaMessage | BetaMessageParam): BetaToolUseBlock[] {
    const entries = [...this.#stored, ...this.#staged];
    let entry = entries.pop();
    while (entry && !sameMessage(message, entry.param)) entry = entries.pop();
    const resumed = entry?.reply && sendsToken(entry.sentWith) ? entries : [];
    return toolCalls([...resumed.map(({ param }) => param), toMessageParam(message)], {
      skipBeforeFallback: this.hasResumptionBeta,
    });
  }

  /** The tool calls of the turn that the one in flight resumes. */
  get waitingCalls(): BetaToolUseBlock[] {
    if (!this.#turn || !sendsToken(this.#turn.sentWith)) return [];
    return toolCalls(
      [...this.#stored, ...this.#staged].map(({ param }) => param),
      { skipBeforeFallback: true },
    );
  }

  /** `overrides` for a turn that may resume the last reply. */
  #withResumption(overrides: Overrides): Overrides {
    const last = this.#staged.at(-1) ?? this.#stored.at(-1);
    const fields = { ...this.#fields, ...overrides };
    const { compaction, resumption = { type: 'enabled' } } = fields;
    if (!last?.reply || compaction || resumption?.type !== 'enabled' || resumption.token) return overrides;

    const { container, stop_details, stop_reason } = last.reply;
    const token = resumptionToken(last.reply);
    // With resumption enabled, the API only resumes a `pause_turn` from a token.
    const isDisabled = stop_reason === 'pause_turn' && (stop_details != null || fields.resumption);
    if (token === undefined && !isDisabled) return overrides;

    const hasOnlyReplyID =
      container &&
      [container.id, { id: container.id }].some(
        (bare) => JSON.stringify(bare) === JSON.stringify(this.#fields.container),
      );
    const isUpdated = (field: Field) =>
      !this.#turn &&
      !(field === 'container' && hasOnlyReplyID) &&
      (this.#updatedAtTurn.get(field) ?? 0) >= last.turnNumber;
    const resumed: Overrides = {
      ...Object.fromEntries(Object.entries(last.sentWith).filter(([field]) => !isUpdated(field as Field))),
      ...overrides,
      resumption: token === undefined ? { type: 'disabled' } : { ...resumption, token },
    };
    const named = isUpdated('container') ? fields.container : overrides.container;
    if (container && !containerID(named)) {
      resumed.container = withContainerID({ ...this.#fields, ...resumed }.container, container.id);
    }
    return resumed;
  }

  /**
   * Continue in the container `containerId` on later turns, unless the thread already names one: container-bound
   * server tools reject a follow-up request that omits the container the previous turn ran in.
   */
  #adoptContainer(containerId: string): void {
    const { container } = this.#fields;
    if (container == null) {
      this.#fields = { ...this.#fields, container: containerId };
    } else if (typeof container === 'object' && container.id == null) {
      this.#fields = { ...this.#fields, container: { ...container, id: containerId } };
    }
  }

  /**
   * The `create()` arguments of `turn` except `stream`: request fields, betas, the `thread` field with the delta or
   * full history, and request options.
   */
  buildCreateArguments(
    turn: Turn,
    { resolveHeaders = (headers) => headers, ...options }: TurnOptions,
    { stream }: { stream: boolean },
  ): CreateArguments {
    this.#checkCreateOnly(turn.createOnly);
    const anchor = this.#anchor;
    // A `continue` sends only what the server lacks. With nothing staged after a `pause_turn` reply that is
    // nothing: the server holds the unfinished turn and resumes it from an empty `messages`.
    let stored = anchor.type === 'continue' ? [] : this.#stored.map((entry) => entry.param);
    // The caller set the cache markers of an answered message for the request that first sent it, and a thread that
    // sends them all again in one request can exceed what a request may hold. A stored message after the last reply
    // was never answered, so it goes out as given.
    if (anchor.type !== 'never_threaded') {
      const isAnswer = this.#stored.map((entry) => entry.reply !== null);
      while (sendsToken(turn.fields) && isAnswer.at(-1)) isAnswer.pop();
      const answered = isAnswer.lastIndexOf(true) + 1;
      stored = stored.map((message, i) => (i < answered ? withoutCacheControl(message) : message));
    }
    const params: CreateArguments['params'] = {
      ...(turn.fields as Omit<MessageCreateParamsBase, 'messages'>),
      messages: [...stored, ...this.#staged.map((entry) => entry.param)],
    };
    if (sendsToken(params)) params.messages = joinLastTurn(params.messages);
    if (this.threading && !params.betas?.includes(MESSAGE_THREADS_BETA)) {
      params.betas = [...(params.betas ?? []), MESSAGE_THREADS_BETA];
    }
    if (anchor.type === 'create') {
      params.thread = { type: 'create' };
    } else if (anchor.type === 'continue') {
      params.thread = { type: 'continue', previous_message_id: anchor.previousMessageId };
      for (const field of CREATE_ONLY_FIELDS) delete params[field];
    }
    options.headers = resolveHeaders(params.resumption ? turn.sentWith.headers : options.headers);
    return { params, options: this.#requestOptions(options, { stream }) };
  }

  /** Throws if the thread refuses a turn with the overrides `fields`, as that turn would before it is sent. */
  checkNextTurn(fields: BetaMessageThreadSendParams): void {
    if (!this.threading) return;
    this.#checkCreateOnly(createOnlyJSON({ ...this.#fields, ...definedEntries(fields) }));
  }

  /**
   * The server takes the create-only fields from the thread on a `continue` and never sees the turn's own, so a
   * `continue` that changes one throws.
   */
  #checkCreateOnly(createOnly: CreateOnlyJSON | null): void {
    if (this.#anchor.type !== 'continue' || !createOnly) return;
    const { createdWith } = this.#anchor;
    const changed = CREATE_ONLY_FIELDS.filter((field) => createOnly[field] !== createdWith[field]);
    if (changed.length) {
      const names = changed.map((field) => `\`${field}\``).join(' and ');
      throw new AnthropicError(
        `Cannot change ${names} on a thread: the server keeps the \`system\` and \`tools\` the thread was created ` +
          'with. To change them, start a new thread from `thread.params`.' +
          (changed.includes('tools') ?
            ' To add or remove tools on this thread, send `tool_addition` or `tool_removal` blocks in a ' +
            '`system` message.'
          : ''),
      );
    }
  }

  #requestOptions(
    overrides: BetaMessageThreadRequestOptions,
    { stream }: { stream: boolean },
  ): RequestOptions {
    const options: RequestOptions = { ...this.options, ...definedEntries(overrides) };
    if (stream) {
      options.headers = buildHeaders([{ [STAINLESS_HELPER_METHOD_HEADER]: 'stream' }, options.headers]);
    }
    // Added last, apart from the options, which the caller can replace.
    if (this.#anchor.type !== 'never_threaded') {
      options.headers = buildHeaders([options.headers, helperHeader('message-thread')]);
    }
    if (this.threading) {
      options.headers = withThreadsBeta(options.headers);
    }
    return options;
  }
}

// A reply with one of these stop reasons is an unfinished turn: a request with no new message has the server go on
// from where it stopped (`compaction` hands the turn back before the model answers). On a thread that request is a
// `continue` with `messages: []`; without one it re-sends the full history, which ends in the unfinished reply.
const UNFINISHED_STOP_REASONS = ['pause_turn', 'compaction'] as const;

export type UnfinishedStopReason = (typeof UNFINISHED_STOP_REASONS)[number];

export function isUnfinishedStopReason(
  stopReason: BetaStopReason | null | undefined,
): stopReason is UnfinishedStopReason {
  return UNFINISHED_STOP_REASONS.some((unfinished) => unfinished === stopReason);
}

const MESSAGE_THREADS_BETA = 'message-threads-2026-08-12';

/** Request fields the server takes from the thread on a `continue` and rejects if the request repeats them. */
const CREATE_ONLY_FIELDS = ['system', 'tools'] as const;

type CreateOnlyFields = Pick<BetaMessageThreadFields, (typeof CREATE_ONLY_FIELDS)[number]>;

type CreateOnlyJSON = Record<keyof CreateOnlyFields, string | undefined>;

function createOnlyJSON(fields: BetaMessageThreadFields): CreateOnlyJSON {
  return { system: JSON.stringify(fields.system), tools: JSON.stringify(fields.tools) };
}

function containerID(container: BetaMessageThreadFields['container']): string | null | undefined {
  return typeof container === 'string' ? container : container?.id;
}

/**
 * `headers` with the threads beta appended to a caller-set `anthropic-beta` header, which would otherwise replace the
 * one `create()` builds from `betas`.
 */
function withThreadsBeta(headers: HeadersLike | undefined): HeadersLike | undefined {
  const callerBetas = buildHeaders([headers]).values.get('anthropic-beta');
  if (callerBetas === null) return headers;
  return buildHeaders([headers, { 'anthropic-beta': appendHeaderValue(callerBetas, MESSAGE_THREADS_BETA) }]);
}

function sentToken({ resumption }: BetaMessageThreadFields): string | null | undefined {
  return resumption?.type === 'enabled' ? resumption.token : undefined;
}

/** The `error_code` of a rejection that a full replay under a new thread recovers from, if it is one. */
function replayReason(error: APIError): ReplayErrorCode | null {
  const errorCode = errorDetails(error)?.['error_code'];
  return REPLAY_ERROR_CODES.find((code) => code === errorCode) ?? null;
}

const REPLAY_ERROR_CODES = [
  'thread_not_found',
  'thread_already_continued',
  'thread_continue_in_flight',
] as const;

type ReplayErrorCode = (typeof REPLAY_ERROR_CODES)[number];

type NewThreadReason =
  | ReplayErrorCode
  | 'stream_ended_before_message_stop'
  | 'refusal'
  | 'fallback_message'
  | 'resume_failed';

/** The `unsupported` values of a `thread_unsupported_request` rejection, or `null` for any other error. */
function unsupportedFeatures(error: APIError): string[] | null {
  const details = errorDetails(error);
  if (details?.['error_code'] !== 'thread_unsupported_request') return null;
  const unsupported = details['unsupported'];
  return Array.isArray(unsupported) ? unsupported.map(String) : [];
}

/** The `error.details` object of the response body, or `null` when the body has none. */
function errorDetails(error: APIError): Record<string, unknown> | null {
  const body = error.error as { error?: { details?: unknown } } | undefined;
  const details = body?.error?.details;
  return isObj(details) ? details : null;
}

/** Throws if `fields` has a `thread`. The field types leave it out, which an untyped caller or a cast gets past. */
export function rejectThreadField(fields: object): void {
  if ('thread' in fields && fields.thread !== undefined) {
    throw new TypeError('`thread` cannot be set here. The message thread sets it for each request itself.');
  }
}

/** `object` without the keys whose value is `undefined`, so a spread of it leaves those keys as they were. */
export function definedEntries<T extends object>(object: T): T {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined)) as T;
}

/**
 * The part of a streamed reply worth keeping when the stream ended early, or `null` if nothing is. An unfinished block
 * stays only if it is `text`, because the `input` or `signature` of any other is incomplete.
 */
function partialReply(
  snapshot: BetaMessage,
  completedBlocks: ReadonlySet<BetaContentBlock>,
): BetaMessage | null {
  const content = snapshot.content.filter(
    (block) => completedBlocks.has(block) || (block.type === 'text' && block.text),
  );
  return content.length ? { ...snapshot, content } : null;
}

/**
 * A copy of `value`, a message or a content block, without its `cache_control` and that of the blocks and tool in it.
 * Those are reached through the keys below only, so the value of any other key is carried over as it is.
 */
function withoutCacheControl<T>(value: T): T {
  if (!isObj(value)) return value;
  const { cache_control, ...copy }: Record<string, unknown> = value;
  for (const key of ['content', 'source', 'tool', 'definition', 'tool_references']) {
    const nested = copy[key];
    if (Array.isArray(nested)) copy[key] = nested.map(withoutCacheControl);
    else if (isObj(nested)) copy[key] = withoutCacheControl(nested);
  }
  return copy as T;
}

/** The tool calls of the assistant turn that `messages` end in, if they end in one. */
function toolCalls(
  messages: BetaMessageParam[],
  { skipBeforeFallback }: { skipBeforeFallback: boolean },
): BetaToolUseBlock[] {
  const last = joinLastTurn(messages).at(-1);
  if (last?.role !== 'assistant' || typeof last.content === 'string') return [];
  const start = skipBeforeFallback ? last.content.map((block) => block.type).lastIndexOf('fallback') + 1 : 0;
  return last.content.slice(start).filter((block) => block.type === 'tool_use');
}

/** Whether `messages` begins with every message of `prefix`, in order. */
function startsWith(messages: readonly BetaMessageParam[], prefix: readonly BetaMessageParam[]): boolean {
  return prefix.length <= messages.length && prefix.every((message, i) => sameMessage(message, messages[i]!));
}

/** Whether every field of the two messages is equal. A reply given as it was received counts as its param. */
export function sameMessage(a: BetaMessageParam | BetaMessage, b: BetaMessageParam | BetaMessage): boolean {
  const [left, right] = [toMessageParam(a), toMessageParam(b)];
  const keys = Object.keys({ ...left, ...right }) as Array<keyof BetaMessageParam>;
  return keys.every(
    (key) => left[key] === right[key] || JSON.stringify(left[key]) === JSON.stringify(right[key]),
  );
}

function toMessageParam(message: BetaMessageParam | BetaMessage): BetaMessageParam {
  return 'id' in message ? { role: message.role, content: message.content } : message;
}

export function toMessageList(
  input: BetaMessageThreadInput | undefined,
): ReadonlyArray<BetaMessageParam | BetaMessage> {
  if (input === undefined) return [];
  return isReadonlyArray(input) ? input : [input];
}

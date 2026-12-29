import type { Anthropic } from '../../client';
import { APIPromise } from '../../core/api-promise';
import { AnthropicError, APIUserAbortError } from '../../core/error';
import { Stream } from '../../core/streaming';
import { type APIResponseProps, addResponseIDs } from '../../internal/parse';
import { loggerFor } from '../../internal/utils/log';
import type {
  BetaMessage,
  BetaMessageParam,
  BetaRawMessageStreamEvent,
  MessageCreateParamsBase,
} from '../../resources/beta/messages/messages';
import {
  type BetaParseableMessageCreateParams,
  type ParsedBetaMessage,
  parseBetaMessage,
} from '../beta-parser';
import { BetaMessageStream, type CreateStreamingMessage } from '../BetaMessageStream';
import {
  BetaToolRunner,
  type BetaToolRunnerRequestOptions,
  type BetaToolRunnerSettings,
} from '../tools/BetaToolRunner';
import { joinMessages, joinStreams } from '../internal/auto-resume/join-responses';
import { autoResumeOptions } from '../internal/auto-resume/middleware';
import { ResumedTurn } from '../internal/auto-resume/ResumedTurn';
import { assertOneOutputFormat } from '../internal/beta-messages-request';
import { ThreadState, rejectThreadField, toMessageList, type Turn } from '../internal/threads/ThreadState';
import {
  type BetaMessageThreadCreateParams,
  type BetaMessageThreadInput,
  type BetaMessageThreadRequestOptions,
  type BetaMessageThreadSendParams,
} from './params';

/** The params of `thread.toolRunner()`: the runner's own settings. Every other param is the thread's. */
export type BetaMessageThreadToolRunnerParams = BetaToolRunnerSettings;

export {
  type BetaMessageThreadCreateParams,
  type BetaMessageThreadFields,
  type BetaMessageThreadInput,
  type BetaMessageThreadRequestOptions,
  type BetaMessageThreadSendParams,
  type UnsupportedRequestBehavior,
} from './params';

/**
 * A conversation the server holds between turns, so each request sends only the new messages.
 *
 * Create one with `client.beta.messages.thread(...)`. A thread runs one turn at a time.
 */
export class BetaMessageThread<ParsedT = null> {
  /** @internal */
  readonly _client: Anthropic;
  /** @internal */
  _state: ThreadState;

  /** Start a thread on `client` with the params of `client.beta.messages.thread()`. Sends nothing. */
  constructor(
    client: Anthropic,
    params: BetaMessageThreadCreateParams,
    options?: BetaMessageThreadRequestOptions,
  ) {
    if (!client._supportsMessageThreads) {
      throw new AnthropicError(
        'Message threads are not available on this client; use `client.beta.messages.create()` with the full `messages` instead',
      );
    }
    assertOneOutputFormat(params);
    this._client = client;
    this._state = new ThreadState({
      params,
      options: options ?? {},
      threading: true,
      logger: loggerFor(client),
    });
  }

  /** @internal A thread over an existing state. */
  static _fromState<ParsedT>(client: Anthropic, state: ThreadState): BetaMessageThread<ParsedT> {
    const thread: BetaMessageThread<ParsedT> = Object.create(BetaMessageThread.prototype);
    return Object.assign(thread, { _client: client, _state: state });
  }

  /** The full conversation, in a new array: every message the server holds plus those staged for the next turn. */
  get messages(): BetaMessageParam[] {
    return this._state.messages;
  }

  /** The response `id` the next turn continues from, or `null` when the next turn starts a new thread. */
  get previousMessageId(): string | null {
    return this._state.previousMessageId;
  }

  /** The params of a `client.beta.messages.thread()` call for the whole conversation, in a new object. */
  get params(): BetaMessageThreadCreateParams &
    Required<Pick<BetaMessageThreadCreateParams, 'messages' | 'unsupportedRequestBehavior'>> {
    return { ...this._state.params, unsupportedRequestBehavior: this._state.unsupportedRequestBehavior };
  }

  /** Stage messages for the next turn without sending anything. */
  append(...messages: Array<BetaMessageParam | BetaMessage>): void {
    this._state.push(messages);
  }

  /**
   * Send the staged messages and `messages` as one turn and resolve to the reply. `params` and `options` apply to this
   * turn only. With `resumption` enabled, a later call that resumes the turn reuses its `params` and `headers` unless
   * they are replaced. Throws while another `send()` / `parse()` / `stream()` on this thread is in progress.
   */
  send(
    messages?: BetaMessageThreadInput,
    params: BetaMessageThreadSendParams = {},
    options: BetaMessageThreadRequestOptions = {},
  ): APIPromise<BetaMessage> {
    return this._send(messages, params, options, (reply) => reply);
  }

  /**
   * Like `send()`, and parses the reply into `parsed_output` against the `output_config.format` (or `output_format`)
   * the thread was created with.
   */
  parse(
    messages?: BetaMessageThreadInput,
    params: BetaMessageThreadSendParams = {},
    options: BetaMessageThreadRequestOptions = {},
  ): APIPromise<ParsedBetaMessage<ParsedT>> {
    return this._send(
      messages,
      params,
      options,
      (reply) =>
        parseBetaMessage(reply, this._state.params as BetaParseableMessageCreateParams, {
          logger: loggerFor(this._client),
        }) as ParsedBetaMessage<ParsedT>,
    );
  }

  /** @internal */
  _send<T>(
    messages: BetaMessageThreadInput | undefined,
    params: BetaMessageThreadSendParams,
    options: BetaMessageThreadRequestOptions,
    parseReply: (reply: BetaMessage) => T,
  ): APIPromise<T> {
    const turn = this._state.startTurn(toMessageList(messages), { ...params, headers: options.headers });
    // The reply is parsed and recorded as soon as it arrives, whether or not the caller awaits it.
    const received = (async () => {
      try {
        const reply = await this._receiveReply(turn, options);
        this._state.recordReply(turn, reply.data);
        return reply;
      } finally {
        this._state.endTurn(turn);
      }
    })();
    return new APIPromise<T>(this._client, received, async () => {
      const { data, response } = await received;
      return addResponseIDs(parseReply(data), response);
    });
  }

  /** @internal The reply to `turn`, with the output of every request that resumed it. */
  async _receiveReply(
    turn: Turn,
    options: BetaMessageThreadRequestOptions,
  ): Promise<APIResponseProps & { data: BetaMessage }> {
    const send = async () => {
      const { request, props } = await this._createWithRecovery(turn, options, { stream: false });
      // Parsed by the request itself, so a reply gets all that `create()` does with one.
      const data = (await request) as BetaMessage;
      return { ...props, data };
    };
    const first = await send();
    const resumed = this._startResumedTurn(first);
    if (!resumed) return first;
    return joinMessages(resumed, first, () => {
      this._state.recordStop(turn, resumed.message);
      return send();
    });
  }

  /** @internal The turn that `props` started, if the client has `betaAutoResumeMiddleware` to resume it. */
  _startResumedTurn({ options }: APIResponseProps): ResumedTurn | undefined {
    const limits = this._state.isThread ? autoResumeOptions(this._client) : undefined;
    return limits && new ResumedTurn(limits, options);
  }

  /** Like `send()`, and returns the reply's stream. The turn is in progress until the stream ends or is aborted. */
  stream(
    messages?: BetaMessageThreadInput,
    params: BetaMessageThreadSendParams = {},
    options: BetaMessageThreadRequestOptions = {},
  ): BetaMessageStream<ParsedT> {
    const stream = new BetaMessageStream<ParsedT>(this._state.params as MessageCreateParamsBase, {
      logger: loggerFor(this._client),
      client: this._client,
    });
    this._stream(stream, messages, params, options);
    return stream;
  }

  /**
   * @internal `stream()` on a stream the caller made: the thread records the reply once `stream` reaches `message_stop`,
   * and is free for the next turn when the request ends or `stream` is aborted, before the final events fire.
   */
  _stream(
    stream: BetaMessageStream<ParsedT>,
    messages: BetaMessageThreadInput | undefined,
    turnParams: BetaMessageThreadSendParams,
    turnOptions: BetaMessageThreadRequestOptions,
  ): void {
    const turn = this._state.startTurn(toMessageList(messages), {
      ...turnParams,
      headers: turnOptions.headers,
    });
    // Recorded from the raw snapshot, because the server also stores a reply whose structured output fails to parse.
    // The snapshot is kept here because the stream clears its own once the body has ended.
    let received: BetaMessage | undefined;
    let completedBlocks = 0;
    let stopped = false;
    let resumed: ResumedTurn | undefined;
    stream.on('streamEvent', (event, snapshot) => {
      if (stopped) return;
      received = snapshot;
      if (event.type === 'content_block_stop') completedBlocks = snapshot.content.length;
      if (event.type === 'message_stop') {
        stopped = true;
        // The next turn continues from the last response, and a resumed stream shows the `id` of the first.
        if (resumed?.resumes) snapshot.id = resumed.message.id;
        this._state.recordReply(turn, snapshot);
        this._state.endTurn(turn);
      }
    });
    const endEarly = () => {
      if (stopped) return;
      stopped = true;
      if (received) this._state.recordPartialReply(turn, received, completedBlocks);
      this._state.endTurn(turn);
    };
    // Abort listeners run inside `abort()`, so the thread is free as soon as the caller has aborted the stream.
    stream.controller.signal.addEventListener('abort', endEarly, { once: true });
    const createTurn: CreateStreamingMessage = (_body, options) => {
      const send = () =>
        this._createWithRecovery(turn, { ...turnOptions, signal: options?.signal }, { stream: true });
      return new APIPromise<Stream<BetaRawMessageStreamEvent>>(
        this._client,
        send().then(({ props }) => props),
      )._thenUnwrap((events, props) => {
        const started = this._startResumedTurn(props);
        if (!started) return events;
        resumed = started;
        const joined = joinStreams(started, { response: props.response, events }, async () => {
          if (options?.signal?.aborted) throw new APIUserAbortError();
          this._state.recordStop(turn, started.message);
          const { request, props } = await send();
          return { response: props.response, events: (await request) as Stream<BetaRawMessageStreamEvent> };
        });
        return new Stream(() => joined, stream.controller, this._client);
      });
    };
    stream._start(
      createTurn,
      this._state.params as MessageCreateParamsBase,
      { signal: turnOptions.signal ?? this._state.options.signal },
      endEarly,
    );
  }

  /**
   * Change the request fields and request options of all later turns without sending anything. `system` and `tools`
   * cannot change once a turn has created the thread.
   */
  update(params: BetaMessageThreadSendParams = {}, options: BetaMessageThreadRequestOptions = {}): void {
    this._state.update(params, options);
  }

  /**
   * `client.beta.messages.toolRunner()` over this thread: call its runnable `tools` whenever the model asks for one,
   * until a reply makes no tool call. The replies and tool results become part of the thread's history.
   */
  toolRunner(
    params?: BetaMessageThreadToolRunnerParams & { stream?: false | undefined },
    options?: BetaToolRunnerRequestOptions,
  ): BetaToolRunner<false>;
  toolRunner(
    params: BetaMessageThreadToolRunnerParams & { stream: true },
    options?: BetaToolRunnerRequestOptions,
  ): BetaToolRunner<true>;
  toolRunner(
    params?: BetaMessageThreadToolRunnerParams,
    options?: BetaToolRunnerRequestOptions,
  ): BetaToolRunner<boolean>;
  toolRunner(
    params: BetaMessageThreadToolRunnerParams = {},
    options: BetaToolRunnerRequestOptions = {},
  ): BetaToolRunner<boolean> {
    rejectThreadField(params);
    return new BetaToolRunner(this, params, options);
  }

  /**
   * Return a new, independent thread with a copy of this one's history, request fields and request options, and no
   * `previousMessageId`. Sends nothing.
   */
  fork(): BetaMessageThread<ParsedT> {
    return BetaMessageThread._fromState<ParsedT>(this._client, this._state.fork());
  }

  /**
   * @internal One `create()` call for `turn` and the response to it, re-sent as long as the state can recover from
   * the rejection.
   */
  async _createWithRecovery(
    turn: Turn,
    turnOptions: BetaMessageThreadRequestOptions,
    { stream }: { stream: boolean },
  ): Promise<{ request: APIPromise<unknown>; props: APIResponseProps }> {
    for (;;) {
      const { params, options } = this._state.buildCreateArguments(turn, turnOptions, { stream });
      const request = this._client.beta.messages.create({ ...params, stream }, options);
      try {
        const props = await request._responseProps();
        // Reading the body can send the request again, and the server can reject that one too.
        if (!stream) await request;
        return { request, props };
      } catch (error) {
        // abort() releases the thread synchronously. A late rejection no longer belongs to the active turn.
        if (stream && turnOptions.signal?.aborted) throw new APIUserAbortError();
        if (!this._state.recoversFrom(turn, error)) throw error;
      }
    }
  }
}

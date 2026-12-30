import { AnthropicError } from '../../core/error';
import { iterBody } from '../shims';
import { LineDecoder, type Bytes } from './line';

export class JSONLDecoder<T> {
  controller: AbortController;

  constructor(
    private iterator: AsyncIterableIterator<Bytes> | undefined,
    controller: AbortController,
    // Node's fetch cancels an unread body once its response is garbage collected, so we hold a reference.
    private response?: Response,
  ) {
    this.controller = controller;
  }

  private async *decoder(): AsyncIterator<T, any, undefined> {
    const iterator = this.iterator;
    if (!iterator) {
      throw new AnthropicError('Cannot iterate over a consumed stream.');
    }
    // Lets the iterator be collected with this generator, even if the decoder is still held.
    this.iterator = undefined;

    const lineDecoder = new LineDecoder();
    for await (const chunk of iterator) {
      for (const line of lineDecoder.decode(chunk)) {
        yield JSON.parse(line) as T;
      }
    }

    for (const line of lineDecoder.flush()) {
      yield JSON.parse(line) as T;
    }
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    return this.decoder();
  }

  static fromResponse<T>(
    response: Response,
    controller: AbortController,
    streamIdleTimeout?: number | null,
  ): JSONLDecoder<T> {
    if (!response.body) {
      controller.abort();
      if (
        typeof (globalThis as any).navigator !== 'undefined' &&
        (globalThis as any).navigator.product === 'ReactNative'
      ) {
        throw new AnthropicError(
          `The default react-native fetch implementation does not support streaming. Please use expo/fetch: https://docs.expo.dev/versions/latest/sdk/expo/#expofetch-api`,
        );
      }
      throw new AnthropicError(`Attempted to iterate over a response with no body`);
    }

    const chunks = iterBody<Bytes>(response.body, controller, streamIdleTimeout);
    return new JSONLDecoder(chunks, controller, response);
  }
}

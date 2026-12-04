import { AnthropicError } from '../../core/error';

/** The client returns a body that is not JSON, such as the error page of a proxy, as text. */
export function checkJSON<T>(body: T): T {
  if (typeof body === 'string') throw new AnthropicError('the response is not JSON');
  return body;
}

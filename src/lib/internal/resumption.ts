import { isObj } from '../../internal/utils/values';
import type {
  BetaContainerParams,
  BetaContentBlockParam,
  BetaMessage,
  BetaMessageParam,
  MessageCreateParams,
} from '../../resources/beta/messages/messages';

export function resumptionToken({ stop_details }: BetaMessage): string | undefined {
  const resumption = stop_details && 'resumption' in stop_details ? stop_details.resumption : undefined;
  return resumption?.type === 'available' ? resumption.token : undefined;
}

export function sendsToken({ resumption }: Pick<MessageCreateParams, 'resumption'>): boolean {
  return resumption?.type === 'enabled' && !!resumption.token;
}

/** `messages` with the assistant messages they end in merged into one, or left out if they are empty. */
export function joinLastTurn(messages: BetaMessageParam[]): BetaMessageParam[] {
  const earlier = [...messages];
  const content: BetaContentBlockParam[] = [];
  for (let last = earlier.at(-1); last?.role === 'assistant'; last = earlier.at(-1)) {
    content.unshift(...toBlocks(last.content));
    earlier.pop();
  }
  return content.length ? [...earlier, { role: 'assistant', content }] : earlier;
}

function toBlocks(content: string | BetaContentBlockParam[]): BetaContentBlockParam[] {
  if (typeof content !== 'string') return content;
  return content ? [{ type: 'text', text: content }] : [];
}

export function lastBlockType(messages: BetaMessageParam[]): string {
  const content = messages.at(-1)?.content;
  const last = Array.isArray(content) ? content.at(-1) : undefined;
  return last?.type ?? '';
}

export function withContainerID(
  container: MessageCreateParams['container'],
  id: string,
): BetaContainerParams | string {
  return isObj(container) ? { ...container, id } : id;
}

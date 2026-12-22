import { JSON_BUF_PROPERTY, withLazyInput } from '../../internal/message-stream-utils';
import type { BetaContentBlock, BetaIncompleteContentBlock } from '../../resources/beta/messages/messages';

export function toIncompleteContent(block: BetaContentBlock): BetaIncompleteContentBlock[] {
  switch (block.type) {
    case 'text':
      return [
        { ...block, type: 'incomplete_text', citations: block.citations?.length ? block.citations : null },
      ];
    case 'thinking': {
      const { signature, ...thinking } = block;
      return [{ ...thinking, type: 'incomplete_thinking' }];
    }
    case 'tool_use':
      return [
        { ...withPartialJSON(block), type: 'incomplete_tool_use', toolset_name: block.toolset_name ?? null },
      ];
    case 'server_tool_use':
      return [{ ...withPartialJSON(block), type: 'incomplete_server_tool_use' }];
    case 'mcp_tool_use':
      return [{ ...withPartialJSON(block), type: 'incomplete_mcp_tool_use' }];
    default:
      return [];
  }
}

function withPartialJSON<T extends { id: string; input: unknown }>(
  block: T,
): Omit<T, 'id' | 'input'> & { tool_use_id: string; partial_json: string } {
  // Reading `block.input` would parse the incomplete JSON.
  const { id, input, ...call } = withLazyInput(block, '');
  return { ...call, tool_use_id: id, partial_json: (block as any)[JSON_BUF_PROPERTY] ?? '' };
}

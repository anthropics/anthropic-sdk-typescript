import type { APIRequest } from '../../core/api';
import { AnthropicError } from '../../core/error';
import type { ServerSentEvent } from '../../core/streaming';
import { appendHeaderValue } from '../../internal/headers';
import {
  STAINLESS_HELPER_HEADER,
  type StainlessHelperHeaderValue,
} from '../../internal/stainless-helper-header';
import { safeJSON } from '../../internal/utils/values';
import type { AnthropicBeta } from '../../resources/beta/beta';
import type {
  BetaContentBlockParam,
  BetaFallbackMessageIterationUsage,
  BetaMessageDeltaUsage,
  BetaMessageIterationUsage,
  BetaRawContentBlockDeltaEvent,
  BetaUsage,
} from '../../resources/beta/messages/messages';

const encoder = /* @__PURE__ */ new TextEncoder();

/**
 * A copy of `request` with `betas` appended to its `anthropic-beta` header,
 * skipping values already present (set by the caller or another middleware).
 */
export function withMiddlewareHeaders(
  request: APIRequest,
  { betas, helper }: { betas: readonly AnthropicBeta[]; helper: StainlessHelperHeaderValue },
): APIRequest {
  const headers = new Headers(request.headers);
  const existing = new Set(
    headers
      .get('anthropic-beta')
      ?.split(',')
      .map((s) => s.trim()),
  );
  for (const beta of betas) {
    if (!existing.has(beta)) {
      existing.add(beta);
      headers.set('anthropic-beta', [...existing].join(','));
    }
  }
  headers.set(STAINLESS_HELPER_HEADER, appendHeaderValue(headers.get(STAINLESS_HELPER_HEADER), helper));
  return { ...request, headers };
}

export function emit<T extends { type: string }>(event: T['type'], payload: T): Uint8Array {
  const sse: ServerSentEvent = { event, data: JSON.stringify(payload), raw: [] };
  return encoder.encode(serializeSSE(sse));
}

/**
 * Forward a decoded event in its original wire bytes, preserving SSE fields
 * the decoder doesn't model (`id:`, `retry:`, comment lines). Falls back to
 * re-serializing for events with no raw lines.
 */
export function passthroughSSE(sse: ServerSentEvent): Uint8Array {
  return encoder.encode(sse.raw.length ? sse.raw.join('\n') + '\n\n' : serializeSSE(sse));
}

// Field-wise union of BetaUsage and BetaMessageDeltaUsage, all nullable —
// a plain Partial<A & B> intersects `number` with `number | null` down to
// `number`, which rejects delta usage objects.
type UsageLike =
  | { [K in keyof (BetaUsage & BetaMessageDeltaUsage)]?: (BetaUsage & BetaMessageDeltaUsage)[K] | null }
  | null
  | undefined;

export function toIterationUsage(type: 'message', model: string, u: UsageLike): BetaMessageIterationUsage;
export function toIterationUsage(
  type: 'fallback_message',
  model: string,
  u: UsageLike,
): BetaFallbackMessageIterationUsage;
export function toIterationUsage(
  type: 'message' | 'fallback_message',
  model: string,
  u: UsageLike,
): BetaMessageIterationUsage | BetaFallbackMessageIterationUsage {
  return {
    type,
    model,
    input_tokens: u?.input_tokens ?? 0,
    output_tokens: u?.output_tokens ?? 0,
    cache_read_input_tokens: u?.cache_read_input_tokens ?? 0,
    cache_creation_input_tokens: u?.cache_creation_input_tokens ?? 0,
    cache_creation: u?.cache_creation ?? null,
  };
}

/** Fill null/undefined fields on `primary` from `fallback`. */
export function backfill(
  primary: BetaMessageDeltaUsage | null | undefined,
  fallback: BetaUsage | null | undefined,
): BetaMessageDeltaUsage {
  const out: any = { ...(fallback ?? {}), ...(primary ?? {}) };
  for (const k of Object.keys(out)) {
    if (out[k] == null && (fallback as any)?.[k] != null) out[k] = (fallback as any)[k];
  }
  return out;
}

function serializeSSE(sse: ServerSentEvent): string {
  let out = '';
  if (sse.event !== null) out += `event: ${sse.event}\n`;
  for (const line of sse.data.split('\n')) out += `data: ${line}\n`;
  return out + '\n';
}

/** Apply a content_block_delta to the accumulating `block`. */
export function applyDelta(block: any, delta: BetaRawContentBlockDeltaEvent['delta']): void {
  switch (delta.type) {
    case 'text_delta': {
      block.text = (block.text ?? '') + delta.text;
      break;
    }
    case 'input_json_delta': {
      block._partial_json = (block._partial_json ?? '') + delta.partial_json;
      break;
    }
    case 'citations_delta':
      block.citations = [...(block.citations ?? []), delta.citation];
      break;
    case 'thinking_delta': {
      block.thinking = (block.thinking ?? '') + delta.thinking;
      break;
    }
    case 'signature_delta': {
      block.signature = delta.signature;
      break;
    }
    case 'compaction_delta': {
      // The delta carries the block's final value; the start event is only a null-content shell.
      block.content = delta.content;
      if ('encrypted_content' in delta) {
        block.encrypted_content = delta.encrypted_content;
      }
      break;
    }
    default:
      ((_: never) => {})(delta);
  }
}

/** The accumulated blocks as the API takes them back: as they came, with tool inputs parsed from their deltas. */
export function toPrefillBlocks(responseBlocks: any[]): BetaContentBlockParam[] {
  return responseBlocks.map((b) => {
    if (typeof b?._partial_json !== 'string') return b;
    const { _partial_json, ...block } = b;
    return { ...block, input: safeJSON(_partial_json) ?? block.input };
  });
}

export function resumptionWithFallbackError(): AnthropicError {
  return new AnthropicError(
    '`betaRefusalFallbackMiddleware` does not support `resumption` or `betaAutoResumeMiddleware`. Either turn ' +
      'resumption off, or remove `betaRefusalFallbackMiddleware` and send the `fallbacks` request param, where ' +
      'available, to let the API handle refusals.',
  );
}

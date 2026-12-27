import { performance } from 'node:perf_hooks';
import { describe, expect, test, vi } from 'vitest';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { transformJSONSchema } from '@anthropic-ai/sdk/lib/transform-json-schema';
import {
  BetaAbstractBrowserToolset20260801,
  BetaAbstractComputerToolset20260801,
  type BetaBrowserNavigateResult,
  type BetaBrowserState,
  type BetaToolsetCallContext,
} from '@anthropic-ai/sdk/helpers/beta/toolsets';
import type { BetaBrowserNavigateInput, BetaComputerLeftClickInput } from '@anthropic-ai/sdk/resources/beta';

const emptyState = (): BetaBrowserState => ({ tabs: [] });

class MinimalBrowserToolset extends BetaAbstractBrowserToolset20260801 {
  constructor() {
    super({
      browserState: emptyState,
      toolConfigs: { cache_control: { type: 'ephemeral' } },
      configs: { navigate: { defer_loading: true } },
    });
  }

  protected override navigate(
    _ctx: BetaToolsetCallContext,
    input: BetaBrowserNavigateInput,
  ): BetaBrowserNavigateResult {
    return { url: input.url, status: 200 };
  }
}

class MinimalComputerToolset extends BetaAbstractComputerToolset20260801 {
  constructor() {
    super({
      toolConfigs: { cache_control: { type: 'ephemeral' } },
      configs: { left_click: { defer_loading: true } },
    });
  }

  protected override left_click(_ctx: BetaToolsetCallContext, input: BetaComputerLeftClickInput): string {
    return `at ${input.coordinate?.join(',')}`;
  }
}

describe('structuredClone deep-copy optimization (JSTS-CLONE-001)', () => {
  test('transformJSONSchema deep-clones without JSON.stringify/JSON.parse round-trip', () => {
    const schema = {
      type: 'object',
      description: 'Customer order extraction schema',
      properties: {
        orderId: { type: 'string', format: 'uuid' },
        items: { type: 'array', items: { type: 'string' }, minItems: 1 },
      },
      required: ['orderId'],
    };
    const originalSnapshot = structuredClone(schema);

    const stringifySpy = vi.spyOn(JSON, 'stringify');
    const parseSpy = vi.spyOn(JSON, 'parse');
    try {
      const transformed = transformJSONSchema(schema);
      expect(transformed['additionalProperties']).toBe(false);
      // Caller schema must remain unmutated
      expect(schema).toEqual(originalSnapshot);
      // Must use structuredClone, not JSON.parse(JSON.stringify(...))
      expect(stringifySpy).not.toHaveBeenCalled();
      expect(parseSpy).not.toHaveBeenCalled();
    } finally {
      stringifySpy.mockRestore();
      parseSpy.mockRestore();
    }
  });

  test('Browser and Computer toolset toJSON() return fresh deep copies without JSON round-trip', () => {
    const browser = new MinimalBrowserToolset();
    const computer = new MinimalComputerToolset();

    const stringifySpy = vi.spyOn(JSON, 'stringify');
    const parseSpy = vi.spyOn(JSON, 'parse');
    try {
      const browserCopy1 = browser.toJSON();
      const browserCopy2 = browser.toJSON();
      expect(browserCopy1).toEqual(browserCopy2);
      expect(browserCopy1).not.toBe(browserCopy2);
      expect(browserCopy1.cache_control).not.toBe(browserCopy2.cache_control);

      // Mutating a returned copy must not affect subsequent calls
      browserCopy1.cache_control!.ttl = '1h';
      expect(browser.toJSON().cache_control?.ttl).toBeUndefined();

      const computerCopy1 = computer.toJSON();
      const computerCopy2 = computer.toJSON();
      expect(computerCopy1).toEqual(computerCopy2);
      expect(computerCopy1).not.toBe(computerCopy2);
      expect(computerCopy1.cache_control).not.toBe(computerCopy2.cache_control);

      computerCopy1.cache_control!.ttl = '1h';
      expect(computer.toJSON().cache_control?.ttl).toBeUndefined();

      expect(stringifySpy).not.toHaveBeenCalled();
      expect(parseSpy).not.toHaveBeenCalled();
    } finally {
      stringifySpy.mockRestore();
      parseSpy.mockRestore();
    }
  });

  test('transformJSONSchema avoids UTF-16 JSON escape/unescape overhead on rich-description schemas', () => {
    const richDescription =
      'Extract structured fields from "quoted" lines\nwith \\backslashes\\ and Unicode \u2028 guidance. '.repeat(
        800,
      );
    const largeSchema = {
      type: 'object',
      description: richDescription,
      properties: {
        summary: { type: 'string', description: richDescription },
        reasoning: { type: 'string', description: richDescription },
        tags: { type: 'array', items: { type: 'string' }, minItems: 1 },
      },
      required: ['summary', 'reasoning'],
    };

    // Warmup
    for (let i = 0; i < 10; i++) {
      transformJSONSchema(largeSchema);
    }

    const iterations = 250;
    const t0 = performance.now();
    for (let i = 0; i < iterations; i++) {
      const out = transformJSONSchema(largeSchema);
      expect(out['additionalProperties']).toBe(false);
    }
    const elapsedMs = performance.now() - t0;

    // Baseline JSON.parse(JSON.stringify(...)) takes ~150-250ms due to string escaping/unescaping;
    // structuredClone completes in ~5-20ms.
    expect(elapsedMs).toBeLessThan(60);
  });

  test('jsonSchemaOutputFormat handles hand-written schemas with shared object references', () => {
    const date = { type: 'string', format: 'date' } as const;
    const status = { type: 'string', enum: ['open', 'closed'] } as const;
    const input = {
      type: 'object',
      properties: {
        start: date,
        end: date,
        primaryStatus: status,
        secondaryStatus: status,
      },
      required: ['start', 'end'],
    } as const;
    const inputSnapshot = structuredClone(input);

    const output = jsonSchemaOutputFormat(input);

    expect(output.schema).toEqual({
      type: 'object',
      properties: {
        start: { type: 'string', format: 'date' },
        end: { type: 'string', format: 'date' },
        primaryStatus: { enum: ['open', 'closed'] },
        secondaryStatus: { enum: ['open', 'closed'] },
      },
      required: ['start', 'end'],
      additionalProperties: false,
    });

    // Original hand-written schema and shared sub-objects must remain untouched
    expect(input).toEqual(inputSnapshot);
    expect(date).toEqual({ type: 'string', format: 'date' });

    // Transformed sibling properties must be independent objects/arrays
    const props = output.schema['properties'] as Record<string, any>;
    expect(props['start']).not.toBe(props['end']);
    expect(props['primaryStatus']).not.toBe(props['secondaryStatus']);
    expect(props['primaryStatus']['enum']).not.toBe(props['secondaryStatus']['enum']);
  });

  test('transformJSONSchema ignores undefined properties and falls back for Proxy/toJSON inputs', () => {
    // Explicit undefined properties must not leak "{minLength: undefined}" into description
    const withUndefined = transformJSONSchema({
      type: 'object',
      properties: {
        name: { type: 'string', minLength: undefined },
      },
      required: ['name'],
    });
    expect(withUndefined).toEqual({
      type: 'object',
      properties: {
        name: { type: 'string' },
      },
      required: ['name'],
      additionalProperties: false,
    });

    // Proxy-wrapped and custom toJSON() schemas fall back to JSON round-trip instead of throwing DataCloneError
    const proxied = new Proxy({ type: 'object', properties: { a: { type: 'string' } } }, {});
    expect(transformJSONSchema(proxied)).toEqual({
      type: 'object',
      properties: { a: { type: 'string' } },
      additionalProperties: false,
    });

    const withToJson = {
      toJSON() {
        return { type: 'object', properties: { a: { type: 'string' } } };
      },
    };
    expect(transformJSONSchema(withToJson)).toEqual({
      type: 'object',
      properties: { a: { type: 'string' } },
      additionalProperties: false,
    });
  });
});

import { AnthropicError } from '@anthropic-ai/sdk/core/error';
import { toFile } from '@anthropic-ai/sdk/core/uploads';
import { stringify } from '@anthropic-ai/sdk/internal/qs';
import { parseWithStandardSchema, type StandardSchemaV1 } from '@anthropic-ai/sdk/lib/standard-schema';

describe('typeof null guards (JSTS-TYPEOF-NULL-001)', () => {
  it('parseWithStandardSchema formats null path segments without throwing TypeError', () => {
    const schema: StandardSchemaV1 = {
      '~standard': {
        version: 1,
        vendor: 'custom',
        validate: () => ({
          issues: [
            {
              message: 'Invalid value',
              // Runtime JS or third-party schema validators may emit null path segments
              path: ['items', null as unknown as StandardSchemaV1.PathSegment, 'name'],
            },
          ],
        }),
      },
    };

    expect(() => parseWithStandardSchema(schema, {})).toThrow(AnthropicError);
    expect(() => parseWithStandardSchema(schema, {})).toThrow('items.null.name: Invalid value');
  });

  it('qs stringify tolerates null entries in filter array for nested objects without throwing TypeError', () => {
    const result = stringify(
      { nested: { a: '1', b: '2' } },
      { filter: ['nested', 'a', null as unknown as string] },
    );
    expect(result).toBe('nested%5Ba%5D=1');
  });

  it('toFile tolerates null parts from BlobLike.arrayBuffer() without throwing TypeError on `in` operator', async () => {
    const blobLikeWithNullBuffer = {
      size: 0,
      type: 'application/octet-stream',
      text: async () => '',
      slice: () => blobLikeWithNullBuffer,
      arrayBuffer: async () => null as unknown as ArrayBuffer,
    };

    const file = await toFile(blobLikeWithNullBuffer, 'empty.bin');
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('empty.bin');
  });
});

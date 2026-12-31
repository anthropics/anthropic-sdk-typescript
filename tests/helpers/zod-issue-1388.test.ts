import * as z from 'zod/v4';
import { betaZodTool } from '../../src/helpers/beta/zod';
import { zodOutputFormat } from '../../src/helpers/zod';

describe('Zod schemas with distinct input and output types', () => {
  it('uses the input schema for beta tools while parsing the input', () => {
    const schema = z.object({ value: z.stringbool() });
    const tool = betaZodTool({
      name: 'parse-stringbool',
      description: 'Parse a string boolean',
      inputSchema: schema,
      run: () => 'ok',
    });

    expect((tool.input_schema as any).properties.value.type).toBe('string');
    expect((tool.input_schema as any).additionalProperties).toBe(false);
    expect(tool.parse({ value: 'true' })).toEqual({ value: true });
  });

  it('uses the input schema for output formats while parsing the input', () => {
    const schema = z.object({
      value: z
        .string()
        .transform((value) => value.length)
        .pipe(z.number()),
    });
    const format = zodOutputFormat(schema);

    expect((format.schema as any).properties.value.type).toBe('string');
    expect(format.parse(JSON.stringify({ value: 'abcd' }))).toEqual({ value: 4 });
  });

  it('keeps default fields optional in the input schema', () => {
    const schema = z.object({
      required: z.string(),
      withDefault: z.string().default('default'),
    });
    const format = zodOutputFormat(schema);

    expect(format.schema['required']).toEqual(['required']);
    expect(format.parse(JSON.stringify({ required: 'value' }))).toEqual({
      required: 'value',
      withDefault: 'default',
    });
  });
});

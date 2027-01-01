import * as z from 'zod/v4';

export function zodToJSONSchema(
  schema: z.ZodType,
  io: 'input' | 'output' = 'output',
): z.core.JSONSchema.BaseSchema {
  if (!schema._zod) {
    throw new TypeError(
      "Expected a Zod 4 schema. If this is a Zod 3 schema, import `z` from 'zod/v4' instead.",
    );
  }

  return z.toJSONSchema(schema, {
    reused: 'ref',
    io,
    override({ zodSchema, jsonSchema }) {
      // Close ordinary input objects at conversion time so literal values stay intact.
      if (io === 'input' && zodSchema._zod.def.type === 'object' && jsonSchema.type === 'object') {
        jsonSchema.additionalProperties ??= false;
      }
    },
  });
}

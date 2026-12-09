import * as z from 'zod/v4';

export function zodToJSONSchema(schema: z.ZodType): z.core.JSONSchema.BaseSchema {
  if (!schema._zod) {
    throw new TypeError(
      "Expected a Zod 4 schema. If this is a Zod 3 schema, import `z` from 'zod/v4' instead.",
    );
  }

  return z.toJSONSchema(schema, { reused: 'ref' });
}

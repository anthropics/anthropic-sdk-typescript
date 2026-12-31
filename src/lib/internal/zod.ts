import * as z from 'zod/v4';

function addAdditionalPropertiesFalse(schema: unknown, seen = new WeakSet<object>()): void {
  if (schema === null || typeof schema !== 'object' || seen.has(schema)) {
    return;
  }

  seen.add(schema);
  const jsonSchema = schema as Record<string, unknown>;
  if (jsonSchema['type'] === 'object' && jsonSchema['additionalProperties'] === undefined) {
    jsonSchema['additionalProperties'] = false;
  }

  for (const value of Object.values(jsonSchema)) {
    addAdditionalPropertiesFalse(value, seen);
  }
}

export function zodToJSONSchema(
  schema: z.ZodType,
  io: 'input' | 'output' = 'output',
): z.core.JSONSchema.BaseSchema {
  if (!schema._zod) {
    throw new TypeError(
      "Expected a Zod 4 schema. If this is a Zod 3 schema, import `z` from 'zod/v4' instead.",
    );
  }

  const jsonSchema = z.toJSONSchema(schema, { reused: 'ref', io });
  if (io === 'input') {
    // Zod omits this keyword for input schemas, while tool schemas must remain strict.
    addAdditionalPropertiesFalse(jsonSchema);
  }

  return jsonSchema;
}

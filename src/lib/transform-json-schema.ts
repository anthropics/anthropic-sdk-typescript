import { pop } from '../internal/utils';

// Supported string formats
const SUPPORTED_STRING_FORMATS = new Set([
  'date-time',
  'time',
  'date',
  'duration',
  'email',
  'hostname',
  'uri',
  'ipv4',
  'ipv6',
  'uuid',
]);

export type JSONSchema = Record<string, any>;

function deepClone<T>(obj: T): T {
  try {
    return structuredClone(obj);
  } catch {
    return JSON.parse(JSON.stringify(obj));
  }
}

function isPrimitive(value: unknown): boolean {
  return value === null || typeof value !== 'object';
}

export function transformJSONSchema(jsonSchema: JSONSchema): JSONSchema {
  const workingCopy = deepClone(jsonSchema);
  return _transformJSONSchema(workingCopy);
}

function _transformJSONSchema(inputSchema: JSONSchema): JSONSchema {
  const jsonSchema: JSONSchema = { ...inputSchema };
  const strictSchema: JSONSchema = {};

  // `$defs` must be handled before the `$ref` early-return so that a root-level
  // `$ref` with sibling `$defs` keeps its (transformed) definitions.
  const defs = pop(jsonSchema, '$defs');
  if (defs !== undefined) {
    const strictDefs: Record<string, any> = {};
    strictSchema['$defs'] = strictDefs;
    for (const [name, defSchema] of Object.entries(defs)) {
      strictDefs[name] = _transformJSONSchema(defSchema as JSONSchema);
    }
  }

  const ref = pop(jsonSchema, '$ref');
  if (ref !== undefined) {
    strictSchema['$ref'] = ref;
    if (jsonSchema['description'] !== undefined) {
      strictSchema['description'] = jsonSchema['description'];
    }
    return strictSchema;
  }

  const enumValues = jsonSchema['enum'];
  if (Array.isArray(enumValues) && enumValues.length > 0 && enumValues.every(isPrimitive)) {
    strictSchema['enum'] = [...pop(jsonSchema, 'enum')];
  }

  if (jsonSchema['const'] !== undefined && isPrimitive(jsonSchema['const'])) {
    strictSchema['const'] = pop(jsonSchema, 'const');
  }

  const hasLiterals = 'enum' in strictSchema || 'const' in strictSchema;
  const declaredType = pop(jsonSchema, 'type');
  const type = hasLiterals ? undefined : declaredType;
  const anyOf = pop(jsonSchema, 'anyOf');
  const oneOf = pop(jsonSchema, 'oneOf');
  const allOf = pop(jsonSchema, 'allOf');
  // `$schema` names the dialect and constrains nothing, so it stays out of the description.
  pop(jsonSchema, '$schema');

  if (Array.isArray(anyOf)) {
    strictSchema['anyOf'] = anyOf.map((variant) => _transformJSONSchema(variant as JSONSchema));
  } else if (Array.isArray(oneOf)) {
    strictSchema['anyOf'] = oneOf.map((variant) => _transformJSONSchema(variant as JSONSchema));
  } else if (Array.isArray(allOf)) {
    strictSchema['allOf'] = allOf.map((entry) => _transformJSONSchema(entry as JSONSchema));
  } else if (!hasLiterals) {
    if (type === undefined) {
      throw new Error('JSON schema must have a type defined if anyOf/oneOf/allOf/enum/const are not used');
    }
    strictSchema['type'] = Array.isArray(type) ? [...type] : type;
  }

  // A list beside anyOf, oneOf or allOf isn't sent, so its keywords go into the description.
  const types =
    !Array.isArray(type) ? [type]
    : 'type' in strictSchema ? type
    : [];

  const description = pop(jsonSchema, 'description');
  if (description !== undefined) {
    strictSchema['description'] = description;
  }

  const title = pop(jsonSchema, 'title');
  if (title !== undefined) {
    strictSchema['title'] = title;
  }

  if (types.includes('object')) {
    const properties = pop(jsonSchema, 'properties') || {};

    strictSchema['properties'] = Object.fromEntries(
      Object.entries(properties).map(([key, propSchema]) => [
        key,
        _transformJSONSchema(propSchema as JSONSchema),
      ]),
    );

    pop(jsonSchema, 'additionalProperties');
    strictSchema['additionalProperties'] = false;

    const required = pop(jsonSchema, 'required');
    if (required !== undefined) {
      strictSchema['required'] = Array.isArray(required) ? [...required] : required;
    }
  }

  if (types.includes('string')) {
    const format = pop(jsonSchema, 'format');
    if (format !== undefined && SUPPORTED_STRING_FORMATS.has(format)) {
      strictSchema['format'] = format;
    } else if (format !== undefined) {
      jsonSchema['format'] = format;
    }
  }

  if (types.includes('array')) {
    // The API accepts a list with its items only described. Sending them could reject or narrow that request.
    const items = Array.isArray(type) ? undefined : pop(jsonSchema, 'items');
    if (items !== undefined) {
      strictSchema['items'] = _transformJSONSchema(items as JSONSchema);
    }

    const minItems = pop(jsonSchema, 'minItems');
    if (minItems !== undefined && (minItems === 0 || minItems === 1)) {
      strictSchema['minItems'] = minItems;
    } else if (minItems !== undefined) {
      jsonSchema['minItems'] = minItems;
    }
  }

  const remainingEntries = Object.entries(jsonSchema).filter(([, value]) => value !== undefined);
  if (remainingEntries.length > 0) {
    const existingDescription = strictSchema['description'];
    strictSchema['description'] =
      (existingDescription ? existingDescription + '\n\n' : '') +
      '{' +
      remainingEntries.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(', ') +
      '}';
  }

  return strictSchema;
}

fix(helpers): keep a schema's keywords when its `type` is a list

The output format helpers treated `{ type: ['object', 'null'], properties: { ... } }` as a schema with no known type. They moved `properties`, `required`, `format` and `minItems` into the description and left out `additionalProperties: false`, so the API rejected a nullable object. Each type named in the list now gets the handling it gets on its own, and `type` is still sent as the list you wrote. Two things are handled as before: a list beside `anyOf`, `oneOf` or `allOf`, and the `items` of a list that names `array`, which stay in the description.

The schema sent for such a field changes, so answers can change. A property with no `type` under such a field now throws, as it already does under `type: 'object'`.

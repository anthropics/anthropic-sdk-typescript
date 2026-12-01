fix(helpers): keep a description that sits beside a $ref

The output format helpers dropped a `description` written next to a `$ref`. That is where zod puts `.describe()` on a schema used more than once and, on zod 4.3.2 or newer, on an `.optional()` or `.default()` field. The schema sent for such a field now has it, so answers can change. A changed `output_config.format` also invalidates any prompt cache for that conversation thread, once.

The SDK now sends these descriptions, so the API can reject one schema that it accepted before: an `allOf` whose members give one key the same `$ref` but different descriptions. It comes from a hand-written schema or, on zod 4.4 or older, from `.and()` of two objects that share a schema. When they don't share it, the API already rejects the different descriptions. Use the same description in each member, or `.extend()` in place of `.and()`.

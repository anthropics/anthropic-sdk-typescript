# Review instructions

## Report these as Important, as well as functional bugs

- A violation of this repository's `CLAUDE.md`. Quote the rule
- A new public name, parameter or option that the PR description does not list
- A new hand-written public name, parameter or option with a word in the wrong
  case, unless it overrides or implements an existing one, or is the same option
  on another client. In PascalCase and camelCase:
  - An initialism must be in capitals (`APIKey`, `baseURL`), unless it starts a camelCase name (`apiKey`). Write `Id` in an option or property (`userId`)
  - A product name that isn't an initialism must keep its capitals (`GitLab`)
- A behavior change that still applies with the PR's feature switched off
- A client-side copy of validation that the API does
- A new runtime check of an API response, including a model's tool input, or a
  new runtime type check of input the caller's types cover, even in a language
  that doesn't enforce them, where the code could go on without it. A clearer
  error for a value that would fail anyway isn't a reason, and neither is being
  more idiomatic or more robust. This rule doesn't cover a null check on an
  optional value, a value that decides a security or permission question, a tool
  runner parsing a model's tool input into the tool's declared type, or reading
  into an error body that may not be an object, where that read would otherwise
  throw, though the fields it reads still pass through as-is
- Code that validates, reorders, defaults or drops part of a request the caller
  built
- Code that fails on an enum member, union variant or field this version does
  not know
- A fix made to one copy of logic that exists more than once
- A behavior change with no test that fails before it and passes after
- A hand-written list of fields, variants or names that generated code also
  carries, where a missed member would cause a bug, with no tripwire test
- A comment that restates the code, or that runs past three lines on a symbol
  that is not public

## Don't report these

- A missing runtime check of an API response, a missing runtime type check of
  input the caller's types cover, or missing client-side validation. Don't
  suggest one as an idiom or for robustness. The exceptions are a value that
  decides a security or permission question, and reading into an error body that
  may not be an object, where that read would otherwise throw, though the fields
  it reads still pass through as-is
- What an application can do to its own process, credentials or telemetry

## This repository's own rules

The generator writes the rest of this file. Rules for reviewing this
repository's hand-written code go in this section, and a change anywhere else in
the file belongs in the generator.

### Report these as Important, as well as functional bugs

- A local copy of `promiseWithResolvers` from `src/internal/utils/promise.ts` or
  of the `Simplify` type from `src/lib/internal/types.ts`
- A new SDK-defined toolset failure thrown as a plain `ToolError` or
  `ToolsetUsageError`, or built by a helper function instead of its own class.
  Each failure has a subclass in `src/lib/internal/toolsets/errors.ts`
- A branch on one toolset family, or an option only one family reads, in
  `src/lib/internal/toolsets/core.ts`. That belongs in the family's own class or
  options type
- A multi-word value in a hand-written string literal union that is not
  `snake_case`, other than `x-stainless-helper` tags, unions of method names and
  names an outside standard sets
- A non-null `!` on `Map.get()` in `src/` or `packages/*/src/`. Handle the
  missing key instead
- A public `AbortSignal` parameter or option that is not named `signal`
- `constructor.name` of an SDK class in a header, log or error, because bundlers
  rename classes

### Don't report these

- A plain cast of a middleware's `ctx.options.body` to its generated type, with
  no runtime check

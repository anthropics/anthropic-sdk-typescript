# Changelog

## [1.2.3](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v1.2.2...aws-sdk-v1.2.3) (2026-12-21)

### Chores

* **internal:** share the AWS sign-in code between the AWS and Bedrock clients

## [1.2.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v1.2.1...aws-sdk-v1.2.2) (2026-12-16)

### Bug Fixes

* **aws:** don't reuse fallback credentials in place of a named profile's
* **aws:** reuse temporary AWS credentials across requests

  `AnthropicAws` looked up AWS credentials again for every request, which meant a call to STS, SSO, the container or instance metadata endpoint, or `credential_process` each time. Credentials from the default chain that have an expiry are now kept on the client until five minutes before they expire, and shared with `withOptions()` copies that use the same profile. They are also dropped after a 401 or 403 response: that request still fails, and the next one looks them up again. Requests that start within ten seconds of a pending lookup wait for it.

  A change to `AWS_PROFILE`, `AWS_ROLE_ARN` or similar variables now takes effect at the next lookup, or on a new client. Keys in `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` are still read for every request, and credentials with no expiry are not kept. To control caching yourself, pass `providerChainResolver`, which is still called for every request.


### Chores

* **deps:** update the AWS dependencies of the Bedrock and AWS packages
* **internal:** remove unused dev dependencies

## [1.2.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v1.2.0...aws-sdk-v1.2.1) (2026-12-14)

### Chores

* **internal:** tidy tests and tool configs

## [1.2.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v1.1.2...aws-sdk-v1.2.0) (2026-12-09)

### Features

* support importing package.json from each package

## [1.1.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v1.1.1...aws-sdk-v1.1.2) (2026-10-26)

### Chores

* **internal:** type-check the published declarations of every subpackage

## [1.1.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v1.1.0...aws-sdk-v1.1.1) (2026-10-23)

### Chores

* **internal:** stop expecting the beta query param in tests

## [1.1.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v1.0.0...aws-sdk-v1.1.0) (2026-10-22)

### Features

* **api:** add support for message threads

## [1.0.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.9.0...aws-sdk-v1.0.0) (2026-10-21)

### ⚠ BREAKING CHANGES

* **api:** add support for new API version 2026-10-21

### Features

* **api:** add support for new API version 2026-10-21

## [0.9.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.8.0...aws-sdk-v0.9.0) (2026-10-20)

### Features

* **aws:** require `@anthropic-ai/sdk` 0.136.0 or later
* **aws:** throw an `AnthropicError` when `actionURLs` is read on `userProfiles` or `beta.userProfiles`, which the AWS gateway doesn't serve

## [0.8.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.9...aws-sdk-v0.8.0) (2026-10-14)

### Features

* **api:** add execution_identity to Managed Agents agents
* **client:** add native support for OpenTelemetry tracing

  If your app registers a global tracer provider, the SDK will create spans with it after upgrading, and they'll be exported with the rest of your traces. Requests will also get trace context headers from the global propagator. To disable, pass `openTelemetry: false` to the client or set `ANTHROPIC_OPEN_TELEMETRY=false`. Learn more in the [documentation](https://platform.claude.com/docs/en/manage-claude/opentelemetry/sdk).


### Chores

* include the license files in the published packages
* **internal:** strip `@internal` declarations from published types

## [0.7.9](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.8...aws-sdk-v0.7.9) (2026-10-08)

### Chores

* **ci:** check that pull requests update the changelog

## 0.7.8 (2026-10-07)

Full Changelog: [aws-sdk-v0.7.7...aws-sdk-v0.7.8](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.7...aws-sdk-v0.7.8)

## 0.7.7 (2026-09-30)

Full Changelog: [aws-sdk-v0.7.6...aws-sdk-v0.7.7](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.6...aws-sdk-v0.7.7)

## 0.7.6 (2026-09-30)

Full Changelog: [aws-sdk-v0.7.5...aws-sdk-v0.7.6](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.5...aws-sdk-v0.7.6)

## 0.7.5 (2026-09-28)

Full Changelog: [aws-sdk-v0.7.4...aws-sdk-v0.7.5](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.4...aws-sdk-v0.7.5)

## 0.7.4 (2026-09-22)

Full Changelog: [aws-sdk-v0.7.3...aws-sdk-v0.7.4](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.3...aws-sdk-v0.7.4)

## 0.7.3 (2026-09-18)

Full Changelog: [aws-sdk-v0.7.2...aws-sdk-v0.7.3](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.2...aws-sdk-v0.7.3)

### Chores

* **internal:** build the sub-packages with TypeScript 6.0.3 ([8a69ff5](https://github.com/anthropics/anthropic-sdk-typescript/commit/8a69ff594ffeec3f6bd964030086b01ae5354aaf))
* **internal:** switch unit tests from jest to vitest ([788c9c6](https://github.com/anthropics/anthropic-sdk-typescript/commit/788c9c62ba2bd8180ffc7dcebd1cee14cd692d03))

## 0.7.2 (2026-09-15)

Full Changelog: [aws-sdk-v0.7.1...aws-sdk-v0.7.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.1...aws-sdk-v0.7.2)

### Chores

* **internal:** move the sub-packages off ts-node and modernise their tsconfig ([1d7cd91](https://github.com/anthropics/anthropic-sdk-typescript/commit/1d7cd915ab581332085f738d1eb5ed17464004d7))

## 0.7.1 (2026-09-10)

Full Changelog: [aws-sdk-v0.7.0...aws-sdk-v0.7.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.7.0...aws-sdk-v0.7.1)

## 0.7.0 (2026-09-04)

Full Changelog: [aws-sdk-v0.6.6...aws-sdk-v0.7.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.6.6...aws-sdk-v0.7.0)

### Features

* **api:** add support for sending a workspace ID on more endpoints ([a11e6f1](https://github.com/anthropics/anthropic-sdk-typescript/commit/a11e6f1d3bb0e12e6369d3611a232a6234e715eb))

## 0.6.6 (2026-08-27)

Full Changelog: [aws-sdk-v0.6.5...aws-sdk-v0.6.6](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.6.5...aws-sdk-v0.6.6)

### Bug Fixes

* **aws,bedrock:** prefer env credentials over AWS_PROFILE ([#436](https://github.com/anthropics/anthropic-sdk-typescript/issues/436)) ([d1fd5dd](https://github.com/anthropics/anthropic-sdk-typescript/commit/d1fd5ddb7e0e33bc5dc4f87580053aea41c2ae74))
* **aws,bedrock:** sign repeated query keys correctly with SigV4 ([#409](https://github.com/anthropics/anthropic-sdk-typescript/issues/409)) ([6a7e22a](https://github.com/anthropics/anthropic-sdk-typescript/commit/6a7e22a00f947f15eecdfe5ac99d21df2ed0ffea))

## 0.6.5 (2026-08-19)

Full Changelog: [aws-sdk-v0.6.4...aws-sdk-v0.6.5](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.6.4...aws-sdk-v0.6.5)

### Chores

* **internal:** use a single pnpm workspace lockfile ([#359](https://github.com/anthropics/anthropic-sdk-typescript/issues/359)) ([3c32145](https://github.com/anthropics/anthropic-sdk-typescript/commit/3c32145d2bc4d53888c6c6857c9af216eec95fb9))

## 0.6.4 (2026-08-13)

Full Changelog: [aws-sdk-v0.6.3...aws-sdk-v0.6.4](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.6.3...aws-sdk-v0.6.4)

### Chores

* **internal:** empty commit to trigger builds ([#1148](https://github.com/anthropics/anthropic-sdk-typescript/issues/1148)) ([c5c1d5c](https://github.com/anthropics/anthropic-sdk-typescript/commit/c5c1d5c0f84c564dd25ea2a65488ad8b282cb603))
* **internal:** empty commit to trigger builds ([#1148](https://github.com/anthropics/anthropic-sdk-typescript/issues/1148)) ([366ca73](https://github.com/anthropics/anthropic-sdk-typescript/commit/366ca73374e8577b5c8c453ce2344a388e021a68))

## 0.6.3 (2026-08-13)

Full Changelog: [aws-sdk-v0.6.2...aws-sdk-v0.6.3](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.6.2...aws-sdk-v0.6.3)

### Chores

* **internal:** empty commit to trigger builds ([#1148](https://github.com/anthropics/anthropic-sdk-typescript/issues/1148)) ([940dab8](https://github.com/anthropics/anthropic-sdk-typescript/commit/940dab810542b38bf73aeae84d6e9ceaf2a44730))

## 0.6.2 (2026-08-07)

Full Changelog: [aws-sdk-v0.6.1...aws-sdk-v0.6.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.6.1...aws-sdk-v0.6.2)

### Bug Fixes

* **client:** use hardcoded User-Agent strings instead of constructor names ([0b97f04](https://github.com/anthropics/anthropic-sdk-typescript/commit/0b97f04042584d234162a7ff8a5c4b8095ad800e))


### Chores

* **internal/deps:** install tsc-multi from the npm registry ([#265](https://github.com/anthropics/anthropic-sdk-typescript/issues/265)) ([c787f90](https://github.com/anthropics/anthropic-sdk-typescript/commit/c787f9022cf7ba0703bf7399dcb63e491615d2e8))
* **internal/deps:** refresh provider package dev tooling to mirror-available versions ([#268](https://github.com/anthropics/anthropic-sdk-typescript/issues/268)) ([c368b2e](https://github.com/anthropics/anthropic-sdk-typescript/commit/c368b2e6b5e9b406d40e7b69b099ec6679081685))

## 0.6.1 (2026-07-20)

Full Changelog: [aws-sdk-v0.6.0...aws-sdk-v0.6.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.6.0...aws-sdk-v0.6.1)

### Bug Fixes

* **aws:** preserve AWS options and auth mode across withOptions() ([#214](https://github.com/anthropics/anthropic-sdk-typescript/issues/214)) ([3f7665c](https://github.com/anthropics/anthropic-sdk-typescript/commit/3f7665c5419eb80c489546a70da799648e7d5ff2))
* **aws:** remove duplicate loggerFor import breaking the build ([#235](https://github.com/anthropics/anthropic-sdk-typescript/issues/235)) ([764004e](https://github.com/anthropics/anthropic-sdk-typescript/commit/764004ed5cabbe254470fc420e374fc4d54a8dba))

## 0.6.0 (2026-06-30)

Full Changelog: [aws-sdk-v0.5.0...aws-sdk-v0.6.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.5.0...aws-sdk-v0.6.0)

### Features

* **bedrock:** pass client logger to AWS credential provider chain ([#29](https://github.com/anthropics/anthropic-sdk-typescript/issues/29)) ([9563b4b](https://github.com/anthropics/anthropic-sdk-typescript/commit/9563b4bc8ad522f9f2e73781b55f136f24550a86))

## 0.5.0 (2026-06-18)

Full Changelog: [aws-sdk-v0.4.2...aws-sdk-v0.5.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.4.2...aws-sdk-v0.5.0)

### Features

* **stream:** lazily parse partial tool json input ([#99](https://github.com/anthropics/anthropic-sdk-typescript/issues/99)) ([e55ceee](https://github.com/anthropics/anthropic-sdk-typescript/commit/e55ceee5e3053ada96a7fe008b1fd6ebc0e42544))


### Chores

* **tests:** stop using deprecated models ([#98](https://github.com/anthropics/anthropic-sdk-typescript/issues/98)) ([65ae1af](https://github.com/anthropics/anthropic-sdk-typescript/commit/65ae1afee1bb76179c58e1758a48d668e3fcf7b3))

## 0.4.2 (2026-06-09)

Full Changelog: [aws-sdk-v0.4.1...aws-sdk-v0.4.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.4.1...aws-sdk-v0.4.2)

### Bug Fixes

* **client:** 3p middleware ordering ([#53](https://github.com/anthropics/anthropic-sdk-typescript/issues/53)) ([2a4c339](https://github.com/anthropics/anthropic-sdk-typescript/commit/2a4c339e6887aa2e8e1278c7b22d3732cf64a76c))

## 0.4.1 (2026-06-06)

Full Changelog: [aws-sdk-v0.4.0...aws-sdk-v0.4.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.4.0...aws-sdk-v0.4.1)

### Bug Fixes

* **client:** run middleware before request signing ([#45](https://github.com/anthropics/anthropic-sdk-typescript/issues/45)) ([95f1a4a](https://github.com/anthropics/anthropic-sdk-typescript/commit/95f1a4a406c95aa31855fa1178fedfcb19978e16))

## 0.4.0 (2026-06-05)

Full Changelog: [aws-sdk-v0.3.1...aws-sdk-v0.4.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.3.1...aws-sdk-v0.4.0)

### Features

* **api:** mark Claude Opus 4.1 as deprecated ([4ee46f2](https://github.com/anthropics/anthropic-sdk-typescript/commit/4ee46f24cb2a5388027d7efb0b44fcb210ae8b50))
* **client:** add support for middleware ([9b01120](https://github.com/anthropics/anthropic-sdk-typescript/commit/9b011207965540211cefb19d44d758b7942aedab))

## 0.3.1 (2026-05-29)

Full Changelog: [aws-sdk-v0.3.0...aws-sdk-v0.3.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.3.0...aws-sdk-v0.3.1)

### Chores

* **client:** update lockfiles to have proper dependencies on standardwebhooks ([5e9b523](https://github.com/anthropics/anthropic-sdk-typescript/commit/5e9b5237e53aefda65637bd11eb0d07f50bbc952))

## 0.3.0 (2026-05-11)

Full Changelog: [aws-sdk-v0.2.5...aws-sdk-v0.3.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.2.5...aws-sdk-v0.3.0)

### Features

* **aws:** Add AWS client for Claude Platform on AWS ([7a31772](https://github.com/anthropics/anthropic-sdk-typescript/commit/7a3177240660ccec6c4631cf02aeeb32ff4ea60a))

## 0.2.5 (2026-04-08)

Full Changelog: [aws-sdk-v0.2.4...aws-sdk-v0.2.5](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.2.4...aws-sdk-v0.2.5)

### Chores

* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))
* **internal:** version bump ([8ebaf61](https://github.com/anthropics/anthropic-sdk-typescript/commit/8ebaf616d2e5c6aebc153f19a403dde41ab5a9f1))

## 0.2.4 (2026-04-07)

Full Changelog: [aws-sdk-v0.2.3...aws-sdk-v0.2.4](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.2.3...aws-sdk-v0.2.4)

### Chores

* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))
* **internal:** version bump ([8ebaf61](https://github.com/anthropics/anthropic-sdk-typescript/commit/8ebaf616d2e5c6aebc153f19a403dde41ab5a9f1))

## 0.2.3 (2026-04-07)

Full Changelog: [aws-sdk-v0.2.2...aws-sdk-v0.2.3](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.2.2...aws-sdk-v0.2.3)

### Chores

* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))
* **internal:** version bump ([8ebaf61](https://github.com/anthropics/anthropic-sdk-typescript/commit/8ebaf616d2e5c6aebc153f19a403dde41ab5a9f1))

## 0.2.2 (2026-04-07)

Full Changelog: [aws-sdk-v0.2.1...aws-sdk-v0.2.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.2.1...aws-sdk-v0.2.2)

### Chores

* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))
* **internal:** version bump ([8ebaf61](https://github.com/anthropics/anthropic-sdk-typescript/commit/8ebaf616d2e5c6aebc153f19a403dde41ab5a9f1))

## 0.2.1 (2026-04-03)

Full Changelog: [aws-sdk-v0.2.0...aws-sdk-v0.2.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.2.0...aws-sdk-v0.2.1)

### Chores

* **client:** internal updates ([3d64763](https://github.com/anthropics/anthropic-sdk-typescript/commit/3d6476315480508cff8462a5b4523944579dbd32))

## 0.2.0 (2026-04-01)

Full Changelog: [aws-sdk-v0.1.0...aws-sdk-v0.2.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/aws-sdk-v0.1.0...aws-sdk-v0.2.0)

### Features

* prepare aws package ([#782](https://github.com/anthropics/anthropic-sdk-typescript/issues/782)) ([f351d4d](https://github.com/anthropics/anthropic-sdk-typescript/commit/f351d4dfeb57b48bcb126686dc608493813262da))


### Chores

* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))
* **internal:** version bump ([8ebaf61](https://github.com/anthropics/anthropic-sdk-typescript/commit/8ebaf616d2e5c6aebc153f19a403dde41ab5a9f1))

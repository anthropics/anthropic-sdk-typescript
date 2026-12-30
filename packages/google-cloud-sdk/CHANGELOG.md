# Changelog

## [1.2.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.2.1...google-cloud-sdk-v1.2.2) (2026-12-16)

### Chores

* **internal:** generate the clients for other platforms
* **internal:** remove unused dev dependencies

## [1.2.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.2.0...google-cloud-sdk-v1.2.1) (2026-12-14)

### Chores

* **internal:** tidy tests and tool configs

## [1.2.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.1.5...google-cloud-sdk-v1.2.0) (2026-12-09)

### Features

* support importing package.json from each package


### Bug Fixes

* **google-cloud:** send compliance routes to the organization endpoint

## [1.1.5](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.1.4...google-cloud-sdk-v1.1.5) (2026-12-07)

### Bug Fixes

* **client:** raise APIConnectionError when a Google token request loses its connection

  A request to Google for an access token used to raise google-auth-library's `GaxiosError` when its connection dropped.
  It now raises `APIConnectionError`, with that error as its `cause`.
  A token request that Google refuses still raises `GaxiosError`.

## [1.1.4](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.1.3...google-cloud-sdk-v1.1.4) (2026-11-10)

### Bug Fixes

* **google-cloud:** throw an `AnthropicError` for a project, location or workspace ID such as `;x`, `.;x` or `..;x`

## [1.1.3](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.1.2...google-cloud-sdk-v1.1.3) (2026-11-04)

### Bug Fixes

* **google-cloud:** percent-encode the project, location and workspace ID in the derived base URL, and throw an `AnthropicError` for a value of `.` or `..`

## [1.1.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.1.1...google-cloud-sdk-v1.1.2) (2026-10-26)

### Chores

* **internal:** type-check the published declarations of every subpackage


### Documentation

* **examples:** use current model IDs

## [1.1.1](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.1.0...google-cloud-sdk-v1.1.1) (2026-10-23)

### Bug Fixes

* **google-cloud:** send user profile routes to the organization endpoint


### Chores

* **internal:** stop expecting the beta query param in tests


### Documentation

* **google-cloud:** update the product name in the package description
* **google-cloud:** update the product name

## [1.1.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v1.0.0...google-cloud-sdk-v1.1.0) (2026-10-22)

### Features

* **api:** add support for message threads

## [1.0.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.2.0...google-cloud-sdk-v1.0.0) (2026-10-21)

### ⚠ BREAKING CHANGES

* **api:** add support for new API version 2026-10-21

### Features

* **api:** add support for new API version 2026-10-21

## [0.2.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.1.0...google-cloud-sdk-v0.2.0) (2026-10-20)

### Features

* **google-cloud:** use the v1 endpoints and add the organization endpoint

## [0.1.0](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.19...google-cloud-sdk-v0.1.0) (2026-10-14)

### Features

* **api:** add execution_identity to Managed Agents agents
* **client:** add native support for OpenTelemetry tracing

  If your app registers a global tracer provider, the SDK will create spans with it after upgrading, and they'll be exported with the rest of your traces. Requests will also get trace context headers from the global propagator. To disable, pass `openTelemetry: false` to the client or set `ANTHROPIC_OPEN_TELEMETRY=false`. Learn more in the [documentation](https://platform.claude.com/docs/en/manage-claude/opentelemetry/sdk).


### Chores

* include the license files in the published packages
* **internal:** strip `@internal` declarations from published types

## [0.0.19](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.18...google-cloud-sdk-v0.0.19) (2026-10-08)

### Chores

* **ci:** check that pull requests update the changelog

## 0.0.18 (2026-10-07)

Full Changelog: [google-cloud-sdk-v0.0.17...google-cloud-sdk-v0.0.18](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.17...google-cloud-sdk-v0.0.18)

## 0.0.17 (2026-09-30)

Full Changelog: [google-cloud-sdk-v0.0.16...google-cloud-sdk-v0.0.17](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.16...google-cloud-sdk-v0.0.17)

## 0.0.16 (2026-09-30)

Full Changelog: [google-cloud-sdk-v0.0.15...google-cloud-sdk-v0.0.16](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.15...google-cloud-sdk-v0.0.16)

## 0.0.15 (2026-09-28)

Full Changelog: [google-cloud-sdk-v0.0.14...google-cloud-sdk-v0.0.15](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.14...google-cloud-sdk-v0.0.15)

## 0.0.14 (2026-09-22)

Full Changelog: [google-cloud-sdk-v0.0.13...google-cloud-sdk-v0.0.14](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.13...google-cloud-sdk-v0.0.14)

## 0.0.13 (2026-09-18)

Full Changelog: [google-cloud-sdk-v0.0.12...google-cloud-sdk-v0.0.13](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.12...google-cloud-sdk-v0.0.13)

### Chores

* **internal:** build the sub-packages with TypeScript 6.0.3 ([8a69ff5](https://github.com/anthropics/anthropic-sdk-typescript/commit/8a69ff594ffeec3f6bd964030086b01ae5354aaf))
* **internal:** switch unit tests from jest to vitest ([788c9c6](https://github.com/anthropics/anthropic-sdk-typescript/commit/788c9c62ba2bd8180ffc7dcebd1cee14cd692d03))

## 0.0.12 (2026-09-15)

Full Changelog: [google-cloud-sdk-v0.0.11...google-cloud-sdk-v0.0.12](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.11...google-cloud-sdk-v0.0.12)

### Chores

* **internal:** move the sub-packages off ts-node and modernise their tsconfig ([1d7cd91](https://github.com/anthropics/anthropic-sdk-typescript/commit/1d7cd915ab581332085f738d1eb5ed17464004d7))

## 0.0.11 (2026-08-26)

Full Changelog: [google-cloud-sdk-v0.0.10...google-cloud-sdk-v0.0.11](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.10...google-cloud-sdk-v0.0.11)

### Chores

* **examples:** remove redundant main().catch boilerplate ([154ace7](https://github.com/anthropics/anthropic-sdk-typescript/commit/154ace7ea8ccd66d59b3a7d2ca61dcff82b39417))

## 0.0.10 (2026-08-19)

Full Changelog: [google-cloud-sdk-v0.0.9...google-cloud-sdk-v0.0.10](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.9...google-cloud-sdk-v0.0.10)

### Chores

* **internal:** use a single pnpm workspace lockfile ([#359](https://github.com/anthropics/anthropic-sdk-typescript/issues/359)) ([3c32145](https://github.com/anthropics/anthropic-sdk-typescript/commit/3c32145d2bc4d53888c6c6857c9af216eec95fb9))

## 0.0.9 (2026-08-13)

Full Changelog: [google-cloud-sdk-v0.0.8...google-cloud-sdk-v0.0.9](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.8...google-cloud-sdk-v0.0.9)

### Chores

* **internal:** empty commit to trigger builds ([#1148](https://github.com/anthropics/anthropic-sdk-typescript/issues/1148)) ([c5c1d5c](https://github.com/anthropics/anthropic-sdk-typescript/commit/c5c1d5c0f84c564dd25ea2a65488ad8b282cb603))
* **internal:** empty commit to trigger builds ([#1148](https://github.com/anthropics/anthropic-sdk-typescript/issues/1148)) ([366ca73](https://github.com/anthropics/anthropic-sdk-typescript/commit/366ca73374e8577b5c8c453ce2344a388e021a68))

## 0.0.8 (2026-08-13)

Full Changelog: [google-cloud-sdk-v0.0.7...google-cloud-sdk-v0.0.8](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.7...google-cloud-sdk-v0.0.8)

### Chores

* **internal:** empty commit to trigger builds ([#1148](https://github.com/anthropics/anthropic-sdk-typescript/issues/1148)) ([940dab8](https://github.com/anthropics/anthropic-sdk-typescript/commit/940dab810542b38bf73aeae84d6e9ceaf2a44730))

## 0.0.7 (2026-08-07)

Full Changelog: [google-cloud-sdk-v0.0.6...google-cloud-sdk-v0.0.7](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.6...google-cloud-sdk-v0.0.7)

### Bug Fixes

* **client:** use hardcoded User-Agent strings instead of constructor names ([0b97f04](https://github.com/anthropics/anthropic-sdk-typescript/commit/0b97f04042584d234162a7ff8a5c4b8095ad800e))


### Chores

* **internal/deps:** install tsc-multi from the npm registry ([#265](https://github.com/anthropics/anthropic-sdk-typescript/issues/265)) ([c787f90](https://github.com/anthropics/anthropic-sdk-typescript/commit/c787f9022cf7ba0703bf7399dcb63e491615d2e8))
* **internal/deps:** refresh provider package dev tooling to mirror-available versions ([#268](https://github.com/anthropics/anthropic-sdk-typescript/issues/268)) ([c368b2e](https://github.com/anthropics/anthropic-sdk-typescript/commit/c368b2e6b5e9b406d40e7b69b099ec6679081685))

## 0.0.6 (2026-07-17)

Full Changelog: [google-cloud-sdk-v0.0.5...google-cloud-sdk-v0.0.6](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.5...google-cloud-sdk-v0.0.6)

### Bug Fixes

* **google-cloud:** bump google-auth-library to ^10.2.0 ([#230](https://github.com/anthropics/anthropic-sdk-typescript/issues/230)) ([01e74ee](https://github.com/anthropics/anthropic-sdk-typescript/commit/01e74ee298c6f25376ba2b4ed986cd28fb6752cb))


### Chores

* **internal:** tidy changelog ([4d3022d](https://github.com/anthropics/anthropic-sdk-typescript/commit/4d3022d92c27dd35ecfb38e85fc5146f0280f0d4))
* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))

## 0.0.5 (2026-07-17)

Full Changelog: [google-cloud-sdk-v0.0.4...google-cloud-sdk-v0.0.5](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.4...google-cloud-sdk-v0.0.5)

### Chores

* **internal:** version bump

## 0.0.4 (2026-07-16)

Full Changelog: [google-cloud-sdk-v0.0.3...google-cloud-sdk-v0.0.4](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.3...google-cloud-sdk-v0.0.4)

### Chores

* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))

## 0.0.3 (2026-07-16)

Full Changelog: [google-cloud-sdk-v0.0.2...google-cloud-sdk-v0.0.3](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.2...google-cloud-sdk-v0.0.3)

## 0.0.2 (2026-07-16)

Full Changelog: [google-cloud-sdk-v0.0.1...google-cloud-sdk-v0.0.2](https://github.com/anthropics/anthropic-sdk-typescript/compare/google-cloud-sdk-v0.0.1...google-cloud-sdk-v0.0.2)

### Chores

* **internal:** version bump ([eb97e85](https://github.com/anthropics/anthropic-sdk-typescript/commit/eb97e8577279fb150582297d2a0924a297185c3c))

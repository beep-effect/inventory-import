/**
 * The conformance runner, run against the kit's own fixture host. Hosts on
 * `2026-07-28` run the same suite through `@beep/mcp-kit/test/ConformanceTestKit`.
 *
 * @packageDocumentation
 */

import { conformance2026 } from "@beep/mcp-kit/test/ConformanceTestKit"

import { fixtureHost } from "./fixtures/FixtureHost.ts"

conformance2026(fixtureHost)

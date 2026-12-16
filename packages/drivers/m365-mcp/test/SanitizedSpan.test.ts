/**
 * The read-only toolkit mounted through `sanitizedToolkit` keeps a tool call's raw arguments off every span
 * attribute, while the call still runs through the real handlers.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as Toolkit from "effect/ai/Toolkit"

import { M365ToolkitHandlersLive } from "@beep/m365-mcp/M365Handlers"
import { M365Toolkit } from "@beep/m365-mcp/M365Tools"
import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import { makeRecordingTracer } from "@beep/span-tests/RecordingTracer"

import { $I } from "../src/internal/identity.ts"
import { ReadOnlyM365Layer, SiteId } from "./support/ReadOnlyM365.ts"

class StubClientDereferenced extends S.TaggedError<StubClientDereferenced, { readonly brand: unique symbol }>(
  $I.id("StubClientDereferenced")
)(
  "StubClientDereferenced",
  {},
  { description: "A test dereferenced the stub caller's reverse client, which it never holds." }
) {}

const stubClientInfo = { name: "m365-mcp-sanitized-span-test", version: "0.0.0" }

const stubMcpClient = McpSchema.McpServerClient.of({
  clientId: 1,
  protocolVersion: "2025-06-18",
  clientCapabilities: {},
  clientInfo: stubClientInfo,
  getClient: Effect.die(StubClientDereferenced.make({})),
  initializePayload: McpSchema.Initialize.payloadSchema.make({
    capabilities: {},
    clientInfo: stubClientInfo,
    protocolVersion: "2025-06-18"
  })
})

const registrationLayer = sanitizedToolkit(M365Toolkit).pipe(
  Layer.provide(M365ToolkitHandlersLive),
  Layer.provide(ReadOnlyM365Layer)
)
const fullLayer = Layer.mergeAll(McpServer.McpServer.layer, registrationLayer)

describe("m365-mcp sanitized dispatch", () => {
  it.layer(fullLayer, { timeout: "30 seconds" })("with M365Toolkit mounted via sanitizedToolkit", (it) => {
    it.effect(
      "does not leak the raw m365_get_site request payload onto span attributes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer> {
        const { captured, tracer } = makeRecordingTracer()
        const server = yield* McpServer.McpServer

        const result = yield* Effect.withTracer(
          server
            .callTool({ name: "m365_get_site", arguments: { siteId: SiteId } })
            .pipe(
              Effect.provideService(McpSchema.McpServerClient, stubMcpClient),
              Effect.provideService(Toolkit.RecordToolArguments, true)
            ),
          tracer
        )

        assert.isFalse(result.isError)

        assertNone(
          A.findFirst(captured, (entry) => entry.key === "parameters" || entry.key === "gen_ai.tool.call.arguments")
        )

        const toolAttribute = A.findFirst(captured, (entry) => entry.key === "gen_ai.tool.name")
        assertSome(toolAttribute.pipe(O.map((entry) => entry.value)), "m365_get_site")
      })
    )
  })
})

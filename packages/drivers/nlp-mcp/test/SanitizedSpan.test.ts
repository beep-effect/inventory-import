/**
 * The NLP toolkit mounted through `sanitizedToolkit` keeps a tool call's raw arguments off every span attribute,
 * while the call still runs through the real wink handlers.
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
import * as Tracer from "effect/Tracer"
import * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as Toolkit from "effect/ai/Toolkit"

import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
import { WinkNlpToolkitLive } from "@beep/wink/WinkTools"

import { $I } from "../src/internal/identity.ts"

class StubClientDereferenced extends S.TaggedError<StubClientDereferenced, { readonly brand: unique symbol }>(
  $I.id("StubClientDereferenced")
)(
  "StubClientDereferenced",
  {},
  { description: "A test dereferenced the stub caller's reverse client, which it never holds." }
) {}

interface RecordedAttribute {
  readonly key: string
  readonly value: unknown
}

const makeRecordingTracer = (): {
  readonly captured: ReadonlyArray<RecordedAttribute>
  readonly tracer: Tracer.Tracer
} => {
  const captured: Array<RecordedAttribute> = []
  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      const original = span.attribute.bind(span)
      span.attribute = (key: string, value: unknown) => {
        captured.push({ key, value })
        original(key, value)
      }
      return span
    }
  })
  return { captured, tracer }
}

const stubClientInfo = { name: "nlp-mcp-sanitized-span-test", version: "0.0.0" }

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

const registrationLayer = sanitizedToolkit(NlpToolkit).pipe(Layer.provide(WinkNlpToolkitLive))
const fullLayer = Layer.mergeAll(McpServer.McpServer.layer, registrationLayer)

describe("nlp-mcp sanitized dispatch", () => {
  it.layer(fullLayer, { timeout: "30 seconds" })("with NlpToolkit mounted via sanitizedToolkit", (it) => {
    it.effect(
      "does not leak the raw Tokenize request text onto span attributes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer> {
        const { captured, tracer } = makeRecordingTracer()
        const server = yield* McpServer.McpServer

        const result = yield* Effect.withTracer(
          server
            .callTool({ name: "Tokenize", arguments: { text: "super-secret-document-text" } })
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
        assertSome(toolAttribute.pipe(O.map((entry) => entry.value)), "Tokenize")
      })
    )
  })
})

/**
 * With the sanitized-span wrapper, raw tool `parameters` do not appear in span
 * attributes, even though Effect's toolkit annotates the current span with
 * them unconditionally.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Tracer from "effect/Tracer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import {
  sanitizeTracerAttributes,
  withSanitizedToolSpan,
  withTopLevelObjectInputSchemaForTesting
} from "@beep/mcp-kit/SanitizedSpan"
import { makeRecordingTracer } from "@beep/span-tests/RecordingTracer"

const FixtureTool = Tool.make("fixture_tool", {
  parameters: S.Struct({ secret: S.String }),
  success: S.String
})

const FixtureToolkit = Toolkit.make(FixtureTool)

const FixtureHandlersLive = FixtureToolkit.toLayer({
  fixture_tool: (params: { readonly secret: string }) => Effect.succeed(`ok:${params.secret}`)
})

describe("withSanitizedToolSpan", () => {
  it.layer(FixtureHandlersLive, { timeout: "5 seconds" })("with the fixture toolkit mounted", (it) => {
    it.effect(
      "suppresses raw tool parameters from span attributes even when upstream is asked to record arguments",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Tool.HandlersFor<typeof FixtureToolkit.tools>> {
        const { captured, tracer } = makeRecordingTracer()
        const toolkit = yield* FixtureToolkit

        const dispatch = toolkit
          .handle("fixture_tool", { secret: "super-secret-value" })
          .pipe(Effect.flatMap(Stream.runLast))

        yield* dispatch.pipe(
          withSanitizedToolSpan("mcp.tool.call"),
          Effect.provideService(Toolkit.RecordToolArguments, true),
          Effect.withTracer(tracer)
        )

        assertNone(
          A.findFirst(captured, (entry) => entry.key === "parameters" || entry.key === "gen_ai.tool.call.arguments")
        )

        assertSome(
          A.findFirst(captured, (entry) => entry.key === "gen_ai.tool.name").pipe(O.map((entry) => entry.value)),
          "fixture_tool"
        )
      })
    )
  })

  it.effect(
    "passes non-redacted attributes through unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { captured, tracer } = makeRecordingTracer()

      yield* withSanitizedToolSpan(Effect.annotateCurrentSpan("outcome", "ok"), "mcp.tool.call").pipe(
        Effect.withTracer(tracer)
      )

      assertSome(A.findFirst(captured, (entry) => entry.key === "outcome").pipe(O.map((entry) => entry.value)), "ok")
    })
  )
})

it.effect(
  "delegates span identity, relationships, and live attributes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const parent = Tracer.externalSpan({ spanId: "parent-id", traceId: "trace-id" })
    const linked = Tracer.externalSpan({ spanId: "linked-id", traceId: "linked-trace" })
    const tracer = sanitizeTracerAttributes([])(Tracer.make({ span: (options) => new Tracer.NativeSpan(options) }))
    const span = yield* Effect.makeSpan("delegated", { parent, kind: "client" }).pipe(Effect.withTracer(tracer))
    expect(span.spanId).toMatch(/^[0-9a-f]{16}$/u)
    expect(span.traceId).toBe("trace-id")
    assertSome(span.parent, parent)
    expect(span.kind).toBe("client")
    expect(span.links).toEqual([])
    span.addLinks([{ span: linked, attributes: { relation: "caused-by" } }])
    expect(span.links).toEqual([{ span: linked, attributes: { relation: "caused-by" } }])
    span.attribute("parameters", "retained with empty deny list")
    expect(span.attributes.get("parameters")).toBe("retained with empty deny list")
  })
)

describe("withTopLevelObjectInputSchema guard arms on an already-inlined root", () => {
  it("patches a non-null wildcard root with a top-level object type", () => {
    const patched = withTopLevelObjectInputSchemaForTesting({ not: { type: "null" } })
    expect(patched["type"]).toBe("object")
  })

  it("patches an anyOf root that has an object branch", () => {
    const patched = withTopLevelObjectInputSchemaForTesting({ anyOf: [{ type: "object" }, { type: "array" }] })
    expect(patched["type"]).toBe("object")
  })

  it("leaves an object root untouched", () => {
    const schema = { type: "object", properties: {} }
    expect(withTopLevelObjectInputSchemaForTesting(schema)).toBe(schema)
  })

  it("leaves a non-object root untouched", () => {
    const nonWildcard = { not: { type: "string" } }
    expect(withTopLevelObjectInputSchemaForTesting(nonWildcard)).toBe(nonWildcard)
    const stringBranches = { anyOf: [{ type: "string" }] }
    expect(withTopLevelObjectInputSchemaForTesting(stringBranches)).toBe(stringBranches)
  })
})

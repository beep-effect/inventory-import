/**
 * The model Worker's logging, as it installs it (`ModelLogging`): the layer the site's Worker installs too. It
 * honours `LOG_LEVEL` and `LOG_FORMAT`, writes the trace id and span id of a line's span, and reports a defect as one
 * line with its stack.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Tracer from "effect/Tracer"
import * as TestConsole from "effect/testing/TestConsole"
import * as TestSchema from "effect/testing/TestSchema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ModelLogging } from "../src/Telemetry.layer.ts"

/** The Worker's logging with `settings` as its environment, over a console that keeps its lines. */
const logging = (settings: Record<string, string>) =>
  ModelLogging.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))),
    Layer.provideMerge(TestConsole.layer)
  )

const InfoLine = S.fromJsonString(
  S.Struct({
    // literal-case: Effect's JSON log severity
    level: S.tag("INFO"),
    trace_id: S.String,
    span_id: S.String,
    message: S.String
  })
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    Decoded: schema.to.pipe(withStatics((decoded) => ({ decodeUnknownEffect: S.decodeUnknownEffect(decoded) })))
  }))
)

const DefectLine = S.fromJsonString(
  S.Struct({
    // literal-case: Effect's JSON log severity
    level: S.tag("ERROR"),
    annotations: S.Struct({
      // literal-case: the structured log annotation emitted by the observability logger
      "error.kind": S.tag("defect")
    }),
    message: S.String
  })
).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

for (const [label, schema] of [
  ["info", InfoLine],
  ["defect", DefectLine]
] as const) {
  const asserts = new TestSchema.Asserts(schema)
  it(`generates valid ${label} lines`, () => asserts.arbitrary().verifyGeneration())
  it.effect(`round-trips ${label} lines as JSON`, () => asserts.verifyRoundTripEffect())
}

it.effect("refuses a JSON info line missing the level", () =>
  InfoLine.decodeEffect('{"message":"hello","trace_id":"trace","span_id":"span"}').pipe(
    Effect.result,
    Effect.map((result) => expect(result).toMatchObject(Result.fail(expect.any(S.SchemaError))))
  )
)

it.effect("refuses a JSON defect line missing error.kind", () =>
  DefectLine.decodeEffect('{"level":"ERROR","annotations":{},"message":"failed"}').pipe(
    Effect.result,
    Effect.map((result) => expect(result).toMatchObject(Result.fail(expect.any(S.SchemaError))))
  )
)

const span = Tracer.externalSpan({ traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331" })

layer(logging({}), { buildPerTest: true })("the model Worker's logging, with nothing set", (it) => {
  it.effect(
    "writes JSON lines, each with the trace id and span id of its span",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestConsole.TestConsole> {
      yield* Effect.logInfo("A call was taken").pipe(Effect.withParentSpan(span))
      const lines = yield* TestConsole.logLines
      expect(lines.length).toBe(1)
      const line = yield* InfoLine.decodeUnknownEffect(lines[0])
      expect(line).toEqual({ level: "INFO", trace_id: span.traceId, span_id: span.spanId, message: "A call was taken" })
    })
  )

  it.effect(
    "reports a defect through the shared reporter: one Error line with its stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestConsole.TestConsole> {
      yield* ErrorReporter.report(Cause.die(new Error("The usage model could not be read")))
      const lines = yield* TestConsole.logLines
      expect(lines.length).toBe(1)
      const line = yield* DefectLine.decodeUnknownEffect(lines[0])
      expect(line.level).toBe("ERROR")
      expect(line.annotations["error.kind"]).toBe("defect")
      expect(line.message).toContain("    at ")
    })
  )
})

layer(logging({ LOG_FORMAT: "structured" }), { buildPerTest: true })("structured logging", (it) => {
  it.effect(
    "writes a structured entry with the message and trace identifiers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestConsole.TestConsole> {
      yield* Effect.logInfo("A call was taken").pipe(Effect.withParentSpan(span))
      const lines = yield* TestConsole.logLines
      expect(lines).toHaveLength(1)
      const line = yield* InfoLine.Decoded.decodeUnknownEffect(lines[0])
      expect(line).toEqual({ level: "INFO", trace_id: span.traceId, span_id: span.spanId, message: "A call was taken" })
      const rejected = yield* InfoLine.decodeUnknownEffect(lines[0]).pipe(Effect.result)
      expect(rejected).toMatchObject(Result.fail(expect.any(S.SchemaError)))
    })
  )
})

layer(logging({ LOG_LEVEL: "Warn", LOG_FORMAT: "logfmt" }), { buildPerTest: true })(
  "the model Worker's logging, LOG_LEVEL=Warn and LOG_FORMAT=logfmt",
  (it) => {
    it.effect(
      "hides an info line and writes a warning as key=value pairs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestConsole.TestConsole> {
        yield* Effect.logInfo("hidden")
        yield* Effect.logWarning("shown")
        const lines = yield* TestConsole.logLines
        expect(lines.length).toBe(1)
        const line = yield* S.decodeUnknownEffect(S.String)(lines[0])
        expect(line).toContain("level=WARN")
        expect(line).toContain("message=shown")
      })
    )
  }
)

/**
 * The logging layer as both Workers install it: each format writes the trace id and span id of the span a line is
 * logged in and neither outside one, the line is still an event on its span, and `LOG_LEVEL` and `LOG_FORMAT` are
 * honoured.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Exit from "effect/Exit"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as TestConsole from "effect/testing/TestConsole"

import * as Logging from "@beep/observability/Logging"

/** The layer with `settings` as its environment, over a console that keeps its lines. */
const logging = (settings: Record<string, string>) =>
  Logging.layer({ production: true }).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))),
    Layer.provideMerge(TestConsole.layer)
  )

/** What reached the console, one string per line. */
const written = Effect.map(TestConsole.logLines, (lines) =>
  A.map(lines, (line) => (P.isString(line) ? line : Formatter.formatJson(line)))
)

/** A span of the test's own, so its ids are known. */
const span = Tracer.externalSpan({ traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331" })

for (const format of ["json", "structured", "logfmt", "pretty"] as const) {
  layer(logging({ LOG_FORMAT: format }), { buildPerTest: true })(`the logging layer, ${format}`, (it) => {
    it.effect(
      "a line inside a span carries its trace id and span id, and a line outside one carries neither",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
        yield* Effect.logInfo("inside").pipe(Effect.withParentSpan(span))
        yield* Effect.logInfo("outside")
        const lines = yield* written
        const text = A.join(lines, "\n")
        expect(text).toContain("inside")
        expect(text).toContain("0af7651916cd43dd8448eb211c80319c")
        expect(text).toContain("b7ad6b7169203331")
        // Everything from the second line's message on: no ids.
        const second = O.match(Str.indexOf("outside")(text), { onNone: () => "", onSome: (at) => Str.slice(at)(text) })
        expect(second).toContain("outside")
        expect(second).not.toContain("trace_id")
        expect(second).not.toContain("span_id")
      })
    )
  })
}

layer(logging({}), { buildPerTest: true })("the logging layer, a production build with nothing set", (it) => {
  it.effect(
    "the ids are the fields trace_id and span_id of the line's JSON object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
      yield* Effect.logInfo("Imported").pipe(Effect.annotateLogs({ "import.id": "imp_1" }), Effect.withParentSpan(span))
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"trace_id":"0af7651916cd43dd8448eb211c80319c"')
      expect(lines[0]).toContain('"span_id":"b7ad6b7169203331"')
      expect(lines[0]).toContain('"import.id":"imp_1"')
    })
  )

  it.effect(
    "a line is still an event on the span it was logged in: the tracer's logger is kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ended: Array<Tracer.NativeSpan> = []
      const recording = Tracer.make({
        span: (options) => {
          const native = new Tracer.NativeSpan(options)
          ended.push(native)
          return native
        }
      })
      yield* Effect.logInfo("Imported 149 items").pipe(Effect.withSpan("Imports.commit"), Effect.withTracer(recording))
      expect(A.flatMap(ended, (native) => A.map(native.events, ([name]) => name))).toEqual(["Imported 149 items"])
    })
  )

  it.effect(
    "uses the diagnostic path for a structured refusal without logging the original path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
      const request = HttpServerRequest.fromWeb(new Request("https://example.test/read/private-address"))
      yield* ErrorReporter.report(Cause.fail(new Error("The request was refused"))).pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, request),
        Effect.provideService(Logging.RequestLogPath, () => O.some("/read/REDACTED"))
      )
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain("Refused GET /read/REDACTED: Error")
      expect(lines[0]).not.toContain("private-address")
    })
  )

  it.effect(
    "a defect is one Error line with its stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
      yield* ErrorReporter.report(Cause.die(new Error("The row just written could not be read back")))
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"ERROR"')
      expect(lines[0]).toContain('"error.kind":"defect"')
      expect(lines[0]).toContain("    at ")
    })
  )

  it.effect(
    "an invalid LOG_FORMAT fails the layer's build, so a Worker says so at its start",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Layer.build(logging({ LOG_FORMAT: "yaml" })).pipe(Effect.scoped, Effect.exit)
      expect(Exit.isFailure(exit)).toBe(true)
    })
  )
})

layer(logging({ LOG_LEVEL: "Warn" }), { buildPerTest: true })("the logging layer, LOG_LEVEL=Warn", (it) => {
  it.effect(
    "hides an info line and writes a warning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
      yield* Effect.logInfo("hidden")
      yield* Effect.logWarning("shown")
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain("shown")
    })
  )
})

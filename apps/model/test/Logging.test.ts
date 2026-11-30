/**
 * The model Worker's logging, as it installs it (`ModelLogging`): the layer the site's Worker installs too. It
 * honours `LOG_LEVEL` and `LOG_FORMAT`, writes the trace id and span id of a line's span, and reports a defect as one
 * line with its stack.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Tracer from "effect/Tracer"
import * as TestConsole from "effect/testing/TestConsole"

import { ModelLogging } from "../src/Telemetry.layer.ts"

/** The Worker's logging with `settings` as its environment, over a console that keeps its lines. */
const logging = (settings: Record<string, string>) =>
  ModelLogging.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))),
    Layer.provideMerge(TestConsole.layer)
  )

/** What reached the console, one string per line. */
const written = Effect.map(TestConsole.logLines, (lines) =>
  A.map(lines, (line) => (P.isString(line) ? line : Formatter.formatJson(line)))
)

const span = Tracer.externalSpan({ traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331" })

layer(logging({}), { buildPerTest: true })("the model Worker's logging, with nothing set", (it) => {
  it.effect(
    "writes JSON lines, each with the trace id and span id of its span",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
      yield* Effect.logInfo("A call was taken").pipe(Effect.withParentSpan(span))
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"INFO"')
      expect(lines[0]).toContain('"trace_id":"0af7651916cd43dd8448eb211c80319c"')
      expect(lines[0]).toContain('"span_id":"b7ad6b7169203331"')
    })
  )

  it.effect(
    "reports a defect through the shared reporter: one Error line with its stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
      yield* ErrorReporter.report(Cause.die(new Error("The usage model could not be read")))
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"ERROR"')
      expect(lines[0]).toContain('"error.kind":"defect"')
      expect(lines[0]).toContain("    at ")
    })
  )
})

layer(logging({ LOG_LEVEL: "Warn", LOG_FORMAT: "logfmt" }), { buildPerTest: true })(
  "the model Worker's logging, LOG_LEVEL=Warn and LOG_FORMAT=logfmt",
  (it) => {
    it.effect(
      "hides an info line and writes a warning as key=value pairs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestConsole.TestConsole> {
        yield* Effect.logInfo("hidden")
        yield* Effect.logWarning("shown")
        const lines = yield* written
        expect(lines.length).toBe(1)
        expect(lines[0]).toContain("level=WARN")
        expect(lines[0]).toContain("message=shown")
      })
    )
  }
)

/**
 * What the browser writes for a failure (decisions "the browser reports defects only" and "a deployed browser console
 * shows the app's warnings and errors, never the failure object"). The claims that would hurt if wrong: a request's
 * URL, with its import id, reaches a deployed console; a refusal or an interrupt is reported as a bug; the line of a
 * defect does not carry the trace id the person was shown.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"
import * as TestConsole from "effect/testing/TestConsole"

import * as Span from "@beep/observability/Span"

import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"

import { browserReporter, errorType, exportedLogger, quietConsole, tagOf } from "@/Telemetry/Failures.layer"
import { pageRoute } from "@/Telemetry/Otlp.layer"

/** A deployed stage's browser logging: the quiet console alone, the reporter, and a console the test reads. */
const deployed = Layer.mergeAll(Logger.layer([quietConsole]), ErrorReporter.layer([browserReporter])).pipe(
  Layer.provideMerge(TestConsole.layer)
)

const refused = Forbidden.make({
  detail: AccessReason.cases.MemberRole.make({ role: "viewer", organization: "Example Works", required: "editor" }),
  required: "editor"
})
const address = "http://localhost:5173/api/v1/imports/imp_secret/rows"

layer(deployed)("a deployed stage's console", (it) => {
  it.effect(
    "prints Warn, Error and Fatal lines with their words, tag and trace id, and nothing lower",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      yield* Effect.logInfo("Read the items")
      yield* Effect.logDebug("A detail")
      yield* Effect.logWarning("The chosen file was not kept")
      const span = yield* Effect.logError(
        "The file reader stopped",
        Cause.die(Invariant.make({ message: "no row" }))
      ).pipe(Effect.andThen(Effect.currentSpan), Effect.withSpan("a read"))
      yield* Effect.logFatal("The page stopped")
      const lines = yield* Effect.all(
        {
          log: TestConsole.logLines,
          info: TestConsole.infoLines,
          debug: TestConsole.debugLines,
          warn: TestConsole.warnLines,
          error: TestConsole.errorLines
        },
        { concurrency: 1 }
      )
      expect(lines).toEqual({
        log: [],
        info: [],
        debug: [],
        warn: ["The chosen file was not kept"],
        error: [`The file reader stopped (Invariant) Reference ${span.traceId}`, "The page stopped"]
      })
    })
  )
})

layer(deployed)("a deployed stage's console, given a line that names its error", (it) => {
  it.effect(
    "names the line's error.type annotation before the tag of its cause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* Effect.logError("Refused", Cause.die(Invariant.make({ message: "no row" }))).pipe(
        Effect.annotateLogs(errorType, "Forbidden")
      )
      const errors = yield* TestConsole.errorLines
      expect(errors).toEqual(["Refused (Forbidden)"])
    })
  )
})

layer(deployed)("a deployed stage's console, given a failure object", (it) => {
  it.effect(
    "never prints it: a part of the message that is not text is left out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* Effect.logWarning("A failure was said", { url: address, error: refused })
      const warned = yield* TestConsole.warnLines
      expect(warned).toEqual(["A failure was said"])
    })
  )
})

layer(deployed)("the browser's reporter, given a defect", (it) => {
  it.effect(
    "reports it as one Error line under the reporting fiber's trace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const cause = Cause.die(Invariant.make({ message: "a row with no id" }))
      const span = yield* ErrorReporter.report(cause).pipe(
        Effect.andThen(ErrorReporter.report(cause)),
        Effect.andThen(Effect.currentSpan),
        Effect.withSpan("browser.defect")
      )
      const errors = yield* TestConsole.errorLines
      expect(errors).toEqual([`A defect in the browser (Invariant) Reference ${span.traceId}`])
    })
  )
})

layer(deployed)("the browser's reporter, given a refusal or an interrupt", (it) => {
  it.effect(
    "reports neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* refused.pipe(Cause.fail, ErrorReporter.report)
      yield* ErrorReporter.report(Cause.interrupt())
      const lines = yield* Effect.all(
        { warn: TestConsole.warnLines, error: TestConsole.errorLines },
        { concurrency: 1 }
      )
      expect(lines).toEqual({ warn: [], error: [] })
    })
  )
})

describe("a failure's tag", () => {
  it("is its _tag, else its name, and nothing of what it holds", () => {
    expect(tagOf(refused)).toEqual(O.some("Forbidden"))
    expect(tagOf(new DOMException("moved", "NotReadableError"))).toEqual(O.some("NotReadableError"))
    expect(tagOf("text")).toEqual(O.none())
  })
})

it.effect(
  "keeps registered browser log fields and strips failure details before OTLP",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const logs: Array<{ readonly message: unknown; readonly cause: Cause.Cause<unknown> }> = []
    const logger = exportedLogger(
      Logger.make(({ message, cause }) => {
        logs.push({ message, cause })
      })
    )
    const services = yield* Logger.layer([logger]).pipe(
      Layer.merge(ErrorReporter.layer([browserReporter])),
      Layer.build
    )
    yield* Effect.logWarning("A synthetic refusal", {
      url: address,
      "upload.rows": 3,
      "import.result": { url: address }
    }).pipe(Effect.provideContext(services))
    const defect = Cause.die(Invariant.make({ message: address }))
    yield* ErrorReporter.report(defect).pipe(Effect.provideContext(services))
    expect(logs).toEqual([
      { message: ["A synthetic refusal", { "upload.rows": 3 }], cause: Cause.empty },
      { message: ["A defect in the browser"], cause: Cause.empty }
    ])
  }, Effect.scoped)
)

it.effect(
  "retains the trace and failure kind without sending the defect message in the span exit",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const span = yield* Effect.makeSpan("browser.defect").pipe(
      Effect.provideService(Tracer.Tracer, Span.withoutExceptionDetails(Tracer.nativeTracer))
    )
    span.end(1n, Exit.die(Invariant.make({ message: address })))
    const exit = Match.valueTags(span.status, { Ended: (ended) => O.some(ended.exit), Started: () => O.none() })
    expect(exit).toEqual(O.some(Exit.die({ name: "Invariant", message: "" })))
  })
)

it("uses a stable page label for known and unknown page paths", () => {
  expect(pageRoute("/items/a")).toBe("/items")
  expect(pageRoute("/")).toBe("/")
  expect(pageRoute("/synthetic-unknown")).toBe("other")
})

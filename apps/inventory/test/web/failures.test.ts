/**
 * What the browser writes for a failure (decisions "the browser reports defects only" and "a deployed browser console
 * shows the app's warnings and errors, never the failure object"). The claims that would hurt if wrong: a request's
 * URL, with its import id, reaches a deployed console; a refusal or an interrupt is reported as a bug; the line of a
 * defect does not carry the trace id the person was shown.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as TestConsole from "effect/testing/TestConsole"

import { Forbidden } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"

import { browserReporter, quietConsole, tagOf } from "@/lib/Failures.layer"

/** A deployed stage's browser logging: the quiet console alone, the reporter, and a console the test reads. */
const deployed = Layer.mergeAll(Logger.layer([quietConsole]), ErrorReporter.layer([browserReporter])).pipe(
  Layer.provideMerge(TestConsole.layer)
)

const refused = Forbidden.make({ reason: "You are a viewer in Example Works.", required: "editor" })
const address = "http://localhost:5173/api/v1/imports/imp_secret/rows"

describe("a deployed stage's console", () => {
  it.effect("prints Warn and Error lines with their words, tag and trace id, and nothing lower", () =>
    Effect.gen(function* () {
      yield* Effect.logInfo("Read the items")
      yield* Effect.logDebug("A detail")
      yield* Effect.logWarning("The chosen file was not kept")
      const span = yield* Effect.logError(
        "The file reader stopped",
        Cause.die(Invariant.make({ message: "no row" }))
      ).pipe(Effect.andThen(Effect.currentSpan), Effect.withSpan("a read"))
      expect(yield* TestConsole.logLines).toEqual([])
      expect(yield* TestConsole.infoLines).toEqual([])
      expect(yield* TestConsole.debugLines).toEqual([])
      expect(yield* TestConsole.warnLines).toEqual(["The chosen file was not kept"])
      expect(yield* TestConsole.errorLines).toEqual([`The file reader stopped (Invariant) Reference ${span.traceId}`])
    }).pipe(Effect.provide(deployed))
  )

  it.effect("never prints the failure object: a part of the message that is not text is left out", () =>
    Effect.gen(function* () {
      yield* Effect.logWarning("A failure was said", { url: address, error: refused })
      expect(yield* TestConsole.warnLines).toEqual(["A failure was said"])
    }).pipe(Effect.provide(deployed))
  )
})

describe("the browser's reporter", () => {
  it.effect("reports a defect as one Error line under the reporting fiber's trace", () =>
    Effect.gen(function* () {
      const cause = Cause.die(Invariant.make({ message: "a row with no id" }))
      const span = yield* ErrorReporter.report(cause).pipe(
        Effect.andThen(ErrorReporter.report(cause)),
        Effect.andThen(Effect.currentSpan),
        Effect.withSpan("browser.defect")
      )
      expect(yield* TestConsole.errorLines).toEqual([`A defect in the browser (Invariant) Reference ${span.traceId}`])
    }).pipe(Effect.provide(deployed))
  )

  it.effect("reports neither a refusal nor an interrupt", () =>
    Effect.gen(function* () {
      yield* ErrorReporter.report(Cause.fail(refused))
      yield* ErrorReporter.report(Cause.interrupt())
      expect(yield* TestConsole.errorLines).toEqual([])
      expect(yield* TestConsole.warnLines).toEqual([])
    }).pipe(Effect.provide(deployed))
  )
})

describe("a failure's tag", () => {
  it("is its _tag, else its name, and nothing of what it holds", () => {
    expect(tagOf(refused)).toEqual(O.some("Forbidden"))
    expect(tagOf(new DOMException("moved", "NotReadableError"))).toEqual(O.some("NotReadableError"))
    expect(tagOf("text")).toEqual(O.none())
  })
})

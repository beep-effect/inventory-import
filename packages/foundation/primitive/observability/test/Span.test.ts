/**
 * What the three helpers leave on a span, read from spans a test tracer records: the attributes known before the
 * work survive a failure, an answer's attributes are written on success alone, and `app.outcome` says Ok, Refused,
 * Defect or Interrupted, with where `orDie` sits deciding between the middle two.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Tracer from "effect/Tracer"

import * as Span from "@beep/observability/Span"

import { $ObservabilityId } from "../src/internal/identity.ts"

const $I = $ObservabilityId.create("test/Span")

class DraftMoved extends S.TaggedError<DraftMoved, { readonly brand: unique symbol }>($I`DraftMoved`)("DraftMoved", {
  typed: S.String
}) {}

/** The attributes of the innermost span named "work" that `effect` ran in, as a plain record. */
const attributesOf = Effect.fnUntraced(function* <A, E>(
  effect: Effect.Effect<A, E>
): Effect.fn.Return<Record<string, unknown>> {
  const ended: Array<Tracer.NativeSpan> = []
  const recording = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      ended.push(span)
      return span
    }
  })
  yield* effect.pipe(Effect.withSpan("work"), Effect.exit, Effect.withTracer(recording))
  return O.match(
    A.findLast(ended, (span) => span.name === "work"),
    { onNone: () => ({}), onSome: (span) => R.fromEntries(span.attributes) }
  )
})

/** What a Confirm answers, as the helpers see it. */
interface Done {
  readonly kind: "confirmed" | "closed"
  readonly rows: number
}

const confirmed = Effect.succeed<Done>({ kind: "confirmed", rows: 3 })
const closed = Effect.succeed<Done>({ kind: "closed", rows: 0 })

describe("Span.before, Span.after and Span.outcome", () => {
  it.effect(
    "an answer: the attributes from before, those of the answer, and ok",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attributes = yield* attributesOf(
        confirmed.pipe(
          Span.before({ "import.id": "imp_1", "import.rows": 3 }),
          Span.after((done) => ({ "import.result": done.kind, "import.rows.created": done.rows })),
          Span.outcome((done) => done.kind !== "confirmed")
        )
      )
      expect(attributes).toEqual({
        "import.id": "imp_1",
        "import.rows": 3,
        "import.result": "confirmed",
        "import.rows.created": 3,
        "app.outcome": "Ok"
      })
    })
  )

  it.effect(
    "an answer the caller counts as a refusal reads refused, with no error type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attributes = yield* attributesOf(
        closed.pipe(
          Span.after((done) => ({ "import.result": done.kind })),
          Span.outcome((done) => done.kind !== "confirmed")
        )
      )
      expect(attributes).toEqual({ "import.result": "closed", "app.outcome": "Refused" })
    })
  )

  it.effect(
    "a typed failure keeps what was written before, writes nothing of an answer, and reads refused by its name alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attributes = yield* attributesOf(
        DraftMoved.make({ typed: "SHH-9574, Hex bolt" }).pipe(
          Effect.fail,
          Span.before({ "import.id": "imp_1" }),
          Span.after(() => ({ "import.result": "confirmed" })),
          Span.outcome()
        )
      )
      expect(attributes).toEqual({ "import.id": "imp_1", "app.outcome": "Refused", "error.type": "DraftMoved" })
    })
  )

  it.effect(
    "after orDie the same failure reads defect, which is what the caller gets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attributes = yield* attributesOf(
        DraftMoved.make({ typed: "x" }).pipe(Effect.fail, Effect.orDie, Span.outcome())
      )
      expect(attributes).toEqual({ "app.outcome": "Defect", "error.type": "defect" })
    })
  )

  it.effect(
    "work the caller left reads interrupted, with no error type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attributes = yield* attributesOf(
        Effect.gen(function* () {
          const fiber = yield* Effect.forkChild(Effect.never.pipe(Span.outcome(), Effect.withSpan("work")))
          yield* Effect.yieldNow
          yield* Fiber.interrupt(fiber)
        }).pipe(Effect.withSpan("outer"))
      )
      expect(attributes).toEqual({ "app.outcome": "Interrupted" })
    })
  )

  it.effect(
    "a note from inside the body lands on the span it runs in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attributes = yield* attributesOf(Span.note({ "upload.chars": 12 }))
      expect(attributes).toEqual({ "upload.chars": 12 })
    })
  )

  it.effect(
    "under: every span opened beneath carries the attributes, and the span around it does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const inner = yield* attributesOf(
        Effect.void.pipe(Effect.withSpan("work"), Span.under({ "actor.id": "mem_ana" }), Effect.withSpan("outer"))
      )
      expect(inner).toEqual({ "actor.id": "mem_ana" })
      const outer = yield* attributesOf(
        Effect.void.pipe(Effect.withSpan("inner"), Span.under({ "actor.id": "mem_ana" }))
      )
      expect(outer).toEqual({})
    })
  )

  it.effect(
    "onRequest: the span it runs in and the request's server span carry the attributes, and a span between does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ended: Array<Tracer.NativeSpan> = []
      const recording = Tracer.make({
        span: (options) => {
          const span = new Tracer.NativeSpan(options)
          ended.push(span)
          return span
        }
      })
      const named = (name: string): Record<string, unknown> =>
        O.match(
          A.findLast(ended, (span) => span.name === name),
          { onNone: () => ({ missing: name }), onSome: (span) => R.fromEntries(span.attributes) }
        )
      yield* Span.onRequest({ "domain.correlation_id": "cmd_1" }).pipe(
        Effect.withSpan("work"),
        Effect.withSpan("call", { kind: "client" }),
        Effect.withSpan("POST /imports/{id}/commit", { kind: "server" }),
        Effect.withTracer(recording)
      )
      expect(named("work")).toEqual({ "domain.correlation_id": "cmd_1" })
      expect(named("call")).toEqual({})
      expect(named("POST /imports/{id}/commit")).toEqual({ "domain.correlation_id": "cmd_1" })
      // Served by no request: the span it runs in alone.
      const alone = yield* attributesOf(Span.onRequest({ "domain.correlation_id": "cmd_2" }))
      expect(alone).toEqual({ "domain.correlation_id": "cmd_2" })
    })
  )

  it.effect(
    "a line: one Info event on the span it runs in, with the words and the attributes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ended: Array<Tracer.NativeSpan> = []
      const recording = Tracer.make({
        span: (options) => {
          const span = new Tracer.NativeSpan(options)
          ended.push(span)
          return span
        }
      })
      yield* Span.line("Confirm wrote nothing", { "import.id": "imp_1", "import.result": "closed" }).pipe(
        Effect.withSpan("work"),
        Effect.withTracer(recording)
      )
      const events = A.flatMap(ended, (span) => span.events)
      expect(A.map(events, ([name]) => name)).toEqual(["Confirm wrote nothing"])
      expect(A.map(events, ([, , attributes]) => attributes)).toMatchObject([
        { "import.id": "imp_1", "import.result": "closed", "effect.logLevel": "INFO" }
      ])
    })
  )

  it("names a failure by the last part of its identifier, and a nameless one unknown", () => {
    expect(Span.errorType({ name: "@beep/inventory/kernel/AccessError/Forbidden" })).toBe("Forbidden")
    expect(Span.errorType({ name: "LastAdmin" })).toBe("LastAdmin")
    expect(Span.errorType("SHH-9574")).toBe("unknown")
    expect(Span.errorType({ name: "" })).toBe("unknown")
    // A name read from the prototype, where an error class keeps it.
    expect(Span.errorType(Object.create({ name: "@beep/inventory/kernel/AccessError/Forbidden" }))).toBe("Forbidden")
  })
})

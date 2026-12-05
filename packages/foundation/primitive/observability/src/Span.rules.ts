/**
 * The ways our code writes on a span: what is known before the work, what only the answer knows and how it ended
 * (each in the trailing-transform position of `Effect.fn`, keeping the effect's type), a note from inside a body,
 * what every span beneath carries, what the request's own span carries, and the one log line an outcome is said in.
 * The one thing a reader must not break: `outcome` goes after `Effect.orDie` in a pipe, so it says what the caller gets.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual, identity } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as HttpMethod from "effect/http/HttpMethod"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { LogAttributes, SpanAttributes, SpanValue } from "./Keys.vocab.ts"
import { LogKey, Outcome, SpanKind } from "./Keys.vocab.ts"
import { $I } from "./internal/identity.ts"

/**
 * The HTTP method as telemetry records it. Extension methods share the label `OTHER`.
 *
 * @category converting
 */
export const httpMethod = (method: unknown): HttpMethod.HttpMethod | "OTHER" =>
  HttpMethod.isHttpMethod(method) ? method : "OTHER"

/**
 * Writes `attributes` on the current span before `self` runs, so they are there however it ends. The record is
 * built when the function is called: cheap for a count over a plan, not free inside a loop over rows.
 *
 * **Example** (An import's id and row count)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Tracer from "effect/Tracer"
 * import * as Span from "@beep/observability/Span"
 *
 * const recorded: Array<Tracer.NativeSpan> = []
 * const tracer = Tracer.make({
 *   span: (options) => {
 *     const span = new Tracer.NativeSpan(options)
 *     recorded.push(span)
 *     return span
 *   }
 * })
 * Effect.runSync(Effect.succeed(3).pipe(Span.before({ "import.rows": 3 }), Effect.withSpan("work"), Effect.withTracer(tracer)))
 * recorded[0]?.attributes.get("import.rows") // => 3
 * ```
 *
 * @category combinators
 */
export const before =
  (attributes: SpanAttributes) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.andThen(Effect.annotateCurrentSpan(attributes), self)

/**
 * Writes `attributes` on the current span from inside a function's body, for what is only known part-way (the
 * size of a piece once it is encoded).
 *
 * **Example** (A piece's size)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Tracer from "effect/Tracer"
 * import * as Span from "@beep/observability/Span"
 *
 * const recorded: Array<Tracer.NativeSpan> = []
 * const tracer = Tracer.make({
 *   span: (options) => {
 *     const span = new Tracer.NativeSpan(options)
 *     recorded.push(span)
 *     return span
 *   }
 * })
 * Effect.runSync(Span.note({ "upload.chars": 12 }).pipe(Effect.withSpan("work"), Effect.withTracer(tracer)))
 * recorded[0]?.attributes.get("upload.chars") // => 12
 * ```
 *
 * @category programs
 */
export const note = (attributes: SpanAttributes): Effect.Effect<void> => Effect.annotateCurrentSpan(attributes)

/**
 * Writes `attributes` on every span opened while `self` runs: who acts, on each span of a request.
 *
 * **Example** (The member a request runs as)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Tracer from "effect/Tracer"
 * import * as Span from "@beep/observability/Span"
 *
 * const recorded: Array<Tracer.NativeSpan> = []
 * const tracer = Tracer.make({
 *   span: (options) => {
 *     const span = new Tracer.NativeSpan(options)
 *     recorded.push(span)
 *     return span
 *   }
 * })
 * Effect.runSync(Effect.void.pipe(Effect.withSpan("work"), Span.under({ "actor.id": "member-1" }), Effect.withTracer(tracer)))
 * recorded[0]?.attributes.get("actor.id") // => "member-1"
 * ```
 *
 * @category combinators
 */
export const under =
  (attributes: SpanAttributes) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.annotateSpans(self, attributes)

/** The span that serves the request `span` belongs to: itself or the nearest above it of kind `server`, if any. */
const servingOf = (span: Tracer.AnySpan): O.Option<Tracer.Span> =>
  Match.valueTags(span, {
    Span: (one) => (SpanKind.is.server(one.kind) ? O.some(one) : O.flatMap(one.parent, servingOf)),
    ExternalSpan: () => O.none()
  })

/**
 * Writes `attributes` on the current span and on the span of the request it serves: the nearest span of kind
 * `server` above it, which the HTTP router opens for each request. For what a search must find from the request
 * itself (the flow a command it sent started). Where no request is served (a test calling a service, a job), the
 * current span alone carries them.
 *
 * **Example** (The flow a Confirm starts)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Tracer from "effect/Tracer"
 * import * as Span from "@beep/observability/Span"
 *
 * const recorded: Array<Tracer.NativeSpan> = []
 * const tracer = Tracer.make({
 *   span: (options) => {
 *     const span = new Tracer.NativeSpan(options)
 *     recorded.push(span)
 *     return span
 *   }
 * })
 * Effect.runSync(Span.onRequest({ "domain.correlation_id": "c-1" }).pipe(Effect.withSpan("work"), Effect.withTracer(tracer)))
 * recorded[0]?.attributes.get("domain.correlation_id") // => "c-1"
 * ```
 *
 * @category programs
 */
export const onRequest = (attributes: SpanAttributes): Effect.Effect<void> =>
  Effect.andThen(
    Effect.annotateCurrentSpan(attributes),
    Effect.currentParentSpan.pipe(
      Effect.option,
      Effect.flatMap((current) =>
        current.pipe(
          O.flatMap(servingOf),
          O.match({
            onNone: () => Effect.void,
            onSome: (request) =>
              Effect.sync(() =>
                A.forEach(R.toEntries<string, SpanValue | undefined>(attributes), ([key, value]) =>
                  request.attribute(key, value)
                )
              )
          })
        )
      )
    )
  )

/**
 * Adds registered attributes to every log line from an effect.
 *
 * @category combinators
 */
export const logAnnotations = <Attributes extends LogAttributes>(
  attributes: Attributes & Readonly<Record<Exclude<keyof Attributes, LogKey>, never>>
) => Effect.annotateLogs(R.filter(attributes, (_value, key) => LogKey.is(key)))

/**
 * One Info line for an outcome a person could ask about (a Confirm, a take-back, a sign-in, a model's answer): the
 * words say what happened, and `attributes` say which and how many, by the registry's keys alone, so a name, an
 * email or a value of the file cannot be on it. Written once, where the outcome is known; the line is an event on the
 * current span too.
 *
 * @category programs
 */
export const line: {
  /**
   * Data-last. Bind the attributes before writing the message.
   *
   * **Example** (Reuse a result label when writing an event)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Tracer from "effect/Tracer"
   *
   * import * as Span from "@beep/observability/Span"
   *
   * const recorded: Array<Tracer.NativeSpan> = []
   * const tracer = Tracer.make({
   *   span: (options) => {
   *     const span = new Tracer.NativeSpan(options)
   *     recorded.push(span)
   *     return span
   *   }
   * })
   *
   *
   * const logClosed = Span.line({ "import.result": "closed" })
   * const log = logClosed("Confirm was already closed")
   * Effect.runSync(log.pipe(Effect.withSpan("work"), Effect.withTracer(tracer)))
   *
   * recorded[0]?.events[0]?.[0]
   * // => "Confirm was already closed"
   * ```
   */
  (attributes: SpanAttributes): (message: string) => Effect.Effect<void>
  /**
   * Data-first. Supply the outcome's message and attributes together.
   *
   * **Example** (Record that a Confirm wrote nothing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Tracer from "effect/Tracer"
   *
   * import * as Span from "@beep/observability/Span"
   *
   * const recorded: Array<Tracer.NativeSpan> = []
   * const tracer = Tracer.make({
   *   span: (options) => {
   *     const span = new Tracer.NativeSpan(options)
   *     recorded.push(span)
   *     return span
   *   }
   * })
   *
   *
   * const log = Span.line("Confirm wrote nothing", { "import.result": "closed" })
   * Effect.runSync(log.pipe(Effect.withSpan("work"), Effect.withTracer(tracer)))
   *
   * recorded[0]?.events[0]?.[0]
   * // => "Confirm wrote nothing"
   * ```
   */
  (message: string, attributes: SpanAttributes): Effect.Effect<void>
} = dual(2, (message: string, attributes: SpanAttributes): Effect.Effect<void> =>
  Effect.logInfo(message).pipe(logAnnotations(attributes))
)

/**
 * Writes what only the answer knows (counts, a result's kind) after `self` succeeds. A failure writes nothing.
 *
 * **Example** (How a Confirm ended)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Tracer from "effect/Tracer"
 * import * as Span from "@beep/observability/Span"
 *
 * const recorded: Array<Tracer.NativeSpan> = []
 * const tracer = Tracer.make({
 *   span: (options) => {
 *     const span = new Tracer.NativeSpan(options)
 *     recorded.push(span)
 *     return span
 *   }
 * })
 * Effect.runSync(Effect.succeed("confirmed").pipe(Span.after((kind: string) => ({ "import.result": kind })), Effect.withSpan("work"), Effect.withTracer(tracer)))
 * recorded[0]?.attributes.get("import.result") // => "confirmed"
 * ```
 *
 * @category combinators
 */
export const after =
  <A>(attributes: (a: A) => SpanAttributes) =>
  <E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.tap(self, (a) => Effect.annotateCurrentSpan(attributes(a)))

/** A failure with a name: what `error.type` is read from. */
class NamedFailure extends S.Opaque<NamedFailure, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.NonEmptyString }).pipe(
    $I.annotate("NamedFailure", { description: "A failure whose name supplies the span error type" })
  )
) {}

/** A named failure read as the last part of its name: the class identifier's own word. */
const ErrorName = NamedFailure.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((failure: NamedFailure) => A.lastNonEmpty(Str.split(failure.name, "/"))),
    encode: SchemaGetter.forbidden(() => "a short name cannot be written back as a failure")
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * A typed failure's name as `error.type` says it: the last part of a class identifier
 * ("@inventory/kernel/Forbidden" reads "Forbidden"), and "unknown" for a failure with no name.
 * Never its message, which can hold what a person typed.
 *
 * @category formatting
 */
export const errorType = (error: unknown): string =>
  O.match(ErrorName.decodeUnknownOption(error), { onNone: () => "unknown", onSome: identity })

/**
 * Keeps the trace identity, status and error type at an export boundary. The exporter receives a fresh cause
 * carrying the name alone. Effect's OTLP tracer uses that name for the exception type and renders an empty
 * message and a type-only stack header. Log events keep their names and annotations with the rendered cause removed.
 *
 * @category combinators
 */
export const withoutExceptionDetails = (tracer: Tracer.Tracer): Tracer.Tracer =>
  Tracer.make({
    span(options) {
      const span = tracer.span(options)
      const event = span.event
      span.event = function (name, time, attributes) {
        event.call(
          this,
          name,
          time,
          P.isUndefined(attributes) ? attributes : R.filter(attributes, (_value, key) => key !== "effect.cause")
        )
      }
      const end = span.end
      span.end = function (endTime, exit) {
        if (Exit.isSuccess(exit) || Cause.hasInterruptsOnly(exit.cause)) return end.call(this, endTime, exit)
        const defect = exit.cause.pipe(Cause.findDefect, Result.getSuccess)
        const type = O.orElse(defect, () => Cause.findErrorOption(exit.cause)).pipe(
          O.match({ onNone: () => "unknown", onSome: errorType })
        )
        this.attribute("error.type", type)
        // Effect renders its own stack header from these fields. There are no frames, annotations or nested causes.
        const exception = { name: type, message: "" }
        end.call(this, endTime, O.isSome(defect) ? Exit.die(exception) : Exit.fail(exception))
      }
      return span
    },
    context: tracer.context
  })

/**
 * What a cause says on a span: `Interrupted` when nothing but an interrupt ended the work, `Defect` when anything
 * died, and otherwise `Refused` with the first typed failure's name.
 *
 * @category converting
 */
export const outcomeOf = <E>(cause: Cause.Cause<E>): SpanAttributes =>
  Cause.hasInterruptsOnly(cause)
    ? { "app.outcome": Outcome.Enum.Interrupted }
    : Cause.hasDies(cause)
      ? { "app.outcome": Outcome.Enum.Defect, "error.type": "defect" }
      : {
          "app.outcome": Outcome.Enum.Refused,
          "error.type": cause.pipe(Cause.findErrorOption, O.match({ onNone: () => "unknown", onSome: errorType }))
        }

/**
 * Writes `app.outcome` on the current span however `self` ends, and `error.type` when it fails: a typed failure's
 * name, or "defect". With `refusal`, an answer it holds for is `Refused` too (a Confirm that answers "closed"). The
 * span's status stays as Effect sets it.
 *
 * **Gotchas**
 *
 * Placement matters: before `Effect.orDie`, a typed failure reads `Refused`. After conversion to a defect, it
 * reads `Defect`.
 *
 * **Example** (A Confirm that can answer "closed")
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Tracer from "effect/Tracer"
 * import * as Span from "@beep/observability/Span"
 *
 * const recorded: Array<Tracer.NativeSpan> = []
 * const tracer = Tracer.make({
 *   span: (options) => {
 *     const span = new Tracer.NativeSpan(options)
 *     recorded.push(span)
 *     return span
 *   }
 * })
 * Effect.runSync(Effect.succeed("closed").pipe(Span.outcome((kind: string) => kind !== "confirmed"), Effect.withSpan("work"), Effect.withTracer(tracer)))
 * recorded[0]?.attributes.get("app.outcome") // => "Refused"
 * ```
 *
 * @category combinators
 */
export const outcome: {
  (): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  <A>(refusal: (a: A) => boolean): <E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
} =
  <A>(refusal?: (a: A) => boolean) =>
  <E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.onExit(self, (exit) =>
      Effect.annotateCurrentSpan(
        Exit.match(exit, {
          onSuccess: (a): SpanAttributes => ({
            "app.outcome": P.isNotUndefined(refusal) && refusal(a) ? Outcome.Enum.Refused : Outcome.Enum.Ok
          }),
          onFailure: outcomeOf
        })
      )
    )

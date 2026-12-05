/**
 * WHAT THE BROWSER WRITES FOR A FAILURE. The one thing a reader must not break: a deployed stage's console and the
 * collector never get the failure object, which carries request URLs with import ids; they get words, the error's tag
 * and the trace id.
 *
 * **Details**
 *
 * Two parts of the browser's one runtime (`appRuntime`):
 *
 * - `browserReporter` reports defects only, never a typed refusal and never an interrupt (decision "the browser
 *   reports defects only"): one Error line through the runtime's loggers, so it reaches the collector through
 *   `/api/otlp` when telemetry is on, and only the console when it is off.
 * - `quietConsole` prints Warn, Error and Fatal lines to the console in every stage (decision "a deployed browser
 *   console shows the app's warnings and errors, never the failure object"). In development Effect's own console
 *   logger stays in its place, with everything it prints.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as Fiber from "effect/Fiber"
import * as LogLevel from "effect/LogLevel"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as References from "effect/References"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"

import * as Span from "@beep/observability/Span"

import { TraceId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * The annotation a line names its failure's kind under, by tag: all a deployed console says of the failure.
 *
 * @category constants
 */
export const errorType = "error.type"

/** What names a failure: its `name`, its own or its class's (an `Error`'s is on its prototype, and read there). */
class Named extends S.Opaque<Named, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The failure's name: a tagged error's identifier, or a class's" }))
  }).pipe($I.annotate("Named", { description: "A failure's name" }))
) {}

/**
 * A failure's kind, and nothing else of it: the last part of its `name`, as the server's lines say it. A schema's
 * tagged error is named by its identifier, whose last part is its tag; a platform's error by its class.
 *
 * **Example** (Reading the final segment of an error name)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { tagOf } from "./Failures.layer.ts"
 *
 * O.getOrNull(tagOf({ name: "Access/Forbidden" }))
 * // => "Forbidden"
 * ```
 *
 * @category getters
 */
export const tagOf = (error: unknown): O.Option<string> =>
  O.flatMap(S.decodeUnknownOption(Named)(error), ({ name }) => A.last(Str.split(name, "/")))

/** The tag of what a cause holds: its typed failure's, else its first defect's. */
const tagOfCause = (cause: Cause.Cause<unknown>): O.Option<string> =>
  O.orElse(O.flatMap(Cause.findErrorOption(cause), tagOf), () =>
    cause.pipe(Cause.findDefect, Result.getSuccess, O.flatMap(tagOf))
  )

/** The trace id of the span a fiber runs in, and none where it runs in no span: never a made-up id. */
const referenceOf = (fiber: Fiber.Fiber<unknown, unknown>): O.Option<TraceId> =>
  O.flatMap(Context.getOption(fiber.context, Tracer.ParentSpan), (span) => S.decodeOption(TraceId)(span.traceId))

/**
 * One console line for a Warn, Error or Fatal log, and nothing for a lower level: the message's own words (a part
 * that is not text is left out, so no failure object is printed), the error's tag (the line's `error.type`
 * annotation, else the tag of what its cause holds) and the trace id when the fiber runs in a span.
 *
 * **Details**
 *
 * A warning inside a traced import ends with `Reference` and the trace ID. An untraced warning contains the message alone when the log has no failure.
 *
 * @category constants
 */
export const quietConsole = Logger.make<unknown, void>((options) => {
  if (LogLevel.isLessThan(options.logLevel, "Warn")) return
  const words = A.filter(A.ensure(options.message), P.isString)
  const annotated = O.filter(R.get(options.fiber.getRef(References.CurrentLogAnnotations), errorType), P.isString)
  const tag = O.orElse(annotated, () => tagOfCause(options.cause))
  const line = A.join(
    A.getSomes([
      O.some(A.join(words, " ")),
      O.map(tag, (tag) => `(${tag})`),
      O.map(referenceOf(options.fiber), (reference) => `Reference ${reference}`)
    ]),
    " "
  )
  const console = options.fiber.getRef(Console.Console)
  if (options.logLevel === "Warn") console.warn(line)
  else console.error(line)
})

/**
 * Reports a defect, and nothing else: one Error line with the whole cause, on the reporting fiber's own services, so
 * it carries that fiber's trace id (as `reference`, the server's name for it) and goes to whatever the runtime logs to. A typed failure is a refusal the person
 * reads, and an interrupt is not a failure: neither is reported.
 *
 * @category constants
 */
export const browserReporter: ErrorReporter.ErrorReporter = (() => {
  // One line per cause: Effect reports a cause once per reason. Weak, so a cause already written is let go with it;
  // Effect has no weak collection to use instead.
  const written = new WeakSet<Cause.Cause<unknown>>()
  return ErrorReporter.make(({ cause, fiber }) => {
    if (!Cause.hasDies(cause) || written.has(cause)) return
    written.add(cause)
    Effect.runSyncExitWith(fiber.context)(
      Effect.logError("A defect in the browser", cause).pipe(
        Span.logAnnotations({
          "error.kind": "defect",
          ...R.getSomes({ [errorType]: tagOfCause(cause), reference: referenceOf(fiber) })
        })
      )
    )
  })
})()

/**
 * Runs an effect under a tracer that keeps every span it opens, so a test reads the attributes a run left.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import * as R from "effect/Record"
import * as Tracer from "effect/Tracer"

/**
 * How a recorded run ended, and the spans it opened in the order they opened.
 *
 * @category models
 */
export interface Recorded<A, E> {
  readonly exit: Exit.Exit<A, E>
  readonly spans: ReadonlyArray<Tracer.NativeSpan>
}

/**
 * Runs the effect under a recording tracer and returns how it ended with every span it opened.
 *
 * @category programs
 */
export const recordSpans = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.fn.Return<Recorded<A, E>, never, R> {
  const spans: Array<Tracer.NativeSpan> = []
  const recording = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })
  const exit = yield* effect.pipe(Effect.exit, Effect.withTracer(recording))
  return { exit, spans }
})

/**
 * The attributes of every recorded span with the name, in the order the spans opened.
 *
 * @category getters
 */
export const attributesNamed = (named: {
  readonly spans: ReadonlyArray<Tracer.NativeSpan>
  readonly name: string
}): ReadonlyArray<Record<string, unknown>> =>
  A.map(
    A.filter(named.spans, (span) => span.name === named.name),
    (span) => R.fromEntries(span.attributes)
  )

/**
 * What the package writes on its spans and logs: the workflow and the step a span ran, how a workflow ended, a cache
 * lookup's result, and a backend fallback or a failure as one log line.
 *
 * **Details**
 *
 * The helpers open no span of their own, so every span keeps the name of the `Effect.fn` or `Effect.withSpan` that
 * opened it. Every key is the registry's (`SpanKey` of `@beep/observability/Keys`), written through
 * `@beep/observability/Span`; a key holds a word from a fixed set or a tool's name, never the text a run reads.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual, flow } from "effect/Function"

import type { SpanAttributes } from "@beep/observability/Keys"
import * as Span from "@beep/observability/Span"

import { NlpCacheResult } from "../NlpProcessingInstruments.schema.ts"

/**
 * Marks the current span as one run of the named workflow, and writes how it ended (`app.outcome`, and `error.type`
 * on a failure).
 *
 * @category combinators
 */
export const observeNlpWorkflow = (
  workflow: string
): (<A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>) =>
  flow(Span.before({ "app.nlp.workflow": workflow }), Span.outcome())

/**
 * Marks the current span with the NLP step it runs, before `self` starts.
 *
 * @category combinators
 */
export const nlpStep = (operation: string): (<A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>) =>
  Span.before({ "app.nlp.operation": operation })

/**
 * Writes the NLP step on the current span from inside a body.
 *
 * @category programs
 */
export const noteNlpStep = (operation: string): Effect.Effect<void> => Span.note({ "app.nlp.operation": operation })

/**
 * Writes on the current span whether a cache lookup found its entry.
 *
 * @category programs
 */
export const recordNlpCacheLookup = (hit: boolean): Effect.Effect<void> =>
  Span.note({ "app.nlp.cache": hit ? NlpCacheResult.Enum.Hit : NlpCacheResult.Enum.Miss })

/**
 * Says that a primary backend failed and the secondary is asked: a Warn line naming the failure, and the fallback on
 * the current span.
 *
 * @category programs
 */
export const recordNlpBackendFallback: {
  /**
   * Data-last: the step's attributes first, for a `catchCause` handler.
   */
  (attributes: SpanAttributes): <E>(cause: Cause.Cause<E>) => Effect.Effect<void>
  /**
   * Data-first: the cause and the step's attributes.
   */
  <E>(cause: Cause.Cause<E>, attributes: SpanAttributes): Effect.Effect<void>
} = dual(2, <E>(cause: Cause.Cause<E>, attributes: SpanAttributes): Effect.Effect<void> =>
  Span.note({ ...attributes, "app.nlp.fallback": true }).pipe(
    Effect.andThen(
      Effect.logWarning("nlp backend fallback").pipe(
        Span.logAnnotations({ ...attributes, ...Span.outcomeOf(cause), "app.nlp.fallback": true })
      )
    )
  )
)

/**
 * Says that an NLP step failed: how it ended on the current span, and an Error line naming the failure.
 *
 * @category programs
 */
export const recordNlpFailure: {
  /**
   * Data-last: the step's attributes first, for a `catchCause` handler.
   */
  (attributes: SpanAttributes): <E>(cause: Cause.Cause<E>) => Effect.Effect<void>
  /**
   * Data-first: the cause and the step's attributes.
   */
  <E>(cause: Cause.Cause<E>, attributes: SpanAttributes): Effect.Effect<void>
} = dual(2, <E>(cause: Cause.Cause<E>, attributes: SpanAttributes): Effect.Effect<void> =>
  Span.note({ ...attributes, ...Span.outcomeOf(cause) }).pipe(
    Effect.andThen(
      Effect.logError("nlp operation failed").pipe(Span.logAnnotations({ ...attributes, ...Span.outcomeOf(cause) }))
    )
  )
)

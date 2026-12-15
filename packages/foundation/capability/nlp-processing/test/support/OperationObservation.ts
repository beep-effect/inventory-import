/**
 * The observation the operation laws compare: how a run ended, as data, and the events it appended to its trace.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import type { Operation } from "@beep/nlp-processing/Operation"

import { $T } from "./identity.ts"

/**
 * What the trace service holds: the events a law operation appended, in order.
 *
 * @category services
 */
export interface TraceShape {
  readonly events: Ref.Ref<ReadonlyArray<number>>
}

/**
 * The trace a law operation appends its events to.
 *
 * @category services
 */
export class Trace extends Context.Service<Trace, TraceShape>()($T.id("Trace")) {}

/**
 * Appends one event to the current trace.
 *
 * @category programs
 */
export const appendEvent = Effect.fnUntraced(function* (event: number): Effect.fn.Return<void, never, Trace> {
  const trace = yield* Trace
  yield* Ref.update(trace.events, A.append(event))
})

/**
 * How a run ended, as comparable data: its value, a defect, or its typed failure.
 *
 * @category models
 */
export type ExitShape = Data.TaggedEnum<{
  readonly Succeeded: { readonly value: unknown }
  readonly Died: Record<never, never>
  readonly Failed: { readonly error: O.Option<unknown> }
}>

/**
 * The constructors of {@link ExitShape}.
 *
 * @category constructors
 */
export const ExitShape = Data.taggedEnum<ExitShape>()

/**
 * What one run is observed as: how it ended and the events it traced.
 *
 * @category models
 */
export interface Observation {
  readonly exit: ExitShape
  readonly trace: ReadonlyArray<number>
}

const toExitShape = <B, E>(exit: Exit.Exit<B, E>): ExitShape =>
  Exit.match(exit, {
    onSuccess: (value): ExitShape => ExitShape.Succeeded({ value }),
    onFailure: (cause): ExitShape =>
      Cause.hasDies(cause) ? ExitShape.Died() : ExitShape.Failed({ error: Cause.findErrorOption(cause) })
  })

/**
 * Runs an operation on an input against a fresh trace, and returns how it ended with the events it traced.
 *
 * @category programs
 */
export const observe = Effect.fnUntraced(function* <A, B, E>(params: {
  readonly operation: Operation<A, B, E, Trace>
  readonly input: A
}): Effect.fn.Return<Observation> {
  const trace = yield* Ref.make<ReadonlyArray<number>>([])
  const exit = yield* Effect.exit(Effect.suspend(() => params.operation.run(params.input))).pipe(
    Effect.provideService(Trace, Trace.of({ events: trace }))
  )
  const events = yield* Ref.get(trace)
  return { exit: toExitShape(exit), trace: events }
})

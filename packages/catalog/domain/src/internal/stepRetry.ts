/**
 * The retry of a saga's step that found the platform not ready: the store not reached (`StorageUnavailable`)
 * or `ItemRows` not caught up within a piece's patience (`ConsistencyTimeout`). Each try is its own journaled attempt
 * (`Activity.retry` keys an attempt by the step's name and number), so a replay does not run a finished try again and a
 * run that stops between tries goes on from the try it reached. A refusal is never retried: it stays the step's defect.
 *
 * **Gotchas**
 *
 * The steps that finish a press the app accepted must never give up. The engine keeps the result
 * of a run that died and starts it for nothing again, so an import would read "being written" for ever.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "./identity.ts"
import { stepDefect } from "./stepDefect.ts"

/**
 * The store was not reached, or a view had not caught up in time: the step is tried again
 *
 * **Details**
 *
 * What a saga's step may fail with and be tried again for.
 *
 * @see {@link NotReady.Encoded} for the storage failure and consistency timeout alternatives
 * @category models
 */
export const NotReady = S.Union([StorageUnavailable, Domain.ConsistencyTimeout]).pipe(
  $I.annotate("NotReady", {
    description: "The store was not reached, or a view had not caught up in time: the step is tried again"
  })
)

export type NotReady = typeof NotReady.Type

export declare namespace NotReady {
  /**
   * A failure a saga's step is tried again for, as it is encoded.
   *
   * @see {@link NotReady} for the schema that distinguishes storage failures from consistency timeouts
   * @category models
   */
  export type Encoded =
    | StorageUnavailable.Encoded
    | {
        readonly _tag: "ConsistencyTimeout"
        readonly view: string
        readonly key: string
        readonly stream: string
        readonly version: number
      }
}

/**
 * Try again after 10 s, 30 s, 90 s, 270 s and so on, at most an hour apart, until the step goes through.
 *
 * **Details**
 *
 * Each wait is a `DurableClock.sleep`. Below Effect's in-memory threshold (60 s, which the vendored engine does not
 * change) a wait is an in-memory sleep inside an activity: an isolate that stops during it waits again in full when
 * the run is replayed. Above it, the wait is the engine's clock (an alarm on the Durable Object engine), kept across a
 * stop. So the first two waits are in memory and the later ones are durable.
 *
 * Only an attempt holds an organization's writer ticket. The wait holds none.
 *
 * @category constants
 */
export const stepSchedule: Schedule.Schedule<unknown, NotReady> = Schedule.min([
  Schedule.exponential("10 seconds", 3),
  Schedule.spaced("1 hour")
])

/** The try `stepSchedule` makes 400 s after the first: a platform still away then is an error to look at. */
const lateTry = 5

/** One error in the log for a step's late try, as an activity of its own, so a replay does not say it again. */
const sayLate = Effect.fnUntraced(function* (step: {
  readonly name: string
  readonly failed: NotReady
}): Effect.fn.Return<void, never, WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> {
  const attempt = yield* Activity.CurrentAttempt
  if (attempt !== lateTry) return
  const { executionId, workflow } = yield* WorkflowEngine.WorkflowInstance
  yield* Activity.make({
    name: `${step.name}.late`,
    execute: Effect.logError("A saga's step has waited minutes for the platform and is still tried again").pipe(
      Effect.annotateLogs({
        "app.saga": workflow._tag,
        "app.saga.run": executionId,
        "app.step": step.name,
        "error.type": step.failed._tag
      })
    )
  })
})

/**
 * Try an effect again on `schedule` while it fails `NotReady`, with one error in the log once it has taken minutes.
 *
 * **When to use**
 *
 * For a read whose value must stay out of the run's journal: a replay runs it again. Every other step is a
 * `retriedStep`.
 *
 * **Details**
 *
 * `name` names the retry, so it must be unique in the saga's run. On `stepSchedule` it never gives up. On a schedule
 * that ends, an effect whose tries are spent dies with `Invariant`, as `stepDefect` says it, and the engine keeps that
 * result: nothing starts the run again.
 *
 * @category combinators
 */
export const untilReady =
  (options: { readonly name: string; readonly why: string; readonly schedule: Schedule.Schedule<unknown, NotReady> }) =>
  <A, R>(
    effect: Effect.Effect<A, NotReady, R>
  ): Effect.Effect<A, never, R | WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> =>
    effect.pipe(
      Effect.tapError((failed) => sayLate({ name: options.name, failed })),
      Activity.retry({ name: options.name, schedule: options.schedule }),
      stepDefect({ step: options.name, why: options.why })
    )

/**
 * A saga's step as an activity tried again on `schedule` while it fails `NotReady`,
 * then the step's defect.
 *
 * **Details**
 *
 * `name` names the activity and its retry, so it must be unique in the saga's run (a piece's index in it, for
 * example). The tries, the log and the end of a schedule are those of `untilReady`.
 *
 * @category combinators
 */
export const retriedStep = <Success extends S.Constraint, R>(options: {
  readonly name: string
  readonly success: Success
  readonly execute: Effect.Effect<Success["Type"], NotReady, R>
  readonly why: string
  readonly schedule: Schedule.Schedule<unknown, NotReady>
}): Effect.Effect<
  Success["Type"],
  never,
  | Exclude<R, WorkflowEngine.WorkflowInstance | WorkflowEngine.WorkflowEngine>
  | Success["DecodingServices"]
  | WorkflowEngine.WorkflowEngine
  | WorkflowEngine.WorkflowInstance
> =>
  Activity.make({
    name: options.name,
    success: options.success,
    error: NotReady,
    // Alchemy's aggregate client has no storage error channel. Recover just the gate's
    // storage refusal, preserving interrupts, unrelated defects and combined causes.
    execute: options.execute.pipe(
      Effect.catchCause((cause) => {
        const [reason] = cause.reasons
        return cause.reasons.length === 1 &&
          P.isNotUndefined(reason) &&
          Cause.isDieReason(reason) &&
          StorageUnavailable.is(reason.defect)
          ? Effect.fail(reason.defect)
          : Effect.failCause(cause)
      })
    )
  }).pipe(untilReady(options))

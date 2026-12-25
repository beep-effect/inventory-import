/**
 * The retry schedule of a saga's step that found the platform not ready: the store not reached (`StorageUnavailable`)
 * or `ItemRows` not caught up within a piece's patience (`ConsistencyTimeout`). Each try is its own journaled attempt
 * (`Activity.retry` keys an attempt by the step's name and number), so a replay does not run a finished try again and a
 * run that stops between tries goes on from the try it reached. A refusal is never retried: it stays the step's defect.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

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
 * Four more tries, 10 s, 30 s, 90 s and 270 s after the one before.
 *
 * **Details**
 *
 * Each wait is a `DurableClock.sleep`. Below Effect's in-memory threshold (60 s, which the vendored engine does not
 * change) a wait is an in-memory sleep inside an activity: an isolate that stops during it waits again in full when
 * the run is replayed. Above it, the wait is the engine's clock (an alarm on the Durable Object engine), kept across a
 * stop. So the first two waits are in memory and the last two are durable.
 *
 * @category constants
 */
export const stepSchedule: Schedule.Schedule<unknown, NotReady> = Schedule.max([
  Schedule.exponential("10 seconds", 3),
  Schedule.recurs(4)
])

/**
 * Retry a completed operation's file until Git acknowledges it or departure ends delivery.
 * Only an attempt holds a writer ticket. The durable wait holds none.
 *
 * @category constants
 */
export const historySchedule: Schedule.Schedule<unknown, NotReady> = Schedule.min([
  Schedule.exponential("10 seconds", 3),
  Schedule.spaced("1 hour")
])

/**
 * A saga's step as an activity tried again on `schedule` while it fails `NotReady`,
 * then the step's defect.
 *
 * **Details**
 *
 * `name` names the activity and its retry, so it must be unique in the saga's run (a piece's index in it, for
 * example). A step whose tries are spent dies with `Invariant`, as `stepDefect` says it: the run fails where the step
 * failed and the platform's redelivery is what is left.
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
  }).pipe(
    Activity.retry({ name: options.name, schedule: options.schedule }),
    stepDefect({ step: options.name, why: options.why })
  )

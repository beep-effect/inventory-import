/**
 * The retry of a saga's step that did not go through: the store not reached (`StorageUnavailable`), `ItemRows` not
 * caught up within a piece's patience (`ConsistencyTimeout`), or a defect nobody meant (`UnexpectedDefect`). Each try is
 * its own journaled attempt (`Activity.retry` keys an attempt by the step's name and number), so a replay does not run
 * a finished try again and a run that stops between tries goes on from the try it reached. Our own `Invariant` raised in
 * the run itself, a refusal among them, is never retried: it ends the run at once.
 *
 * **Gotchas**
 *
 * An `Invariant` raised inside an object the step calls, an item or an import, reaches the run as an ordinary error,
 * because the call between them keeps no class. It is waited out like any other defect, on `stepSchedule` every hour in
 * the end.
 *
 * The steps that finish a press the app accepted must never give up. The engine keeps the result
 * of a run that died and starts it for nothing again, so an import would read "being written" for ever. An object that
 * cannot be reached and a mistake in our own code arrive as the same bare error, so both are waited out: a run still
 * trying is healed by the deploy that repairs the mistake, a dead one never is.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"

import * as Span from "@beep/observability/Span"

import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "./identity.ts"
import { stepDefect } from "./stepDefect.ts"

/**
 * A step died of something other than our own `Invariant`: it is tried again
 *
 * **Details**
 *
 * An object that could not be reached, or that reported a defect of its own. Only the defect's type is kept, because
 * this failure enters the run's journal and a defect's text can hold an item's values.
 *
 * @see {@link UnexpectedDefect.Encoded} for the `_tag` and `type` fields
 * @category errors
 */
export class UnexpectedDefect extends S.TaggedError<UnexpectedDefect, { readonly brand: unique symbol }>(
  $I.id("UnexpectedDefect")
)(
  "UnexpectedDefect",
  { type: S.String.annotateKey({ description: "The defect's type, never its text" }) },
  { description: "A step died of something other than our own `Invariant`: it is tried again" }
) {}

export declare namespace UnexpectedDefect {
  /**
   * The type of the defect a step died of, as it is encoded.
   *
   * @see {@link UnexpectedDefect} for the schema that checks the `_tag` and `type` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnexpectedDefect"
    readonly type: string
  }
}

/**
 * The import a run works for is gone, with its organization: the run has nothing left to finish
 *
 * @see {@link ImportGone.Encoded} for the `_tag` field
 * @category errors
 */
export class ImportGone extends S.TaggedError<ImportGone, { readonly brand: unique symbol }>($I.id("ImportGone"))(
  "ImportGone",
  {},
  { description: "The import a run works for is gone, with its organization: the run has nothing left to finish" }
) {}

export declare namespace ImportGone {
  /**
   * The end of a run whose import is gone, as it is encoded.
   *
   * @see {@link ImportGone} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ImportGone"
  }
}

/**
 * The store was not reached, a view had not caught up in time, or the step died unexpectedly: it is tried again
 *
 * **Details**
 *
 * What a saga's step may fail with and be tried again for.
 *
 * @see {@link NotReady.Encoded} for the storage failure, consistency timeout and unexpected defect alternatives
 * @category models
 */
export const NotReady = S.Union([StorageUnavailable, Domain.ConsistencyTimeout, UnexpectedDefect]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("NotReady", {
    description:
      "The store was not reached, a view had not caught up in time, or the step died unexpectedly: it is tried again"
  })
)

export type NotReady = typeof NotReady.Type

export declare namespace NotReady {
  /**
   * A failure a saga's step is tried again for, as it is encoded.
   *
   * @see {@link NotReady} for the schema that distinguishes the three failures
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
    | UnexpectedDefect.Encoded
}

// What one try of a step can end with, besides its value: another try, or the run's quiet end.
const TryFailure = S.Union([NotReady, ImportGone]).pipe(S.toTaggedUnion("_tag"))

type TryFailure = typeof TryFailure.Type

/**
 * Try again after 10 s, 30 s, 90 s and 270 s, then every 5 minutes for about two hours, then every hour, until the
 * step goes through.
 *
 * **Details**
 *
 * A person may be waiting for the first two hours, so a platform that is back is found within 5 minutes.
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
export const stepSchedule: Schedule.Schedule<unknown> = Schedule.concat(
  Schedule.min([Schedule.exponential("10 seconds", 3), Schedule.spaced("5 minutes")]).pipe(
    Schedule.upTo({ times: 27 })
  ),
  Schedule.spaced("1 hour")
)

/** The try `stepSchedule` makes 400 s after the first: a platform still away then is an error to look at. */
const lateTry = 5

/**
 * The type of what a step waited for, as the log may say it: never its text.
 *
 * @category getters
 */
export const notReadyType = (failed: NotReady): string =>
  NotReady.guards.UnexpectedDefect(failed) ? failed.type : Span.errorType(failed)

/** One error in the log for a step's late try, as an activity of its own, so a replay does not say it again. */
const sayLate = Effect.fnUntraced(function* (step: {
  readonly name: string
  readonly failed: NotReady
}): Effect.fn.Return<void, never, WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> {
  const attempt = yield* Activity.CurrentAttempt
  if (attempt !== lateTry) return
  const { executionId } = yield* WorkflowEngine.WorkflowInstance
  yield* Activity.make({
    name: `${step.name}.late`,
    execute: Effect.logError("A saga's step has waited minutes for the platform and is still tried again").pipe(
      Effect.annotateLogs({
        "app.saga.run": executionId,
        "app.step": step.name,
        "error.type": notReadyType(step.failed)
      })
    )
  })
})

/**
 * A cause read as a step's failure: a defect that is not our own `Invariant` becomes the `NotReady` to try again for.
 *
 * **Details**
 *
 * A storage failure among the defects is kept as itself. Of any other defect only the type is kept.
 *
 * **Gotchas**
 *
 * An interrupt stays as it is, alone or with others, because the engine suspends a run by interrupting it. So a defect
 * beside an interrupt keeps its text.
 *
 * @category combinators
 */
export const waitedOut = <E>(cause: Cause.Cause<E>): Effect.Effect<never, E | NotReady> => {
  const defects = A.map(A.filter(cause.reasons, Cause.isDieReason), ({ defect }) => defect)
  if (Cause.hasInterrupts(cause) || A.some(defects, Invariant.is)) return Effect.failCause(cause)
  return O.match(A.head(defects), {
    onNone: () => Effect.failCause(cause),
    onSome: (first) =>
      O.match(A.findFirst(defects, StorageUnavailable.is), {
        onNone: () => Effect.fail(UnexpectedDefect.make({ type: Span.errorType(first) })),
        onSome: (storage) => Effect.fail(storage)
      })
  })
}

/** What a run waits for when a step of it does not go through, and what ends the run instead. */
interface StepTries<R> {
  /** The step's name, unique in the saga's run. */
  readonly name: string
  /** What the spent tries mean, for whoever reads the log. */
  readonly why: string
  readonly schedule: Schedule.Schedule<unknown>
  /** Whether the import is gone: asked only after a try that did not go through. */
  readonly gone: Effect.Effect<boolean, never, R>
}

/** One try: a defect is waited out, and a try that did not go through ends in `ImportGone` once the import is gone. */
const oneTry =
  <R2>(gone: StepTries<R2>["gone"]) =>
  <A, R>(effect: Effect.Effect<A, NotReady, R>): Effect.Effect<A, TryFailure, R | R2> =>
    effect.pipe(
      Effect.catchCause(waitedOut<NotReady>),
      Effect.tapCauseIf(
        (cause) => !Cause.hasInterrupts(cause),
        () =>
          gone.pipe(
            Effect.catchCause(waitedOut<never>),
            Effect.filterOrFail(Bool.not, () => ImportGone.make({}))
          )
      )
    )

/** The tries of a step on its schedule: late ones say so, `ImportGone` ends them, and spent ones are a defect. */
const tried =
  (options: Omit<StepTries<never>, "gone">) =>
  <A, R>(
    effect: Effect.Effect<A, TryFailure, R>
  ): Effect.Effect<A, ImportGone, R | WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> =>
    effect.pipe(
      Effect.catchCause(waitedOut<TryFailure>),
      Effect.tapError((failed) =>
        TryFailure.guards.ImportGone(failed) ? Effect.void : sayLate({ name: options.name, failed })
      ),
      Activity.retry({
        name: options.name,
        schedule: options.schedule,
        while: P.not(TryFailure.guards.ImportGone)
      }),
      Effect.catchIf(S.is(NotReady), (failed) =>
        Effect.fail(failed).pipe(stepDefect({ step: options.name, why: options.why }))
      )
    )

/**
 * Try an effect again on `schedule` until it goes through, with one error in the log once it has taken minutes.
 *
 * **When to use**
 *
 * For a read whose value must stay out of the run's journal: a replay runs it again. Every other step is a
 * `retriedStep`.
 *
 * **Details**
 *
 * `name` names the retry, so it must be unique in the saga's run. An `Invariant` raised in the run itself ends it at the
 * first try. One raised inside an object the step calls arrives as an ordinary error, and is tried again. After
 * any other try that did not go through, and after an `Invariant` too, `gone` is asked: once the import is gone the
 * effect fails `ImportGone`, which the run turns into its quiet end. On `stepSchedule` it never gives up. On a schedule
 * that ends, an effect whose tries are spent dies with `Invariant`, as `stepDefect` says it, and the engine keeps that
 * result: nothing starts the run again.
 *
 * @category combinators
 */
export const untilReady =
  <R2>(options: StepTries<R2>) =>
  <A, R>(
    effect: Effect.Effect<A, NotReady, R>
  ): Effect.Effect<A, ImportGone, R | R2 | WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> =>
    effect.pipe(oneTry(options.gone), tried(options))

/**
 * A saga's step as an activity tried again on `schedule` until it goes through.
 *
 * **Details**
 *
 * `name` names the activity and its retry, so it must be unique in the saga's run (a piece's index in it, for
 * example). The tries, the log and the ends are those of `untilReady`.
 *
 * @category combinators
 */
export const retriedStep = <Success extends S.Constraint, R, R2>(
  options: StepTries<R2> & {
    readonly success: Success
    readonly execute: Effect.Effect<Success["Type"], NotReady, R>
  }
): Effect.Effect<
  Success["Type"],
  ImportGone,
  | Exclude<R | R2, WorkflowEngine.WorkflowInstance | WorkflowEngine.WorkflowEngine>
  | Success["DecodingServices"]
  | WorkflowEngine.WorkflowEngine
  | WorkflowEngine.WorkflowInstance
> =>
  Activity.make({
    name: options.name,
    success: options.success,
    error: TryFailure,
    // Inside the activity, so that the run's journal holds a waited-out defect's type and not its text. A defect that
    // stays as it is, our own `Invariant` or one beside an interrupt, can bring its text there.
    execute: options.execute.pipe(oneTry(options.gone))
  }).pipe(tried(options))

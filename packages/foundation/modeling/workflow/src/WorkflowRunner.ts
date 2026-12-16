/**
 * Runs a stored definition. Starting pins that definition into the snapshot. A later save of the same id does not
 * change a run that has already started.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as Workflow from "effect/workflow/Workflow"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import type { CatalogName } from "./CatalogName.schema.ts"
import { step } from "./Step.rules.ts"
import { StepOutcome } from "./StepOutcome.schema.ts"
import { CatalogMiss, DefinitionNotFound, EventRejected, RunNotFound } from "./Workflow.errors.ts"
import { WorkflowCatalog } from "./WorkflowCatalog.ts"
import type { WorkflowEvent } from "./WorkflowDefinition.schema.ts"
import { WorkflowDefinitions } from "./WorkflowDefinitions.ts"
import { WorkflowSnapshot } from "./WorkflowSnapshot.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One step of a customer's run, executed on the saga engine. Each catalogue action of that step is an activity.
 *
 * **When to use**
 *
 * A test polls or resumes the execution `WorkflowRunner.layerEngine` registers. A caller of the runner uses `send`.
 *
 * **Details**
 *
 * The first submission uses the run, step index and event as its key. A refusal or an invalid payload leaves the
 * step unchanged and advances the attempt for that event. A corrected submission then gets a fresh execution.
 *
 * **Gotchas**
 *
 * A failed activity is stored. Resume replays that stored exit and does not run the action again, so the run stays
 * failed.
 *
 * @category models
 */
export const CustomerRun = Workflow.make("CustomerRun", {
  payload: {
    run: S.NonEmptyString,
    event: S.NonEmptyString,
    payload: S.Unknown,
    step: S.Int,
    attempt: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Prior refusals of this event at this step" }),
      S.withConstructorDefault(Effect.succeed(0)),
      S.withDecodingDefaultTypeKey(Effect.succeed(0))
    )
  },
  success: StepOutcome,
  error: S.Union([RunNotFound, EventRejected, CatalogMiss]),
  idempotencyKey: ({ run, step, event, attempt }) =>
    attempt === 0 ? `${run}/${step}/${event}` : `retry/${attempt}/${run}/${step}/${event}`
})

const ActivityFailure = S.Union([CatalogMiss, S.String])

/** The runs a runner keeps, and the next id it will give out. */
const openRuns = (): {
  readonly runs: MutableHashMap.MutableHashMap<string, WorkflowSnapshot>
  readonly ids: MutableRef.MutableRef<number>
  readonly read: (run: string) => Effect.Effect<WorkflowSnapshot, RunNotFound>
} => {
  const runs = MutableHashMap.empty<string, WorkflowSnapshot>()
  const ids = MutableRef.make(1)
  const read = (run: string): Effect.Effect<WorkflowSnapshot, RunNotFound> =>
    Effect.fromOption(MutableHashMap.get(runs, run), () => RunNotFound.make({ run }))
  return { runs, ids, read }
}

/** Start pins the stored definition. Later saves of the same id do not move this run. */
const pin = Effect.fnUntraced(function* (options: {
  readonly runs: MutableHashMap.MutableHashMap<string, WorkflowSnapshot>
  readonly ids: MutableRef.MutableRef<number>
  readonly definitions: WorkflowDefinitions["Service"]
  readonly id: string
  readonly version: number
}): Effect.fn.Return<string, DefinitionNotFound> {
  const definition = yield* options.definitions.read(options.id, options.version)
  const snapshot = WorkflowSnapshot.make({ definition, state: definition.initial })
  const run = String(MutableRef.getAndIncrement(options.ids))
  MutableHashMap.set(options.runs, run, snapshot)
  return run
})

/** Write the snapshot a taken step produced. A refusal leaves the stored snapshot as it was. */
const remember = (options: {
  readonly runs: MutableHashMap.MutableHashMap<string, WorkflowSnapshot>
  readonly run: string
  readonly outcome: StepOutcome
}): Effect.Effect<void> =>
  StepOutcome.match(options.outcome, {
    Refused: () => Effect.void,
    Moved: (moved) => Effect.sync(() => MutableHashMap.set(options.runs, options.run, moved.snapshot)),
    Finished: (done) => Effect.sync(() => MutableHashMap.set(options.runs, options.run, done.snapshot))
  })

/**
 * Decode the event, ask the guards, and step. `runActions` does the catalogue work for a step that was taken.
 */
const offer = Effect.fnUntraced(function* <R>(options: {
  readonly catalog: WorkflowCatalog["Service"]
  readonly snapshot: WorkflowSnapshot
  readonly name: string
  readonly payload: unknown
  readonly runActions: (taken: {
    readonly actions: ReadonlyArray<CatalogName>
    readonly event: WorkflowEvent
  }) => Effect.Effect<void, CatalogMiss, R>
}): Effect.fn.Return<StepOutcome, EventRejected | CatalogMiss, R> {
  const event = yield* options.catalog.decodeEvent(options.name, options.payload)
  const matches = A.filter(
    options.snapshot.definition.transitions,
    (transition) => transition.from === options.snapshot.state && transition.event === event.name
  )
  const guards = A.match(matches, {
    onEmpty: () => [],
    onNonEmpty: (found) => (A.isReadonlyArrayNonEmpty(A.tailNonEmpty(found)) ? [] : A.headNonEmpty(found).guards)
  })
  const answers = yield* Effect.forEach(
    guards,
    (guard) => options.catalog.runGuard(guard, event).pipe(Effect.map((passed) => ({ name: guard, passed }))),
    { concurrency: 1 }
  )
  const outcome = step(options.snapshot, event, answers)
  yield* StepOutcome.match(outcome, {
    Refused: () => Effect.void,
    Moved: (moved) => options.runActions({ actions: moved.actions, event }),
    Finished: (done) => options.runActions({ actions: done.actions, event })
  })
  return outcome
})

/**
 * Each catalogue action is one activity. A defect is stored as text and then fails the step. A missing action stays a
 * `CatalogMiss`.
 */
const runActivities = (options: {
  readonly catalog: WorkflowCatalog["Service"]
  readonly event: WorkflowEvent
  readonly stepIndex: number
  readonly actions: ReadonlyArray<CatalogName>
}): Effect.Effect<void, CatalogMiss, WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance> => {
  let index = 0
  return Effect.forEach(
    options.actions,
    (action) => {
      const at = index
      index = index + 1
      return Activity.make({
        name: `${action}/${options.stepIndex}/${at}`,
        success: S.Void,
        error: ActivityFailure,
        execute: options.catalog
          .runAction(action, options.event)
          .pipe(Effect.catchDefect((defect) => Effect.fail(Cause.die(defect).pipe(Cause.pretty))))
      }).pipe(Effect.catch((failure) => (typeof failure === "string" ? Effect.die(failure) : Effect.fail(failure))))
    },
    { concurrency: 1 }
  )
}

/** The run, the event and the payload a send is given. */
interface SendRequest {
  readonly self: string
  readonly name: string
  readonly payload: unknown
}

/** One `send` for both runners. `deliver` does the step; the dual stays here. */
const sendWith = (
  deliver: (asked: SendRequest) => Effect.Effect<StepOutcome, RunNotFound | EventRejected | CatalogMiss>
): WorkflowRunnerShape["send"] =>
  dual(
    3,
    Effect.fn("WorkflowRunner.send")(function* (
      self: string,
      name: string,
      payload: unknown
    ): Effect.fn.Return<StepOutcome, RunNotFound | EventRejected | CatalogMiss> {
      return yield* deliver({ self, name, payload })
    })
  )

/**
 * What a runner can be asked.
 *
 * @category services
 */
export interface WorkflowRunnerShape {
  /** Starts a run on the stored definition and returns its id. */
  readonly start: {
    /**
     * Data-last. Capture the version, then name the definition.
     *
     * **Example** (Start version 1 through the returned function)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     *
     * import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
     * import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
     * import { WorkflowRunner, type WorkflowRunnerShape } from "@beep/workflow/WorkflowRunner"
     *
     * const definition = WorkflowDefinition.make({
     *   id: "order-approval",
     *   version: 1,
     *   states: [WorkflowState.make({ name: "Approved", ending: true })],
     *   initial: "Approved"
     * })
     * const catalogue = WorkflowCatalog.layerMemory({ guards: [], actions: [], events: [] })
     * const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))
     * const memory = WorkflowRunner.layerMemory.pipe(
     *   Layer.provide(definitions),
     *   Layer.provide(catalogue),
     *   Layer.merge(definitions)
     * )
     *
     * const run = Effect.runSync(
     *   Effect.gen(function* () {
     *     const definitions = yield* WorkflowDefinitions
     *     const runner: WorkflowRunnerShape = yield* WorkflowRunner
     *     yield* definitions.save(definition)
     *     const start = runner.start(1)
     *     return yield* start("order-approval")
     *   }).pipe(Effect.provide(memory))
     * )
     *
     * run
     * // => "1"
     * ```
     */
    (version: number): (self: string) => Effect.Effect<string, DefinitionNotFound>
    /**
     * Data-first. Name the definition and give the version together.
     *
     * **Example** (Start version 1 in one call)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     *
     * import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
     * import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
     * import { WorkflowRunner, type WorkflowRunnerShape } from "@beep/workflow/WorkflowRunner"
     *
     * const definition = WorkflowDefinition.make({
     *   id: "order-approval",
     *   version: 1,
     *   states: [WorkflowState.make({ name: "Approved", ending: true })],
     *   initial: "Approved"
     * })
     * const catalogue = WorkflowCatalog.layerMemory({ guards: [], actions: [], events: [] })
     * const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))
     * const memory = WorkflowRunner.layerMemory.pipe(
     *   Layer.provide(definitions),
     *   Layer.provide(catalogue),
     *   Layer.merge(definitions)
     * )
     *
     * const run = Effect.runSync(
     *   Effect.gen(function* () {
     *     const definitions = yield* WorkflowDefinitions
     *     const runner: WorkflowRunnerShape = yield* WorkflowRunner
     *     yield* definitions.save(definition)
     *     return yield* runner.start("order-approval", 1)
     *   }).pipe(Effect.provide(memory))
     * )
     *
     * run
     * // => "1"
     * ```
     */
    (self: string, version: number): Effect.Effect<string, DefinitionNotFound>
  }
  /** Offers an event to a run and keeps the snapshot the reducer returned. */
  readonly send: {
    /**
     * Data-last. Capture the event name and payload, then name the run.
     *
     * **Example** (Submit a run through the returned function)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as S from "effect/Schema"
     *
     * import { StepOutcome } from "@beep/workflow/StepOutcome"
     * import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
     * import { Transition, WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
     * import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
     * import { EventRejected } from "@beep/workflow/WorkflowErrors"
     * import { WorkflowRunner, type WorkflowRunnerShape } from "@beep/workflow/WorkflowRunner"
     *
     * const definition = WorkflowDefinition.make({
     *   id: "order-approval",
     *   version: 1,
     *   states: [
     *     WorkflowState.make({ name: "Draft", ending: false }),
     *     WorkflowState.make({ name: "Approved", ending: true })
     *   ],
     *   initial: "Draft",
     *   transitions: [Transition.make({ from: "Draft", event: "submit", to: "Approved" })]
     * })
     * const catalogue = WorkflowCatalog.layerMemory({
     *   guards: [],
     *   actions: [],
     *   events: [
     *     {
     *       name: "submit",
     *       decode: (payload) =>
     *         S.decodeUnknownEffect(S.Json)(payload).pipe(
     *           Effect.mapError(() => EventRejected.make({ event: "submit" }))
     *         )
     *     }
     *   ]
     * })
     * const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))
     * const memory = WorkflowRunner.layerMemory.pipe(
     *   Layer.provide(definitions),
     *   Layer.provide(catalogue),
     *   Layer.merge(definitions)
     * )
     *
     * const finished = Effect.runSync(
     *   Effect.gen(function* () {
     *     const definitions = yield* WorkflowDefinitions
     *     const runner: WorkflowRunnerShape = yield* WorkflowRunner
     *     yield* definitions.save(definition)
     *     const run = yield* runner.start("order-approval", 1)
     *     const send = runner.send("submit", {})
     *     return yield* send(run)
     *   }).pipe(Effect.provide(memory))
     * )
     *
     * StepOutcome.guards.Finished(finished)
     * // => true
     * ```
     */
    (
      name: string,
      payload: unknown
    ): (self: string) => Effect.Effect<StepOutcome, RunNotFound | EventRejected | CatalogMiss>
    /**
     * Data-first. Name the run and give the event together.
     *
     * **Example** (Submit a run in one call)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as S from "effect/Schema"
     *
     * import { StepOutcome } from "@beep/workflow/StepOutcome"
     * import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
     * import { Transition, WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
     * import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
     * import { EventRejected } from "@beep/workflow/WorkflowErrors"
     * import { WorkflowRunner, type WorkflowRunnerShape } from "@beep/workflow/WorkflowRunner"
     *
     * const definition = WorkflowDefinition.make({
     *   id: "order-approval",
     *   version: 1,
     *   states: [
     *     WorkflowState.make({ name: "Draft", ending: false }),
     *     WorkflowState.make({ name: "Approved", ending: true })
     *   ],
     *   initial: "Draft",
     *   transitions: [Transition.make({ from: "Draft", event: "submit", to: "Approved" })]
     * })
     * const catalogue = WorkflowCatalog.layerMemory({
     *   guards: [],
     *   actions: [],
     *   events: [
     *     {
     *       name: "submit",
     *       decode: (payload) =>
     *         S.decodeUnknownEffect(S.Json)(payload).pipe(
     *           Effect.mapError(() => EventRejected.make({ event: "submit" }))
     *         )
     *     }
     *   ]
     * })
     * const definitions = WorkflowDefinitions.layerMemory.pipe(Layer.provide(catalogue))
     * const memory = WorkflowRunner.layerMemory.pipe(
     *   Layer.provide(definitions),
     *   Layer.provide(catalogue),
     *   Layer.merge(definitions)
     * )
     *
     * const finished = Effect.runSync(
     *   Effect.gen(function* () {
     *     const definitions = yield* WorkflowDefinitions
     *     const runner: WorkflowRunnerShape = yield* WorkflowRunner
     *     yield* definitions.save(definition)
     *     const run = yield* runner.start("order-approval", 1)
     *     return yield* runner.send(run, "submit", {})
     *   }).pipe(Effect.provide(memory))
     * )
     *
     * StepOutcome.guards.Finished(finished)
     * // => true
     * ```
     */
    (
      self: string,
      name: string,
      payload: unknown
    ): Effect.Effect<StepOutcome, RunNotFound | EventRejected | CatalogMiss>
  }
  /** The snapshot a run is on. */
  readonly read: (run: string) => Effect.Effect<WorkflowSnapshot, RunNotFound>
}

/**
 * Runs a customer's workflow in memory or on the saga engine. Both runners accept a corrected submission
 * after a guard refuses an event or its payload fails to decode. Only a taken transition enters the history.
 *
 * @category services
 */
export class WorkflowRunner extends Context.Service<WorkflowRunner, WorkflowRunnerShape>()($I.id("WorkflowRunner")) {
  /**
   * A runner kept in memory for the length of one run. Run ids count from 1 in the order runs are started.
   *
   * @category layers
   */
  static readonly layerMemory: Layer.Layer<WorkflowRunner, never, WorkflowCatalog | WorkflowDefinitions> = Layer.effect(
    WorkflowRunner,
    Effect.gen(function* () {
      const catalog = yield* WorkflowCatalog
      const definitions = yield* WorkflowDefinitions
      const runs = MutableHashMap.empty<string, WorkflowSnapshot>()
      let nextId = 1
      const readRun = (run: string): Effect.Effect<WorkflowSnapshot, RunNotFound> =>
        Effect.fromOption(MutableHashMap.get(runs, run), () => RunNotFound.make({ run }))
      const start: WorkflowRunnerShape["start"] = dual(
        2,
        Effect.fn("WorkflowRunner.start")(function* (
          self: string,
          version: number
        ): Effect.fn.Return<string, DefinitionNotFound> {
          const definition = yield* definitions.read(self, version)
          const snapshot = WorkflowSnapshot.make({ definition, state: definition.initial })
          const run = String(nextId)
          nextId = nextId + 1
          MutableHashMap.set(runs, run, snapshot)
          return run
        })
      )
      const send: WorkflowRunnerShape["send"] = sendWith(
        Effect.fnUntraced(function* (
          asked: SendRequest
        ): Effect.fn.Return<StepOutcome, RunNotFound | EventRejected | CatalogMiss> {
          const snapshot = yield* readRun(asked.self)
          const outcome = yield* offer({
            catalog,
            snapshot,
            name: asked.name,
            payload: asked.payload,
            runActions: (taken) =>
              Effect.forEach(taken.actions, (action) => catalog.runAction(action, taken.event), { concurrency: 1 })
          })
          yield* remember({ runs, run: asked.self, outcome })
          return outcome
        })
      )
      const read: WorkflowRunnerShape["read"] = readRun
      return WorkflowRunner.of({ start, send, read })
    })
  )

  /**
   * The runner on the saga engine. Starting and reading stay in memory. Each catalogue action of a step is an activity.
   *
   * **Gotchas**
   *
   * A failed activity is stored. Resume replays that exit and does not run the action again, so the run stays failed.
   *
   * @category layers
   */
  static readonly layerEngine: Layer.Layer<
    WorkflowRunner,
    never,
    WorkflowEngine.WorkflowEngine | WorkflowCatalog | WorkflowDefinitions
  > = Layer.effect(
    WorkflowRunner,
    Effect.gen(function* () {
      const catalog = yield* WorkflowCatalog
      const definitions = yield* WorkflowDefinitions
      const engine = yield* WorkflowEngine.WorkflowEngine
      const opened = openRuns()
      const refusals = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<string, number>>()
      yield* engine.register(
        CustomerRun,
        Effect.fnUntraced(function* (
          payload,
          _executionId: string
        ): Effect.fn.Return<
          StepOutcome,
          RunNotFound | EventRejected | CatalogMiss,
          WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance
        > {
          void _executionId
          const snapshot = yield* opened.read(payload.run)
          const outcome = yield* offer({
            catalog,
            snapshot,
            name: payload.event,
            payload: payload.payload,
            runActions: (taken) =>
              runActivities({
                catalog,
                event: taken.event,
                stepIndex: payload.step,
                actions: taken.actions
              })
          })
          yield* remember({ runs: opened.runs, run: payload.run, outcome })
          return outcome
        })
      )
      const start: WorkflowRunnerShape["start"] = dual(2, (self: string, version: number) =>
        pin({
          runs: opened.runs,
          ids: opened.ids,
          definitions,
          id: self,
          version
        })
      )
      const send: WorkflowRunnerShape["send"] = sendWith(
        Effect.fnUntraced(function* (
          asked: SendRequest
        ): Effect.fn.Return<StepOutcome, RunNotFound | EventRejected | CatalogMiss> {
          const snapshot = yield* opened.read(asked.self)
          const submission = {
            run: asked.self,
            event: asked.name,
            payload: asked.payload,
            step: snapshot.steps.length
          }
          const attempts = MutableHashMap.get(refusals, asked.self)
          const request = attempts.pipe(
            O.flatMap(MutableHashMap.get(asked.name)),
            O.match({
              onNone: () => CustomerRun.payloadSchema.make(submission),
              onSome: (attempt) => CustomerRun.payloadSchema.make({ ...submission, attempt })
            })
          )
          // Only refusals before any action are safe to retry. Failed activities keep their journal.
          const refused = Effect.sync(() => {
            const current = MutableHashMap.get(refusals, asked.self)
            const events = O.isSome(current) ? current.value : MutableHashMap.empty<string, number>()
            MutableHashMap.set(events, asked.name, request.attempt + 1)
            MutableHashMap.set(refusals, asked.self, events)
          })
          const outcome = yield* CustomerRun.execute(request).pipe(
            Effect.provideService(WorkflowEngine.WorkflowEngine, engine),
            Effect.tapErrorTag("EventRejected", () => refused)
          )
          if (StepOutcome.guards.Refused(outcome)) yield* refused
          else MutableHashMap.remove(refusals, asked.self)
          return outcome
        })
      )
      const read: WorkflowRunnerShape["read"] = opened.read
      return WorkflowRunner.of({ start, send, read })
    })
  )
}

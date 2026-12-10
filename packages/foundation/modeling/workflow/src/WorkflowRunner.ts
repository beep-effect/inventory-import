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
 * The idempotency key is the run, the step index and the event, so offering one event at one step is one execution.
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
    step: S.Int
  },
  success: StepOutcome,
  error: S.Union([RunNotFound, EventRejected, CatalogMiss]),
  idempotencyKey: (payload) => `${payload.run}/${payload.step}/${payload.event}`
})

const ActivityFailure = S.Union([CatalogMiss, S.String])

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
          .pipe(Effect.catchDefect((defect) => Effect.fail(Cause.pretty(Cause.die(defect)))))
      }).pipe(Effect.catch((failure) => (typeof failure === "string" ? Effect.die(failure) : Effect.fail(failure))))
    },
    { concurrency: 1 }
  )
}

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
 * The runner of a customer's workflow, in memory.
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
      const send: WorkflowRunnerShape["send"] = dual(
        3,
        Effect.fn("WorkflowRunner.send")(function* (
          self: string,
          name: string,
          payload: unknown
        ): Effect.fn.Return<StepOutcome, RunNotFound | EventRejected | CatalogMiss> {
          const snapshot = yield* readRun(self)
          const event = yield* catalog.decodeEvent(name, payload)
          const matches = A.filter(
            snapshot.definition.transitions,
            (transition) => transition.from === snapshot.state && transition.event === event.name
          )
          const guards = A.match(matches, {
            onEmpty: () => [],
            onNonEmpty: (found) =>
              A.isReadonlyArrayNonEmpty(A.tailNonEmpty(found)) ? [] : A.headNonEmpty(found).guards
          })
          const answers = yield* Effect.forEach(
            guards,
            (guard) => catalog.runGuard(guard, event).pipe(Effect.map((passed) => ({ name: guard, passed }))),
            { concurrency: 1 }
          )
          const outcome = step(snapshot, event, answers)
          yield* StepOutcome.match(outcome, {
            Refused: () => Effect.void,
            Moved: (moved) =>
              Effect.forEach(moved.actions, (action) => catalog.runAction(action, event), { concurrency: 1 }).pipe(
                Effect.andThen(Effect.sync(() => MutableHashMap.set(runs, self, moved.snapshot)))
              ),
            Finished: (done) =>
              Effect.forEach(done.actions, (action) => catalog.runAction(action, event), { concurrency: 1 }).pipe(
                Effect.andThen(Effect.sync(() => MutableHashMap.set(runs, self, done.snapshot)))
              )
          })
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
      const runs = MutableHashMap.empty<string, WorkflowSnapshot>()
      let nextId = 1
      const readRun = (run: string): Effect.Effect<WorkflowSnapshot, RunNotFound> =>
        Effect.fromOption(MutableHashMap.get(runs, run), () => RunNotFound.make({ run }))
      yield* engine.register(
        CustomerRun,
        Effect.fnUntraced(function* (
          payload,
          _executionId: string
        ): Effect.fn.Return<StepOutcome, RunNotFound | EventRejected | CatalogMiss> {
          void _executionId
          const snapshot = yield* readRun(payload.run)
          const event = yield* catalog.decodeEvent(payload.event, payload.payload)
          const matches = A.filter(
            snapshot.definition.transitions,
            (transition) => transition.from === snapshot.state && transition.event === event.name
          )
          const guards = A.match(matches, {
            onEmpty: () => [],
            onNonEmpty: (found) =>
              A.isReadonlyArrayNonEmpty(A.tailNonEmpty(found)) ? [] : A.headNonEmpty(found).guards
          })
          const answers = yield* Effect.forEach(
            guards,
            (guard) => catalog.runGuard(guard, event).pipe(Effect.map((passed) => ({ name: guard, passed }))),
            { concurrency: 1 }
          )
          const outcome = step(snapshot, event, answers)
          yield* StepOutcome.match(outcome, {
            Refused: () => Effect.void,
            Moved: (moved) =>
              runActivities({
                catalog,
                event,
                stepIndex: payload.step,
                actions: moved.actions
              }).pipe(Effect.andThen(Effect.sync(() => MutableHashMap.set(runs, payload.run, moved.snapshot)))),
            Finished: (done) =>
              runActivities({
                catalog,
                event,
                stepIndex: payload.step,
                actions: done.actions
              }).pipe(Effect.andThen(Effect.sync(() => MutableHashMap.set(runs, payload.run, done.snapshot))))
          })
          return outcome
        })
      )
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
      const send: WorkflowRunnerShape["send"] = dual(
        3,
        Effect.fn("WorkflowRunner.send")(function* (
          self: string,
          name: string,
          payload: unknown
        ): Effect.fn.Return<StepOutcome, RunNotFound | EventRejected | CatalogMiss> {
          const snapshot = yield* readRun(self)
          return yield* CustomerRun.execute({
            run: self,
            event: name,
            payload,
            step: snapshot.steps.length
          }).pipe(Effect.provideService(WorkflowEngine.WorkflowEngine, engine))
        })
      )
      const read: WorkflowRunnerShape["read"] = readRun
      return WorkflowRunner.of({ start, send, read })
    })
  )
}

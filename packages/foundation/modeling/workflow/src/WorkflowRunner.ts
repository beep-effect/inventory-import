/**
 * Runs a stored definition. Starting pins that definition into the snapshot. A later save of the same id does not
 * change a run that has already started.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"

import { step } from "./Step.rules.ts"
import { StepOutcome } from "./StepOutcome.schema.ts"
import { CatalogMiss, DefinitionNotFound, EventRejected, RunNotFound } from "./Workflow.errors.ts"
import { WorkflowCatalog } from "./WorkflowCatalog.ts"
import { WorkflowDefinitions } from "./WorkflowDefinitions.ts"
import { WorkflowSnapshot } from "./WorkflowSnapshot.schema.ts"
import { $I } from "./internal/identity.ts"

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
     *           Effect.mapError(() => EventRejected.make({ name: "submit" }))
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
     *           Effect.mapError(() => EventRejected.make({ name: "submit" }))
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
export class WorkflowRunner extends Context.Service<WorkflowRunner, WorkflowRunnerShape>()($I.id("WorkflowRunner")) {}

/**
 * A runner kept in memory for the length of one run. Run ids count from 1 in the order runs are started.
 *
 * @category layers
 */
export const layerMemory: Layer.Layer<WorkflowRunner, never, WorkflowCatalog | WorkflowDefinitions> = Layer.effect(
  WorkflowRunner,
  Effect.gen(function* () {
    const catalog = yield* WorkflowCatalog
    const definitions = yield* WorkflowDefinitions
    const runs = MutableHashMap.empty<string, WorkflowSnapshot>()
    let nextId = 1
    const readRun = (run: string): Effect.Effect<WorkflowSnapshot, RunNotFound> =>
      runs.pipe(
        MutableHashMap.get(run),
        O.match({
          onNone: () => Effect.fail(RunNotFound.make({ run })),
          onSome: (snapshot) => Effect.succeed(snapshot)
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
        const event = yield* catalog.decodeEvent(name, payload)
        const matches = A.filter(
          snapshot.definition.transitions,
          (transition) => transition.from === snapshot.state && transition.event === event.name
        )
        const guards = A.match(matches, {
          onEmpty: () => [],
          onNonEmpty: (found) => (A.isReadonlyArrayNonEmpty(A.tailNonEmpty(found)) ? [] : A.headNonEmpty(found).guards)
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

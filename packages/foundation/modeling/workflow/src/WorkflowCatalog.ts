/**
 * The guards, actions and event payloads a workflow may name. The catalogue holds the code. A definition holds only
 * the names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import type { CatalogName } from "./CatalogName.schema.ts"
import { CatalogMiss, EventRejected } from "./Workflow.errors.ts"
import type { WorkflowEvent } from "./WorkflowDefinition.schema.ts"
import { WorkflowEvent as WorkflowEventSchema } from "./WorkflowDefinition.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a catalogue can be asked.
 *
 * @category services
 */
export interface WorkflowCatalogShape {
  /** The guard names this catalogue holds. */
  readonly guards: Effect.Effect<ReadonlyArray<CatalogName>>
  /** The action names this catalogue holds. */
  readonly actions: Effect.Effect<ReadonlyArray<CatalogName>>
  /** The event decoded against the catalogue's payload for that name. */
  readonly decodeEvent: {
    /**
     * Data-last. Capture the payload, then name the event.
     *
     * **Example** (Decode a submit payload through the returned function)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog, type WorkflowCatalogShape } from "@beep/workflow/WorkflowCatalog"
     * import { EventRejected } from "@beep/workflow/WorkflowErrors"
     *
     * const layer = WorkflowCatalog.layerMemory({
     *   guards: [{ name: CatalogName.make("allow"), passes: (event) => event.name === "submit" }],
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
     *
     * const event = Effect.runSync(
     *   Effect.gen(function* () {
     *     const catalog: WorkflowCatalogShape = yield* WorkflowCatalog
     *     const decode = catalog.decodeEvent({ ok: true })
     *     return yield* decode("submit")
     *   }).pipe(Effect.provide(layer))
     * )
     *
     * event.name
     * // => "submit"
     * ```
     */
    (payload: unknown): (self: string) => Effect.Effect<WorkflowEvent, EventRejected>
    /**
     * Data-first. Name the event and give its payload together.
     *
     * **Example** (Decode a submit event in one call)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog, type WorkflowCatalogShape } from "@beep/workflow/WorkflowCatalog"
     * import { EventRejected } from "@beep/workflow/WorkflowErrors"
     *
     * const layer = WorkflowCatalog.layerMemory({
     *   guards: [{ name: CatalogName.make("allow"), passes: (event) => event.name === "submit" }],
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
     *
     * const event = Effect.runSync(
     *   Effect.gen(function* () {
     *     const catalog: WorkflowCatalogShape = yield* WorkflowCatalog
     *     return yield* catalog.decodeEvent("submit", { ok: true })
     *   }).pipe(Effect.provide(layer))
     * )
     *
     * event.name
     * // => "submit"
     * ```
     */
    (self: string, payload: unknown): Effect.Effect<WorkflowEvent, EventRejected>
  }
  /** Whether the named guard passes for this event. */
  readonly runGuard: {
    /**
     * Data-last. Capture the event, then name the guard.
     *
     * **Example** (Ask the allow guard through the returned function)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog, type WorkflowCatalogShape } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowEvent } from "@beep/workflow/WorkflowDefinition"
     *
     * const allow = CatalogName.make("allow")
     * const layer = WorkflowCatalog.layerMemory({
     *   guards: [{ name: allow, passes: (event) => event.name === "submit" }],
     *   actions: [],
     *   events: []
     * })
     * const event = WorkflowEvent.make({ name: "submit", payload: {} })
     *
     * const passed = Effect.runSync(
     *   Effect.gen(function* () {
     *     const catalog: WorkflowCatalogShape = yield* WorkflowCatalog
     *     const run = catalog.runGuard(event)
     *     return yield* run(allow)
     *   }).pipe(Effect.provide(layer))
     * )
     *
     * passed
     * // => true
     * ```
     */
    (event: WorkflowEvent): (self: CatalogName) => Effect.Effect<boolean, CatalogMiss>
    /**
     * Data-first. Name the guard and give the event together.
     *
     * **Example** (Ask the allow guard in one call)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog, type WorkflowCatalogShape } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowEvent } from "@beep/workflow/WorkflowDefinition"
     *
     * const allow = CatalogName.make("allow")
     * const layer = WorkflowCatalog.layerMemory({
     *   guards: [{ name: allow, passes: (event) => event.name === "submit" }],
     *   actions: [],
     *   events: []
     * })
     * const event = WorkflowEvent.make({ name: "submit", payload: {} })
     *
     * const passed = Effect.runSync(
     *   Effect.gen(function* () {
     *     const catalog: WorkflowCatalogShape = yield* WorkflowCatalog
     *     return yield* catalog.runGuard(allow, event)
     *   }).pipe(Effect.provide(layer))
     * )
     *
     * passed
     * // => true
     * ```
     */
    (self: CatalogName, event: WorkflowEvent): Effect.Effect<boolean, CatalogMiss>
  }
  /** Runs the named action for this event. */
  readonly runAction: {
    /**
     * Data-last. Capture the event, then name the action.
     *
     * **Example** (Run record through the returned function)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog, type WorkflowCatalogShape } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowEvent } from "@beep/workflow/WorkflowDefinition"
     *
     * const record = CatalogName.make("record")
     * const layer = WorkflowCatalog.layerMemory({
     *   guards: [],
     *   actions: [
     *     {
     *       name: record,
     *       run: (event) =>
     *         Effect.sync(() => {
     *           if (event.name === "submit") return
     *         })
     *     }
     *   ],
     *   events: []
     * })
     * const event = WorkflowEvent.make({ name: "submit", payload: {} })
     *
     * const done = Effect.runSync(
     *   Effect.gen(function* () {
     *     const catalog: WorkflowCatalogShape = yield* WorkflowCatalog
     *     const run = catalog.runAction(event)
     *     return yield* run(record)
     *   }).pipe(Effect.provide(layer))
     * )
     *
     * done
     * // => undefined
     * ```
     */
    (event: WorkflowEvent): (self: CatalogName) => Effect.Effect<void, CatalogMiss>
    /**
     * Data-first. Name the action and give the event together.
     *
     * **Example** (Run record in one call)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog, type WorkflowCatalogShape } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowEvent } from "@beep/workflow/WorkflowDefinition"
     *
     * const record = CatalogName.make("record")
     * const layer = WorkflowCatalog.layerMemory({
     *   guards: [],
     *   actions: [
     *     {
     *       name: record,
     *       run: (event) =>
     *         Effect.sync(() => {
     *           if (event.name === "submit") return
     *         })
     *     }
     *   ],
     *   events: []
     * })
     * const event = WorkflowEvent.make({ name: "submit", payload: {} })
     *
     * const done = Effect.runSync(
     *   Effect.gen(function* () {
     *     const catalog: WorkflowCatalogShape = yield* WorkflowCatalog
     *     return yield* catalog.runAction(record, event)
     *   }).pipe(Effect.provide(layer))
     * )
     *
     * done
     * // => undefined
     * ```
     */
    (self: CatalogName, event: WorkflowEvent): Effect.Effect<void, CatalogMiss>
  }
}

/**
 * The guards, actions and events a customer's workflow may name.
 *
 * @category services
 */
export class WorkflowCatalog extends Context.Service<WorkflowCatalog, WorkflowCatalogShape>()(
  $I.id("WorkflowCatalog")
) {
  /**
   * A catalogue kept in memory for the length of one run.
   *
   * @category layers
   */
  static readonly layerMemory = (catalogue: {
    readonly guards: ReadonlyArray<{ readonly name: CatalogName; readonly passes: (event: WorkflowEvent) => boolean }>
    readonly actions: ReadonlyArray<{
      readonly name: CatalogName
      readonly run: (event: WorkflowEvent) => Effect.Effect<void>
    }>
    readonly events: ReadonlyArray<{
      readonly name: string
      readonly decode: (payload: unknown) => Effect.Effect<S.Json, EventRejected>
    }>
  }): Layer.Layer<WorkflowCatalog> =>
    Layer.sync(WorkflowCatalog, () => {
      const guards: WorkflowCatalogShape["guards"] = Effect.sync(() => A.map(catalogue.guards, (guard) => guard.name))
      const actions: WorkflowCatalogShape["actions"] = Effect.sync(() =>
        A.map(catalogue.actions, (action) => action.name)
      )
      const decodeEvent: WorkflowCatalogShape["decodeEvent"] = dual(
        2,
        (self: string, payload: unknown): Effect.Effect<WorkflowEvent, EventRejected> => {
          const entry = A.findFirst(catalogue.events, (event) => event.name === self)
          if (O.isNone(entry)) return Effect.fail(EventRejected.make({ event: self }))
          return entry.value
            .decode(payload)
            .pipe(Effect.map((decoded) => WorkflowEventSchema.make({ name: self, payload: decoded })))
        }
      )
      const runGuard: WorkflowCatalogShape["runGuard"] = dual(
        2,
        (self: CatalogName, event: WorkflowEvent): Effect.Effect<boolean, CatalogMiss> => {
          const entry = A.findFirst(catalogue.guards, (guard) => guard.name === self)
          if (O.isNone(entry)) return Effect.fail(CatalogMiss.make({ role: "Guard", entry: self }))
          return Effect.sync(() => entry.value.passes(event))
        }
      )
      const runAction: WorkflowCatalogShape["runAction"] = dual(
        2,
        (self: CatalogName, event: WorkflowEvent): Effect.Effect<void, CatalogMiss> => {
          const entry = A.findFirst(catalogue.actions, (action) => action.name === self)
          if (O.isNone(entry)) return Effect.fail(CatalogMiss.make({ role: "Action", entry: self }))
          return entry.value.run(event)
        }
      )
      return WorkflowCatalog.of({ guards, actions, decodeEvent, runGuard, runAction })
    })
}

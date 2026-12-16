/**
 * Stored workflow definitions, one version at a time. A save runs the same check a caller can run, and a version
 * that is already stored is left as it was.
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

import { checkDefinition } from "./CheckDefinition.rules.ts"
import { DefinitionNotFound, DefinitionRefused, VersionTaken } from "./Workflow.errors.ts"
import { WorkflowCatalog } from "./WorkflowCatalog.ts"
import type { WorkflowDefinition } from "./WorkflowDefinition.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the store of workflow definitions can be asked.
 *
 * @category services
 */
export interface WorkflowDefinitionsShape {
  /** Stores a definition when the check accepts it and that version is not already stored. */
  readonly save: (definition: WorkflowDefinition) => Effect.Effect<WorkflowDefinition, DefinitionRefused | VersionTaken>
  /** The definition stored for an id and a version. */
  readonly read: {
    /**
     * Data-last. Capture the version, then name the definition.
     *
     * **Example** (Read version 1 through the returned function)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as S from "effect/Schema"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
     * import { WorkflowDefinitions, type WorkflowDefinitionsShape } from "@beep/workflow/WorkflowDefinitions"
     * import { EventRejected } from "@beep/workflow/WorkflowErrors"
     *
     * const definition = WorkflowDefinition.make({
     *   id: "order-approval",
     *   version: 1,
     *   states: [WorkflowState.make({ name: "Approved", ending: true })],
     *   initial: "Approved"
     * })
     * const memory = WorkflowDefinitions.layerMemory.pipe(
     *   Layer.provide(
     *     WorkflowCatalog.layerMemory({
     *       guards: [{ name: CatalogName.make("allow"), passes: (event) => event.name === "submit" }],
     *       actions: [],
     *       events: [
     *         {
     *           name: "submit",
     *           decode: (payload) =>
     *             S.decodeUnknownEffect(S.Json)(payload).pipe(
     *               Effect.mapError(() => EventRejected.make({ event: "submit" }))
     *             )
     *         }
     *       ]
     *     })
     *   )
     * )
     *
     * const version = Effect.runSync(
     *   Effect.gen(function* () {
     *     const definitions: WorkflowDefinitionsShape = yield* WorkflowDefinitions
     *     yield* definitions.save(definition)
     *     const read = definitions.read(1)
     *     return yield* read("order-approval")
     *   }).pipe(Effect.provide(memory))
     * )
     *
     * version.version
     * // => 1
     * ```
     */
    (version: number): (self: string) => Effect.Effect<WorkflowDefinition, DefinitionNotFound>
    /**
     * Data-first. Name the definition and give the version together.
     *
     * **Example** (Read version 1 in one call)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as S from "effect/Schema"
     *
     * import { CatalogName } from "@beep/workflow/CatalogName"
     * import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
     * import { WorkflowDefinition, WorkflowState } from "@beep/workflow/WorkflowDefinition"
     * import { WorkflowDefinitions, type WorkflowDefinitionsShape } from "@beep/workflow/WorkflowDefinitions"
     * import { EventRejected } from "@beep/workflow/WorkflowErrors"
     *
     * const definition = WorkflowDefinition.make({
     *   id: "order-approval",
     *   version: 1,
     *   states: [WorkflowState.make({ name: "Approved", ending: true })],
     *   initial: "Approved"
     * })
     * const memory = WorkflowDefinitions.layerMemory.pipe(
     *   Layer.provide(
     *     WorkflowCatalog.layerMemory({
     *       guards: [{ name: CatalogName.make("allow"), passes: (event) => event.name === "submit" }],
     *       actions: [],
     *       events: [
     *         {
     *           name: "submit",
     *           decode: (payload) =>
     *             S.decodeUnknownEffect(S.Json)(payload).pipe(
     *               Effect.mapError(() => EventRejected.make({ event: "submit" }))
     *             )
     *         }
     *       ]
     *     })
     *   )
     * )
     *
     * const version = Effect.runSync(
     *   Effect.gen(function* () {
     *     const definitions: WorkflowDefinitionsShape = yield* WorkflowDefinitions
     *     yield* definitions.save(definition)
     *     return yield* definitions.read("order-approval", 1)
     *   }).pipe(Effect.provide(memory))
     * )
     *
     * version.version
     * // => 1
     * ```
     */
    (self: string, version: number): Effect.Effect<WorkflowDefinition, DefinitionNotFound>
  }
}

/**
 * The store of a customer's workflow definitions.
 *
 * @category services
 */
export class WorkflowDefinitions extends Context.Service<WorkflowDefinitions, WorkflowDefinitionsShape>()(
  $I.id("WorkflowDefinitions")
) {
  /**
   * Build the check each store runs against the current catalogue before saving a definition.
   *
   * @category programs
   */
  static readonly saveCheck = Effect.gen(function* () {
    const catalog = yield* WorkflowCatalog
    return Effect.fn("WorkflowDefinitions.check")(function* (
      definition: WorkflowDefinition
    ): Effect.fn.Return<void, DefinitionRefused> {
      const guards = yield* catalog.guards
      const actions = yield* catalog.actions
      const problems = checkDefinition(definition, guards, actions)
      if (A.isReadonlyArrayNonEmpty(problems)) return yield* DefinitionRefused.make({ problems })
    })
  })

  /**
   * Definitions kept in memory for the length of one run. Saving asks the catalogue which names it holds.
   *
   * @category layers
   */
  static readonly layerMemory: Layer.Layer<WorkflowDefinitions, never, WorkflowCatalog> = Layer.effect(
    WorkflowDefinitions,
    Effect.gen(function* () {
      const check = yield* WorkflowDefinitions.saveCheck
      const byId = MutableHashMap.empty<string, MutableHashMap.MutableHashMap<number, WorkflowDefinition>>()
      const save: WorkflowDefinitionsShape["save"] = Effect.fn("WorkflowDefinitions.save")(
        function* (definition): Effect.fn.Return<WorkflowDefinition, DefinitionRefused | VersionTaken> {
          yield* check(definition)
          let versions = MutableHashMap.empty<number, WorkflowDefinition>()
          if (MutableHashMap.has(byId, definition.id)) {
            MutableHashMap.modify(
              byId,
              definition.id,
              (held: MutableHashMap.MutableHashMap<number, WorkflowDefinition>) => {
                versions = held
                return held
              }
            )
          } else {
            MutableHashMap.set(byId, definition.id, versions)
          }
          if (MutableHashMap.has(versions, definition.version)) {
            return yield* VersionTaken.make({ id: definition.id, version: definition.version })
          }
          MutableHashMap.set(versions, definition.version, definition)
          return definition
        }
      )
      const read: WorkflowDefinitionsShape["read"] = dual(
        2,
        Effect.fn("WorkflowDefinitions.read")(function* (
          self: string,
          version: number
        ): Effect.fn.Return<WorkflowDefinition, DefinitionNotFound> {
          const found = MutableHashMap.get(byId, self).pipe(
            O.flatMap((versions) => MutableHashMap.get(versions, version))
          )
          return yield* Effect.fromOption(found, () => DefinitionNotFound.make({ id: self, version }))
        })
      )
      return WorkflowDefinitions.of({ save, read })
    })
  )
}

/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import * as ImportState from "../Import.state.ts"

/**
 * A confirmed or taken-back import was opened again
 *
 * **Details**
 *
 * A closed import was opened again, to fix rows it did not import.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ImportReopened",
  { change: Change, by: S.String },
  $I.named("ImportReopened", { description: "A confirmed or taken-back import was opened again" })
) {}

/**
 * Opens a confirmed or taken-back import again at the reopen's change number; any other state is left as it was.
 *
 * **Details**
 *
 * What is in force, what was replaced and what stands carry over, so a later take-back is still of them.
 * `suggestions` is not carried: it counts one opening, and starts again at zero.
 *
 * **Example** (Reopen a confirmed import)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
 * import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "sku=A", suggestions: 3 })
 * const confirmed = ImportConfirmed.evolve(
 *   open,
 *   ImportConfirmed.Event.make({ change: 1, plan: "confirm-1", created: 1, updated: 0, already: 0, notImported: 1, by: "member-1" })
 * )
 * const reopened = ImportReopened.evolve(confirmed, ImportReopened.Event.make({ change: 2, by: "member-1" }))
 *
 * if (ImportState.guards.Open(reopened)) {
 *   reopened.changes // => 2
 *   reopened.inForce // => 1
 *   reopened.standing // => 1
 *   reopened.suggestions // => 0
 * }
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Carry unwritten creates into review)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportReopened.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   *
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const before = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const event = Event.make({change: 5, by: "ana"})
   * const after = evolve(event)(before)
   *
   * ImportState.guards.Open(after) && after.pendingCreates // => 2
   * ```
   */
  (e: Event): (s: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Carry unwritten creates into review)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportReopened.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   *
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const before = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const event = Event.make({change: 5, by: "ana"})
   * const after = evolve(before, event)
   *
   * ImportState.guards.Open(after) && after.pendingCreates // => 2
   * ```
   */
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Imported(s) || ImportState.guards.TakenBack(s)
    ? ImportState.Open.make({
        organizationId: s.organizationId,
        planHistory: s.planHistory,
        rows: s.rows,
        confirms: s.confirms,
        matching: s.matching,
        columns: s.columns,
        changes: e.change,
        confirmedAt: s.confirmedAt,
        confirmedPlan: s.confirmedPlan,
        writtenAt: s.writtenAt,
        tookBackAt: s.tookBackAt,
        walkedAt: s.walkedAt,
        pendingCreates: ImportState.guards.Imported(s) && s.writtenAt !== s.confirmedAt ? s.created : 0,
        pendingUpdates: ImportState.guards.Imported(s) && s.writtenAt !== s.confirmedAt ? s.updated : 0,
        inForce: s.inForce,
        replaced: s.replaced,
        standing: s.standing,
        lastGroup: s.lastGroup,
        topGroup: s.topGroup
      })
    : s
)

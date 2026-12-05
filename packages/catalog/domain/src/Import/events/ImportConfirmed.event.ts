/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import * as ImportState from "../Import.state.ts"
import {
  ConfirmPlanHistory,
  containsPlanBoundary,
  isUnrecordedPlanHistory,
  planToken
} from "../values/ConfirmPlanHistory.value.ts"

/**
 * The import was confirmed: how many rows were created, updated, already there and not imported
 *
 * **Details**
 *
 * The import was confirmed: what became of its rows, as the four outcomes that add up to them.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ImportConfirmed",
  {
    change: Change,
    plan: S.String.annotateKey({ description: "The command id under which the confirm plan was staged" }),
    created: S.Natural,
    updated: S.Natural,
    already: S.Natural,
    notImported: S.Natural,
    by: S.String
  },
  $I.named("ImportConfirmed", {
    description: "The import was confirmed: how many rows were created, updated, already there and not imported"
  })
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
  static readonly is = S.is(this)
}

/**
 * Turns an open import into an imported one with the confirm's four outcomes; any other state is left as it was.
 *
 * **Details**
 *
 * The confirm counts once more and stands, `confirmedAt` becomes its change, what it created is added to what is in
 * force, and what it updated to what was replaced.
 *
 * **Example** (Confirm an open import)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
 *
 * const before = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 * const confirm = ImportConfirmed.Event.make({
 *   change: 1,
 *   plan: "confirm-1",
 *   created: 2,
 *   updated: 1,
 *   already: 0,
 *   notImported: 0,
 *   by: "member-1"
 * })
 * const after = ImportConfirmed.evolve(before, confirm)
 *
 * if (ImportState.guards.Imported(after)) {
 *   after.confirms // => 1
 *   after.confirmedAt // => 1
 *   after.inForce // => 2
 *   after.replaced // => 1
 *   after.standing // => 1
 * }
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Count the items a confirm created)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"})
   * const after = evolve(event)(before)
   *
   * ImportState.guards.Imported(after) && after.inForce // => 2
   * ```
   */
  (e: Event): (s: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Count the items a confirm created)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"})
   * const after = evolve(before, event)
   *
   * ImportState.guards.Imported(after) && after.inForce // => 2
   * ```
   */
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Open(s)
    ? ImportState.Imported.make({
        organizationId: s.organizationId,
        planHistory:
          isUnrecordedPlanHistory(s.planHistory.accepted) || containsPlanBoundary(e.plan)
            ? s.planHistory
            : ConfirmPlanHistory.make(
                Struct.assign(s.planHistory, { accepted: s.planHistory.accepted + planToken(e.plan) })
              ),
        rows: s.rows,
        confirms: s.confirms + 1,
        matching: s.matching,
        columns: s.columns,
        changes: e.change,
        confirmedAt: e.change,
        confirmedPlan: O.some(e.plan),
        writtenAt: s.writtenAt,
        tookBackAt: s.tookBackAt,
        walkedAt: s.walkedAt,
        inForce: s.inForce + e.created,
        replaced: s.replaced + e.updated,
        standing: s.standing + 1,
        lastGroup: s.lastGroup,
        topGroup: s.topGroup,
        created: e.created,
        updated: e.updated,
        already: e.already,
        notImported: e.notImported
      })
    : s
)

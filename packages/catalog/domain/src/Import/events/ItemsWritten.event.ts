/**
 * Completion of the item writes for the import's confirmed plan.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as ImportState from "../Import.state.ts"
import { ItemWriteTotals } from "../values/ItemWriteTotals.value.ts"

/**
 * The items for the import's confirmed plan were written
 *
 * **Details**
 *
 * The server finished writing every item in the staged plan.
 *
 * @see {@link Event.Encoded} for the tag, plan and inherited write totals
 * @see {@link ItemWriteTotals} for the counts recorded alongside the plan
 * @category models
 */
export class Event extends Domain.Event(
  "ItemsWritten",
  {
    plan: S.String.annotateKey({ description: "The command id under which the confirm plan was staged" }),
    ...ItemWriteTotals.fields
  },
  $I.named("ItemsWritten", { description: "The items for the import's confirmed plan were written" })
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
  static readonly is = S.is(this)
}

export declare namespace Event {
  /**
   * The `Event` shape as it is encoded.
   *
   * @see {@link Event} for the schema that checks the tag, plan and inherited write totals
   * @category models
   */
  export interface Encoded extends ItemWriteTotals.Encoded {
    readonly _tag: "ItemsWritten"
    readonly plan: string
  }
}

/**
 * Reconcile the standing confirm's counts with what was actually written and mark its change as written, without numbering another change.
 *
 * **Example** (Count a planned create that was already there)
 *
 * ```ts
 * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
 * const before = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
 *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
 * }))
 * const event = Event.make({plan: "plan-1", created: 1, updated: 0, skipped: []})
 * const after = evolve(before, event)
 *
 * ImportState.guards.Imported(after) && after.already // => 1
 * ImportState.guards.Imported(after) && after.writtenAt // => 4
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((s: ImportState.State, e: Event): ImportState.State => {
  if (ImportState.guards.Imported(s)) {
    const alreadyThere = s.created - e.created
    const changedSince = s.updated - e.updated
    return ImportState.Imported.make(
      Struct.assign(s, {
        inForce: s.inForce - alreadyThere,
        replaced: s.replaced - changedSince,
        created: e.created,
        updated: e.updated,
        already: s.already + alreadyThere,
        notImported: s.notImported + changedSince,
        writtenAt: s.confirmedAt
      })
    )
  }
  if (ImportState.guards.Open(s)) {
    return ImportState.Open.make(
      Struct.assign(s, {
        inForce: s.inForce - (s.pendingCreates - e.created),
        replaced: s.replaced - (s.pendingUpdates - e.updated),
        pendingCreates: 0,
        pendingUpdates: 0,
        writtenAt: s.confirmedAt
      })
    )
  }
  return s
})

/**
 * Completion of the item writes for the import's confirmed plan.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import * as ImportState from "../Import.state.ts"
import { ItemWriteTotals } from "../values/ItemWriteTotals.value.ts"

/**
 * The server finished writing every item in the staged plan.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ItemsWritten",
  {
    plan: S.String.annotateKey({ description: "The command id under which the confirm plan was staged" }),
    ...ItemWriteTotals.fields
  },
  $I.named("ItemsWritten", { description: "The items for the import's confirmed plan were written" })
) {}

export declare namespace Event {
  export interface Encoded extends ItemWriteTotals.Encoded {
    readonly _tag: "ItemsWritten"
    readonly plan: string
  }
}

/**
 * Mark the standing confirm's change without numbering another change.
 *
 * @category combinators
 */
export const evolve: {
  (e: Event): (s: ImportState.State) => ImportState.State
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State => {
  if (ImportState.guards.Imported(s)) {
    const alreadyThere = s.created - e.created
    const changedSince = s.updated - e.updated
    return ImportState.Imported.make({
      ...s,
      inForce: s.inForce - alreadyThere,
      replaced: s.replaced - changedSince,
      created: e.created,
      updated: e.updated,
      already: s.already + alreadyThere,
      notImported: s.notImported + changedSince,
      writtenAt: s.confirmedAt
    })
  }
  if (ImportState.guards.Open(s)) {
    return ImportState.Open.make({
      ...s,
      inForce: s.inForce - (s.pendingCreates - e.created),
      replaced: s.replaced - (s.pendingUpdates - e.updated),
      pendingCreates: 0,
      pendingUpdates: 0,
      writtenAt: s.confirmedAt
    })
  }
  return s
})

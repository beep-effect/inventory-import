/**
 * Completion of the item writes for the import's confirmed plan.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import * as ImportState from "../Import.state.ts"

/** The server finished writing every item in the staged plan. */
export class Event extends Domain.Event(
  "ItemsWritten",
  { plan: S.String.annotateKey({ description: "The command id under which the confirm plan was staged" }) },
  { description: "The items for the import's confirmed plan were written" }
) {}

/** `ItemsWritten` on the wire. */
export declare namespace Event {
  export interface Encoded {
    readonly _tag: "ItemsWritten"
    readonly plan: string
  }
}

/** Mark the standing confirm's change without numbering another change. */
export const evolve: {
  (e: Event): (s: ImportState.State) => ImportState.State
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, _: Event): ImportState.State => {
  if (ImportState.guards.Imported(s)) return ImportState.Imported.make({ ...s, writtenAt: s.confirmedAt })
  if (ImportState.guards.Open(s)) return ImportState.Open.make({ ...s, writtenAt: s.confirmedAt })
  return s
})

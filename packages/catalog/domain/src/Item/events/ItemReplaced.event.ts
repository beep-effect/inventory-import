/**
 * One event of the item, and what it makes of an item.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import * as ItemState from "../Item.state.ts"
import { ConfirmKey, Fields, Version } from "../ItemText.schema.ts"

/**
 * An import's confirm replaced the stored item with the file's row: the new record and version, and the record and
 * version it put aside.
 *
 * **Details**
 *
 * `was` and `wasVersion` are what the item held before. The item keeps no history, so this event is where a take-back
 * of the replace finds what to put back. `by` is a member's id, never a name.
 *
 * @category models
 * @since 0.0.0
 */
export class Event extends Domain.Event(
  "ItemReplaced",
  {
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm replaced it" })),
    confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
    fields: Fields.pipe(S.annotateKey({ description: "The record the item holds now, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The id of this replace, which the record's version becomes" })),
    was: Fields.pipe(S.annotateKey({ description: "The record the replace put aside, as one text" })),
    wasVersion: Version.pipe(S.annotateKey({ description: "The version of the record the replace put aside" })),
    by: S.String.pipe(S.annotateKey({ description: "The member whose confirm replaced it" }))
  },
  $I.named("ItemReplaced", { description: "An import's confirm replaced the stored item with the file's row" })
) {}

/**
 * Gives a stored item the event's record and version, keeping whose it is and who created it; any other state is
 * left as it was.
 *
 * @category combinators
 * @since 0.0.0
 */
export const evolve: {
  (e: Event): (s: ItemState.State) => ItemState.State
  (s: ItemState.State, e: Event): ItemState.State
} = dual(2, (s: ItemState.State, e: Event): ItemState.State =>
  ItemState.guards.Stored(s)
    ? ItemState.Stored.make({
        status: "Stored",
        organizationId: s.organizationId,
        createdBy: s.createdBy,
        fields: e.fields,
        version: e.version
      })
    : s
)

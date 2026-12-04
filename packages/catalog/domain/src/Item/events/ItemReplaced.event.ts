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
 * An import's confirm replaced the stored item with the file's row
 *
 * **Details**
 *
 * An import's confirm replaced the stored item with the file's row: the new record and version, and the record and
 * version it put aside.
 *
 * `was` and `wasVersion` are what the item held before. The item keeps no history, so this event is where a take-back
 * of the replace finds what to put back. `by` is a member's id, never a name.
 *
 * @category models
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
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Replace the record and preserve its creator)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemReplaced.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), confirm: "plan-2", fields: '{"sku":"BOLT","name":"Steel bolt"}', version: "v2", was: before.fields, wasVersion: before.version, by: "lee" })
   * const after = evolve(event)(before)
   *
   * ItemState.guards.Stored(after) && after.version // => "v2"
   * ItemState.guards.Stored(after) && after.createdBy // => "ana"
   * ```
   */
  (e: Event): (s: ItemState.State) => ItemState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Replace the record and preserve its creator)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemReplaced.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), confirm: "plan-2", fields: '{"sku":"BOLT","name":"Steel bolt"}', version: "v2", was: before.fields, wasVersion: before.version, by: "lee" })
   * const after = evolve(before, event)
   *
   * ItemState.guards.Stored(after) && after.version // => "v2"
   * ItemState.guards.Stored(after) && after.createdBy // => "ana"
   * ```
   */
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

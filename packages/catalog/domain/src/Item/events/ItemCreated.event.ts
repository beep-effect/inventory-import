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
import { ConfirmKey, Fields, SourcePart, SourceRow, Version } from "../ItemText.schema.ts"

/**
 * An import's confirm created the item
 *
 * **Details**
 *
 * An import's confirm created the item: whose it is, who confirmed, where in which file it came from, its record and
 * the version this create is.
 *
 * `importId`, `confirm`, `row` and `part` are the item's origin, which the table keeps so a result can tell "created
 * by this import" from "was there". `createdBy` is a member's id, never a name.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ItemCreated",
  {
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the item is" })),
    createdBy: S.String.pipe(S.annotateKey({ description: "The member whose confirm created it" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm created it" })),
    confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
    row: SourceRow.pipe(S.annotateKey({ description: "The number of the file's row it came from" })),
    part: SourcePart.pipe(S.annotateKey({ description: "Which item of that row it is; 0 when the row holds one" })),
    fields: Fields.pipe(S.annotateKey({ description: "Its whole record, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The id of this create, which the record's version becomes" }))
  },
  $I.named("ItemCreated", { description: "An import's confirm created the item" })
) {}

/**
 * Makes a stored item of the event's organization, creator, record and version, whatever was there.
 *
 * **Gotchas**
 *
 * It does not read the state before: `CreateItem` records nothing on a stored item, so only an absent or a removed
 * one reaches it.
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Give a new item its first version)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemCreated.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Absent.make({})
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", createdBy: "ana", confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1" })
   * const after = evolve(event)(before)
   *
   * ItemState.guards.Stored(after) && after.version // => "v1"
   * ```
   */
  (e: Event): (s: ItemState.State) => ItemState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Give a new item its first version)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemCreated.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Absent.make({})
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), organizationId: "org-1", createdBy: "ana", confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1" })
   * const after = evolve(before, event)
   *
   * ItemState.guards.Stored(after) && after.version // => "v1"
   * ```
   */
  (s: ItemState.State, e: Event): ItemState.State
} = dual(2, (_: ItemState.State, e: Event): ItemState.State =>
  ItemState.Stored.make({
    status: "Stored",
    organizationId: e.organizationId,
    createdBy: e.createdBy,
    fields: e.fields,
    version: e.version
  })
)

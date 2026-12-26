/**
 * One event of the item, and what it makes of an item.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as ItemState from "../Item.state.ts"
import type { Aisle, ConfirmKey, Fields, SourcePart, SourceRow } from "../ItemText.schema.ts"
import { Version, createdFields, heldAisle } from "../ItemText.schema.ts"
import type { CreatedOn } from "../values/CreatedOn.value.ts"
import { createdOnField } from "../values/CreatedOn.value.ts"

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
 * @see {@link Event.Encoded} for the event as stored, where an older one carries no aisle or date
 * @category models
 */
export class Event extends Domain.Event(
  "ItemCreated",
  {
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the item is" })),
    ...createdFields(),
    version: Version.pipe(S.annotateKey({ description: "The id of this create, which the record's version becomes" })),
    ...heldAisle(),
    ...createdOnField()
  },
  $I.named("ItemCreated", { description: "An import's confirm created the item" })
) {}
export declare namespace Event {
  /**
   * The ItemCreated payload, with the item's own date and aisle where the create gave them.
   *
   * @see {@link Event} for how the schema reads this input
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ItemCreated"
    readonly organizationId: string
    readonly createdBy: string
    readonly importId: string
    readonly confirm: ConfirmKey.Encoded
    readonly row: SourceRow.Encoded
    readonly part: SourcePart.Encoded
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
    readonly aisle?: Aisle.Encoded
    readonly createdOn?: CreatedOn.Encoded
  }
}

/**
 * Makes a stored item of the event's organization, creator, record and version, whatever was there.
 *
 * **Gotchas**
 *
 * It does not read the state before: `CreateItem` records nothing on a stored item, so only an absent or a removed
 * one reaches it.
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
 *
 * @category combinators
 */
export const evolve = evolveBy((_: ItemState.State, e: Event): ItemState.State =>
  ItemState.Stored.make({
    status: "Stored",
    organizationId: e.organizationId,
    createdBy: e.createdBy,
    fields: e.fields,
    aisle: e.aisle,
    version: e.version
  })
)

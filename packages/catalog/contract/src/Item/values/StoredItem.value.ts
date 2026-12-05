/**
 * An item as stored for one organization, and the item itself without what storing it added. The one thing not to
 * break: `revision` is 1 as the import created it, one more after each change.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { nullAsNone } from "@beep/schema/Wire"

import { Instant } from "@inventory/kernel/Text"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import type { Category } from "../../values/Category.value.ts"
import { ItemId } from "../../values/ItemId.id.ts"
import { AisleLabel } from "./AisleLabel.value.ts"
import type { Dimensions } from "./Dimensions.value.ts"
import { ItemFields } from "./ItemFields.value.ts"
import type { Stocking } from "./Stocking.value.ts"
import type { Uom } from "./Uom.value.ts"
import type { Vendor } from "./Vendor.value.ts"

/** An item as stored for one organization. */
export class StoredItem extends S.Opaque<StoredItem, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemId.annotateKey({ description: "The item's id, given when the import created it" }),
    ...ItemFields.fields,
    // Only an edit writes it, never an import: an item stored before it existed, or never given one, reads as none.
    aisleLabel: AisleLabel.pipe(
      nullAsNone({ description: "Where the item sits in the store, as the person labelled it; null for none" }),
      S.withConstructorDefault(Effect.succeedNone),
      S.withDecodingDefaultKey(Effect.succeed(null))
    ),
    createdAt: Instant.pipe(S.annotateKey({ description: "When the import created the item" })),
    createdBy: personName("Who confirmed the import that created the item"),
    revision: S.Int.annotateKey({
      description:
        "1 as the import created it, one more after each change. An edit names the revision it was made on, and a " +
        "take-back of the import removes only items still at 1",
      examples: [1]
    })
  }).pipe($I.annotate("StoredItem", { description: "An item as stored for one organization" }))
) {
  /** The item's fields without its id, aisle label, creation metadata, or revision. */
  static readonly fieldsOf = (item: StoredItem): ItemFields => {
    const { id: _id, aisleLabel: _aisle, createdAt: _at, createdBy: _by, revision: _revision, ...fields } = item
    // Checked again: a stored item's fields are `ItemFields`' own, so nothing the item held is refused here.
    return ItemFields.make(fields)
  }
}
/** `StoredItem` on the wire. */
export declare namespace StoredItem {
  export interface Encoded {
    readonly id: string
    readonly sku: string
    readonly name: string
    readonly description: string | null
    readonly category: Category.Encoded
    readonly uom: Uom.Encoded
    readonly unitCost: string
    readonly quantityOnHand: number
    readonly reorderPoint: number | null
    readonly stocking: Stocking.Encoded
    readonly lotTracked: boolean
    readonly tags: ReadonlyArray<string>
    readonly firstReceivedOn: string | null
    readonly dimensions: Dimensions.Encoded | null
    readonly vendors: ReadonlyArray<Vendor.Encoded>
    readonly aisleLabel?: string | null
    readonly createdAt: string
    readonly createdBy: string
    readonly revision: number
  }
}

/**
 * The item itself, without what storing it added (id, who, when, revision) or what only an edit gives it (the aisle
 * label): what a file's row is compared with.
 */
export const fieldsOf = StoredItem.fieldsOf

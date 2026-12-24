/**
 * An item stored before the catalog's model held items, and its totals once the seed has sent them on: what the
 * one-time seed reads of each, and what it answers when it is done.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ConfirmKey, SourcePart, SourceRow } from "../ItemText.schema.ts"

/**
 * An item stored before the model held items
 *
 * **Details**
 *
 * The item as the Items page read it, with what the confirm that created it named: the import, the confirm, the file's
 * row and part, and the member who confirmed it. The seed creates the item in the model from these, as that confirm
 * would have.
 *
 * @see {@link ItemBeforeTheModel.Encoded} for fields such as `item` and `importId`
 * @category models
 */
export class ItemBeforeTheModel extends S.Opaque<ItemBeforeTheModel, { readonly brand: unique symbol }>()(
  S.Struct({
    item: StoredItem,
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm created it" })),
    confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its batch was named" })),
    row: SourceRow.pipe(S.annotateKey({ description: "The number of the file's row it came from" })),
    part: SourcePart.pipe(S.annotateKey({ description: "Which item of that row it is; 0 when the row holds one" })),
    createdById: S.NonEmptyString.pipe(S.annotateKey({ description: "The member who confirmed the import" }))
  }).pipe(
    $I.annotate("ItemBeforeTheModel", {
      description: "An item stored before the model held items"
    })
  )
) {}
export declare namespace ItemBeforeTheModel {
  /**
   * The `ItemBeforeTheModel` shape as it is encoded.
   *
   * @see {@link ItemBeforeTheModel} for the schema that checks fields such as `item` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly item: StoredItem.Encoded
    readonly importId: string
    readonly confirm: string
    readonly row: number
    readonly part: number
    readonly createdById: string
  }
}

/**
 * What the seed did
 *
 * **Details**
 *
 * How many items it created in the model, how many the model held already (a seed run twice, or an import that
 * stored the SKU since), how many kept an aisle label, and how many of its earlier copies
 * it removed from the model because the stored records no longer hold them (a take-back whose removal was missed).
 *
 * @see {@link SeedTotals.Encoded} for fields such as `created` and `alreadyThere`
 * @category models
 */
export class SeedTotals extends S.Opaque<SeedTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    created: S.Natural.annotateKey({ description: "Items the seed created in the model" }),
    alreadyThere: S.Natural.annotateKey({ description: "Items the model held already" }),
    placed: S.Natural.annotateKey({ description: "Created items that kept their aisle label" }),
    removed: S.Natural.annotateKey({ description: "Seeded items removed because no stored item holds their SKU" })
  }).pipe(
    $I.annotate("SeedTotals", {
      description: "What the seed did"
    })
  )
) {}
export declare namespace SeedTotals {
  /**
   * The `SeedTotals` shape as it is encoded.
   *
   * @see {@link SeedTotals} for the schema that checks fields such as `created` and `alreadyThere`
   * @category models
   */
  export interface Encoded {
    readonly created: number
    readonly alreadyThere: number
    readonly placed: number
    readonly removed: number
  }
}

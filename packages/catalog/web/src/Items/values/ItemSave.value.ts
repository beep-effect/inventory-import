/**
 * An item save carries its base revision and both snapshots of the form values.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../../internal/identity.ts"
import { ItemBoxes } from "../ItemEdit.form.ts"

/**
 * The item edit, its base item and both encoded form snapshots
 *
 * **Details**
 *
 * One save of an item: the base revision, the edit, and the encoded boxes before and after typing.
 *
 * @category models
 */
export class ItemSave extends S.Opaque<ItemSave, { readonly brand: unique symbol }>()(
  S.Struct({
    base: StoredItem,
    edit: ItemEdit,
    opened: S.toEncoded(ItemBoxes),
    typed: S.toEncoded(ItemBoxes)
  }).pipe($I.annotate("ItemSave", { description: "The item edit, its base item and both encoded form snapshots" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ItemSave {
  /**
   * The encoded form accepted by the `ItemSave` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly base: StoredItem.Encoded
    readonly edit: ItemEdit.Encoded
    readonly opened: ItemBoxes.Encoded
    readonly typed: ItemBoxes.Encoded
  }
}

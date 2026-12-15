/**
 * What the catalog's model answers for an item's edit it took: the item it was made on and the item it gives. D1's
 * `item` row follows the edit only while it still holds the item the edit was made on, so an edit that reaches D1 late
 * never writes over a later one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { $I } from "../../internal/identity.ts"

/**
 * An item's edit the model took: the item it was made on and the item it gives
 *
 * **Details**
 *
 * `before` is the item as the model held it when the edit was decided, `item` the item as the Items page reads it after
 * the edit. An edit that says what the item already says gives the same item for both.
 *
 * @category models
 */
export class EditTaken extends S.Opaque<EditTaken, { readonly brand: unique symbol }>()(
  S.Struct({
    before: StoredItem.annotateKey({ description: "The item as the model held it when the edit was decided" }),
    item: StoredItem.annotateKey({ description: "The item as the Items page reads it after the edit" })
  }).pipe(
    $I.annotate("EditTaken", {
      description: "An item's edit the model took: the item it was made on and the item it gives"
    })
  )
) {}
export declare namespace EditTaken {
  /**
   * The `EditTaken` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly before: StoredItem.Encoded
    readonly item: StoredItem.Encoded
  }
}

/**
 * An item the model has no row of yet, read with the import the model holds that stored it: what a confirm asks of an
 * item it would replace, to tell an item still being written from one stored before the model.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ItemInstance } from "./ItemInstance.value.ts"

/**
 * An item the model has no row of yet, with the import the model holds that stored it
 *
 * **Details**
 *
 * The item's instance, as the `Item` aggregate keys it, and the import whose confirm stored the record of it. An item
 * stored before the model is of an import the model has no record of, and is never read as one.
 *
 * @see {@link ItemOrigin.Encoded} for the `item` and `importId` fields
 * @see {@link ItemInstance} for the key that identifies the item in its organization
 * @category models
 */
export class ItemOrigin extends S.Opaque<ItemOrigin, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance.pipe(S.annotateKey({ description: "The item's instance, as the Item aggregate keys it" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import the model holds whose confirm stored it" }))
  }).pipe(
    $I.annotate("ItemOrigin", {
      description: "An item the model has no row of yet, with the import the model holds that stored it"
    })
  )
) {}
export declare namespace ItemOrigin {
  /**
   * The `ItemOrigin` shape as it is encoded.
   *
   * @see {@link ItemOrigin} for the schema that checks the `item` and `importId` fields
   * @category models
   */
  export interface Encoded {
    readonly item: string
    readonly importId: string
  }
}

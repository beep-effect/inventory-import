/**
 * One column of the Items table's order: its id, and whether it runs from high to low. The one thing not to break: a
 * column is named only by an id from `ItemSortColumn`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ItemSortColumn } from "./ItemSortColumn.value.ts"

/**
 * One column of the order: its id, and whether it runs from high to low
 *
 * @see {@link ItemSort.Encoded} for the `id` and `desc` fields
 * @category models
 */
export class ItemSort extends S.Opaque<ItemSort, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemSortColumn,
    desc: S.Boolean.annotateKey({ description: "True: from high to low, Z to A" })
  }).pipe(
    $I.annotate("ItemSort", {
      description: "One column of the order: its id, and whether it runs from high to low"
    })
  )
) {}
export declare namespace ItemSort {
  /**
   * `ItemSort` on the wire.
   *
   * @see {@link ItemSort} for the schema that checks the `id` and `desc` fields
   * @category models
   */
  export interface Encoded {
    readonly id: ItemSortColumn.Encoded
    readonly desc: boolean
  }
}

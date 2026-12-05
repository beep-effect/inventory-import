/**
 * A column the Items table can be sorted by, by the id the table gives it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** The columns the Items table can be sorted by, by the id the table gives each. */
export const itemSortColumns = [
  "name",
  "sku",
  "category",
  "uom",
  "unitCost",
  "quantityOnHand",
  "reorderPoint",
  "firstReceivedOn",
  "createdAt"
] as const
/**
 * A column the Items table can be sorted by
 *
 * @category models
 */
// literal-case: table column ids used in the Items URL
export const ItemSortColumn = LiteralKit(itemSortColumns).pipe(
  $I.annotate("ItemSortColumn", {
    description: "A column the Items table can be sorted by"
  })
)
/** The decoded value of `ItemSortColumn`: a column the Items table can be sorted by. */
export type ItemSortColumn = typeof ItemSortColumn.Type
/** The encoded value of `ItemSortColumn`, written out. */
export declare namespace ItemSortColumn {
  /**
   * The encoded form accepted by the `ItemSortColumn` schema.
   *
   * @category models
   */
  export type Encoded =
    | "name"
    | "sku"
    | "category"
    | "uom"
    | "unitCost"
    | "quantityOnHand"
    | "reorderPoint"
    | "firstReceivedOn"
    | "createdAt"
}

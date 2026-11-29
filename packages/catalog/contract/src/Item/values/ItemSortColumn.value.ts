// A column the Items table can be sorted by, by the id the table gives it.
import { LiteralKit } from "@beep/schema/LiteralKit"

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
/** A column the Items table can be sorted by. */
export const ItemSortColumn = LiteralKit(itemSortColumns).annotate({
  description: "A column the Items table can be sorted by"
})
/** The decoded value of `ItemSortColumn`: a column the Items table can be sorted by. */
export type ItemSortColumn = typeof ItemSortColumn.Type
/** `ItemSortColumn` as it is written and sent. */
export declare namespace ItemSortColumn {
  export type Encoded = (typeof itemSortColumns)[number]
}

/**
 * A column the Items table can be filtered by, by the id the table gives it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A column the Items table can be filtered by
 *
 * **Details**
 *
 * A column the Items table can be filtered by.
 *
 * @see {@link ItemFilterColumn.Encoded} for the input alternatives including `"name"` and `"sku"`
 * @category models
 */
// literal-case: table column ids used in the Items URL
export const ItemFilterColumn = LiteralKit([
  "name",
  "sku",
  "description",
  "category",
  "uom",
  "isActive",
  "lotTracked",
  "quantityOnHand",
  "unitCost"
]).pipe(
  $I.annotate("ItemFilterColumn", {
    description: "A column the Items table can be filtered by"
  })
)
export type ItemFilterColumn = typeof ItemFilterColumn.Type
export declare namespace ItemFilterColumn {
  /**
   * The encoded form accepted by the `ItemFilterColumn` schema.
   *
   * @see {@link ItemFilterColumn} for the schema that distinguishes the cases including `"name"` and `"sku"`
   * @category models
   */
  export type Encoded =
    | "name"
    | "sku"
    | "description"
    | "category"
    | "uom"
    | "isActive"
    | "lotTracked"
    | "quantityOnHand"
    | "unitCost"
}

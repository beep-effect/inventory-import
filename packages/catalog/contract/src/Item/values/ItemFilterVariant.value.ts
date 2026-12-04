/**
 * How a column of the Items table is compared: the variants its own columns have.
 *
 * @packageDocumentation
 */

import { $I } from "../../internal/identity.ts"
import { FilterVariant } from "./FilterVariant.value.ts"

/**
 * How a column of the Items table is compared: searched text, one of a list, or a number
 *
 * **Details**
 *
 * The variants the Items table's own columns have (`itemFilterVariants`): it has no date and no boolean column.
 *
 * @category models
 */
export const ItemFilterVariant = FilterVariant.pick(["text", "select", "number"]).pipe(
  $I.annotate("ItemFilterVariant", {
    description: "How a column of the Items table is compared: searched text, one of a list, or a number"
  })
)
/** The decoded value of `ItemFilterVariant`. */
export type ItemFilterVariant = typeof ItemFilterVariant.Type
/** The encoded value of `ItemFilterVariant`, written out. */
export declare namespace ItemFilterVariant {
  export type Encoded = "text" | "select" | "number"
}

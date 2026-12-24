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
 * @see {@link ItemFilterVariant.Encoded} for the input alternatives including `"text"` and `"select"`
 * @see {@link FilterVariant} for the available filter controls
 * @category models
 */
export const ItemFilterVariant = FilterVariant.pick(["text", "select", "number"]).pipe(
  $I.annotate("ItemFilterVariant", {
    description: "How a column of the Items table is compared: searched text, one of a list, or a number"
  })
)
export type ItemFilterVariant = typeof ItemFilterVariant.Type
export declare namespace ItemFilterVariant {
  /**
   * The encoded value of `ItemFilterVariant`, written out.
   *
   * @see {@link ItemFilterVariant} for the schema that distinguishes the cases including `"text"` and `"select"`
   * @category models
   */
  export type Encoded = "text" | "select" | "number"
}

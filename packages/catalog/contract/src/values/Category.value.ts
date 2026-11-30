/**
 * The category an item is filed under, from a fixed list.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** A category from the list (`categories`). */
export const Category = LiteralKit(["raw-materials", "components", "finished-goods", "packaging", "supplies"]).annotate(
  {
    description: "The category an item is filed under",
    examples: ["packaging"]
  }
)

/** The categories an item may be filed under: the list the category column is checked against. */
export const categories = Category.literals

/** The decoded value of `Category`. */
export type Category = typeof Category.Type
/** The encoded value of `Category`, written out. */
export declare namespace Category {
  export type Encoded = "raw-materials" | "components" | "finished-goods" | "packaging" | "supplies"
}

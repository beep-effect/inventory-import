/**
 * The category an item is filed under, from a fixed list.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** The categories an item may be filed under: the list the category column is checked against. */
export const categories = ["raw-materials", "components", "finished-goods", "packaging", "supplies"] as const
/** A category from the list (`categories`). */
export const Category = S.Literals(categories).annotate({
  description: "The category an item is filed under",
  examples: ["packaging"]
})
/** The decoded value of `Category`. */
export type Category = typeof Category.Type
/** The encoded value of `Category`, written out. */
export declare namespace Category {
  export type Encoded = "raw-materials" | "components" | "finished-goods" | "packaging" | "supplies"
}

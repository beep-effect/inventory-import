/**
 * The category an item is filed under, from a fixed list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as O from "effect/Option"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { aboutScheme } from "@inventory/kernel/TermsPointer"

import { $I } from "../internal/identity.ts"

/**
 * Category words on spreadsheets, in the Items filter URL and on screen.
 *
 * @category constants
 */
export const categoryWords = {
  RawMaterials: "raw-materials",
  Components: "components",
  FinishedGoods: "finished-goods",
  Packaging: "packaging",
  Supplies: "supplies"
} as const

/**
 * The category an item is filed under
 *
 * **Details**
 *
 * A category from the list (`categories`).
 *
 * @see {@link Category.Encoded} for the input alternatives including `"RawMaterials"` and `"Components"`
 * @category models
 */
export const Category = LiteralKit(["RawMaterials", "Components", "FinishedGoods", "Packaging", "Supplies"]).pipe(
  $I.annotate("Category", {
    ...aboutScheme("inv:ItemCategoryScheme"),
    conceptNotations: categoryWords,
    description: "The category an item is filed under",
    examples: ["Packaging"]
  })
)

/**
 * The categories an item may be filed under: the list the category column is checked against.
 *
 * @category constants
 */
export const categories = Category.literals

/**
 * Read a category exactly as it is listed in a spreadsheet or filter URL.
 *
 * @category converting
 */
export const categoryFromWord = (word: string): O.Option<Category> =>
  A.findFirst(categories, (category) => categoryWords[category] === word)

export type Category = typeof Category.Type
export declare namespace Category {
  /**
   * The encoded value of `Category`, written out.
   *
   * @see {@link Category} for the schema that distinguishes the cases including `"RawMaterials"` and `"Components"`
   * @category models
   */
  export type Encoded = "RawMaterials" | "Components" | "FinishedGoods" | "Packaging" | "Supplies"
}

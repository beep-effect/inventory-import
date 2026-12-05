/**
 * The three things a suggestion can be for: the tags of a suggestion.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A name for a row with none, a category for a row whose category is not listed, or a column for a field
 *
 * **Details**
 *
 * The three things a suggestion can be for.
 *
 * @category models
 */
export const SuggestionKind = LiteralKit(["Name", "Category", "Column"]).pipe(
  $I.annotate("SuggestionKind", {
    description:
      "A name for a row with none, a category for a row whose category is not listed, or a column for a field"
  })
)
/** The decoded value of `SuggestionKind`. */
export type SuggestionKind = typeof SuggestionKind.Type
export declare namespace SuggestionKind {
  /**
   * The encoded value of `SuggestionKind`, written out.
   *
   * @category models
   */
  export type Encoded = "Name" | "Category" | "Column"
}

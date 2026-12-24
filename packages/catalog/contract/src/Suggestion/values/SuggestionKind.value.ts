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
 * @see {@link SuggestionKind.Encoded} for the input alternatives including `"Name"` and `"Category"`
 * @category models
 */
export const SuggestionKind = LiteralKit(["Name", "Category", "Column"]).pipe(
  $I.annotate("SuggestionKind", {
    description:
      "A name for a row with none, a category for a row whose category is not listed, or a column for a field"
  })
)
export type SuggestionKind = typeof SuggestionKind.Type
export declare namespace SuggestionKind {
  /**
   * The encoded value of `SuggestionKind`, written out.
   *
   * @see {@link SuggestionKind} for the schema that distinguishes the cases including `"Name"` and `"Category"`
   * @category models
   */
  export type Encoded = "Name" | "Category" | "Column"
}

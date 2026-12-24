/**
 * Which editor a value is changed with.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Which editor a data type's value is changed with.
 *
 * **Details**
 *
 * Which editor a value is changed with: a list to pick from (a yes or no, a code of a fixed set), a whole number, a
 * fraction, an exact decimal, a text, a day, a list of words, or none: the type does not edit.
 *
 * @see {@link EditorKind.Encoded} for the input alternatives including `"Choice"` and `"Whole"`
 * @category models
 */
export const EditorKind = LiteralKit(["Choice", "Whole", "Fraction", "Exact", "Text", "Day", "Words", "None"]).pipe(
  $I.annotate("EditorKind", { description: "Which editor a data type's value is changed with." })
)

export type EditorKind = typeof EditorKind.Type

export declare namespace EditorKind {
  /**
   * Encoded form of {@link EditorKind}.
   *
   * @see {@link EditorKind} for the schema that distinguishes the cases including `"Choice"` and `"Whole"`
   * @category models
   */
  export type Encoded = "Choice" | "Whole" | "Fraction" | "Exact" | "Text" | "Day" | "Words" | "None"
}

/**
 * How a held table draws a column's heading: its menu, the same with its label at the end for a column of numbers, or
 * its label alone.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * How a heading is drawn: a menu, a menu at the end, or its label alone.
 *
 * **Details**
 *
 * Its menu (`Menu`), the same with its label at the end for a column of numbers (`MenuEnd`), or its label alone for a
 * column it does not sort from its heading (`Label`). A `Label` heading's menu lists Format and Group by alone, where
 * they apply.
 *
 * @see {@link HeadingMode.Encoded} for the input alternatives including `"Menu"` and `"MenuEnd"`
 * @category models
 */
export const HeadingMode = LiteralKit(["Menu", "MenuEnd", "Label"]).pipe(
  $I.annotate("HeadingMode", { description: "How a heading is drawn: a menu, a menu at the end, or its label alone." })
)

export type HeadingMode = typeof HeadingMode.Type

export declare namespace HeadingMode {
  /**
   * Encoded form of {@link HeadingMode}.
   *
   * @see {@link HeadingMode} for the schema that distinguishes the cases including `"Menu"` and `"MenuEnd"`
   * @category models
   */
  export type Encoded = "Menu" | "MenuEnd" | "Label"
}

/**
 * What kind of value a column of a table holds, as the table assistant reads it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * text is searched, number compared, boolean yes or no, select one of a fixed list of values
 *
 * **Details**
 *
 * What kind of value a column holds, which decides the comparisons it allows.
 *
 * @see {@link ColumnType.Encoded} for the input alternatives including `"Text"` and `"Number"`
 * @category models
 */
export const ColumnType = LiteralKit(["Text", "Number", "Boolean", "Select"]).pipe(
  $I.annotate("ColumnType", {
    description: "text is searched, number compared, boolean yes or no, select one of a fixed list of values"
  })
)
export type ColumnType = typeof ColumnType.Type
export declare namespace ColumnType {
  /**
   * The encoded value of `ColumnType`, written out.
   *
   * @see {@link ColumnType} for the schema that distinguishes the cases including `"Text"` and `"Number"`
   * @category models
   */
  export type Encoded = "Text" | "Number" | "Boolean" | "Select"
}

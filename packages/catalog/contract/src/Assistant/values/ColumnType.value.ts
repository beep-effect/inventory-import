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
 * @category models
 */
export const ColumnType = LiteralKit(["Text", "Number", "Boolean", "Select"]).pipe(
  $I.annotate("ColumnType", {
    description: "text is searched, number compared, boolean yes or no, select one of a fixed list of values"
  })
)
/** The decoded value of `ColumnType`. */
export type ColumnType = typeof ColumnType.Type
export declare namespace ColumnType {
  /**
   * The encoded value of `ColumnType`, written out.
   *
   * @category models
   */
  export type Encoded = "Text" | "Number" | "Boolean" | "Select"
}

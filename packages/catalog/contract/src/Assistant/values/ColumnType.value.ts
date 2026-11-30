/**
 * What kind of value a column of a table holds, as the table assistant reads it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** What kind of value a column holds, which decides the comparisons it allows. */
export const ColumnType = LiteralKit(["text", "number", "boolean", "select"]).annotate({
  description: "text is searched, number compared, boolean yes or no, select one of a fixed list of values"
})
/** The decoded value of `ColumnType`. */
export type ColumnType = typeof ColumnType.Type
/** The encoded value of `ColumnType`, written out. */
export declare namespace ColumnType {
  export type Encoded = "text" | "number" | "boolean" | "select"
}

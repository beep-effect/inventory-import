/**
 * What kind of value a filter carries, as the data table kit names it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** What kind of value a filter carries, as the data table kit names it. */
// literal-case: tablecn column variant names used in the Items URL
export const FilterVariant = LiteralKit(["text", "number", "date", "boolean", "select"]).annotate({
  description: "What kind of value a filter carries, as the data table kit names it"
})
/** The decoded value of `FilterVariant`: what kind of value a filter carries, as the data table kit names it. */
export type FilterVariant = typeof FilterVariant.Type
/** The encoded value of `FilterVariant`, written out. */
export declare namespace FilterVariant {
  export type Encoded = "text" | "number" | "date" | "boolean" | "select"
}

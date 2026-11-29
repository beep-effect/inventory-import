// What kind of value a filter carries, as the data table kit names it.
import { LiteralKit } from "@beep/schema/LiteralKit"

/** What kind of value a filter carries, as the data table kit names it. */
export const FilterVariant = LiteralKit(["text", "number", "date", "boolean", "select"]).annotate({
  description: "What kind of value a filter carries, as the data table kit names it"
})
/** The decoded value of `FilterVariant`: what kind of value a filter carries, as the data table kit names it. */
export type FilterVariant = typeof FilterVariant.Type
/** `FilterVariant` as it is written and sent. */
export declare namespace FilterVariant {
  export type Encoded = "text" | "number" | "date" | "boolean" | "select"
}

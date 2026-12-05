/**
 * What kind of value a filter carries, as the data table kit names it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What kind of value a filter carries, as the data table kit names it
 *
 * @category models
 */
// literal-case: tablecn column variant names used in the Items URL
export const FilterVariant = LiteralKit(["text", "number", "date", "boolean", "select"]).pipe(
  $I.annotate("FilterVariant", {
    description: "What kind of value a filter carries, as the data table kit names it"
  })
)
/** The decoded value of `FilterVariant`: what kind of value a filter carries, as the data table kit names it. */
export type FilterVariant = typeof FilterVariant.Type
export declare namespace FilterVariant {
  /**
   * `FilterVariant` encodes as `"text"`, `"number"`, `"date"`, `"boolean"`, or `"select"`.
   *
   * @category models
   */
  export type Encoded = "text" | "number" | "date" | "boolean" | "select"
}

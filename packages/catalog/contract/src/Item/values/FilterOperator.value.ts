/**
 * The comparisons the data table kit can ask a filter for.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The comparisons the data table kit can ask for
 *
 * **Details**
 *
 * The comparisons the data table kit can ask for. Which of them a column honours depends on its variant.
 *
 * @category models
 */
// literal-case: tablecn comparison names used in the Items URL
export const FilterOperator = LiteralKit([
  "iLike",
  "notILike",
  "eq",
  "ne",
  "inArray",
  "notInArray",
  "isEmpty",
  "isNotEmpty",
  "lt",
  "lte",
  "gt",
  "gte",
  "isBetween"
]).pipe($I.annotate("FilterOperator", { description: "The comparisons the data table kit can ask for" }))
/** The decoded value of `FilterOperator`: the comparisons the data table kit can ask for. */
export type FilterOperator = typeof FilterOperator.Type
/** The encoded value of `FilterOperator`, written out. */
export declare namespace FilterOperator {
  /**
   * The encoded form accepted by the `FilterOperator` schema.
   *
   * @category models
   */
  export type Encoded =
    | "iLike"
    | "notILike"
    | "eq"
    | "ne"
    | "inArray"
    | "notInArray"
    | "isEmpty"
    | "isNotEmpty"
    | "lt"
    | "lte"
    | "gt"
    | "gte"
    | "isBetween"
}

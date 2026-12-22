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
 * @see {@link FilterOperator.Encoded} for the input alternatives including `"iLike"` and `"notILike"`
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
export type FilterOperator = typeof FilterOperator.Type
export declare namespace FilterOperator {
  /**
   * The encoded form accepted by the `FilterOperator` schema.
   *
   * @see {@link FilterOperator} for the schema that distinguishes the cases including `"iLike"` and `"notILike"`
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

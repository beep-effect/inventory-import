/**
 * Every comparison a filter of the table assistant may use.
 *
 * @packageDocumentation
 */

import { FilterOperator } from "../../Item/values/FilterOperator.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * iLike: contains the text. notILike: does not contain it. eq/ne: is or is not. inArray/notInArray: is one of, or none of, the values. lt/lte/gt/gte: below, at most, above, at least. isEmpty/isNotEmpty: has no value, or has one
 *
 * **Details**
 *
 * Every comparison a filter may use. Which of them a column allows is `operatorsFor` its type.
 *
 * @see {@link ViewOperator.Encoded} for the input alternatives including `"iLike"` and `"notILike"`
 * @category models
 */
export const ViewOperator = FilterOperator.pick([
  "iLike",
  "notILike",
  "eq",
  "ne",
  "inArray",
  "notInArray",
  "lt",
  "lte",
  "gt",
  "gte",
  "isEmpty",
  "isNotEmpty"
]).pipe(
  $I.annotate("ViewOperator", {
    description:
      "iLike: contains the text. notILike: does not contain it. eq/ne: is or is not. inArray/notInArray: is one of, or none of, the values. lt/lte/gt/gte: below, at most, above, at least. isEmpty/isNotEmpty: has no value, or has one"
  })
)
export type ViewOperator = typeof ViewOperator.Type
export declare namespace ViewOperator {
  /**
   * The encoded value of `ViewOperator`, written out.
   *
   * @see {@link ViewOperator} for the schema that distinguishes the cases including `"iLike"` and `"notILike"`
   * @category models
   */
  export type Encoded =
    | "iLike"
    | "notILike"
    | "eq"
    | "ne"
    | "inArray"
    | "notInArray"
    | "lt"
    | "lte"
    | "gt"
    | "gte"
    | "isEmpty"
    | "isNotEmpty"
}

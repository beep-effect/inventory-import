/**
 * The words the list of applied changes says a filter's comparison in ("Filtered: Price is below 10").
 *
 * @packageDocumentation
 */

import type { ViewOperator } from "@inventory/catalog-contract/Assistant/values/ViewOperator.value"

/** Each comparison an assistant filter may use, in words. */
export const operatorWords: Readonly<Record<ViewOperator, string>> = {
  iLike: "contains",
  notILike: "does not contain",
  eq: "is",
  ne: "is not",
  inArray: "is",
  notInArray: "is not",
  lt: "is below",
  lte: "is at most",
  gt: "is above",
  gte: "is at least",
  isEmpty: "is not set",
  isNotEmpty: "is set"
}

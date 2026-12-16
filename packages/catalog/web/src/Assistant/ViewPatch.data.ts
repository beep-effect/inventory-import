/**
 * The words the list of applied changes uses for a filter's comparison and a clear.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { ClearChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import type { ViewOperator } from "@inventory/catalog-contract/Assistant/values/ViewOperator.value"

/**
 * Each comparison an assistant filter may use, in words.
 *
 * @category constants
 */
export const operatorWords: R.ReadonlyRecord<ViewOperator, string> = {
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

/**
 * The parts of a view the assistant can clear, in the words the person sees.
 *
 * @category constants
 */
export const clearedWords: R.ReadonlyRecord<ClearChange["what"], string> = {
  Everything: "Cleared the search, the filters, the order and the hidden columns",
  Sorting: "Cleared the order",
  Filters: "Cleared the filters",
  Search: "Cleared the search",
  Columns: "Cleared the columns"
}

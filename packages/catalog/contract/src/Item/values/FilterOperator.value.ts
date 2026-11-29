// The comparisons the data table kit can ask a filter for.
import { LiteralKit } from "@beep/schema/LiteralKit"

/** The comparisons the data table kit can ask for. Which of them a column honours depends on its variant. */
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
]).annotate({ description: "The comparisons the data table kit can ask for" })
/** The decoded value of `FilterOperator`: the comparisons the data table kit can ask for. */
export type FilterOperator = typeof FilterOperator.Type

/**
 * The comparisons' names as an address writes them.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { ConditionOperator } from "@beep/table-schema/Condition"

/**
 * Each comparison's name in the address: today's (`data-table-utils.ts` `FILTER_OPERATORS`), then the additions'.
 *
 * @category constants
 */
export const operatorNames: R.ReadonlyRecord<ConditionOperator, string> = {
  Is: "eq",
  IsNot: "neq",
  Contains: "ilike",
  DoesNotContain: "not.ilike",
  Lt: "lt",
  Lte: "lte",
  Gt: "gt",
  Gte: "gte",
  Between: "between",
  IsAnyOf: "in",
  IsNoneOf: "not.in",
  IsNotSet: "is.empty",
  IsSet: "not.is.empty",
  StartsWith: "starts",
  EndsWith: "ends",
  HasAnyOf: "has",
  HasAllOf: "has.all",
  HasNoneOf: "not.has"
}

/**
 * The comparisons in the order the filter menu lists them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as R from "effect/Record"

import type { ConditionKind, ConditionOperator } from "@beep/table-schema/Condition"

/**
 * The comparisons each kind of column offers, in today's order (`data-table-utils.ts`'s lists per variant), then the
 * additions after them: "starts with" and "ends with" on text, and a list's "has any of", "has all of" and "has none
 * of" (today's table filters no list).
 *
 * @category constants
 */
export const operatorOrder = {
  Text: ["Contains", "DoesNotContain", "Is", "IsNot", "IsNotSet", "IsSet", "StartsWith", "EndsWith"],
  Number: ["Is", "IsNot", "Lt", "Lte", "Gt", "Gte", "Between", "IsNotSet", "IsSet"],
  Date: ["Is", "IsNot", "Lt", "Gt", "Lte", "Gte", "Between", "IsNotSet", "IsSet"],
  Select: ["IsAnyOf", "IsNoneOf", "Is", "IsNot", "IsNotSet", "IsSet"],
  Boolean: ["Is", "IsNot"],
  List: ["HasAnyOf", "HasAllOf", "HasNoneOf", "IsNotSet", "IsSet"],
  Fields: ["IsNotSet", "IsSet"]
} as const satisfies R.ReadonlyRecord<ConditionKind, A.NonEmptyReadonlyArray<ConditionOperator>>

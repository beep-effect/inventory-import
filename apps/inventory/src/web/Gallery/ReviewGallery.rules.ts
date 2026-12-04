/**
 * Recheck a monthly quantity while retaining the spelling supplied by the file.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Problem } from "@inventory/review/Region/values/Problem.value"

import { MonthComparison } from "./values/MonthComparison.value.ts"

const readMonthComparison = S.decodeOption(MonthComparison)

/**
 * The problem shown for a negative monthly stock count.
 *
 * @category getters
 */
export const belowZero: {
  /**
   * Data-last: choose the month, then check its stock cell.
   *
   * **Example** (Ignoring surrounding spaces when checking a count)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { belowZero } from "./ReviewGallery.rules.ts"
   *
   * O.isSome(belowZero("Feb")(" -2 "))
   * // => true
   * ```
   */
  (month: string): (onHand: string) => O.Option<Problem>
  /**
   * Data-first: check the stock cell for the named month.
   *
   * **Example** (Passing a zero balance)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { belowZero } from "./ReviewGallery.rules.ts"
   *
   * O.isNone(belowZero("0", "Jan"))
   * // => true
   * ```
   */
  (onHand: string, month: string): O.Option<Problem>
} = dual(2, (onHand: string, month: string): O.Option<Problem> =>
  O.exists(readMonthComparison(onHand), Str.startsWith("-"))
    ? Problem.makeOption({
        kind: "below",
        answer: { kind: "Type", column: "onHand" },
        reason: O.some(`On hand "${onHand}" for ${month} is below zero.`)
      })
    : O.none()
)

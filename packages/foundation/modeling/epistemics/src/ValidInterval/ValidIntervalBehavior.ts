/**
 * Whether a valid-time interval holds at an instant.
 *
 * **Details**
 *
 * The interval is half-open, so adjacent versions never both hold at their shared boundary.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { ValidIntervalView } from "./ValidIntervalModel.schema.ts"

/**
 * Whether the fact a valid-time interval describes holds at an instant.
 *
 * **Details**
 *
 * `validFrom` is included and `validTo` is excluded, so adjacent versions never both hold at their shared boundary.
 * An absent `validTo` holds at every instant from `validFrom` on. Any value with the valid-time fields is accepted,
 * including entities that spread them.
 *
 * @category predicates
 */
export const holdsAt: {
  /**
   * Data-last: the instant first, for a pipe.
   *
   * **Example** (Checking the excluded upper bound in a pipe)
   *
   * ```ts
   * import { holdsAt } from "@beep/epistemics/ValidInterval/ValidIntervalBehavior"
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * const interval = { validFrom: DateTime.makeUnsafe(1_000), validTo: O.some(DateTime.makeUnsafe(2_000)) }
   * pipe(interval, holdsAt(DateTime.makeUnsafe(2_000))) // => false
   * ```
   */
  (at: DateTime.Utc): (interval: ValidIntervalView) => boolean
  /**
   * Data-first: the interval and the instant.
   *
   * **Example** (Checking the included lower bound)
   *
   * ```ts
   * import { holdsAt } from "@beep/epistemics/ValidInterval/ValidIntervalBehavior"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const interval = { validFrom: DateTime.makeUnsafe(1_000), validTo: O.some(DateTime.makeUnsafe(2_000)) }
   * holdsAt(interval, DateTime.makeUnsafe(1_000)) // => true
   * ```
   */
  (interval: ValidIntervalView, at: DateTime.Utc): boolean
} = dual(
  2,
  (interval: ValidIntervalView, at: DateTime.Utc): boolean =>
    DateTime.isLessThanOrEqualTo(interval.validFrom, at) &&
    !O.exists(interval.validTo, DateTime.isLessThanOrEqualTo(at))
)

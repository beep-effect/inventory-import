/**
 * Whether a record was the current belief as of an instant.
 *
 * **Details**
 *
 * The interval is half-open, so a superseded row and its replacement are never both current at the moment of
 * replacement.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { KnowledgeIntervalView } from "./KnowledgeIntervalModel.schema.ts"

/**
 * Whether a record was the current belief as of an instant.
 *
 * **Details**
 *
 * `recordedAt` is included and `expiredAt` is excluded. An absent `expiredAt` is current from `recordedAt` on. Any
 * value with the transaction-time fields is accepted, including entities that spread them.
 *
 * @category predicates
 */
export const knownAt: {
  /**
   * Data-last: the instant first, for a pipe.
   *
   * **Example** (Checking the excluded upper bound in a pipe)
   *
   * ```ts
   * import { knownAt } from "@beep/epistemics/KnowledgeInterval/KnowledgeIntervalBehavior"
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * const interval = { expiredAt: O.some(DateTime.makeUnsafe(2_000)), recordedAt: DateTime.makeUnsafe(1_000) }
   * pipe(interval, knownAt(DateTime.makeUnsafe(2_000))) // => false
   * ```
   */
  (asOf: DateTime.Utc): (interval: KnowledgeIntervalView) => boolean
  /**
   * Data-first: the interval and the instant.
   *
   * **Example** (Checking an instant before expiry)
   *
   * ```ts
   * import { knownAt } from "@beep/epistemics/KnowledgeInterval/KnowledgeIntervalBehavior"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const interval = { expiredAt: O.some(DateTime.makeUnsafe(2_000)), recordedAt: DateTime.makeUnsafe(1_000) }
   * knownAt(interval, DateTime.makeUnsafe(1_999)) // => true
   * ```
   */
  (interval: KnowledgeIntervalView, asOf: DateTime.Utc): boolean
} = dual(
  2,
  (interval: KnowledgeIntervalView, asOf: DateTime.Utc): boolean =>
    DateTime.isLessThanOrEqualTo(interval.recordedAt, asOf) &&
    !O.exists(interval.expiredAt, DateTime.isLessThanOrEqualTo(asOf))
)

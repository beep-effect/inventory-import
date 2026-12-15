/**
 * The valid-time predicates claim owners share.
 *
 * **Details**
 *
 * An unknown valid time is a value, and no as-of-valid-time read selects it.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import { constFalse, dual } from "effect/Function"

import { holdsAt } from "../ValidInterval/ValidIntervalBehavior.ts"
import { ValidTime } from "./ClaimModel.ts"

/**
 * Whether a claim's valid time covers an instant; `Unknown` never does.
 *
 * **Details**
 *
 * An `Interval` valid time is half-open: its start is included and its end excluded.
 *
 * @category predicates
 */
export const validAt: {
  /**
   * Data-last: the instant first, for a pipe.
   *
   * **Example** (Unknown valid time is never selected in a pipe)
   *
   * ```ts
   * import { validAt } from "@beep/epistemics/Claim/ClaimBehavior"
   * import { ValidTime } from "@beep/epistemics/Claim/ClaimModel"
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   *
   * pipe(ValidTime.cases.Unknown.make({}), validAt(DateTime.makeUnsafe(0))) // => false
   * ```
   */
  (at: DateTime.Utc): (validTime: ValidTime) => boolean
  /**
   * Data-first: the valid time and the instant.
   *
   * **Example** (Unknown valid time is never selected)
   *
   * ```ts
   * import { validAt } from "@beep/epistemics/Claim/ClaimBehavior"
   * import { ValidTime } from "@beep/epistemics/Claim/ClaimModel"
   * import * as DateTime from "effect/DateTime"
   *
   * validAt(ValidTime.cases.Unknown.make({}), DateTime.makeUnsafe(0)) // => false
   * ```
   */
  (validTime: ValidTime, at: DateTime.Utc): boolean
} = dual(2, (validTime: ValidTime, at: DateTime.Utc): boolean =>
  ValidTime.match(validTime, { Unknown: constFalse, Interval: (interval) => holdsAt(interval, at) })
)

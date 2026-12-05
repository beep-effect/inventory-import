/**
 * What is left of an organization's day of model calls, worked out once from `AllowanceToday`'s state and today's UTC
 * midnight, so the server and a screen read the same number. Not on the view: the view moves only when a call is
 * taken, so a state from an earlier day says nothing of today, and its `computed` sees no clock. The one thing not to
 * break: a state of an earlier day is a full day left, never what that day left; a state of a later day (the host's
 * clock ahead of the reader's, right at midnight) is what that day left, as `decide` counts it.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"

import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"

import type { AllowanceTodayState } from "./AllowanceToday.view.ts"

/**
 * How many of the day's calls are left on `today` (a UTC midnight from `dayOf`): all of them when the state's day is
 * earlier than today, what the state's day left when it is today or later, and none below zero.
 *
 * @category getters
 */
export const leftOn: {
  /**
   * Data-last. Use one current UTC day to read saved states.
   *
   * **Example** (Read a full allowance when the stored day has passed)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
   *
   * import { leftOn } from "./AllowanceLeft.rules.ts"
   *
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   * const state = AllowanceTodayState.make({ day, taken: 17 })
   *
   * const nextDay = DateTime.makeUnsafe("2026-12-02T00:00:00Z")
   *      const leftTomorrow = leftOn(nextDay)
   *
   *      leftTomorrow(state)
   *      // => 40
   * ```
   */
  (today: DateTime.Utc): (state: AllowanceTodayState) => number
  /**
   * Data-first. Compare the stored day and the current day at once.
   *
   * **Example** (Count today's remaining calls)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   *
   * import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
   *
   * import { leftOn } from "./AllowanceLeft.rules.ts"
   *
   * const day = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
   * const state = AllowanceTodayState.make({ day, taken: 17 })
   *
   * leftOn(state, day)
   *      // => 23
   * ```
   */
  (state: AllowanceTodayState, today: DateTime.Utc): number
} = dual(2, (state: AllowanceTodayState, today: DateTime.Utc): number =>
  DateTime.isGreaterThanOrEqualTo(state.day, today) ? Math.max(0, dailyModelCalls - state.taken) : dailyModelCalls
)

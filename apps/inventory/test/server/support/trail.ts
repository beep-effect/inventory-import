/**
 * The Activity trail as a test waits for it: read again, the test clock moved on each time, until it holds what the
 * test looks for. A confirm or take-back the catalog's model took is said by the model's `ImportBatches`, which writes
 * its line once the items are written or the walk is recorded, after the press has answered. The one thing not to
 * break: a test reads a line of the model's only through this wait, never once straight after the press.
 *
 * @packageDocumentation
 */

import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"

import type { Activity } from "@inventory/kernel/Activity"

/**
 * The trail `read` answers, read again until `holds` says it holds what the test looks for
 *
 * **When to use**
 *
 * After a confirm or take-back the catalog's model took, before a test looks for its line in Activity.
 *
 * **Details**
 *
 * Each read moves the test clock on 25 milliseconds first, so the model's deliveries run; it gives up after 2,000
 * reads and fails the test, saying the trail never held the line.
 *
 * **Gotchas**
 *
 * `holds` decides when to stop, so it must also hold for the trail the test then checks: a test that counts lines
 * waits for the count, not for the first line.
 *
 * ```ts broken
 * // A take-back's line, once the model's walk is recorded.
 * const trail = yield* trailHolding({
 *   read: client.activity.recent().pipe(marcus),
 *   holds: (lines) => A.some(lines, (line) => line.action === "TookBackAnImport")
 * })
 * ```
 *
 * @category testing
 */
export const trailHolding = Effect.fnUntraced(function* <E, R>(input: {
  readonly read: Effect.Effect<ReadonlyArray<Activity>, E, R>
  readonly holds: (trail: ReadonlyArray<Activity>) => boolean
}): Effect.fn.Return<ReadonlyArray<Activity>, E, R> {
  const trail = yield* Effect.andThen(TestClock.adjust("25 millis"), input.read).pipe(
    Effect.repeat({ until: input.holds, times: 2000 })
  )
  assertTrue(input.holds(trail), "expected the Activity trail to hold the line the model keeps")
  return trail
})

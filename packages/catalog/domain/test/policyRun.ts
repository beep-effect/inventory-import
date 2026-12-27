/**
 * A policy schedules a saga and returns without awaiting its result. A test that observes only the start
 * can leave both the status and the result pending.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"

import type * as Saga from "@alchemy.run/domain/Saga"

/**
 * Give a policy a handle to a pending run.
 *
 * @category test helpers
 */
export const runOf = (executionId: string): Saga.Run<never, never> => ({
  executionId,
  status: Effect.never,
  result: Effect.never,
  signal: () => Effect.void,
  interrupt: Effect.void
})

/**
 * Advance retry delays until the story finishes.
 *
 * **When to use**
 *
 * Use for every story that runs a policy, or a saga whose steps are tried again. Without it, one that cannot go through
 * sleeps on a clock nobody moves, and the story runs out of time in place of saying what is wrong.
 *
 * **Details**
 *
 * Computing a command fingerprint can take real time before the first retry starts, so a fixed number of ticks can run
 * out before a policy sleeps. Story.advance controls durable deadlines separately.
 *
 * @category test helpers
 */
export const runWithRetries = <E>(story: Effect.Effect<void, E>) =>
  story.pipe(Effect.raceFirst(Effect.forever(TestClock.adjust("1 second"))))

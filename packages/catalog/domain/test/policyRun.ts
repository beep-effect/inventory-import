/**
 * A policy schedules a saga and returns without awaiting its result. A test that observes only the start
 * can leave both the status and the result pending.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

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

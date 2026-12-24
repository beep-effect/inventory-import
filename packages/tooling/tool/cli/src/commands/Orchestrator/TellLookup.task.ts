/**
 * Bounds the read-only checks before an orchestrator tell. A stalled CLI must release the pass so later owners
 * can be told and successful deliveries recorded. The send itself may already have reached its thread when
 * interrupted, so it never uses this timeout.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"

import { ToolCleanup } from "../../Repo.service.ts"

/**
 * Time allowed for one pull request or pending request lookup, including any fallback CLI calls.
 *
 * @category constants
 */
export const TELL_LOOKUP_LIMIT = Duration.seconds(10)

/**
 * Stops a timed-out lookup even if its process ignores SIGTERM. The caller supplies its usual failure type.
 *
 * @category programs
 */
export const tellLookup = <A, E>(ask: {
  readonly read: Effect.Effect<A, E>
  readonly timedOut: (seconds: number) => E
}): Effect.Effect<A, E> =>
  ask.read.pipe(
    Effect.provideService(ToolCleanup, { forceKillAfter: Duration.zero }),
    Effect.timeoutOrElse({
      duration: TELL_LOOKUP_LIMIT,
      orElse: () => Effect.fail(ask.timedOut(Duration.toSeconds(TELL_LOOKUP_LIMIT)))
    })
  )

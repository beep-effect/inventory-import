/**
 * A limit on the whole time a command takes, asked before each of its reads: once it is spent no read starts, and a
 * read still running at the end is stopped. A command that keeps each read as it ends loses only the reads stopped.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { ToolCleanup } from "../../Repo.service.ts"

/** The part of the time in which a read may start; the rest is left for the reads running to end. */
const startingShare = 0.85

/**
 * The time a command has left, as its reads ask for it.
 *
 * @category models
 */
export interface TimeLimit {
  /** Makes a read when one may still start: none when it may not, or when the time ended before the read did. */
  readonly run: <A, E, R>(read: Effect.Effect<A, E, R>) => Effect.Effect<O.Option<A>, E, R>
}

/**
 * No limit: every read is made and ends.
 *
 * @category constants
 */
export const noLimit: TimeLimit = { run: (read) => Effect.asSome(read) }

/**
 * A limit that counts from now.
 *
 * **Details**
 *
 * Reads start in the first 85% of the time and are stopped at its end, with the process each one runs killed two
 * seconds after it is asked to stop.
 *
 * **Gotchas**
 *
 * Work that never yields cannot be stopped, so a caller still needs a limit outside the process.
 *
 * @category constructors
 */
export const timeLimit = Effect.fn("TimeLimit.timeLimit")(function* (
  within: Duration.Duration
): Effect.fn.Return<TimeLimit> {
  const started = yield* DateTime.now
  const lastStart = DateTime.addDuration(started, Duration.times(within, startingShare))
  const end = DateTime.addDuration(started, within)
  const run: TimeLimit["run"] = Effect.fnUntraced(function* <A, E, R>(
    read: Effect.Effect<A, E, R>
  ): Effect.fn.Return<O.Option<A>, E, R> {
    const now = yield* DateTime.now
    if (DateTime.isGreaterThanOrEqualTo(now, lastStart)) return O.none()
    return yield* read.pipe(
      Effect.provideService(ToolCleanup, { forceKillAfter: Duration.seconds(2) }),
      Effect.timeoutOption(DateTime.distance(now, end))
    )
  })
  return { run }
})

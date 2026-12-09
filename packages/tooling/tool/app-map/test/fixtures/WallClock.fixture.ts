/**
 * Waiting on the wall clock in a browser trial. `it.effect` runs a test on the test clock, but the browser and the
 * fixture servers run on the wall clock: a pause that lets the browser act, or a limit on how long it may take, must
 * pass in real time.
 *
 * @packageDocumentation
 */

import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"

/** Run an effect on the live clock, whichever clock the fiber has: its sleeps and timeouts pass in real time. */
export const onWallClock = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  effect.pipe(Effect.provideService(Clock.Clock, Clock.Clock.defaultValue()))

/** Sleep for `ms` milliseconds of real time. */
export const wallClock = (ms: number): Effect.Effect<void> => Duration.millis(ms).pipe(Effect.sleep, onWallClock)

/**
 * Moving the test clock while a handler waits for the model. A handler polls on the test's clock and the model's
 * deliveries need turns of the database, so a test that only awaited the handler would never end.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as SqlClient from "effect/sql/SqlClient"
import * as TestClock from "effect/testing/TestClock"

/** Runs `effect` while the clock moves on by 25 ms at a time, with a read of the database between. */
export const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R | SqlClient.SqlClient> =>
  Effect.flatMap(SqlClient.SqlClient, (sql) =>
    Effect.raceFirst(
      effect,
      TestClock.adjust("25 millis").pipe(Effect.andThen(sql`SELECT 1`.pipe(Effect.orDie)), Effect.forever)
    )
  )

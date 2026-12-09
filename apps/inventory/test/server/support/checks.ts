/**
 * Writing a row straight to D1 and reading whether a CHECK of its table refused it: the one failure the table-check
 * properties count as a refusal.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Str from "effect/String"
import type * as SqlError from "effect/sql/SqlError"

/** Whether D1 says a CHECK of the table refused the row: the only failure these properties count as a refusal. */
const refusedByCheck = (error: SqlError.SqlError) => Str.includes("CHECK constraint failed")(String(error.reason.cause))

/**
 * Runs one write and says whether the table took it: `false` when a CHECK refused the row. Any other failure says
 * nothing about the row (once, in `bun run check:full` on a loaded machine, a copy with a valid cost failed and the
 * same input passed on replay), so the write is tried again, twice at most, and a failure that stays fails the test
 * with D1's own words, never as a refusal.
 *
 * @category combinators
 */
export const held = <R>(write: Effect.Effect<unknown, SqlError.SqlError, R>) =>
  write.pipe(
    Effect.retry({ times: 2, while: (error) => !refusedByCheck(error) }),
    Effect.as(true),
    Effect.catchIf(refusedByCheck, () => Effect.succeed(false)),
    Effect.orDie
  )

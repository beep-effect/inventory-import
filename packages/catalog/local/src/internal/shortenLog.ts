/**
 * Keeps the database quick to open again. The reserve makes room for one opening, and an opening repeats the log of
 * everything stored since the tables were last written to their own files.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { DatabaseShape } from "@beep/pglite/Database"

/**
 * Shortens the log after something was stored. What was stored stays so when this fails.
 *
 * @category programs
 */
export const shortenLog = (db: DatabaseShape): Effect.Effect<void> =>
  db.shortenLog.pipe(
    Effect.ignoreCause({ log: "Debug", message: "The log could not be shortened. The next change tries again" })
  )

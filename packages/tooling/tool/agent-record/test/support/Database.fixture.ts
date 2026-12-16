/**
 * A SQLite database a capture test writes its source rows into, opened for the test's scope.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as Effect from "effect/Effect"

/** The database at `file`, created when it is not there, and closed when the test's scope ends. */
export const databaseFixture = (file: string) =>
  Effect.acquireRelease(
    Effect.sync(() => new DatabaseSync(file)),
    (db) => Effect.sync(() => db.close())
  )

/**
 * A database that cannot be reached, for the host's tests of what a store does then: every SQL statement and every D1
 * batch fails with the same error, and nothing of a batch is stored.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import * as Reactivity from "effect/reactivity/Reactivity"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlError from "effect/sql/SqlError"
import * as Statement from "effect/sql/Statement"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"

/** What the database says when it is down: never on the wire, only in the log. */
export const down = new Error("D1_ERROR: the database is unavailable")

/** Every statement's answer when the database is down. */
const sqlDown = () => Effect.fail(SqlError.SqlError.make({ reason: SqlError.UnknownError.make({ cause: down }) }))

/** A `SqlClient` whose every statement fails, as D1 does when it cannot be reached. */
export const failingSql = Layer.effect(
  SqlClient.SqlClient,
  SqlClient.make({
    acquirer: Effect.succeed({
      execute: sqlDown,
      executeRaw: sqlDown,
      executeStream: () => Stream.empty,
      executeValues: sqlDown,
      executeValuesUnprepared: sqlDown,
      executeUnprepared: sqlDown
    }),
    compiler: Statement.makeCompilerSqlite(),
    driver: "test",
    spanAttributes: []
  })
).pipe(Layer.provide(Reactivity.layer))

/** A `D1` whose every statement and batch fails in SQL: nothing of a batch is stored. */
export const failingD1 = Layer.sync(D1, () => {
  const run: D1Shape["run"] = () => Effect.fail(D1Error.atExecution(down))
  const batch: D1Shape["batch"] = () => Effect.fail(D1Error.atExecution(down))
  return D1.of({ run, batch })
})

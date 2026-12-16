/**
 * Query a prepared Witness snapshot with DuckDB's external access disabled.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"

import { DuckDBInstance, StatementType } from "@duckdb/node-api"

import type { WitnessSqlShape } from "@beep/agent-record-model/WitnessSql"
import { WitnessSql, WitnessSqlRefused, WitnessSqlResult } from "@beep/agent-record-model/WitnessSql"

const limit = 200
const refuse = (reason: string) => WitnessSqlRefused.make({ reason })
const unavailable = () => refuse("The Witness snapshot could not be opened.")
const unreadable = () => refuse("DuckDB could not run a read-only SELECT. Check the SQL and name only Witness tables.")

/**
 * Open a fresh read-only connection for each statement.
 *
 * **Details**
 *
 * The server supplies the path to a snapshot containing only rows it may serve.
 *
 * @category constructors
 */
export const witnessSqlLayer = (snapshot: string) => {
  const query: WitnessSqlShape["query"] = Effect.fn("WitnessSql.query")(function* ({
    sql
  }): Effect.fn.Return<WitnessSqlResult, WitnessSqlRefused, Scope.Scope> {
    const database = yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: () =>
          DuckDBInstance.create(snapshot, {
            access_mode: "READ_ONLY",
            allow_unsigned_extensions: "false",
            autoinstall_known_extensions: "false",
            autoload_known_extensions: "false",
            enable_external_access: "false",
            lock_configuration: "true",
            max_temp_directory_size: "0B",
            memory_limit: "128MB",
            threads: "1"
          }),
        catch: unavailable
      }),
      (instance) => Effect.sync(() => instance.closeSync())
    )
    const connection = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: () => database.connect(), catch: unavailable }),
      (connection) => Effect.sync(() => connection.closeSync())
    )
    const statements = yield* Effect.tryPromise({ try: () => connection.extractStatements(sql), catch: unreadable })
    if (statements.count !== 1) return yield* refuse("Send exactly one read-only SELECT statement.")
    const statement = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: () => statements.prepare(0), catch: unreadable }),
      (prepared) => Effect.sync(() => prepared.destroySync())
    )
    if (statement.statementType !== StatementType.SELECT) return yield* refuse("Only read-only SELECT is allowed.")
    const result = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: () => statement.streamAndReadUntil(limit + 1), catch: unreadable }),
      (reader) => Effect.sync(() => reader.closeSync())
    )
    return WitnessSqlResult.make({
      columns: result.columnNames(),
      rows: A.take(result.getRowsJson(), limit),
      truncated: result.currentRowCount > limit
    })
  }, Effect.scoped)
  return Layer.succeed(WitnessSql)({ query })
}

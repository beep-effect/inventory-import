/**
 * Materialize the Witness rows a machine's enrollment allows before accepting client SQL.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { DuckDBInstance } from "@duckdb/node-api"

import type { RepositoryName } from "@beep/agent-record-model/Common"
import { WitnessTable } from "@beep/agent-record-model/Witness"
import { WitnessSqlRefused } from "@beep/agent-record-model/WitnessSql"

const unavailable = () => WitnessSqlRefused.make({ reason: "Could not prepare the enrolled Witness tables." })

/**
 * Build a disposable DuckDB snapshot from local Parquet partitions commissioned by a rebuild.
 *
 * **Details**
 *
 * Include a child row only when its session key resolves exclusively to the selected repository. The rebuild
 * scopes unread partitions by captured source, since those rows carry no session key. The caller supplies the
 * authorized repository partition directory and owns the private output directory and its lifetime.
 *
 * @category programs
 */
export const materializeWitnessSnapshot = Effect.fn("WitnessSql.materialize")(function* (input: {
  readonly source: string
  readonly target: string
  readonly repository: RepositoryName
}): Effect.fn.Return<void, WitnessSqlRefused, Scope.Scope | FileSystem.FileSystem> {
  const database = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        DuckDBInstance.create(input.target, {
          autoinstall_known_extensions: "false",
          autoload_known_extensions: "false",
          threads: "1"
        }),
      catch: unavailable
    }),
    (db) => Effect.sync(() => db.closeSync())
  )
  const connection = yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => database.connect(), catch: unavailable }),
    (c) => Effect.sync(() => c.closeSync())
  )
  const fs = yield* FileSystem.FileSystem
  const generation = yield* fs.realPath(input.source).pipe(Effect.mapError(unavailable))
  const directory = pipe(generation, Str.replace(/\[/g, "[[]"), Str.replace(/\?/g, "[?]"), Str.replace(/\*/g, "[*]"))
  const sessionGlob = `${directory}/session/date=*/*.parquet`
  const sessions = yield* Effect.tryPromise({
    try: () => connection.runAndReadAll("SELECT file FROM glob(?) LIMIT 1", [sessionGlob]),
    catch: unavailable
  })
  if (sessions.currentRowCount === 0) {
    return yield* WitnessSqlRefused.make({ reason: "No Witness sessions are available. Rebuild the record first." })
  }
  const run = ({ statement, parameters }: { readonly statement: string; readonly parameters: ReadonlyArray<string> }) =>
    Effect.tryPromise({ try: () => connection.run(statement, [...parameters]), catch: unavailable }).pipe(
      Effect.tap((result) => Effect.sync(() => result.closeSync())),
      Effect.asVoid
    )
  const sessionRead = "read_parquet(?, hive_partitioning=true, union_by_name=true)"
  const allowed = `COALESCE(repository = ?, false)`
  yield* run({
    statement: `CREATE TABLE session AS SELECT * FROM ${sessionRead} WHERE ${allowed}`,
    parameters: [sessionGlob, input.repository]
  })
  yield* run({
    statement: `CREATE TEMP TABLE permitted_sessions AS SELECT session FROM ${sessionRead} GROUP BY session HAVING bool_and(${allowed})`,
    parameters: [sessionGlob, input.repository]
  })
  for (const table of WitnessTable.literals) {
    if (table === WitnessTable.Enum.session) continue
    const pattern = `${directory}/${table}/date=*/*.parquet`
    const files = yield* Effect.tryPromise({
      try: () => connection.runAndReadAll("SELECT file FROM glob(?) LIMIT 1", [pattern]),
      catch: unavailable
    })
    if (files.currentRowCount === 0) continue
    const predicate =
      table === WitnessTable.Enum.unread
        ? "true"
        : "EXISTS (SELECT 1 FROM permitted_sessions AS permitted WHERE permitted.session = child.session)"
    yield* run({
      statement: `CREATE TABLE "${table}" AS SELECT child.* FROM ${sessionRead} AS child WHERE ${predicate}`,
      parameters: [pattern]
    })
  }
}, Effect.scoped)

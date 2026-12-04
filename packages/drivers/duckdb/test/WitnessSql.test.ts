/**
 * Exercise the SQL boundary against a database with only invented rows.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertEquals } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { DuckDBInstance } from "@duckdb/node-api"

import { RepositoryName } from "@beep/agent-record-model/Common"
import type { WitnessSqlRefused } from "@beep/agent-record-model/WitnessSql"
import { WitnessSql, WitnessSqlRequest } from "@beep/agent-record-model/WitnessSql"
import { materializeWitnessSnapshot } from "@beep/duckdb/WitnessSnapshot"
import { witnessSqlLayer } from "@beep/duckdb/WitnessSql"

type Services = FileSystem.FileSystem | Path.Path | Scope.Scope

layer(NodeServices.layer)("Witness SQL", (it) => {
  it.effect(
    "returns read-only SELECT rows and refuses mutations and external files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | WitnessSqlRefused, Services> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const temp = yield* fs.makeTempDirectoryScoped()
      const snapshot = path.join(temp, "witness.duckdb")
      const marker = path.join(temp, "outside.csv")
      const output = path.join(temp, "output.csv")
      yield* fs.writeFileString(marker, "value\nsynthetic-marker\n")

      yield* Effect.scoped(
        Effect.gen(function* () {
          const instance = yield* Effect.acquireRelease(
            Effect.promise(() => DuckDBInstance.create(snapshot)),
            (db) => Effect.sync(() => db.closeSync())
          )
          const connection = yield* Effect.acquireRelease(
            Effect.promise(() => instance.connect()),
            (c) => Effect.sync(() => c.closeSync())
          )
          const created = yield* Effect.promise(() =>
            connection.run("CREATE TABLE session AS SELECT 'invented/example' AS repository")
          )
          yield* Effect.sync(() => created.closeSync())
        })
      )

      const sqlContext = yield* Layer.build(witnessSqlLayer(snapshot))
      const sql = Context.get(sqlContext, WitnessSql)
      const run = (text: string) => sql.query(WitnessSqlRequest.make({ sql: text }))
      const read = yield* run("WITH repo AS (SELECT repository FROM session) SELECT repository FROM repo;")
      assertEquals(read.columns, ["repository"])
      assertEquals(read.rows, [["invented/example"]])
      assertEquals(read.truncated, false)
      for (const statement of [
        "INSERT INTO session VALUES ('invented/other')",
        "DELETE FROM session",
        `COPY session TO '${output}'`,
        `ATTACH '${path.join(temp, "other.duckdb")}'`,
        "SELECT repository FROM session; DELETE FROM session",
        `SELECT * FROM read_csv('${marker}')`
      ]) {
        const refused = yield* Effect.result(run(statement))
        assertEquals(Result.isFailure(refused), true)
      }
      const stillThere = yield* run("SELECT repository FROM session")
      assertEquals(stillThere.rows, read.rows)
      const page = yield* run("SELECT * FROM range(201)")
      assertEquals(page.rows.length, 200)
      assertEquals(page.truncated, true)
      const written = yield* fs.exists(output)
      assertEquals(written, false)
    })
  )
  it.effect(
    "filters child rows through their sessions and reads scoped unread partitions",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | WitnessSqlRefused | S.SchemaError,
      Services
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const temp = yield* fs.makeTempDirectoryScoped()
      const tables = path.join(temp, "tables")
      const snapshot = path.join(temp, "witness.duckdb")
      yield* Effect.scoped(
        Effect.gen(function* () {
          const instance = yield* Effect.acquireRelease(
            Effect.promise(() => DuckDBInstance.create()),
            (db) => Effect.sync(() => db.closeSync())
          )
          const connection = yield* Effect.acquireRelease(
            Effect.promise(() => instance.connect()),
            (c) => Effect.sync(() => c.closeSync())
          )
          const queries = [
            [
              "session",
              `SELECT struct_pack(harness := 'claude-code', sessionId := id) AS session, repository
              FROM (VALUES ('a', 'invented/example'), ('b', 'invented/other'),
                ('c', 'invented/example'), ('c', 'invented/other')) AS evidence(id, repository)`
            ],
            [
              "turn",
              `SELECT struct_pack(harness := 'claude-code', sessionId := id) AS session, id
              FROM (VALUES ('a'), ('b'), ('c'), ('unknown')) AS events(id)`
            ],
            ["unread", "SELECT 'unknown' AS file"]
          ] as const
          for (const [table, statement] of queries) {
            const folder = path.join(tables, table, "date=2031-01-01")
            yield* fs.makeDirectory(folder, { recursive: true })
            const result = yield* Effect.promise(() =>
              connection.run(`COPY (${statement}) TO (?) (FORMAT PARQUET)`, [path.join(folder, "part.parquet")])
            )
            yield* Effect.sync(() => result.closeSync())
          }
        })
      )
      const repo = yield* S.decodeEffect(RepositoryName)("invented/example")
      yield* materializeWitnessSnapshot({ source: tables, target: snapshot, repository: repo })
      const context = yield* Layer.build(witnessSqlLayer(snapshot))
      const sql = Context.get(context, WitnessSql)
      const sessions = yield* sql.query(WitnessSqlRequest.make({ sql: "SELECT DISTINCT repository FROM session" }))
      const turns = yield* sql.query(WitnessSqlRequest.make({ sql: "SELECT id FROM turn" }))
      const unread = yield* sql.query(WitnessSqlRequest.make({ sql: "SELECT file FROM unread" }))
      assertEquals(sessions.rows, [["invented/example"]])
      assertEquals(turns.rows, [["a"]])
      assertEquals(unread.rows, [["unknown"]])
    })
  )
})

/**
 * Question the store's tables with DuckDB SQL, the layout trial 8 chose.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { DuckDBInstance } from "@duckdb/node-api"

import { withStatics } from "@beep/schema/SchemaUtils"

import { StoreError } from "./Store.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The tables `map validate` writes, each a JSON array in the tables folder, with the DuckDB type of each column
 *
 * @category constants
 */
export const tableColumns = {
  states: {
    graph: "VARCHAR",
    id: "VARCHAR",
    route: "VARCHAR",
    overlayRole: "VARCHAR",
    overlayName: "VARCHAR",
    tabs: "VARCHAR[]",
    links: "VARCHAR[]",
    seenAt: "VARCHAR"
  },
  transitions: { graph: "VARCHAR", fromState: "VARCHAR", toState: "VARCHAR", action: "VARCHAR" },
  components: {
    report: "VARCHAR",
    component: "VARCHAR",
    rule: "VARCHAR",
    variant: "VARCHAR",
    state: "VARCHAR",
    route: "VARCHAR",
    fiber: "VARCHAR",
    shot: "VARCHAR",
    shotSha256: "VARCHAR"
  },
  operations: { document: "VARCHAR", method: "VARCHAR", path: "VARCHAR", responses: "VARCHAR[]" },
  shapes: {
    name: "VARCHAR",
    operation: "VARCHAR",
    part: "VARCHAR",
    samples: "BIGINT",
    jsonSchema: "VARCHAR",
    effectSchema: "VARCHAR",
    schema: "VARCHAR"
  }
} as const

const quoted = (value: string) => `'${Str.replaceAll(value, "'", "''")}'`

const loadTable = (input: { readonly table: keyof typeof tableColumns; readonly folder: string }): string => {
  const types: R.ReadonlyRecord<string, string> = tableColumns[input.table]
  const columns = A.join(
    A.map(R.toEntries(types), ([name, type]) => `"${name}": ${quoted(type)}`),
    ", "
  )
  const file = quoted(`${input.folder}/${input.table}.json`)
  return `CREATE TABLE ${input.table} AS SELECT * FROM read_json(${file}, format = 'array', columns = {${columns}})`
}

const Rows = S.Record(S.String, S.Json).pipe(
  S.Array,
  S.fromJsonString,
  withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
)

/**
 * Run one SQL statement over the store's tables.
 *
 * @category services
 */
export interface StoreQueryShape {
  /**
   * Load the five tables of the folder into a private, in-memory DuckDB, shut every file and network access, then run
   * the statement and give its rows as JSON text.
   */
  readonly query: (input: { readonly tables: string; readonly sql: string }) => Effect.Effect<string, StoreError>
}

/**
 * DuckDB over the store's tables
 *
 * **Details**
 *
 * The statement sees the tables `states`, `transitions`, `components`, `operations` and `shapes` and nothing else:
 * once they are loaded, external access is turned off and the configuration locked, so it can neither read nor
 * write a file.
 *
 * @category services
 */
export class StoreQuery extends Context.Service<StoreQuery, StoreQueryShape>()($I.id("StoreQuery")) {
  /** Answer through `@duckdb/node-api`, one in-memory database a statement. */
  static readonly layer: Layer.Layer<StoreQuery> = Layer.sync(StoreQuery, () => {
    const query: StoreQueryShape["query"] = Effect.fn("StoreQuery.query")(function* ({
      tables,
      sql
    }): Effect.fn.Return<string, StoreError> {
      const failed = (message: string) => () => StoreError.make({ message })
      const rows = yield* Effect.scoped(
        Effect.gen(function* () {
          const db = yield* Effect.acquireRelease(
            Effect.tryPromise({
              try: () => DuckDBInstance.create(":memory:", { threads: "1" }),
              catch: failed("Could not open DuckDB")
            }),
            (instance) => Effect.sync(() => instance.closeSync())
          )
          const connection = yield* Effect.acquireRelease(
            Effect.tryPromise({ try: () => db.connect(), catch: failed("Could not open DuckDB") }),
            (open) => Effect.sync(() => open.closeSync())
          )
          yield* Effect.forEach(
            R.keys(tableColumns),
            (table) =>
              Effect.tryPromise({
                try: () => connection.run(loadTable({ table, folder: tables })),
                catch: failed(`Could not load the ${table} table from ${tables}; run map validate first`)
              }),
            { concurrency: 1, discard: true }
          )
          yield* Effect.forEach(
            ["SET enable_external_access = false", "SET lock_configuration = true"],
            (setting) =>
              Effect.tryPromise({
                try: () => connection.run(setting),
                catch: failed("Could not shut DuckDB's file access")
              }),
            { concurrency: 1, discard: true }
          )
          const reader = yield* Effect.tryPromise({
            try: () => connection.runAndReadAll(sql),
            catch: (cause) =>
              StoreError.make({ message: `The query failed: ${cause instanceof Error ? cause.message : "unknown"}` })
          })
          return reader.getRowObjectsJson()
        })
      )
      return yield* Rows.encodeEffect(rows).pipe(Effect.mapError(failed("The query's rows are not JSON")))
    })
    return StoreQuery.of({ query })
  })
}

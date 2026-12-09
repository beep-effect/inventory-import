/**
 * The two authentication stores of one stage, D1 and PostgreSQL, as the copy and the readback reach them.
 *
 * **Details**
 *
 * D1 is only read. PostgreSQL is read, and written once: every table in one transaction, refused before any write
 * when a table already holds a row, so a copy that fails leaves PostgreSQL as it found it and a second copy never
 * mixes two moments of D1. The SQL names only tables from `AuthStoreTable` and columns PostgreSQL's own catalogue
 * gave, which the schema allows only as plain identifiers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as S from "effect/Schema"

import type { Pool, PoolClient } from "pg"

import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import type { StoredRow } from "./AuthStoreCopy.rules.ts"
import type { AuthStoreTable } from "./AuthStoreCopy.schema.ts"
import { PostgresColumn, PostgresKind } from "./AuthStoreCopy.schema.ts"

/**
 * One table's rows, ready for PostgreSQL, with the columns they fill.
 *
 * @category models
 */
export interface CopiedTable {
  readonly table: AuthStoreTable
  readonly columns: ReadonlyArray<PostgresColumn>
  readonly rows: ReadonlyArray<Record<string, unknown>>
}

/**
 * What the copy and the readback ask of the two stores.
 *
 * @category models
 */
export interface AuthStoresShape {
  /** The names of a D1 table's columns. */
  readonly d1Columns: (table: AuthStoreTable) => Effect.Effect<ReadonlyArray<string>, CommandFailed>
  /** Every row of a D1 table, as stored. */
  readonly d1Rows: (table: AuthStoreTable) => Effect.Effect<ReadonlyArray<StoredRow>, CommandFailed>
  /** A PostgreSQL table's columns, from its catalogue. */
  readonly postgresColumns: (table: AuthStoreTable) => Effect.Effect<ReadonlyArray<PostgresColumn>, CommandFailed>
  /** Every row of a PostgreSQL table, the named columns only, each moment as ISO text in UTC. */
  readonly postgresRows: (input: {
    readonly table: AuthStoreTable
    readonly columns: ReadonlyArray<PostgresColumn>
  }) => Effect.Effect<ReadonlyArray<StoredRow>, CommandFailed>
  /** Writes every table in one transaction; refuses before writing when any of them already holds a row. */
  readonly copy: (tables: ReadonlyArray<CopiedTable>) => Effect.Effect<void, CommandFailed>
}

/**
 * Reads a D1 database: one statement and its parameters, answered as rows.
 *
 * @category models
 */
export type D1Read = (statement: {
  readonly sql: string
  readonly params: ReadonlyArray<string>
}) => Effect.Effect<ReadonlyArray<unknown>, CommandFailed>

const failed = (message: string) => CommandFailed.make({ message })

const decodeRows = S.decodeUnknownEffect(S.Array(S.Record(S.String, S.Unknown)))

const decodeColumns = S.decodeUnknownEffect(S.Array(PostgresColumn))

const encodeRows = UnknownValue.FromJson.encodeUnknownEffect

const quoted = (name: string) => `"${name}"`

/** A column as PostgreSQL's readback selects it: a moment as ISO text in UTC, any other value as stored. */
const selected = (column: PostgresColumn) =>
  PostgresKind.is.timestamp(column.kind)
    ? `to_char(${quoted(column.name)}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS ${quoted(column.name)}`
    : quoted(column.name)

const query = Effect.fn("AuthStores.query")(function* (input: {
  readonly client: Pool | PoolClient
  readonly sql: string
  readonly params: ReadonlyArray<unknown>
  readonly operation: string
}): Effect.fn.Return<ReadonlyArray<StoredRow>, CommandFailed> {
  const answer = yield* Effect.tryPromise({
    try: () => input.client.query(input.sql, [...input.params]),
    catch: () => failed(`PostgreSQL could not ${input.operation}.`)
  })
  return yield* decodeRows(answer.rows).pipe(
    Effect.mapError(() => failed(`PostgreSQL answered ${input.operation} with rows that are not records.`))
  )
})

/** Refuses when any table already holds a row, then writes them all in turn. Runs inside the open transaction. */
const writeAll = Effect.fn("AuthStores.writeAll")(function* (input: {
  readonly client: PoolClient
  readonly tables: ReadonlyArray<CopiedTable>
}): Effect.fn.Return<void, CommandFailed> {
  const { client, tables } = input
  const held = yield* Effect.forEach(
    tables,
    ({ table }) =>
      query({
        client,
        sql: `SELECT 1 FROM ${quoted(table)} LIMIT 1`,
        params: [],
        operation: `read whether ${table} is empty`
      }).pipe(Effect.map((rows) => (A.isReadonlyArrayNonEmpty(rows) ? [table] : []))),
    { concurrency: 1 }
  )
  const holding = A.flatten(held)
  if (A.isReadonlyArrayNonEmpty(holding))
    return yield* failed(
      `PostgreSQL already holds rows in ${A.join(holding, ", ")}. A copy writes into an empty store only; nothing was copied.`
    )
  yield* Effect.forEach(
    A.filter(tables, ({ rows }) => A.isReadonlyArrayNonEmpty(rows)),
    ({ table, columns, rows }) => {
      const names = A.join(
        A.map(columns, ({ name }) => quoted(name)),
        ","
      )
      return encodeRows(rows).pipe(
        Effect.mapError(() => failed(`${table}'s rows could not be written as JSON; nothing was copied.`)),
        Effect.flatMap((json) =>
          query({
            client,
            sql: `INSERT INTO ${quoted(table)} (${names}) SELECT ${names} FROM jsonb_populate_recordset(NULL::${quoted(table)}, $1::jsonb)`,
            params: [json],
            operation: `copy ${table}; nothing was copied`
          })
        )
      )
    },
    { concurrency: 1, discard: true }
  )
})

/**
 * The two stores over a D1 reader and a PostgreSQL pool.
 *
 * @category constructors
 */
export const authStoresOver = (input: { readonly d1: D1Read; readonly pool: Pool }): AuthStoresShape => {
  const { d1, pool } = input
  const d1Columns: AuthStoresShape["d1Columns"] = (table) =>
    d1({ sql: "SELECT name FROM pragma_table_info(?) ORDER BY cid", params: [table] }).pipe(
      Effect.flatMap((rows) => S.decodeUnknownEffect(S.Array(S.Struct({ name: S.NonEmptyString })))(rows)),
      Effect.mapBoth({
        onFailure: () => failed(`D1's columns of ${table} could not be read.`),
        onSuccess: A.map(({ name }) => name)
      })
    )
  const d1Rows: AuthStoresShape["d1Rows"] = (table) =>
    d1({ sql: `SELECT * FROM ${quoted(table)}`, params: [] }).pipe(
      Effect.flatMap(decodeRows),
      Effect.mapError(() => failed(`D1's rows of ${table} could not be read.`))
    )
  const postgresColumns: AuthStoresShape["postgresColumns"] = (table) =>
    query({
      client: pool,
      sql: `SELECT column_name AS name, udt_name AS kind, (is_nullable = 'NO' AND column_default IS NULL) AS required
        FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
      params: [table],
      operation: `read the columns of ${table}`
    }).pipe(
      Effect.flatMap((rows) =>
        A.isReadonlyArrayEmpty(rows)
          ? Effect.fail(failed(`PostgreSQL has no ${table} table. Apply the authentication migrations first.`))
          : decodeColumns(rows).pipe(
              Effect.mapError(() => failed(`PostgreSQL's ${table} has a column of a type the copy does not know.`))
            )
      )
    )
  const postgresRows: AuthStoresShape["postgresRows"] = ({ table, columns }) =>
    query({
      client: pool,
      sql: `SELECT ${A.join(A.map(columns, selected), ",")} FROM ${quoted(table)}`,
      params: [],
      operation: `read ${table}`
    })
  const copy: AuthStoresShape["copy"] = (tables) =>
    Effect.acquireUseRelease(
      Effect.tryPromise({
        try: () => pool.connect(),
        catch: () => failed("PostgreSQL could not be reached; nothing was copied.")
      }),
      (client) =>
        query({ client, sql: "BEGIN", params: [], operation: "open the copy's transaction" }).pipe(
          Effect.andThen(writeAll({ client, tables })),
          Effect.andThen(query({ client, sql: "COMMIT", params: [], operation: "commit the copy" }))
        ),
      (client, exit) =>
        (Exit.isSuccess(exit)
          ? Effect.void
          : Effect.ignore(query({ client, sql: "ROLLBACK", params: [], operation: "roll the copy back" }), {
              log: "Warn",
              message:
                "The copy's rollback was not acknowledged; PostgreSQL ends the open transaction when its connection closes"
            })
        ).pipe(Effect.andThen(Effect.sync(() => client.release())))
    ).pipe(Effect.asVoid)
  return { d1Columns, d1Rows, postgresColumns, postgresRows, copy }
}

/**
 * A stage's two authentication stores, given with `Effect.provideService(AuthStores, authStoresOver(…))`.
 *
 * @category services
 */
export class AuthStores extends Context.Service<AuthStores, AuthStoresShape>()($I.id("AuthStores")) {}

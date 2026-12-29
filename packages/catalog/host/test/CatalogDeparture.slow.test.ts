/**
 * An organization's catalog rows after it leaves, table by table, beside an organization that stays.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQLiteTable } from "drizzle-orm/sqlite-core"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle } from "@beep/d1/Drizzle"

import { catalogDeparture } from "@inventory/catalog-host/CatalogDeparture"
import { OrganizationId } from "@inventory/kernel/Ids"

import { catalogFixtures, catalogTables } from "./support/catalogTables.ts"
import { databaseServices } from "./support/database.ts"

const prairie = OrganizationId.make("org_prairie")
const north = OrganizationId.make("org_northline")

const StoredRow = S.Record(S.String, S.Union([S.String, S.Int, S.Null]))
type StoredRow = typeof StoredRow.Type

/** The same record of the other organization. It keeps every id, so a delete that matched an id alone would take it. */
const atNorthline = (row: StoredRow): StoredRow =>
  R.map(row, (value) =>
    P.isString(value) ? pipe(value, Str.replaceAll(prairie, north), Str.replaceAll("mem_marcus", "mem_tom")) : value
  )

/** The triggers on `itemRow` write a row of each when the test inserts its items, so the test inserts none itself. */
const writtenByTriggers = ["changeLogEntry", "changeLogHead"] as const

const insert = Effect.fnUntraced(function* ({
  table,
  rows
}: {
  readonly table: SQLiteTable
  readonly rows: ReadonlyArray<StoredRow>
}): Effect.fn.Return<void, D1Error, D1 | Drizzle> {
  const d1 = yield* D1
  const statement = yield* Drizzle.statement({
    Request: StoredRow,
    Result: NoRows,
    build: ({ db, request }) => db.insert(table).values(request)
  })
  yield* d1.batch(A.map(rows, (row) => statement(row)))
})

/** Access and Knowledge clear these in the same batch, and their own departure tests hold them. */
const clearedByOtherContexts = [
  "accessProjectionMarker",
  "activity",
  "invitation",
  "knowledgeProposalRow",
  "knowledgeRow",
  "member",
  "organizationDeparture",
  "organizationRole",
  "organizationWriter",
  "team"
]

/**
 * No context clears this one. Its rows stay on purpose, so that a late delivery cannot reopen the record of an
 * organization that was erased.
 */
const keptOnPurpose = ["organizationRecord"]

const outsideCatalog = A.appendAll(clearedByOtherContexts, keptOnPurpose)

layer(databaseServices, { timeout: "60 seconds" })("catalog rows of an organization that leaves", (it) => {
  it.effect(
    "leaves nothing of it in any table and every row of the other organization as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError,
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const sql = yield* SqlClient.SqlClient
      // The migrated database names its own tables, so one added later is held here without being listed.
      const owned = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ name: S.String }),
        execute: () =>
          sql`SELECT name FROM sqlite_master WHERE type = 'table' AND sql GLOB '*organizationId*' ORDER BY name`
      })(undefined)
      const catalog = A.difference(
        A.map(owned, (table) => table.name),
        outsideCatalog
      )
      const rowsOf = SqlSchema.findAll({
        Request: S.String,
        Result: StoredRow,
        execute: (name) => sql`SELECT * FROM ${sql(name)}`
      })
      const read = Effect.forEach((name: string) => rowsOf(name).pipe(Effect.map((rows) => ({ name, rows }))), {
        concurrency: 1
      })

      for (const [name, row] of R.toEntries(Struct.omit(catalogFixtures, writtenByTriggers))) {
        yield* insert({ table: catalogTables[name], rows: [row, atNorthline(row)] })
      }
      const before = yield* read(catalog)
      for (const { name, rows } of before) {
        expect(
          A.map(rows, (row) => row.organizationId),
          `${name}: add a row to catalogFixtures and a delete to catalogDeparture, or name the context that clears it.`
        ).toEqual([prairie, north])
      }
      const elsewhere = yield* read(outsideCatalog)

      const departure = yield* catalogDeparture
      yield* d1.batch(A.map(departure, (statement) => statement(prairie)))

      const after = yield* read(catalog)
      expect(after).toEqual(
        A.map(before, ({ name, rows }) => ({ name, rows: A.filter(rows, (row) => row.organizationId === north) }))
      )
      const others = yield* read(outsideCatalog)
      expect(others).toEqual(elsewhere)
    })
  )
})

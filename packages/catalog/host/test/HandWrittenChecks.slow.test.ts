/**
 * The property twin of catalog's hand-written checks across columns: on `importBatchRow`, the confirm's four counts
 * together, the take-back's id, time and change together, and its three counts together and only after a take-back.
 * The property writes a row on a fresh D1 with the migrations applied, every value valid on its own and only which
 * ones are NULL drawn, and says the table takes it exactly when its row schema does, and otherwise dies as
 * `D1CheckRefused` by the rule's own name.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { eq } from "drizzle-orm"
import type { AnySQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1CheckRefused } from "@beep/d1/D1Error"
import { Drizzle } from "@beep/d1/Drizzle"

import { catalogRows } from "../src/internal/catalogRows.ts"
import { catalogFixtures as rows, catalogTables as tables } from "./support/catalogTables.ts"
import { databaseServices } from "./support/database.ts"

const runs = { arbitrary: { runs: 60 } }

/** A row as it is stored: each column's text, integer or NULL. */
const StoredRow = S.Record(S.String, S.Union([S.String, S.Int, S.Null]))
type StoredRow = typeof StoredRow.Type

/**
 * Which columns of a group hold a value: when `together`, all or none as `all` says; otherwise each as `each` says,
 * one flag a column.
 */
const group = <Each extends S.Top>(each: Each) => S.Struct({ together: S.Boolean, all: S.Boolean, each })
const Three = group(S.Tuple([S.Boolean, S.Boolean, S.Boolean]))
const Four = group(S.Tuple([S.Boolean, S.Boolean, S.Boolean, S.Boolean]))
/** The value a column holds when it holds one, else NULL. */
const orNull = <V extends string | number>({
  present,
  value
}: {
  readonly present: boolean
  readonly value: V
}): V | null => (present ? value : null)

const id = "0d2f6b1e-8c4a-4f3e-9b2d-6a7c1e5f3b90"
const takeBack = "5b1e9c2a-3f4d-4e6a-8b7c-9d0e1f2a3b4c"
const at = "2026-02-01T00:00:00.000Z"

/**
 * Writes one row and says what became of it: `None` when the table took it, the defect when a named check refused it.
 * A failure of the transport is tried again twice; any other failure fails the test with D1's words. The row is taken
 * away again however the write ended.
 */
const written = Effect.fnUntraced(function* (write: {
  readonly table: SQLiteTable
  readonly key: AnySQLiteColumn
  readonly row: StoredRow
}): Effect.fn.Return<O.Option<D1CheckRefused>, D1Error | S.SchemaError, D1 | Drizzle> {
  const d1 = yield* D1
  const insert = yield* Drizzle.statement({
    Request: StoredRow,
    Result: NoRows,
    build: ({ db, request }) => db.insert(write.table).values(request)
  })
  const remove = yield* Drizzle.statement({
    Request: S.String,
    Result: NoRows,
    build: ({ db, request }) => db.delete(write.table).where(eq(write.key, request))
  })
  return yield* d1.run(insert(write.row)).pipe(
    Effect.retry({ times: 2 }),
    Effect.as(O.none<D1CheckRefused>()),
    Effect.catchCause((cause) =>
      O.match(
        A.findFirst(
          A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect),
          D1CheckRefused.is
        ),
        { onNone: () => Effect.failCause(cause), onSome: Effect.succeedSome }
      )
    ),
    Effect.ensuring(d1.run(remove(id)).pipe(Effect.retry({ times: 2 }), Effect.orDie))
  )
})

layer(databaseServices, { timeout: "120 seconds" })("catalog's hand-written checks across columns", (it) => {
  it.effect.prop(
    "importBatchRow holds its counts and its take-back exactly when its row schema decodes the row",
    [Arbitrary.schema(Four), Arbitrary.schema(Three), Arbitrary.schema(Three)],
    Effect.fnUntraced(function* ([confirmed, stamped, counted]): Effect.fn.Return<
      void,
      D1Error | S.SchemaError,
      D1 | Drizzle
    > {
      const [created, updated, already, notImported] = confirmed.together
        ? ([confirmed.all, confirmed.all, confirmed.all, confirmed.all] as const)
        : confirmed.each
      const [hasId, hasAt, hasChange] = stamped.together
        ? ([stamped.all, stamped.all, stamped.all] as const)
        : stamped.each
      const [removed, restored, kept] = counted.together
        ? ([counted.all, counted.all, counted.all] as const)
        : counted.each
      const row = {
        ...rows.importBatchRow,
        id,
        created: orNull({ present: created, value: 2 }),
        updated: orNull({ present: updated, value: 0 }),
        already: orNull({ present: already, value: 1 }),
        notImported: orNull({ present: notImported, value: 3 }),
        takeBackId: orNull({ present: hasId, value: takeBack }),
        takenBackAt: orNull({ present: hasAt, value: at }),
        takeBackChange: orNull({ present: hasChange, value: 1 }),
        removed: orNull({ present: removed, value: 2 }),
        restored: orNull({ present: restored, value: 0 }),
        kept: orNull({ present: kept, value: 0 })
      }
      const outcome = yield* written({ table: tables.importBatchRow, key: tables.importBatchRow.id, row })
      const decodes = O.isSome(S.decodeOption(catalogRows.importBatchRow)(row))
      expect(O.isNone(outcome)).toBe(decodes)
      expect(O.map(outcome, (refused) => [refused.check.table, refused.check.rule])).toEqual(
        decodes ? O.none() : O.some(["importBatchRow", "together"])
      )
    }),
    runs
  )
})

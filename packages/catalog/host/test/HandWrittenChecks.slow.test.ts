/**
 * The property twins of catalog's hand-written checks across columns: on `importBatch`, a take-back's id and its time
 * together; on `importBatchRow`, the confirm's four counts together, the take-back's id, time and change together,
 * and its three counts together and only after a take-back; on `item`, a discontinued item never active. Each property
 * writes a row on a fresh D1 with the migrations applied, every value valid on its own and only which ones are NULL
 * drawn, and says the table takes it exactly when the rule says so, and otherwise dies as `D1CheckRefused` by the
 * rule's own name. `importBatchRow`'s rule is its row schema's; the other two are written here in TypeScript. An item's
 * aisle label is held exactly when its schema takes it, white space at either end refused by its trimmed check. Last,
 * `importWriteList` holds each list an import's writes stage and refuses `Sets` and `Clears`, which nothing stages.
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

import { AisleLabel } from "@inventory/catalog-contract/Item/values/AisleLabel.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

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
const Two = group(S.Tuple([S.Boolean, S.Boolean]))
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

/** Writes a row the rows under test point at, unless it is there already. */
const kept = Effect.fnUntraced(function* (parent: {
  readonly table: SQLiteTable
  readonly row: StoredRow
}): Effect.fn.Return<void, D1Error | S.SchemaError, D1 | Drizzle> {
  const d1 = yield* D1
  const insert = yield* Drizzle.statement({
    Request: StoredRow,
    Result: NoRows,
    build: ({ db, request }) => db.insert(parent.table).values(request).onConflictDoNothing()
  })
  yield* d1.run(insert(parent.row))
})

/** The import and the batch an item and a batch under test point at. */
const parents = Effect.all(
  [
    kept({ table: tables.importDraft, row: rows.importDraft }),
    kept({ table: tables.importBatch, row: rows.importBatch })
  ],
  { concurrency: 1 }
)

/** What may stand at either end of an aisle label: nothing, or a character JavaScript's `trim` removes. */
const labelEnds = ["", " ", "\t", "\n", "\r", "\u00a0", "\u2028", "\u3000", "\ufeff"]

/** The name of the check that refused a row, as `<table>_<column>_<rule>`. */
const refusedName = (outcome: O.Option<D1CheckRefused>) =>
  O.map(outcome, (refused) => `${refused.check.table}_${refused.check.column}_${refused.check.rule}`)

layer(databaseServices, { timeout: "120 seconds" })("catalog's hand-written checks across columns", (it) => {
  it.effect.prop(
    "importBatch holds a take-back's id exactly when it holds its time",
    [Arbitrary.schema(Two)],
    Effect.fnUntraced(function* ([drawn]): Effect.fn.Return<void, D1Error | S.SchemaError, D1 | Drizzle> {
      yield* parents
      const [hasId, hasAt] = drawn.together ? ([drawn.all, drawn.all] as const) : drawn.each
      const outcome = yield* written({
        table: tables.importBatch,
        key: tables.importBatch.id,
        row: {
          ...rows.importBatch,
          id,
          takeBackId: orNull({ present: hasId, value: takeBack }),
          takenBackAt: orNull({ present: hasAt, value: at })
        }
      })
      expect(refusedName(outcome)).toEqual(hasId === hasAt ? O.none() : O.some("importBatch_takeBackId_together"))
    }),
    runs
  )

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

  it.effect.prop(
    "item holds a discontinued date only on an inactive item",
    [Arbitrary.schema(S.Boolean), Arbitrary.schema(S.Boolean)],
    Effect.fnUntraced(function* ([discontinued, active]): Effect.fn.Return<
      void,
      D1Error | S.SchemaError,
      D1 | Drizzle
    > {
      yield* parents
      const outcome = yield* written({
        table: tables.item,
        key: tables.item.id,
        row: {
          ...rows.item,
          id,
          discontinuedOn: orNull({ present: discontinued, value: "2026-02-01" }),
          isActive: active ? 1 : 0
        }
      })
      expect(refusedName(outcome)).toEqual(!discontinued || !active ? O.none() : O.some("item_discontinuedOn_inactive"))
    }),
    runs
  )

  it.effect.prop(
    "item holds a revision exactly when the stored item's schema takes it",
    [Arbitrary.schema(S.Union([S.Int.check(S.isBetween({ minimum: -2, maximum: 3 })), S.Int]))],
    Effect.fnUntraced(function* ([revision]): Effect.fn.Return<void, D1Error | S.SchemaError, D1 | Drizzle> {
      yield* parents
      const outcome = yield* written({ table: tables.item, key: tables.item.id, row: { ...rows.item, id, revision } })
      expect(refusedName(outcome)).toEqual(
        S.is(StoredItem.fields.revision)(revision) ? O.none() : O.some("item_revision_encoded")
      )
    }),
    runs
  )

  it.effect.prop(
    "item holds an aisle label exactly when the label's schema takes it",
    [
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: A.length(labelEnds) - 1 }))),
      Arbitrary.schema(S.Boolean),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: A.length(labelEnds) - 1 })))
    ],
    Effect.fnUntraced(function* ([before, spaced, after]): Effect.fn.Return<
      void,
      D1Error | S.SchemaError,
      D1 | Drizzle
    > {
      yield* parents
      const aisleLabel = `${A.getUnsafe(labelEnds, before)}${spaced ? "Aisle 12, bay 4" : "A3"}${A.getUnsafe(labelEnds, after)}`
      const outcome = yield* written({ table: tables.item, key: tables.item.id, row: { ...rows.item, id, aisleLabel } })
      expect(refusedName(outcome)).toEqual(S.is(AisleLabel)(aisleLabel) ? O.none() : O.some("item_aisleLabel_trimmed"))
    }),
    runs
  )

  it.effect.each([
    { list: "Keys", refused: false },
    { list: "Items", refused: false },
    { list: "Created", refused: false },
    { list: "Suggestions", refused: false },
    { list: "Sets", refused: true },
    { list: "Clears", refused: true }
  ])(
    "importWriteList stages the list $list: refused is $refused",
    Effect.fnUntraced(function* ({ list, refused }): Effect.fn.Return<void, D1Error | S.SchemaError, D1 | Drizzle> {
      yield* parents
      const outcome = yield* written({
        table: tables.importWriteList,
        key: tables.importWriteList.writeId,
        row: { ...rows.importWriteList, writeId: id, list }
      })
      // Two checks name the lists, the column's encoded one and the hand-written one: either may be the one D1 names.
      expect(O.map(outcome, ({ check }) => [check.table, check.column])).toEqual(
        refused ? O.some(["importWriteList", "list"]) : O.none()
      )
    })
  )
})

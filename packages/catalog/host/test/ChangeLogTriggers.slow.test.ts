/**
 * What the three triggers on `itemRow` record of each write the app makes, on the migrated D1: one entry for a write
 * that changes a record, none for one that does not, and nothing of a batch that failed.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { D1Binding } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"

import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { relayAll } from "@inventory/catalog-domain/Comparison/Relay.rules"
import type { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { LogEntry } from "@inventory/catalog-domain/Comparison/values/LogPage.value"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Feed } from "./support/comparisonBench.ts"
import { itemOf, prairie, put } from "./support/comparisonBench.ts"
import { createdBy, editedBy, feedD1, removedBy, swappedBy } from "./support/inventoryD1.ts"

type Services = Feed | ItemRowStore | SqlClient.SqlClient | D1Binding
type Failure = S.SchemaError | StorageUnavailable | SqlError.SqlError | UnreadableItem

const sku = "BLT-0042"
const start = LogPosition.make(0)

/** What an entry says of an item. */
const told = LogEntry.match({
  Readable: ({ change }) =>
    ComparisonChange.match(change, {
      Upsert: ({ fields }) => `stored at ${BigDecimal.format(fields.unitCost)}`,
      Delete: (gone) => `removed ${gone.sku}`
    }),
  Unreadable: () => "unreadable"
})

/** Everything Prairie's log holds, oldest first. */
const recorded = Effect.gen(function* () {
  const log = yield* ChangeLog
  const page = yield* log.read({ organizationId: prairie, after: start, take: 100 })
  return A.map(A.flatMap(O.toArray(page), Struct.get("entries")), told)
})

/** The writes given, in one call of the store, which is one batch. */
const inOneBatch = Effect.fnUntraced(function* (
  writes: ReadonlyArray<ItemRowWrite>
): Effect.fn.Return<void, StorageUnavailable, ItemRowStore> {
  const store = yield* ItemRowStore
  yield* store.write(writes, prairie)
})

/** The import's create of the item at this cost, as the test's `nth` write. */
const created = Effect.fnUntraced(function* (of: {
  readonly nth: number
  readonly unitCost: string
}): Effect.fn.Return<ItemRowWrite, S.SchemaError> {
  const fields = yield* itemOf({ sku, unitCost: of.unitCost })
  return yield* createdBy({ organizationId: prairie, fields, nth: of.nth, aisle: "" })
})

/** A person's edit of the item to this cost and aisle, as the test's `nth` write. */
const edited = Effect.fnUntraced(function* (of: {
  readonly nth: number
  readonly unitCost: string
  readonly aisle: string
}): Effect.fn.Return<ItemRowWrite, S.SchemaError> {
  const fields = yield* itemOf({ sku, unitCost: of.unitCost })
  return yield* editedBy({ organizationId: prairie, fields, nth: of.nth, aisle: of.aisle })
})

/** A statement of `sqlite_master`. */
class Made extends S.Opaque<Made, { readonly brand: unique symbol }>()(
  S.Struct({ sql: S.String.annotateKey({ description: "The CREATE statement" }) }).annotate({
    description: "One statement that made a part of itemRow"
  })
) {}

/** `itemRow` made again as TB-14 says, its records changed on the way: every part from its own statement. */
const rebuildItemRow = Effect.gen(function* () {
  const db = yield* D1Binding
  const sql = yield* SqlClient.SqlClient
  const madeAs = SqlSchema.findAll({
    Request: S.String,
    Result: Made,
    execute: (type) =>
      sql`SELECT sql FROM sqlite_master WHERE tbl_name = 'itemRow' AND type = ${type} AND sql IS NOT NULL ORDER BY name`
  })
  const tables = yield* madeAs("table")
  const indexes = yield* madeAs("index")
  const triggers = yield* madeAs("trigger")
  const statements = [
    "PRAGMA defer_foreign_keys = true",
    "CREATE TABLE itemRow_saved AS SELECT rowid AS savedRowid, * FROM itemRow",
    "UPDATE itemRow_saved SET fields = json_set(fields, '$.name', 'Renamed by a rebuild')",
    "DROP TABLE itemRow",
    ...A.map(tables, Struct.get("sql")),
    `INSERT INTO itemRow (rowid, organizationId, item, createdBy, importId, confirm, sourceRow, sourcePart, fields,
      version, aisle, createdAt, revision, changedById, changedBy, changedAt)
      SELECT savedRowid, organizationId, item, createdBy, importId, confirm, sourceRow, sourcePart, fields,
        version, aisle, createdAt, revision, changedById, changedBy, changedAt FROM itemRow_saved`,
    "DROP TABLE itemRow_saved",
    ...A.map(A.appendAll(indexes, triggers), Struct.get("sql")),
    "UPDATE changeLogHead SET source = lower(hex(randomblob(16)))"
  ]
  yield* Effect.promise(() => db.batch(A.map(statements, (text) => db.prepare(text))))
})

layer(feedD1, { buildPerTest: true, timeout: "60 seconds" })("the triggers of the change log", (it) => {
  it.effect(
    "record a create, an edit, a replace, a restore, a removal and the create after it, in the order of one batch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const create = yield* created({ nth: 1, unitCost: "1" })
      const edit = yield* edited({ nth: 2, unitCost: "2", aisle: "" })
      const was = yield* itemOf({ sku, unitCost: "2" })
      const fields = yield* itemOf({ sku, unitCost: "3" })
      const swaps = yield* swappedBy({ organizationId: prairie, was, fields, nth: 3, aisle: "" })
      const removal = removedBy({ organizationId: prairie, sku, nth: 5 })
      const again = yield* created({ nth: 6, unitCost: "4" })
      yield* inOneBatch([create, edit, ...swaps, removal, again])
      const entries = yield* recorded
      expect(entries).toEqual([
        "stored at 1",
        "stored at 2",
        "stored at 3",
        "stored at 2",
        `removed ${sku}`,
        "stored at 4"
      ])
    })
  )

  it.effect(
    "record nothing of an edit of the aisle alone, of a write handed twice or of a create that repeats the record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const sql = yield* SqlClient.SqlClient
      const create = yield* created({ nth: 1, unitCost: "1" })
      const moved = yield* edited({ nth: 2, unitCost: "1", aisle: "B-12" })
      const repeated = yield* created({ nth: 3, unitCost: "1" })
      yield* inOneBatch([create, moved])
      const aisles = yield* sql`SELECT aisle FROM itemRow`
      yield* inOneBatch([create, repeated])
      const entries = yield* recorded
      expect(aisles).toEqual([{ aisle: "B-12" }])
      expect(entries).toEqual(["stored at 1"])
    })
  )

  it.effect(
    "record a create over an item that is stored, when it changes the record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const first = yield* created({ nth: 1, unitCost: "1" })
      const over = yield* created({ nth: 2, unitCost: "2" })
      yield* inOneBatch([first, over])
      const entries = yield* recorded
      expect(entries).toEqual(["stored at 1", "stored at 2"])
    })
  )

  it.effect(
    "record nothing of a batch that fails after it changed an item",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const db = yield* D1Binding
      const log = yield* ChangeLog
      yield* put({ organizationId: prairie, sku, unitCost: "1" })
      const before = yield* log.head(prairie)
      const statements = [
        "UPDATE itemRow SET fields = json_set(fields, '$.unitCost', '7')",
        "UPDATE itemRow SET sourceRow = 0"
      ]
      const failed = yield* Effect.tryPromise({
        try: () => db.batch(A.map(statements, (text) => db.prepare(text))),
        catch: D1Error.atExecution
      }).pipe(Effect.isFailure)
      const after = yield* log.head(prairie)
      const entries = yield* recorded
      expect(failed).toBe(true)
      expect(after).toEqual(before)
      expect(entries).toEqual(["stored at 1"])
    })
  )

  it.effect(
    "never refuse a write for what its record says: an item no code can read is removed, and its entry says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const sql = yield* SqlClient.SqlClient
      const log = yield* ChangeLog
      yield* put({ organizationId: prairie, sku, unitCost: "1" })
      yield* sql`UPDATE itemRow SET fields = '{}'`
      const cut = yield* Effect.isFailure(log.cut(prairie))
      const scan = yield* Effect.isFailure(log.scan({ organizationId: prairie, after: O.none(), take: 5 }))
      yield* sql`DELETE FROM itemRow`
      const entries = yield* recorded
      expect([cut, scan]).toEqual([true, true])
      expect(entries).toEqual(["stored at 1", "unreadable", "unreadable"])
    })
  )

  it.effect(
    "refuse the cut of a record that is stored under the SKU of another item",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const sql = yield* SqlClient.SqlClient
      const log = yield* ChangeLog
      yield* put({ organizationId: prairie, sku, unitCost: "1" })
      yield* sql`UPDATE itemRow SET fields = json_set(fields, '$.sku', 'NUT-0001')`
      const cut = yield* Effect.isFailure(log.cut(prairie))
      expect(cut).toBe(true)
    })
  )

  it.effect(
    "are made again by a rebuild of itemRow, whose new sources have each copy built again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Services> {
      const log = yield* ChangeLog
      const copies = yield* ComparisonCopy
      yield* put({ organizationId: prairie, sku, unitCost: "1" })
      yield* relayAll({ take: 2 })
      const before = yield* log.head(prairie)
      yield* rebuildItemRow
      const rebuilt = yield* log.head(prairie)
      yield* relayAll({ take: 2 })
      const cut = yield* log.cut(prairie)
      const published = yield* copies.published(prairie)
      yield* put({ organizationId: prairie, sku, unitCost: "2" })
      const entries = yield* recorded
      expect(O.map(rebuilt, Struct.get("position"))).toEqual(O.map(before, Struct.get("position")))
      expect(O.map(rebuilt, Struct.get("source"))).not.toEqual(O.map(before, Struct.get("source")))
      expect(O.map(cut, Struct.get("count"))).toEqual(O.some(1))
      expect(O.map(published, Struct.get("cut"))).toEqual(cut)
      expect(A.last(entries)).toEqual(O.some("stored at 2"))
    })
  )
})

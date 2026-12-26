/**
 * `ImportListStore` on a fresh D1, the store `PastImports` reads: with one confirmed import more than the first screen
 * lists, the newest 50 are listed, last confirmed first, and the total counts the one left out; the other
 * organization's list holds none of them. Said plainly: a test of the store; what `PastImports` answers from it is
 * tested on the model in memory. An import today's tables no longer hold is listed from the model's last counted
 * confirm, its name, moment and count all from that one row, and its changed values say what was taken back; while
 * today's tables hold it, theirs is what is read. The one thing not to break: a list holds the organization it names and
 * no other.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogFixtures } from "./support/catalogTables.ts"
import { databaseServices, editor } from "./support/database.ts"
import { confirm, markHeld, startDraft } from "./support/imports.ts"

/** The import store the fixtures confirm through, and the list store read back, on one database. */
const listed = Layer.merge(ImportStoreD1, ImportListStoreD1).pipe(Layer.provideMerge(databaseServices))

/** What the store answers for a list of confirmed imports. */
type ImportListStorePast = Effect.Success<ReturnType<ImportListStore["Service"]["past"]>>

/** One line of that list. */
type PastLine = ImportListStorePast["imports"][number]

/** A confirmed import and the press that confirmed it. */
type Pressed = { readonly draft: ImportId; readonly press: ConfirmId }

/** Stages an import of the editor's organization and confirms it a second after the last, leaving its one row out. */
const confirmedOne = Effect.fnUntraced(function* (
  n: number
): Effect.fn.Return<
  Pressed,
  StorageUnavailable | SqlError.SqlError,
  ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
> {
  yield* TestClock.adjust("1 second")
  const draft = yield* startDraft
  yield* markHeld()
  const press = yield* confirm({
    draft,
    itemIds: [],
    rows: [
      PlannedRow.cases.NotImported.make({
        rowNumber: 2,
        part: 0,
        sku: `LST-${n}`,
        name: "Listed",
        reason: "Left out",
        decidedBy: DecidedBy.cases.Nobody.make({})
      })
    ]
  })
  return { draft, press }
})

/** The editor's list, at most `most` lines of it. */
const pastOf = Effect.fnUntraced(function* (
  most: number
): Effect.fn.Return<ImportListStorePast, StorageUnavailable, ImportListStore> {
  const lists = yield* ImportListStore
  return yield* lists.past(PastImportListQuery.make({ organizationId: editor.organizationId, limit: O.some(most) }))
})

/** The line of one import as the model's row written by `heldByTheModel` tells it, and the other lines as they were. */
const toldByTheModel = (asked: {
  readonly lines: ReadonlyArray<PastLine>
  readonly draft: ImportId
  readonly at: string
  readonly notImported: number
}): { readonly told: ReadonlyArray<PastLine>; readonly others: ReadonlyArray<PastLine> } => ({
  told: A.map(
    A.filter(asked.lines, (line) => line.id === asked.draft),
    (line) =>
      Struct.assign(line, {
        confirmedByName: "A former member",
        confirmedAt: DateTime.makeUnsafe(asked.at),
        notImported: asked.notImported
      })
  ),
  others: A.filter(asked.lines, (line) => line.id !== asked.draft)
})

/**
 * Writes the model's row of a press as its projection does: the moment is the confirm event's own, the name the one the
 * member record held once the projection met it. `counted` false is a confirm still being written.
 */
const heldByTheModel = Effect.fnUntraced(function* (
  row: Pressed & { readonly at: string; readonly notImported: number; readonly counted: boolean }
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const counts = row.counted
    ? { created: 0, updated: 0, already: 0, notImported: row.notImported }
    : { created: null, updated: null, already: null, notImported: null }
  const stored = Struct.assign(Struct.assign(catalogFixtures.importBatchRow, counts), {
    id: row.press,
    importId: row.draft,
    confirmedByName: "A former member",
    confirmedAt: row.at
  })
  yield* sql`INSERT INTO importBatchRow ${sql.insert(stored)}`
})

/** Empties today's record of the import's confirms, as it stands once D1 is no longer written. */
const emptiedOfToday = Effect.fnUntraced(function* (
  draft: ImportId
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`DELETE FROM importOutcome WHERE importId = ${draft}`
  yield* sql`DELETE FROM importBatch WHERE importId = ${draft}`
})

layer(listed)("D1 lists of confirmed imports", (it) => {
  it.effect(
    "lists the newest 50, last confirmed first, counts the one left out, and holds none for another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const lists = yield* ImportListStore
      const confirmed = yield* Effect.forEach(A.range(1, pastImportsShown + 1), confirmedOne, { concurrency: 1 })
      const shown = yield* lists.past(
        PastImportListQuery.make({ organizationId: editor.organizationId, limit: O.some(pastImportsShown) })
      )
      expect(A.map(shown.imports, (line) => line.id)).toEqual(
        A.take(
          A.map(A.reverse(confirmed), ({ draft }) => draft),
          pastImportsShown
        )
      )
      expect(shown.total - shown.imports.length).toBe(1)
      const other = yield* lists.past(
        PastImportListQuery.make({
          organizationId: OrganizationId.make("org_northline"),
          limit: O.some(pastImportsShown)
        })
      )
      expect([other.imports, other.total]).toEqual([[], 0])
    })
  )
})

layer(listed)("D1 lists of imports the catalog's model holds", (it) => {
  it.effect(
    "lists an import today's tables no longer hold by the name, the moment and the count of the model's one row",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      yield* confirmedOne(1)
      const held = yield* confirmedOne(2)
      yield* confirmedOne(3)
      const before = yield* pastOf(10)
      expect([A.map(before.imports, (line) => line.id)[1], before.total]).toEqual([held.draft, 3])
      // The model's row carries another name, moment and count than the draft: the line is that row's, and its place too.
      const at = "2031-01-01T00:00:00.000Z"
      yield* heldByTheModel({ ...held, at, notImported: 7, counted: true })
      yield* emptiedOfToday(held.draft)
      const { told, others } = toldByTheModel({ lines: before.imports, draft: held.draft, at, notImported: 7 })
      const expected = [...told, ...others]
      const after = yield* pastOf(10)
      expect([after.imports, after.total]).toEqual([expected, 3])
      const two = yield* pastOf(2)
      expect([two.imports, two.total]).toEqual([A.take(expected, 2), 3])
    })
  )
})

layer(listed)("D1 lists while a confirm is written, and where the two records disagree", (it) => {
  it.effect(
    "says what today's tables say while they hold the import, and leaves out a press that stored nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const later = "2031-01-01T00:00:00.000Z"
      // Counted otherwise by the model, still being written by it, and unknown to it.
      const disagreeing = yield* confirmedOne(1)
      const writing = yield* confirmedOne(2)
      yield* confirmedOne(3)
      const before = yield* pastOf(10)
      yield* heldByTheModel({ ...disagreeing, at: later, notImported: 9, counted: true })
      yield* heldByTheModel({ ...writing, at: later, notImported: 0, counted: false })
      const held = yield* pastOf(10)
      expect(held).toEqual(before)

      // With today's rows gone, a press with no counts yet has nothing true to say, so its import is not listed.
      yield* emptiedOfToday(writing.draft)
      const uncounted = yield* pastOf(10)
      expect([A.some(uncounted.imports, (line) => line.id === writing.draft), uncounted.total]).toEqual([false, 2])

      // An earlier press that was counted speaks for the import while a later one is written: its own moment and place.
      const earlierAt = "1969-12-31T00:00:00.000Z"
      yield* heldByTheModel({
        draft: writing.draft,
        press: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
        at: earlierAt,
        notImported: 1,
        counted: true
      })
      const reconfirming = yield* pastOf(10)
      const { told, others } = toldByTheModel({
        lines: before.imports,
        draft: writing.draft,
        at: earlierAt,
        notImported: 1
      })
      expect([reconfirming.imports, reconfirming.total]).toEqual([[...others, ...told], 3])

      // A press told to the person as failed is no confirm, whatever the model counted for it.
      yield* sql`INSERT INTO activity (organizationId, id, actorId, actorName, action, detail, createdAt)
        SELECT organizationId, id, confirmedById, 'Marcus Oyelaran', 'ConfirmFailed', '', ${later}
        FROM importBatchRow WHERE importId = ${writing.draft} AND notImported IS NOT NULL`
      const refused = yield* pastOf(10)
      expect([A.some(refused.imports, (line) => line.id === writing.draft), refused.total]).toEqual([false, 2])
    })
  )
})

const shelf = ItemFields.make({
  sku: "RPL-0001",
  name: "Shelf",
  description: O.none(),
  category: "Components",
  uom: "EA",
  unitCost: BigDecimal.fromStringUnsafe("2"),
  quantityOnHand: 4,
  reorderPoint: O.none(),
  stocking: active,
  lotTracked: false,
  tags: [],
  firstReceivedOn: O.none(),
  dimensions: O.none(),
  vendors: []
})

layer(listed)("D1 values changed by an import only the catalog's model holds", (it) => {
  it.effect(
    "a value reads taken back once its item is gone or put back, and not while the replacement is in force",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const lists = yield* ImportListStore
      // Two items another import wrote, for the import below to replace.
      const source = yield* startDraft
      const stored = [shelf, ItemFields.make(Struct.assign(shelf, { sku: "RPL-0002" }))]
      yield* confirm({
        draft: source,
        itemIds: A.map(stored, () => ItemId.make(SecureRandom.uuidV4Unsafe())),
        rows: A.map(stored, (item, at) =>
          PlannedRow.cases.Ready.make({ rowNumber: at + 2, part: 0, sku: item.sku, name: item.name, item, changes: [] })
        )
      })

      // The last press stands; an earlier one of the same import was taken back.
      const last = yield* confirmedOne(1)
      const earlier = ConfirmId.make(SecureRandom.uuidV4Unsafe())
      const earlierAt = "1969-12-31T00:00:00.000Z"
      yield* heldByTheModel({ ...last, at: "2031-01-01T00:00:00.000Z", notImported: 1, counted: true })
      yield* heldByTheModel({ draft: last.draft, press: earlier, at: earlierAt, notImported: 0, counted: true })
      yield* sql`UPDATE importBatchRow SET takeBackId = ${SecureRandom.uuidV4Unsafe()}, takeBackChange = 2,
        takenBackById = 'mem_marcus', takenBackByName = 'Marcus Oyelaran', takenBackAt = ${earlierAt},
        removed = 1, restored = 1, kept = 1 WHERE id = ${earlier}`
      const values = [
        { batch: last.press, rowNumber: 2, sku: "NEW-0001" },
        { batch: earlier, rowNumber: 2, sku: "NEW-0001" },
        { batch: earlier, rowNumber: 3, sku: "RPL-0001" },
        { batch: earlier, rowNumber: 4, sku: "RPL-0002" },
        { batch: earlier, rowNumber: 5, sku: "GONE-0001" }
      ]
      yield* Effect.forEach(
        values,
        (value) =>
          sql`INSERT INTO importChangeRow ${sql.insert(
            Struct.assign(Struct.assign(catalogFixtures.importChangeRow, value), { importId: last.draft, part: 0 })
          )}`,
        { concurrency: 1 }
      )
      // Put back; still in force; and in force once, on an item nobody stores any more.
      const copies = [
        { item: "org_prairie/RPL-0001", restored: 1 },
        { item: "org_prairie/RPL-0002", restored: 0 },
        { item: "org_prairie/GONE-0001", restored: 0 }
      ]
      yield* Effect.forEach(
        copies,
        (copy) =>
          sql`INSERT INTO itemRowCopy ${sql.insert(
            Struct.assign(Struct.assign(catalogFixtures.itemRowCopy, copy), { importId: last.draft, confirm: earlier })
          )}`,
        { concurrency: 1 }
      )
      const line = yield* Effect.map(pastOf(10), ({ imports }) => A.filter(imports, (one) => one.id === last.draft))
      const whileHeld = yield* lists.changes(editor.organizationId)
      expect(whileHeld).toEqual([])
      yield* emptiedOfToday(last.draft)
      const changes = yield* lists.changes(editor.organizationId)
      expect(A.map(changes, (value) => [value.rowNumber, value.sku, value.takenBack])).toEqual([
        [2, "NEW-0001", false],
        [2, "NEW-0001", true],
        [3, "RPL-0001", true],
        [4, "RPL-0002", false],
        [5, "GONE-0001", true]
      ])
      // Dated by the press that was committed last, and an earlier press by its own moment.
      expect(A.dedupe(A.map(changes, (value) => DateTime.formatIso(value.createdAt)))).toEqual([
        ...A.map(line, (one) => DateTime.formatIso(one.confirmedAt)),
        earlierAt
      ])
      const others = yield* lists.changes(OrganizationId.make("org_northline"))
      expect(others).toEqual([])
    })
  )
})

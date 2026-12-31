/**
 * `ImportListStore` on a fresh D1, the store `PastImports` reads: with one confirmed import more than the first screen
 * lists, the newest 50 are listed, last confirmed first, and the total counts the one left out; the other
 * organization's list holds none of them. Said plainly: a test of the store; what `PastImports` answers from it is
 * tested on the model in memory. An import is listed from its last counted confirm, its name, moment and count all from
 * that one row; one whose only confirm is still being written, or which was removed, is in no list; and its changed values
 * say what was taken back. The one thing not to break: a list holds the organization it names and no other.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogFixtures } from "./support/catalogTables.ts"
import { databaseServices } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { markHeld, startDraft } from "./support/imports.ts"

/** The import store the fixtures stage through, and the list store read back, on one database. */
const listed = Layer.merge(ImportStoreD1, ImportListStoreD1).pipe(Layer.provideMerge(databaseServices))

/** What the store answers for a list of confirmed imports. */
type ImportListStorePast = Effect.Success<ReturnType<ImportListStore["Service"]["past"]>>

/** A confirmed import and the press that confirmed it. */
type Pressed = { readonly draft: ImportId; readonly press: ConfirmId }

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

/** Stages an import of the editor's organization that stands imported by no confirm yet. */
const importedDraft = Effect.fnUntraced(function* (): Effect.fn.Return<
  ImportId,
  StorageUnavailable | SqlError.SqlError,
  ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  const draft = yield* startDraft
  yield* markHeld()
  yield* sql`UPDATE importDraft SET draftStanding = 'Imported' WHERE id = ${draft}`
  return draft
})

/** Stages an import and stores its confirm a second after the last, one row left out. */
const confirmedOne = Effect.fnUntraced(function* (): Effect.fn.Return<
  Pressed,
  StorageUnavailable | SqlError.SqlError,
  ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
> {
  yield* TestClock.adjust("1 second")
  const draft = yield* importedDraft()
  const now = yield* DateTime.now
  const pressed = { draft, press: ConfirmId.make(SecureRandom.uuidV4Unsafe()) }
  yield* heldByTheModel({ ...pressed, at: DateTime.formatIso(now), notImported: 1, counted: true })
  return pressed
})

/** The editor's list, at most `most` lines of it. */
const pastOf = Effect.fnUntraced(function* (
  most: number
): Effect.fn.Return<ImportListStorePast, StorageUnavailable, ImportListStore> {
  const lists = yield* ImportListStore
  return yield* lists.past(PastImportListQuery.make({ organizationId: editor.organizationId, limit: O.some(most) }))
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
      const confirmed = yield* Effect.forEach(A.range(1, pastImportsShown + 1), () => confirmedOne(), {
        concurrency: 1
      })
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

layer(listed)("D1 lists of an import confirmed more than once", (it) => {
  it.effect(
    "tells an import by the name, the moment and the count of its last counted confirm, and by that confirm's place",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const first = yield* confirmedOne()
      const again = yield* confirmedOne()
      const last = yield* confirmedOne()
      const later = { at: "2031-01-01T00:00:00.000Z", notImported: 7, counted: true }
      yield* heldByTheModel({ draft: again.draft, press: ConfirmId.make(SecureRandom.uuidV4Unsafe()), ...later })
      const all = yield* pastOf(10)
      expect(A.map(all.imports, (line) => [line.id, line.notImported])).toEqual([
        [again.draft, 7],
        [last.draft, 1],
        [first.draft, 1]
      ])
      expect(A.map(A.take(all.imports, 1), (line) => DateTime.formatIso(line.confirmedAt))).toEqual([later.at])
      expect(all.total).toBe(3)
      const two = yield* pastOf(2)
      expect([two.imports, two.total]).toEqual([A.take(all.imports, 2), 3])
    })
  )
})

layer(listed)("D1 lists while a confirm is written, after a removal, and over an unreadable confirm", (it) => {
  it.effect(
    "lists no import whose only confirm has no counts yet, and tells one confirmed again by its earlier confirm, open",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const confirmed = yield* confirmedOne()
      const draft = yield* importedDraft()
      const writing = { draft, press: ConfirmId.make(SecureRandom.uuidV4Unsafe()), notImported: 0, counted: false }
      yield* heldByTheModel({ ...writing, at: "2031-01-01T00:00:00.000Z" })
      const first = yield* pastOf(10)
      expect([A.map(first.imports, (line) => line.id), first.total]).toEqual([[confirmed.draft], 1])

      const earlierAt = "1969-12-31T00:00:00.000Z"
      const earlier = { draft, press: ConfirmId.make(SecureRandom.uuidV4Unsafe()), notImported: 4, counted: true }
      yield* heldByTheModel({ ...earlier, at: earlierAt })
      const again = yield* pastOf(10)
      expect(
        A.map(again.imports, (line) => [line.id, line.status, line.notImported, DateTime.formatIso(line.confirmedAt)])
      ).toEqual([
        [confirmed.draft, "Imported", 1, "1970-01-01T00:00:01.000Z"],
        [draft, "Open", 4, earlierAt]
      ])
      expect(again.total).toBe(2)
    })
  )

  it.effect(
    "tells an import whose items are still being removed as imported, and as taken back once the last one is done",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const { draft, press } = yield* confirmedOne()
      const status = Effect.map(pastOf(10), ({ imports }) =>
        A.map(
          A.filter(imports, (line) => line.id === draft),
          (line) => line.status
        )
      )
      yield* sql`UPDATE importDraft SET draftStanding = 'TakenBack' WHERE id = ${draft}`
      yield* sql`UPDATE importBatchRow SET takeBackId = ${SecureRandom.uuidV4Unsafe()}, takeBackChange = 2,
        takenBackById = 'mem_marcus', takenBackByName = 'Marcus Oyelaran', takenBackAt = '1970-01-01T00:01:00.000Z'
        WHERE id = ${press}`
      const removing = yield* status
      expect(removing).toEqual(["Imported"])
      yield* sql`UPDATE importBatchRow SET removed = 1, restored = 0, kept = 0 WHERE id = ${press}`
      const done = yield* status
      expect(done).toEqual(["TakenBack"])
    })
  )

  it.effect(
    "holds a removed import in neither the open nor the confirmed list",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const store = yield* ImportStore
      const { draft } = yield* confirmedOne()
      const openOnes = store.listOpen(ImportListQuery.make({ organizationId: editor.organizationId, limit: 10 }))
      const listing = Effect.gen(function* () {
        const past = yield* pastOf(10)
        const open = yield* openOnes
        return {
          past: A.some(past.imports, (line) => line.id === draft),
          open: A.some(open.drafts, (line) => line.draft.id === draft)
        }
      })
      yield* sql`UPDATE importDraft SET draftStanding = 'Open' WHERE id = ${draft}`
      const open = yield* listing
      expect(open).toEqual({ past: true, open: true })
      yield* sql`UPDATE importDraft SET draftStanding = 'Removed' WHERE id = ${draft}`
      const removed = yield* listing
      expect(removed).toEqual({ past: false, open: false })
    })
  )

  it.effect(
    "says of an open import whether an item it created is stored, by its own organization's items alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const store = yield* ImportStore
      const [kept, foreign, none] = yield* Effect.all([startDraft, startDraft, startDraft], { concurrency: 1 })
      yield* markHeld()
      const item = Struct.assign(catalogFixtures.itemRow, { organizationId: editor.organizationId })
      yield* sql`INSERT INTO itemRow ${sql.insert(Struct.assign(item, { item: "org_prairie/KEPT-1", importId: kept }))}`
      yield* sql`INSERT INTO itemRow ${sql.insert(
        Struct.assign(item, { organizationId: "org_northline", item: "org_northline/KEPT-1", importId: foreign })
      )}`
      const query = ImportListQuery.make({ organizationId: editor.organizationId, limit: 10 })
      const listed = yield* store.listOpen(query)
      const stored = (id: ImportId) =>
        O.map(
          A.findFirst(listed.drafts, ({ draft }) => draft.id === id),
          ({ itemsStored }) => itemsStored
        )
      expect([stored(kept), stored(foreign), stored(none)]).toEqual([O.some(true), O.some(false), O.some(false)])
    })
  )

  it.effect(
    "fails the whole list over one confirm it cannot read, and still lists the ones above it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | SqlError.SqlError,
      ImportStore | ImportListStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const readable = yield* confirmedOne()
      const draft = yield* importedDraft()
      const press = ConfirmId.make(SecureRandom.uuidV4Unsafe())
      yield* heldByTheModel({ draft, press, at: "0000-invalid-timestamp", notImported: 1, counted: true })
      const recent = yield* pastOf(1)
      expect(A.map(recent.imports, (line) => line.id)).toEqual([readable.draft])
      const all = yield* pastOf(10).pipe(Effect.result)
      expect(all).toEqual(Result.fail(StorageUnavailable.make({ during: "Read" })))
    })
  )
})

layer(listed)("D1 values changed by an import confirmed twice", (it) => {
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
      yield* Effect.forEach(
        ["org_prairie/RPL-0001", "org_prairie/RPL-0002"],
        (item) => sql`INSERT INTO itemRow ${sql.insert(Struct.assign(catalogFixtures.itemRow, { item }))}`,
        { concurrency: 1 }
      )

      // The last press stands; an earlier one of the same import was taken back.
      const last = yield* confirmedOne()
      const earlier = ConfirmId.make(SecureRandom.uuidV4Unsafe())
      const earlierAt = "1969-12-31T00:00:00.000Z"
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

/**
 * The organization's confirmed imports (`PastImports`) and the values its imports wrote (`ImportChanges`), asked of
 * the catalog's model as a member, on the real handlers and a fresh D1: each answers what today's tables hold for the
 * asker's organization and none of the other's (each organization confirms an import of its own), the values newest
 * first. After a take-back the import is still listed, its items counted as stored now, and a value whose item went with
 * the take-back reads taken back while one whose item was kept, because someone changed it since, reads not. Both lists
 * read the same once today's tables hold nothing of the imports the model has, and an import the model has no record of
 * is in neither. The one thing not to break: a member reads only their own organization's lines.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import type * as Query from "@alchemy.run/domain/Query"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView, PastImportList } from "@inventory/catalog-contract/Import/Import.read"
import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { ModelsInMemory, as, testAppOn } from "./support/app.ts"
import { confirmedBeforeTheModel } from "./support/confirmedBefore.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { itemsTakenBack } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { resultShown } from "./support/resultShown.ts"
import { editAsMarcus, itemsAs } from "./support/stored.ts"
import { stagedBeforeTheModel, upload } from "./support/upload.ts"

/** What the test may fail with: the client's calls, the staging of the file and the SQL it reads. */
type Failure =
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<typeof stagedBeforeTheModel>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>
  | ImportView
  | Cause.NoSuchElementError
  | StorageUnavailable
  | SqlError.SqlError
  | S.SchemaError

/** One changed value as the table and the answer are compared: its import, its row, its SKU and its field. */
type ChangeLine = {
  readonly importId: string
  readonly rowNumber: number
  readonly sku: string
  readonly field: string
}

/** A value `ImportChanges` answered, as a line to compare with the table's. */
const lineOf = (record: ChangeRecord): ChangeLine => ({
  importId: record.importId,
  rowNumber: record.rowNumber,
  sku: record.sku,
  field: record.change.field
})

/** Every row of `importChange` the organization holds, read from the table, in the order the Activity page lists them. */
const changesStored = Effect.fn("test.changesStored")(function* (
  organizationId: string
): Effect.fn.Return<ReadonlyArray<ChangeLine>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.String,
    Result: S.Struct({ importId: S.String, rowNumber: S.Int, sku: S.String, field: S.String }),
    execute: (organization) => sql`SELECT importId, rowNumber, sku, field FROM importChange
      WHERE organizationId = ${organization} ORDER BY createdAt DESC, rowNumber, part, field`
  })(organizationId)
})

// Capture the original commits on the way back to the handler. The HTTP response carries only the view.
// Each press below consumes its own receipt before the next organization can confirm.
const confirmation = MutableRef.make<ReadonlyArray<Query.AtLeast>>([])
const recording = Models.pipe(
  Effect.map((real) => {
    const catalogServer: ModelsShape["catalogServer"] = Effect.map(real.catalogServer, (client) =>
      Struct.assign(client, {
        ConfirmImport: flow(
          client.ConfirmImport,
          Effect.tap(({ commits }) => Effect.sync(() => MutableRef.set(confirmation, commits)))
        )
      })
    )
    return Models.of(Struct.assign(real, { catalogServer }))
  }),
  Layer.effect(Models),
  Layer.provide(ModelsInMemory)
)

/** What `memberId` is answered by `PastImports` and `ImportChanges`, asked of the catalog's model as the screens ask. */
const listsAs = Effect.fn("test.listsAs")(function* (input: {
  readonly memberId: string
  readonly atLeast: Query.AtLeastInput
}): Effect.fn.Return<
  { readonly past: PastImportList; readonly changes: ReadonlyArray<ChangeRecord> },
  never,
  Models | Scope.Scope
> {
  const { memberId, atLeast } = input
  const member = yield* (yield* Models).catalogMember
  const asked = { atLeast, headers: R.singleton(actingAsHeader, memberId) }
  const past = yield* member.PastImports({}, asked).pipe(as(memberId), Effect.orDie)
  const changes = yield* member.ImportChanges({}, asked).pipe(as(memberId), Effect.orDie)
  return { past, changes }
}, Effect.scoped)

/**
 * `memberId` stages the messy sample and confirms it, then waits for the model to write its items: the import, and how
 * many items its confirm created.
 */
const confirmedAs = Effect.fn("test.confirmedAs")(function* (input: {
  readonly client: TestClient
  readonly memberId: string
}): Effect.fn.Return<{ readonly staged: ImportView; readonly created: number }, Failure, Models> {
  const { client, memberId } = input
  const acting = as(memberId)
  const staged = yield* upload({ client, table: yield* stage(new File([messy], `${memberId}.csv`)) }).pipe(acting)
  yield* client.imports
    .commit({
      params: { id: staged.id },
      payload: ConfirmRequest.make(pressed(staged))
    })
    .pipe(acting)
  const atLeast = MutableRef.getAndSet(confirmation, [])
  assertTrue(A.isReadonlyArrayNonEmpty(atLeast), "the handler must send ConfirmImport and receive its commits")
  const { past } = yield* listsAs({ memberId, atLeast })
  assertTrue(
    A.some(past.imports, (line) => line.id === staged.id),
    "the import must already be listed at its confirm receipt"
  )
  const { result } = yield* resultShown({ client, importId: staged.id, memberId })
  return { staged, created: result.created }
})

const ListsApp = testAppOn(recording)

layer(ListsApp)("the confirmed imports and the values imports wrote, asked of the catalog's model on D1", (it) => {
  it.effect(
    "each answers its own organization's lines as stored, before and after a take-back that keeps an edited item",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      // Each organization confirms an import of its own.
      const { staged, created } = yield* confirmedAs({ client, memberId: "mem_marcus" })
      const toms = yield* confirmedAs({ client, memberId: "mem_tom" })

      // Marcus is answered exactly the rows the table holds for his organization, newest first, and none of Tom's.
      const before = yield* listsAs({ memberId: "mem_marcus", atLeast: [] })
      const storedBefore = yield* changesStored("org_prairie")
      assertTrue(A.isReadonlyArrayNonEmpty(storedBefore), "the messy sample's confirm must record changed values")
      expect(A.map(before.changes, lineOf)).toEqual(storedBefore)
      expect(A.every(before.changes, (record) => !record.takenBack)).toBe(true)
      const listed = yield* Effect.fromOption(A.findFirst(before.past.imports, (line) => line.id === staged.id))
      expect([listed.status, listed.items]).toEqual(["Imported", created])
      expect(A.filter(before.changes, (record) => record.importId === toms.staged.id)).toEqual([])
      expect(A.filter(before.past.imports, (line) => line.id === toms.staged.id)).toEqual([])

      // Tom, of the other organization, is answered his own organization's rows and none of Marcus's.
      const tom = yield* listsAs({ memberId: "mem_tom", atLeast: [] })
      const storedOfTom = yield* changesStored("org_northline")
      assertTrue(A.isReadonlyArrayNonEmpty(storedOfTom), "Tom's confirm must record changed values")
      expect(A.map(tom.changes, lineOf)).toEqual(storedOfTom)
      expect(A.filter(tom.changes, (record) => record.importId === staged.id)).toEqual([])
      expect(A.filter(tom.past.imports, (line) => line.id === staged.id)).toEqual([])
      const tomsListed = yield* Effect.fromOption(A.findFirst(tom.past.imports, (line) => line.id === toms.staged.id))
      expect([tomsListed.status, tomsListed.items]).toEqual(["Imported", toms.created])

      // Marcus edits the item one changed value went into, then takes the import back: that item is kept.
      const changed = yield* Effect.fromOption(A.head(before.changes))
      const storedOfMarcus = yield* itemsAs("mem_marcus")
      const item = yield* Effect.fromOption(A.findFirst(storedOfMarcus, (one) => one.sku === changed.sku))
      yield* editAsMarcus(ItemEdit.make(Struct.assign(item, { name: `${item.name}, edited` })))
      const view = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      expect(view.takeBack.changedCount).toBe(1)
      const back = yield* client.imports.takeBack({ params: { id: staged.id }, payload: takeBackOf(view) }).pipe(marcus)
      expect(back.status).toBe("TakenBack")
      yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })

      // The same values, each taken back with its item but the edited item's, which stays.
      const after = yield* listsAs({ memberId: "mem_marcus", atLeast: [] })
      expect(A.map(after.changes, lineOf)).toEqual(storedBefore)
      const ofKept = A.filter(after.changes, (record) => record.sku === changed.sku)
      const ofRemoved = A.filter(after.changes, (record) => record.sku !== changed.sku)
      assertTrue(A.isReadonlyArrayNonEmpty(ofKept), "the edited item's values must still be listed")
      assertTrue(A.isReadonlyArrayNonEmpty(ofRemoved), "values of the items taken back must still be listed")
      expect(A.every(ofKept, (record) => !record.takenBack)).toBe(true)
      expect(A.every(ofRemoved, (record) => record.takenBack)).toBe(true)
      // Still listed, taken back, with its items counted as stored now: the one kept.
      const listedAfter = yield* Effect.fromOption(A.findFirst(after.past.imports, (line) => line.id === staged.id))
      expect([listedAfter.status, listedAfter.items]).toEqual(["TakenBack", view.takeBack.changedCount])
    })
  )
})

/** When the later confirm of an import is recorded, after every moment of the test's clock. */
const laterAt = "2027-01-02T00:00:00.000Z"

/** How many confirms the model's own tables have counted, and how many take-backs. */
const modelCounted = Effect.fn("test.modelCounted")(function* (): Effect.fn.Return<
  { readonly confirms: number; readonly takeBacks: number },
  SqlError.SqlError | S.SchemaError | Cause.NoSuchElementError,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findOne({
    Request: S.Void,
    Result: S.Struct({ confirms: S.Int, takeBacks: S.Int }),
    execute: () => sql`SELECT count(notImported) AS confirms, count(removed) AS takeBacks FROM importBatchRow`
  })(undefined)
})

/**
 * A later confirm of `importId`, as the model holds it while its items are being written: the one that is there, under
 * another id, name and moment, with no counts.
 */
const laterConfirm = Effect.fn("test.laterConfirm")(function* (
  importId: string
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO importBatchRow
    (organizationId, id, importId, confirmedById, confirmedByName, confirmedAt)
    SELECT organizationId, 'later-confirm', importId, 'mem_dana', 'Dana Whitfield', ${laterAt}
    FROM importBatchRow WHERE importId = ${importId}`
})

/** The messy sample under SKUs of its own, for an import confirmed before the model ran. */
const messyBefore = Str.replaceAll(/\b([A-Z])([A-Z]{2})-(\d{4})\b/g, "$2$1-$3")(messy)

/**
 * Leaves in today's tables only the confirms the model has no record of. An item names its confirm's row, so the rows
 * are left out of a copy of the table that takes its place, with every item as it is.
 */
const emptiedOfModelled = Effect.fn("test.emptiedOfModelled")(function* (): Effect.fn.Return<
  void,
  SqlError.SqlError,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`DELETE FROM importReplaced WHERE batchId IN (SELECT id FROM importBatchRow)`
  yield* sql`DELETE FROM importChange WHERE batchId IN (SELECT id FROM importBatchRow)`
  yield* sql`DELETE FROM importOutcome WHERE importId IN (SELECT importId FROM importBatchRow)`
  yield* sql`ALTER TABLE importBatch RENAME TO importBatchBefore`
  yield* sql`CREATE TABLE importBatch AS SELECT * FROM importBatchBefore
    WHERE id NOT IN (SELECT id FROM importBatchRow)`
})

layer(ListsApp)("the same two lists once today's tables hold nothing of the imports the model has", (it) => {
  it.effect(
    "read as they did, for an import in force and for one taken back in part, and never name one the model does not hold",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const acting = as("mem_marcus")
      // Marcus's organization holds an import D1 alone confirmed and one taken back but for an edited item.
      const oldTable = yield* stage(new File([messyBefore], "before_the_model.csv"))
      const old = yield* stagedBeforeTheModel({ client, table: oldTable, member: marcusMember }).pipe(acting)
      yield* confirmedBeforeTheModel({ id: old, member: marcusMember })
      // A moment of its own, so the two imports' values have one order.
      yield* TestClock.adjust("1 second")
      const { staged } = yield* confirmedAs({ client, memberId: "mem_marcus" })
      const written = yield* listsAs({ memberId: "mem_marcus", atLeast: [] })
      const changed = yield* Effect.fromOption(A.findFirst(written.changes, (record) => record.importId === staged.id))
      const storedItems = yield* itemsAs("mem_marcus")
      const item = yield* Effect.fromOption(A.findFirst(storedItems, (one) => one.sku === changed.sku))
      yield* editAsMarcus(ItemEdit.make(Struct.assign(item, { name: `${item.name}, edited` })))
      const view = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(acting)
      yield* client.imports.takeBack({ params: { id: staged.id }, payload: takeBackOf(view) }).pipe(acting)
      yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      // Tom's holds one in force.
      yield* confirmedAs({ client, memberId: "mem_tom" })
      const counted = yield* Effect.andThen(TestClock.adjust("25 millis"), modelCounted()).pipe(
        Effect.repeat({ until: ({ confirms, takeBacks }) => confirms === 2 && takeBacks === 1, times: 2000 })
      )
      expect(counted).toEqual({ confirms: 2, takeBacks: 1 })

      const marcusBefore = yield* listsAs({ memberId: "mem_marcus", atLeast: [] })
      const tomBefore = yield* listsAs({ memberId: "mem_tom", atLeast: [] })
      expect(A.filter(marcusBefore.changes, (record) => record.importId === old)).toEqual([])
      expect(A.filter(marcusBefore.past.imports, (line) => line.id === old)).toEqual([])
      const modelled = A.filter(marcusBefore.changes, (record) => record.importId === staged.id)
      expect(A.dedupe(A.map(modelled, (record) => record.takenBack)).length).toBe(2)
      expect([marcusBefore.past.imports.length, tomBefore.past.imports.length]).toEqual([1, 1])

      yield* emptiedOfModelled()
      const inToday = yield* changesStored("org_prairie")
      expect(A.dedupe(A.map(inToday, (line) => line.importId))).toEqual([old])
      const marcusAfter = yield* listsAs({ memberId: "mem_marcus", atLeast: [] })
      const tomAfter = yield* listsAs({ memberId: "mem_tom", atLeast: [] })
      expect(marcusAfter).toEqual(marcusBefore)
      expect(tomAfter).toEqual(tomBefore)

      // A later confirm still being written changes nothing of the line. Once counted, the name, the moment and what
      // was not imported are all its own.
      const lineNow = listsAs({ memberId: "mem_marcus", atLeast: [] }).pipe(
        Effect.flatMap(({ past }) => Effect.fromOption(A.head(past.imports)))
      )
      const first = yield* Effect.fromOption(A.head(marcusBefore.past.imports))
      yield* laterConfirm(staged.id)
      const whileWritten = yield* lineNow
      expect(whileWritten).toEqual(first)
      const sql = yield* SqlClient.SqlClient
      yield* sql`UPDATE importBatchRow SET created = 0, updated = 0, already = 0, notImported = 7
        WHERE id = 'later-confirm'`
      const onceCounted = yield* lineNow
      expect(onceCounted).toEqual(
        Struct.assign(first, {
          confirmedByName: "Dana Whitfield",
          confirmedAt: DateTime.makeUnsafe(laterAt),
          notImported: 7
        })
      )
    })
  )
})

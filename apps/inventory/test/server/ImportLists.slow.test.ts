/**
 * The organization's confirmed imports (`PastImports`) and the values its imports wrote (`ImportChanges`), asked of
 * the catalog's model as a member, on the real handlers and a fresh D1: each answers what today's tables hold for the
 * asker's organization and none of the other's (each organization confirms an import of its own), the values newest
 * first. After a take-back the import is still
 * listed, its items counted as stored now, and a value whose item went with the take-back reads taken back while one
 * whose item was kept, because someone changed it since, reads not. The one thing not to break: a member reads only
 * their own organization's lines.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type * as Query from "@alchemy.run/domain/Query"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView, PastImportList } from "@inventory/catalog-contract/Import/Import.read"
import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { ModelsInMemory, as, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsTakenBack, itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { editAsMarcus, itemsAs } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

/** What the test may fail with: the client's calls, the staging of the file and the SQL it reads. */
type Failure =
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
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
  const confirmed = yield* client.imports
    .commit({
      params: { id: staged.id },
      payload: ConfirmRequest.make({
        ...pressed(staged),
        revision: staged.revision,
        madeOn: {},
        set: {},
        clear: []
      })
    })
    .pipe(acting)
  const result = yield* Effect.fromOption(confirmed.result)
  const atLeast = MutableRef.getAndSet(confirmation, [])
  assertTrue(A.isReadonlyArrayNonEmpty(atLeast), "the handler must send ConfirmImport and receive its commits")
  const { past } = yield* listsAs({ memberId, atLeast })
  assertTrue(
    A.some(past.imports, (line) => line.id === staged.id),
    "the import must already be listed at its confirm receipt"
  )
  yield* itemsWritten({ importId: staged.id, memberId })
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

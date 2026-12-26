/**
 * What a press of Confirm reads on fresh local D1: the items it compares with, each with its version, the imports whose
 * items may still be being written, and which import stored an item the model has no row of yet. Each read is also
 * asked for its plan, on the real migrations.
 *
 * And the press itself, through the app's handlers, while the model is held before it writes another import's items:
 * it is refused and stages nothing, for an item it would replace and for a new one, and pressed again once those
 * items are written it leaves the item with the same values in D1 and in the model.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanExpiryPage } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ItemOrigins } from "@inventory/catalog-domain/Item/ItemOrigins.port"
import { VersionedItems } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { ItemOrigin } from "@inventory/catalog-domain/Item/values/ItemOrigin.value"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"
import { ItemOriginsD1 } from "@inventory/catalog-host/ItemOriginsD1"
import { VersionedItemsD1 } from "@inventory/catalog-host/VersionedItemsD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TestDatabase, aroundWrites, as, heldStores, noAi, testAppWithOn } from "./support/app.ts"
import { delivering } from "./support/delivering.ts"
import { emptyPlanOf } from "./support/emptyPlan.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsWritten, statusOf } from "./support/model.ts"
import { planOf, plansOf } from "./support/plan.ts"
import { pressed } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { itemsAs, storedItems } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")
const at = "2026-12-15T00:00:00.000Z"
const idOf = (last: string) => `0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1d${last}`

const database = Layer.mergeAll(VersionedItemsD1, ConfirmPlanStoreD1, ItemOriginsD1).pipe(
  Layer.provideMerge(TestDatabase)
)

/** One organization's import, with the member who confirmed it. */
type Importing = { readonly organizationId: OrganizationId; readonly importId: string; readonly member: string }

/** The import's draft and its confirm, which every stored item names. */
const imported = Effect.fnUntraced(function* ({
  organizationId,
  importId,
  member
}: Importing): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO importDraft (id,organizationId,actorId,actorName,fileName,headJson,rowCount,status,createdAt)
  VALUES (${importId},${organizationId},${member},'Member','items.csv','{}',1,'Imported',${at})`
  yield* sql`INSERT INTO importBatch (id,organizationId,importId,confirmedById,confirmedByName,confirmedAt)
  VALUES (${`confirm-${importId}`},${organizationId},${importId},${member},'Member',${at})`
})

/** One stored item, with the row the model holds of it when `version` names one. */
const stored = Effect.fnUntraced(function* (
  input: Importing & { readonly id: string; readonly sku: string; readonly version: O.Option<string> }
): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const { organizationId, importId, member, id, sku, version } = input
  const sql = yield* SqlClient.SqlClient
  const confirm = `confirm-${importId}`
  yield* sql`INSERT INTO item (id,organizationId,sku,skuKey,name,category,uom,unitCost,importId,batchId,sourceRow,createdById,createdBy,createdAt)
  VALUES (${id},${organizationId},${sku},${sku},'Steel Bolt','Components','EA','3',${importId},${confirm},2,${member},'Member',${at})`
  const rows = O.toArray(version)
  yield* Effect.forEach(
    rows,
    (held) =>
      sql`INSERT INTO itemRow (organizationId,item,createdBy,importId,confirm,sourceRow,sourcePart,fields,version,createdAt)
    VALUES (${organizationId},${`${organizationId}/${sku}`},${member},${importId},${confirm},2,0,'{}',${held},${at})`,
    { concurrency: 1, discard: true }
  )
})

layer(database, { timeout: "60 seconds" })("what a press reads on D1", (it) => {
  it.effect(
    "the items asked come with the version of the model's row, or none, from the asking organization only",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      VersionedItems | SqlClient.SqlClient
    > {
      const items = yield* VersionedItems
      const ours = { organizationId: prairie, importId: idOf("01"), member: "mem_dana" }
      const theirs = { organizationId: northline, importId: idOf("02"), member: "mem_elena" }
      yield* imported(ours)
      yield* imported(theirs)
      yield* stored({ ...ours, id: idOf("a1"), sku: "BLT-0042", version: O.some("v1") })
      yield* stored({ ...ours, id: idOf("a2"), sku: "NUT-0042", version: O.none() })
      yield* stored({ ...ours, id: idOf("a3"), sku: "PIN-0042", version: O.some("v3") })
      yield* stored({ ...theirs, id: idOf("a4"), sku: "BLT-0042", version: O.some("v9") })
      // 6,000 keys are read in two pieces, and the two SKUs answered lie in different ones. PIN-0042 is not asked.
      const others = A.makeBy(5_998, (index) => `NOT-${index}`)
      const keys = ["BLT-0042", ...others, "NUT-0042"]
      const read = yield* items.among({ organizationId: prairie, keys })
      expect(A.map(read, (one) => [one.stored.id, one.stored.name, one.version])).toEqual([
        [idOf("a1"), "Steel Bolt", O.some("v1")],
        [idOf("a2"), "Steel Bolt", O.none()]
      ])
      const none = yield* items.among({ organizationId: prairie, keys: [] })
      expect(none).toEqual([])
    })
  )

  it.effect(
    "an item's values and its version are read by one statement, each table by the item's key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      VersionedItems | SqlClient.SqlClient
    > {
      const items = yield* VersionedItems
      const plans = yield* plansOf(items.among({ organizationId: prairie, keys: ["BLT-0042"] }))
      // A second statement for the versions would let an edit land between the two.
      expect(plans).toHaveLength(1)
      for (const plan of plans) {
        expect(plan).toMatch(/SEARCH item USING INDEX \S+ \(organizationId=\? AND skuKey=\?\)/)
        expect(plan).toMatch(/SEARCH itemRow USING INDEX \S+ \(organizationId=\? AND item=\?\)/)
      }
    })
  )

  it.effect(
    "the imports that may be writing are those with an uncounted confirm or a plan neither counted nor kept, of the asking organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ConfirmPlanStore | SqlClient.SqlClient
    > {
      const plans = yield* ConfirmPlanStore
      const sql = yield* SqlClient.SqlClient
      const importOf = (last: string) => ImportId.make(idOf(last))
      const confirmOf = (last: string) => ConfirmId.make(idOf(last))
      const own = importOf("10")
      const unsent = importOf("11")
      const writing = importOf("12")
      const written = importOf("13")
      const kept = importOf("14")
      const keptWriting = importOf("16")
      // Kept first, while their plans are the only ones there are.
      yield* Effect.forEach(
        [
          { importId: kept, commandId: confirmOf("24") },
          { importId: keptWriting, commandId: confirmOf("27") }
        ],
        (one) => plans.stage({ organizationId: prairie, plan: emptyPlanOf({ ...one, digest: "digest" }) }),
        { concurrency: 1, discard: true }
      )
      const now = yield* DateTime.now
      const page = ConfirmPlanExpiryPage.make({
        before: DateTime.add(now, { milliseconds: 1 }),
        after: O.none(),
        take: 10
      })
      const expired = yield* plans.expired(page)
      expect(expired).toHaveLength(2)
      yield* Effect.forEach(expired, plans.keepAccepted, { concurrency: 1, discard: true })
      const calls = [
        { organizationId: prairie, importId: own, commandId: confirmOf("20") },
        { organizationId: prairie, importId: unsent, commandId: confirmOf("21") },
        { organizationId: prairie, importId: writing, commandId: confirmOf("22") },
        // Confirmed twice: the import is answered once.
        { organizationId: prairie, importId: writing, commandId: confirmOf("25") },
        { organizationId: prairie, importId: written, commandId: confirmOf("23") },
        { organizationId: northline, importId: importOf("15"), commandId: confirmOf("26") }
      ]
      yield* Effect.forEach(
        calls,
        ({ organizationId, ...one }) =>
          plans.stage({ organizationId, plan: emptyPlanOf({ ...one, digest: "digest" }) }),
        {
          concurrency: 1,
          discard: true
        }
      )
      yield* sql`INSERT INTO importBatchRow (organizationId,id,importId,confirmedById,confirmedByName,confirmedAt)
      VALUES (${prairie},${idOf("22")},${writing},'mem_dana','Dana Whitfield',${at}),
        (${prairie},${idOf("27")},${keptWriting},'mem_dana','Dana Whitfield',${at})`
      yield* sql`INSERT INTO importBatchRow (organizationId,id,importId,confirmedById,confirmedByName,confirmedAt,created,updated,already,notImported)
      VALUES (${prairie},${idOf("23")},${written},'mem_dana','Dana Whitfield',${at},1,0,0,0)`
      const found = yield* plans.unwritten({ organizationId: prairie, except: own })
      // An import confirmed more than a day ago and still being written has a kept plan, and its confirm no counts.
      expect(found).toEqual([unsent, writing, keptWriting])

      const read = yield* plansOf(plans.unwritten({ organizationId: prairie, except: own }))
      expect(read).toHaveLength(1)
      for (const plan of read) {
        expect(plan).toContain("confirmPlan USING INDEX confirmPlanExpiry (organizationId=? AND stagedAt>?)")
        expect(plan).toMatch(/SEARCH importBatchRow USING INDEX \S+ \(organizationId=\? AND id=\?\)/)
        expect(plan).toContain("importBatchRow USING INDEX importBatchRow_unwritten (organizationId=?)")
      }
    })
  )

  it.effect(
    "a file's thousands of items are asked in long pieces, and each stored one is found by its key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SqlError.SqlError | StorageUnavailable,
      ItemOrigins | SqlClient.SqlClient
    > {
      const origins = yield* ItemOrigins
      const sql = yield* SqlClient.SqlClient
      const held = { organizationId: prairie, importId: idOf("30"), member: "mem_dana" }
      const theirs = { organizationId: northline, importId: idOf("31"), member: "mem_elena" }
      const beforeTheModel = { organizationId: prairie, importId: idOf("32"), member: "mem_dana" }
      yield* Effect.forEach([held, theirs, beforeTheModel], imported, { concurrency: 1, discard: true })
      // The model holds the first two imports, and has no record of the third.
      yield* Effect.forEach(
        [held, theirs],
        ({ organizationId, importId }) =>
          sql`INSERT INTO importDraftFact (organizationId,importId,kind,stream,seq,position,payload)
          VALUES (${organizationId},${importId},'Fact','Import',1,0,'{}')`,
        { concurrency: 1, discard: true }
      )
      yield* stored({ ...held, id: idOf("a5"), sku: "ORG-0001", version: O.none() })
      yield* stored({ ...held, id: idOf("a6"), sku: "ORG-0002", version: O.none() })
      yield* stored({ ...held, id: idOf("a7"), sku: "ORG-0003", version: O.some("v1") })
      yield* stored({ ...beforeTheModel, id: idOf("a8"), sku: "ORG-0004", version: O.none() })
      yield* stored({ ...theirs, id: idOf("a9"), sku: "ORG-0005", version: O.none() })
      // 5,005 items are two pieces, and the two that are answered lie in different ones. ORG-0005 is asked under both
      // organizations: the other one's item is never answered.
      const nobodys = A.makeBy(4_999, (index) => `org_prairie/NOT-${index}`)
      const asked = [
        "org_prairie/ORG-0001",
        ...nobodys,
        "org_prairie/ORG-0002",
        "org_prairie/ORG-0003",
        "org_prairie/ORG-0004",
        "org_prairie/ORG-0005",
        "org_northline/ORG-0005"
      ]
      const read = origins.heldImports({ organizationId: prairie, items: asked })
      const found = yield* read
      expect(found).toEqual([
        ItemOrigin.make({ item: "org_prairie/ORG-0001", importId: ImportId.make(held.importId) }),
        ItemOrigin.make({ item: "org_prairie/ORG-0002", importId: ImportId.make(held.importId) })
      ])
      const plans = yield* plansOf(read)
      expect(plans).toHaveLength(2)
      for (const plan of plans) {
        // By the organization alone, each piece would read every item the organization has.
        expect(plan).toMatch(/SEARCH item USING INDEX \S+ \(organizationId=\? AND skuKey=\?\)/)
      }
    })
  )

  it.effect(
    "the drafts of one draftStanding are walked newest first off importDraft_standing, with no sort",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError, SqlClient.SqlClient> {
      const plan = yield* planOf(
        "SELECT id, fileName FROM importDraft WHERE organizationId = 'org' AND draftStanding = 'Open' ORDER BY createdAt DESC LIMIT 5",
        []
      )
      expect(plan).toContain("USING INDEX importDraft_standing (organizationId=? AND draftStanding=?)")
      expect(plan).not.toContain("TEMP B-TREE")
    })
  )
})

const host = heldStores()
/** Opened by a confirm that reached D1's write; the write then waits until `writesD1` is open. */
const reachedD1 = Latch.makeUnsafe(false)
const writesD1 = Latch.makeUnsafe(true)
const HeldWrites = aroundWrites({
  commit: (next) => (write) =>
    reachedD1.open.pipe(Effect.andThen(writesD1.await), Effect.andThen(Effect.suspend(() => next(write)))),
  takeBack: (next) => next
})
const letGo = Effect.andThen(host.itemWriter.open, writesD1.open)

const marcus = as("mem_marcus")
const stillWriting = DraftBusy.make({ detail: ReviewFailure.cases.Retry.make({}) })

/** The clean sample with its first item changed to `item`: its SKU, its name and its unit cost. */
const sampleWith = (item: { readonly sku: string; readonly name: string; readonly cost: string }): string => {
  const file = Str.replace(
    "SHH-9574,Oak Foam Insert,Oak foam insert for general use.,packaging,EA,12.33,",
    `${item.sku},${item.name},Oak foam insert for general use.,packaging,EA,${item.cost},`
  )(clean)
  expect(file).not.toBe(clean)
  return file
}

interface Page {
  readonly client: Pick<TestClient, "imports">
  readonly view: ImportView
}

const readAgain = ({ client, view }: Page) =>
  client.imports.get({ query: { row: [] }, params: { id: view.id } }).pipe(marcus)

/** Import pressed by Marcus with `payload`, made from the review the page shows. */
const press = ({ client, view, payload }: Page & { readonly payload: ConfirmRequest }) =>
  client.imports.commit({ params: { id: view.id }, payload }).pipe(marcus)

/** The review of a file whose row 2 replaces the stored item, as Marcus reads it once that is chosen. */
const replacing = Effect.fn("test.safePress.replacing")(function* (input: {
  readonly client: TestClient
  readonly file: File
}): Effect.fn.Return<
  ImportView,
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<typeof savedBy>>
  | Effect.Error<ReturnType<typeof readAgain>>,
  Models
> {
  const { client } = input
  const table = yield* stage(input.file)
  const view = yield* upload({ client, table }).pipe(marcus)
  yield* savedBy({
    who: Members.marcus,
    id: view.id,
    set: { "row-2": RowDecision.fromFlags({ stored: "Replace" }) }
  })
  return yield* readAgain({ client, view })
}, Effect.scoped)

/** Waits until the model holds the import as confirmed with its items not written, which the shut writer keeps so. */
const heldWriting = Effect.fn("test.safePress.heldWriting")(function* (
  importId: ImportId
): Effect.fn.Return<void, never, Models | Scope.Scope | SqlClient.SqlClient> {
  const state = yield* statusOf({ importId, memberId: "mem_marcus" }).pipe(
    Effect.repeat({ until: O.exists(ImportState.itemsBeingWritten), times: 2000 }),
    delivering
  )
  assertTrue(O.exists(state, ImportState.itemsBeingWritten), "expected the import confirmed and still being written")
})

/** The import each plan staged under the press's id is of: none for a press refused before it staged one. */
const stagedUnder = Effect.fn("test.safePress.stagedUnder")(function* (
  payload: ConfirmRequest
): Effect.fn.Return<ReadonlyArray<unknown>, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* sql`SELECT importId FROM confirmPlan
    WHERE organizationId = ${prairie} AND commandId = ${payload.commandId}`
})

/** The name and the unit cost `items` hold of the SKU. */
const valuesOf = (input: { readonly items: ReadonlyArray<StoredItem>; readonly sku: string }) =>
  A.findFirst(input.items, (item) => item.sku === input.sku).pipe(
    O.map((item) => [item.name, BigDecimal.format(item.unitCost)])
  )

type PressErrors =
  | Effect.Error<ReturnType<typeof replacing>>
  | Effect.Error<ReturnType<typeof press>>
  | Cause.NoSuchElementError
  | ImportView
  | SqlError.SqlError
  | StorageUnavailable
// literal-case: HttpApi group names.
type PressNeeds = TestApiNeeds<"imports"> | ImportStore | Models | Scope.Scope | SqlClient.SqlClient

layer(testAppWithOn({ ai: noAi, around: O.some(HeldWrites), models: host.models }), { timeout: "60 seconds" })(
  "a press while another import's items are being written",
  (it) => {
    it.effect(
      "is refused for an item it would replace, and once they are written leaves one value in D1 and in the model",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressErrors, PressNeeds> {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const sku = "SHH-9574"
        const memberId = "mem_marcus"
        const table = yield* stage(new File([clean], "items_clean.csv"))
        const first = yield* upload({ client, table }).pipe(marcus)
        yield* press({ client, view: first, payload: ConfirmRequest.make(pressed(first)) })
        yield* itemsWritten({ importId: first.id, memberId })

        const larger = sampleWith({ sku, name: "Oak Foam Insert XL", cost: "14.10" })
        const one = yield* replacing({ client, file: new File([larger], "items_larger.csv") })
        yield* host.itemWriter.close
        yield* press({ client, view: one, payload: ConfirmRequest.make(pressed(one)) }).pipe(delivering)
        yield* heldWriting(one.id)

        // Uploaded now, the second file is compared with the value D1 has already taken from the first.
        const smaller = sampleWith({ sku, name: "Oak Foam Insert S", cost: "9.95" })
        const other = yield* replacing({ client, file: new File([smaller], "items_smaller.csv") })
        const before = yield* storedItems(prairie)
        expect(valuesOf({ items: before, sku })).toEqual(O.some(["Oak Foam Insert XL", "14.1"]))
        const early = ConfirmRequest.make(pressed(other))
        const refused = yield* press({ client, view: other, payload: early }).pipe(Effect.flip, delivering)
        expect(refused).toEqual(stillWriting)
        const stagedEarly = yield* stagedUnder(early)
        expect(stagedEarly).toEqual([])
        const after = yield* storedItems(prairie)
        expect(after).toEqual(before)

        yield* host.itemWriter.open
        yield* itemsWritten({ importId: one.id, memberId })
        const again = yield* readAgain({ client, view: other })
        const late = ConfirmRequest.make(pressed(again))
        yield* press({ client, view: again, payload: late }).pipe(delivering)
        yield* itemsWritten({ importId: other.id, memberId })
        const stagedLate = yield* stagedUnder(late)
        expect(stagedLate).toHaveLength(1)
        const inD1 = yield* storedItems(prairie)
        const inTheModel = yield* itemsAs(memberId)
        const written = O.some(["Oak Foam Insert S", "9.95"])
        expect([valuesOf({ items: inD1, sku }), valuesOf({ items: inTheModel, sku })]).toEqual([written, written])
      }, Effect.ensuring(letGo))
    )

    it.effect(
      "is refused for a new item the other import has not stored yet, which then reads as already there",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressErrors, PressNeeds> {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const sku = "SHH-9575"
        const file = sampleWith({ sku, name: "Oak Foam Corner", cost: "3.25" })
        const table = yield* stage(new File([file], "items_corner.csv"))
        const one = yield* upload({ client, table }).pipe(marcus)
        // The model takes the first press, which then waits before D1's write: no table holds the item.
        yield* Effect.all([host.itemWriter.close, writesD1.close, reachedD1.close], { concurrency: 1, discard: true })
        const waiting = yield* press({ client, view: one, payload: ConfirmRequest.make(pressed(one)) }).pipe(
          Effect.forkScoped
        )
        yield* delivering(reachedD1.await)
        yield* heldWriting(one.id)

        const other = yield* upload({ client, table }).pipe(marcus)
        expect(other.progress.ready).toBeGreaterThan(0)
        const early = ConfirmRequest.make(pressed(other))
        const refused = yield* press({ client, view: other, payload: early }).pipe(Effect.flip, delivering)
        expect(refused).toEqual(stillWriting)
        const stagedEarly = yield* stagedUnder(early)
        expect(stagedEarly).toEqual([])
        const unstored = yield* storedItems(prairie)
        expect(valuesOf({ items: unstored, sku })).toEqual(O.none())

        yield* letGo
        yield* waiting.pipe(Fiber.join, delivering)
        yield* itemsWritten({ importId: one.id, memberId: "mem_marcus" })
        const again = yield* readAgain({ client, view: other })
        expect([again.progress.ready, again.progress.needs]).toEqual([0, 0])
        const inD1 = yield* storedItems(prairie)
        const inTheModel = yield* itemsAs("mem_marcus")
        const written = O.some(["Oak Foam Corner", "3.25"])
        expect([valuesOf({ items: inD1, sku }), valuesOf({ items: inTheModel, sku })]).toEqual([written, written])
      }, Effect.ensuring(letGo))
    )
  }
)

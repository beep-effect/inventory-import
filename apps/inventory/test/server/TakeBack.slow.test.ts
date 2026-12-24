/**
 * A take-back of an import confirmed twice (155 items, then one more after an answer): its result and its audit
 * line count every item it removed across both confirms, read from what was stored. And a row with two problems
 * names both in its reason. And a take-back of an import that replaced a stored item puts it back as it was, unless
 * someone changed it after the replace: then it is kept and named.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type { SchemaError } from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  DraftMoved,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportKept, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { TakeBackCounts } from "@inventory/catalog-domain/Import/values/TakeBackCounts.value"
import { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import { TakeBackPreviewStoreD1 } from "@inventory/catalog-host/TakeBackPreviewStoreD1"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import { digits } from "../support/cost.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as, heldStores, logMark, loggedSince, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsTakenBack, itemsWritten, recorded } from "./support/model.ts"
import { pressed, removeOf, takeBackOf } from "./support/press.ts"
import { savedBy, savedIn } from "./support/saved.ts"
import { editAsMarcus, itemsAs, pastImportsOf, storedItems } from "./support/stored.ts"
import { trailHolding } from "./support/trail.ts"
import { upload } from "./support/upload.ts"

layer(TypedApp)("a take-back after two confirms", (it) => {
  it.effect(
    "says every item it removed, in its event and in the audit trail, and Items is empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const params = { id: staged.id }
      const first = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(staged),
            revision: staged.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(marcus)
      const firstResultOption = first.result
      assertTrue(O.isSome(firstResultOption), "expected firstResult to be present")
      const firstResult = firstResultOption.value
      expect(firstResult.created).toBe(155)
      // Listed among the past imports at once, its items counted from what is stored.
      const listed = yield* pastImportsOf("org_prairie")
      expect(A.map(listed, (past) => [past.id, past.status, past.items, past.notImported])).toEqual([
        [staged.id, "Imported", 155, 45]
      ])
      // Opened again, one answer given (the decimal comma on row 55), confirmed again: one more item.
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      yield* client.imports.reopen({ params }).pipe(marcus)
      // The answer is sent as the screen sends an act, in the import's second opening, before the press.
      yield* savedIn({
        who: Members.marcus,
        id: staged.id,
        set: { "row-55": RowDecision.fromFlags({ accepted: ["unitCost"] }) },
        opening: 1
      })
      const answered = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      const second = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(answered),
            revision: answered.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(marcus)
      expect([second.takeBack.confirms.length, second.takeBack.removable]).toEqual([2, 156])
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const storedAt148 = yield* itemsAs("mem_marcus")
      expect(storedAt148).toHaveLength(156)

      const back = yield* client.imports.takeBack({ params, payload: takeBackOf(second) }).pipe(marcus)
      const takeBacks = A.filter(back.history, ImportEvent.guards.TakenBack)
      expect(A.map(takeBacks, (event) => [event.removed, event.kept])).toEqual([[156, 0]])
      yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      const storedAt154 = yield* itemsAs("mem_marcus")
      expect(storedAt154).toHaveLength(0)
      // Still listed, so its result stays one click away, with nothing of it left in the system.
      const after = yield* pastImportsOf("org_prairie")
      expect(A.map(after, (past) => [past.status, past.items])).toEqual([["TakenBack", 0]])
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, (line) => line.action === "TookBackAnImport")
      })
      expect(A.filter(trail, (entry) => entry.action === "TookBackAnImport")).toHaveLength(1)
      const lineOption = A.findFirst(trail, (entry) => entry.action === "TookBackAnImport")
      assertTrue(O.isSome(lineOption), "expected line to be present")
      const line = lineOption.value
      expect(Str.includes("removed 156 items")(line.detail)).toBe(true)
    })
  )

  it.effect(
    "a row with two problems names both: row 56 has two preferred vendors and shares its SKU with row 151",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const rows = review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices: [],
        decisions: {},
        storedItems: []
      }).rows
      const leftOutOption = A.findFirst(rows, (row) => row.rowNumber === 56)
      assertTrue(O.isSome(leftOutOption), "expected leftOut to be present")
      const leftOut = leftOutOption.value
      expect(A.filter(leftOut.reasons, RowReason.guards.PreferredVendors)).toHaveLength(1)
      expect(A.map(A.filter(leftOut.reasons, RowReason.guards.ClashingRows), (reason) => reason.rivals)).toEqual([
        { places: [{ rowNumber: 151, label: O.none() }], remaining: 0 }
      ])
    })
  )
})

layer(TypedApp)("vendor cost from the file to Items", (it) => {
  it.effect(
    "stores the exact digits of a numeric vendor cost",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      TestApiNeeds<"imports"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const csv =
        "SKU,Name,Category,UOM,Unit Cost,Quantity on Hand,Vendors\n" +
        'ZZZ-9999,Bracket,components,EA,2,3,"[{""vendor_name"":""Acme"",""unit_cost"":999999999999.0003}]"\n'
      const table = yield* stage(new File([csv], "vendor-cost.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      yield* client.imports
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
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const items = yield* itemsAs("mem_marcus")
      const stored = A.findFirst(items, (item) => item.sku === "ZZZ-9999")
      expect(O.map(stored, (item) => A.map(item.vendors, (vendor) => digits(vendor.unitCost)))).toEqual(
        O.some(["999999999999.0003"])
      )
    })
  )
})

interface Replacement {
  readonly client: TestClient
  readonly marcus: ReturnType<typeof as>
  readonly first: ImportView
  readonly second: ImportView
  readonly replaced: ImportView
  readonly insert: StoredItem
}

// The clean sample, then a copy whose row 2 (SKU SHH-9574) has another name and cost, replaced as the person chose.
const importWithReplacement = Effect.fn("test.importWithReplacement")(function* (createAlso: boolean): Effect.fn.Return<
  Replacement,
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | SchemaError
  | StorageUnavailable,
  // literal-case: HttpApi group names.
  TestApiNeeds<"imports" | "activity"> | Models
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
  const marcus = as("mem_marcus")
  const first = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
  yield* client.imports
    .commit({
      params: { id: first.id },
      payload: ConfirmRequest.make({ ...pressed(first), revision: first.revision, madeOn: {}, set: {}, clear: [] })
    })
    .pipe(marcus)
  // The second confirm replaces SHH-9574 on the version `ItemRows` holds when its plan is staged. The first confirm's
  // items reach the model a moment after its press (on the fixture's clock, only as a test moves it), and a confirm
  // pressed before then is refused as still writing.
  yield* itemsWritten({ importId: first.id, memberId: "mem_marcus" })
  const source = createAlso ? Str.replace("GZN-1338,", "AAA-0002,")(clean) : clean
  const copy = Str.replace(
    "SHH-9574,Oak Foam Insert,Oak foam insert for general use.,packaging,EA,12.33,",
    "SHH-9574,Oak Foam Insert XL,Oak foam insert for general use.,packaging,EA,14.10,"
  )(source)
  expect(copy).not.toBe(source)
  const second = yield* upload({ client, table: yield* stage(new File([copy], "items_changed.csv")) }).pipe(marcus)
  // Replace is chosen as the screen chooses it, an act sent to the model before the press, and the press names the
  // review that act made. A confirm carrying a choice of its own (`set`) is refused: the choice is saved first.
  yield* savedBy({ who: Members.marcus, id: second.id, set: { "row-2": RowDecision.fromFlags({ stored: "Replace" }) } })
  const chosen = yield* client.imports.get({ query: { row: [] }, params: { id: second.id } }).pipe(marcus)
  const replaced = yield* client.imports
    .commit({
      params: { id: second.id },
      payload: ConfirmRequest.make({ ...pressed(chosen), revision: chosen.revision, madeOn: {}, set: {}, clear: [] })
    })
    .pipe(marcus)
  const replacedResultOption = replaced.result
  assertTrue(O.isSome(replacedResultOption), "expected replacedResult to be present")
  const replacedResult = replacedResultOption.value
  expect([replacedResult.updated, replacedResult.created]).toEqual([1, createAlso ? 1 : 0])
  yield* itemsWritten({ importId: second.id, memberId: "mem_marcus" })
  const stored = yield* itemsAs("mem_marcus")
  const insertOption = A.findFirst(stored, (item) => item.sku === "SHH-9574")
  assertTrue(O.isSome(insertOption), "expected insert to be present")
  const insert = insertOption.value
  expect([insert.name, digits(insert.unitCost), insert.revision]).toEqual(["Oak Foam Insert XL", "14.1", 2])
  return { client, marcus, first, second, replaced, insert }
})

const replaceRow2 = () => importWithReplacement(false)

const host = heldStores()
layer(testAppOn(host.models), { timeout: "60 seconds" })("Remove during a take-back", (it) => {
  it.effect(
    "keeps the reopened draft until the new SKU is gone and the replaced item is restored",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Cause.NoSuchElementError
      | Effect.Error<ReturnType<typeof importWithReplacement>>
      | Effect.Error<ReturnType<TestClient["imports"]["reopen"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["remove"]>>,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity"> | Models | Scope.Scope
    > {
      const { client, marcus, second } = yield* importWithReplacement(true)
      const params = { id: second.id }
      const key = { importId: second.id, memberId: "mem_marcus" }
      const reopened = yield* client.imports.reopen({ params }).pipe(marcus)
      yield* host.takeBackRead.close
      const draft = yield* Effect.gen(function* () {
        const back = yield* client.imports.takeBack({ params, payload: takeBackOf(reopened) }).pipe(marcus)
        yield* host.readingItems.await
        expect(back).toMatchObject({ status: "Open", createdRows: [], takeBack: { confirms: [] } })
        const before = yield* recorded(key)
        const refused = yield* client.imports.remove({ params, payload: removeOf(back) }).pipe(marcus, Effect.result)
        assertFailure(refused, ImportKept.make({ detail: ReviewFailure.cases.KeptDuringTakeBack.make({}) }))
        assertTrue(ImportKept.is(refused.failure), "the refusal must keep the import")
        expect(refused.failure.reason).toBe("This import is still being taken back. Remove it once that finishes.")
        const current = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus)
        expect(current).toEqual(back)
        const recordedAfter = yield* recorded(key)
        expect(recordedAfter).toEqual(before)
        const pending = yield* itemsAs(key.memberId)
        expect(A.some(pending, (item) => item.sku === "AAA-0002")).toBe(true)
        const replaced = yield* Effect.fromOption(A.findFirst(pending, (item) => item.sku === "SHH-9574"))
        expect([replaced.name, digits(replaced.unitCost)]).toEqual(["Oak Foam Insert XL", "14.1"])
        return current
      }).pipe(Effect.ensuring(host.takeBackRead.open))

      const press = yield* Effect.fromOption(draft.press)
      yield* itemsTakenBack({ ...key, reopenedAt: press.seen })
      const after = yield* itemsAs(key.memberId)
      expect(A.some(after, (item) => item.sku === "AAA-0002")).toBe(false)
      const restored = yield* Effect.fromOption(A.findFirst(after, (item) => item.sku === "SHH-9574"))
      expect([restored.name, digits(restored.unitCost)]).toEqual(["Oak Foam Insert", "12.33"])
      yield* client.imports.remove({ params, payload: removeOf(draft) }).pipe(marcus)
      const gone = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus, Effect.result)
      assertFailure(
        gone,
        ImportNotFound.make({
          detail: ReviewFailure.cases.MissingImport.make({}),
          organizationId: Members.marcus.organizationId
        })
      )
    })
  )
})

layer(TypedApp)("a take-back of an import that replaced a stored item", (it) => {
  it.effect(
    "puts the item back with its original name and cost, and says it restored 1",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity"> | Models | ImportStore
    > {
      const { client, marcus, first, second, replaced } = yield* replaceRow2()
      expect([replaced.takeBack.removable, replaced.takeBack.restorable, replaced.takeBack.changedCount]).toEqual([
        0, 1, 0
      ])
      const back = yield* client.imports
        .takeBack({ params: { id: second.id }, payload: takeBackOf(replaced) })
        .pipe(marcus)
      const eventOption = A.findFirst(back.history, ImportEvent.guards.TakenBack)
      assertTrue(O.isSome(eventOption), "expected event to be present")
      const event = eventOption.value
      expect([event.removed, event.restored, event.kept]).toEqual([0, 1, 0])
      const backResultOption = back.result
      assertTrue(O.isSome(backResultOption), "expected backResult to be present")
      const backResult = backResultOption.value
      expect([back.status, backResult.updated, backResult.takenBack]).toEqual(["TakenBack", 0, 1])
      // The original table restores revision 1. A restore in the model advances its own revision.
      const after = yield* storedItems("org_prairie")
      const insertOption = A.findFirst(after, (item) => item.sku === "SHH-9574")
      assertTrue(O.isSome(insertOption), "expected insert to be present")
      const insert = insertOption.value
      expect([insert.name, digits(insert.unitCost), insert.revision, after.length]).toEqual([
        "Oak Foam Insert",
        "12.33",
        1,
        25
      ])
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, (line) => line.action === "TookBackAnImport")
      })
      expect(A.filter(trail, (entry) => entry.action === "TookBackAnImport")).toHaveLength(1)
      const lineOption = A.findFirst(trail, (entry) => entry.action === "TookBackAnImport")
      assertTrue(O.isSome(lineOption), "expected line to be present")
      const line = lineOption.value
      expect(line.detail).toBe("items_changed.csv: removed 0 items, restored 1 item it had replaced")
      // Back as the first import created it, so that import can take it back again with the others.
      const original = yield* client.imports.get({ query: { row: [] }, params: { id: first.id } }).pipe(marcus)
      expect(original.takeBack.removable).toBe(25)
      // A second press finds nothing in force and writes nothing.
      yield* client.imports.takeBack({ params: { id: second.id }, payload: takeBackOf(replaced) }).pipe(marcus)
      const recent = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(recent, (e) => e.action === "TookBackAnImport")).toHaveLength(1)
    })
  )
})

layer(TypedApp)("a take-back of an import whose replaced item was edited since", (it) => {
  it.effect(
    "keeps the edited item as it is and names it, and restores nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity"> | Models
    > {
      const { client, marcus, second, insert } = yield* replaceRow2()
      yield* editAsMarcus(ItemEdit.make(Struct.assign(insert, { name: "Oak Foam Insert, edited" })))
      const before = yield* client.imports.get({ query: { row: [] }, params: { id: second.id } }).pipe(marcus)
      expect([before.takeBack.restorable, before.takeBack.changedCount]).toEqual([0, 1])
      expect(A.map(before.takeBack.changed, (item) => item.sku)).toEqual(["SHH-9574"])
      const back = yield* client.imports
        .takeBack({ params: { id: second.id }, payload: takeBackOf(before) })
        .pipe(marcus)
      const eventOption = A.findFirst(back.history, ImportEvent.guards.TakenBack)
      assertTrue(O.isSome(eventOption), "expected event to be present")
      const event = eventOption.value
      expect([event.removed, event.restored, event.kept]).toEqual([0, 0, 1])
      const backResultOption = back.result
      assertTrue(O.isSome(backResultOption), "expected backResult to be present")
      const backResult = backResultOption.value
      expect([backResult.updated, backResult.takenBack]).toEqual([1, 0])
      expect([back.takeBack.keptCount, A.map(back.takeBack.kept, (item) => item.sku)]).toEqual([1, ["SHH-9574"]])
      yield* itemsTakenBack({ importId: second.id, memberId: "mem_marcus" })
      const stored = yield* itemsAs("mem_marcus")
      const afterOption = A.findFirst(stored, (item) => item.sku === "SHH-9574")
      assertTrue(O.isSome(afterOption), "expected after to be present")
      const after = afterOption.value
      expect([after.name, digits(after.unitCost), after.revision]).toEqual(["Oak Foam Insert, edited", "14.1", 3])
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, (line) => line.action === "TookBackAnImport")
      })
      expect(A.filter(trail, (entry) => entry.action === "TookBackAnImport")).toHaveLength(1)
      const lineOption = A.findFirst(trail, (entry) => entry.action === "TookBackAnImport")
      assertTrue(O.isSome(lineOption), "expected line to be present")
      const line = lineOption.value
      expect(line.detail).toBe("items_changed.csv: removed 0 items, kept 1 that had changed since")
    })
  )
})

layer(TypedApp)("take-back counts from D1", (it) => {
  it.effect(
    "counts one edited replacement and one edited creation in their own fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof importWithReplacement>> | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity"> | Models | ImportStore
    > {
      const { second, insert } = yield* importWithReplacement(true)
      const store = yield* ImportStore
      const org = OrganizationId.make("org_prairie")
      const stored = yield* itemsAs("mem_marcus")
      const created = A.findFirst(stored, (item) => item.sku === "AAA-0002")
      assertTrue(O.isSome(created), "expected created to be present")

      yield* editAsMarcus(ItemEdit.make(Struct.assign(insert, { name: "Oak Foam Insert XL, edited" })))
      const replacementOnly = yield* store.takeBackCounts(second.id, org)
      expect(replacementOnly).toEqual(TakeBackCounts.make({ kept: 0, keptReplaced: 1 }))

      yield* editAsMarcus(ItemEdit.make(Struct.assign(created.value, { name: "Poly Label Roll, edited" })))
      const bothEdited = yield* store.takeBackCounts(second.id, org)
      expect(bothEdited).toEqual(TakeBackCounts.make({ kept: 1, keptReplaced: 1 }))
    })
  )
})

layer(TakeBackPreviewStoreD1.pipe(Layer.provideMerge(TypedApp)))(
  "what a take-back would do now, as TakeBackPreview's store reads it from D1",
  (it) => {
    it.effect(
      "names and counts the edited creation and the edited replacement in one batch, its counts adding up, as takeBackState reads them",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof importWithReplacement>> | StorageUnavailable,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | Models | ImportStore | TakeBackPreviewStore
      > {
        const { second, insert } = yield* importWithReplacement(true)
        const store = yield* ImportStore
        const org = OrganizationId.make("org_prairie")
        const previews = yield* TakeBackPreviewStore
        const previewOf = previews.preview(second.id, org)
        const before = yield* previewOf
        const stored = yield* itemsAs("mem_marcus")
        const created = A.findFirst(stored, (item) => item.sku === "AAA-0002")
        assertTrue(O.isSome(created), "expected created to be present")
        yield* editAsMarcus(ItemEdit.make(Struct.assign(insert, { name: "Oak Foam Insert XL, edited" })))
        yield* editAsMarcus(ItemEdit.make(Struct.assign(created.value, { name: "Poly Label Roll, edited" })))
        const after = yield* previewOf
        expect([after.removable, after.restorable]).toEqual([before.removable - 1, before.restorable - 1])
        expect(
          A.sort(
            A.map(after.changed, (item) => item.sku),
            Str.Order
          )
        ).toEqual(["AAA-0002", "SHH-9574"])
        expect([after.changedCount, after.changedCreatedCount, after.changedReplacedCount]).toEqual([2, 1, 1])
        expect(after.changedCreatedCount + after.changedReplacedCount).toBe(after.changedCount)
        // The same statements `ImportStore` runs: no second definition of what a take-back would do.
        const state = yield* store.takeBackState(second.id, org)
        const counts = yield* store.takeBackCounts(second.id, org)
        expect(after).toEqual(
          TakeBackPreviewRead.make({
            removable: state.removable,
            restorable: state.restorable,
            changed: state.changed,
            changedCount: state.changedCount,
            kept: state.kept,
            keptCount: state.keptCount,
            changedCreatedCount: counts.kept,
            changedReplacedCount: counts.keptReplaced
          })
        )
      })
    )
  }
)

layer(TypedApp)("a take-back sent to the catalog's model (host-18)", (it) => {
  it.effect(
    "records ImportTakenBack with what D1 counts; pressed again it writes nothing and answers the import as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      yield* client.imports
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
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const stored = yield* itemsAs("mem_marcus")
      const firstOption = A.head(stored)
      assertTrue(O.isSome(firstOption), "expected a stored item")
      const first = firstOption.value
      yield* editAsMarcus(ItemEdit.make(Struct.assign(first, { name: `${first.name}, edited` })))

      const shown = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      const back = yield* client.imports
        .takeBack({ params: { id: staged.id }, payload: takeBackOf(shown) })
        .pipe(marcus)
      // The walk then records `ItemsTakenBack` with the model's own counts (the model took the edit, and D1's row
      // followed it); `ImportTakenBack` keeps what D1 counted.
      const walked = yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      assertTrue(O.isSome(walked), "expected the model to hold the import")
      expect(walked.value).toMatchObject({ status: "TakenBack" })
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      const tags = A.map(events, (event) => event.tag)
      expect(tags).toEqual(["ImportStaged", "ImportConfirmed", "ItemsWritten", "ImportTakenBack", "ItemsTakenBack"])
      expect(
        A.map(
          A.filter(events, (event) => event.tag === "ImportTakenBack"),
          ({ removed, kept }) => [removed, kept]
        )
      ).toEqual([[O.some(stored.length - 1), O.some(1)]])
      expect(
        A.map(
          A.filter(events, (event) => event.tag === "ImportTakenBack"),
          (event) => event.by
        )
      ).toEqual([O.some("mem_marcus")])

      // Pressed again from the screen it read before: nothing is written, and the answer is the import as it is.
      const again = yield* client.imports
        .takeBack({ params: { id: staged.id }, payload: takeBackOf(shown) })
        .pipe(marcus)
      expect([again.status, again.revision, again.history.length]).toEqual([
        back.status,
        back.revision,
        back.history.length
      ])
      const left = yield* itemsAs("mem_marcus")
      expect(A.map(left, (item) => item.sku)).toEqual([first.sku])
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(trail, (entry) => entry.action === "TookBackAnImport")).toHaveLength(1)
      const after = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(after, (event) => event.tag)).toEqual(tags)
    })
  )
})

layer(TypedApp)("a take-back walked by the catalog's model (catalog-22)", (it) => {
  it.effect(
    "the messy sample taken back is reopened once the walk records ItemsTakenBack, never refused for ever",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([messy], "items_messy.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      const confirmed = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(staged),
            revision: staged.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      yield* client.imports.takeBack({ params, payload: takeBackOf(confirmed) }).pipe(marcus)
      // The walk runs after the press, from the committed take-back: once it is recorded, nothing stands in the way.
      const walked = yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      const reopened = yield* client.imports.reopen({ params }).pipe(marcus)
      expect(reopened.status).toBe("Open")
      assertTrue(O.isSome(walked), "expected the model to hold the import")
      expect(walked.value).toMatchObject({ status: "TakenBack", removed: 155, kept: 0, inForce: 0 })
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(events, (event) => event.tag)).toEqual([
        "ImportStaged",
        "ImportConfirmed",
        "ItemsWritten",
        "ImportTakenBack",
        "ItemsTakenBack",
        "ImportReopened"
      ])
      const storedAt721 = yield* itemsAs("mem_marcus")
      expect(storedAt721).toHaveLength(0)
    })
  )
})

layer(TypedApp)(
  "an item edited on the Items page, then a take-back walked by the model (catalog-22, catalog-31)",
  (it) => {
    it.effect(
      "D1 keeps the edited item, the model was told of the edit and its walk keeps it too, and no disagreement is logged",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | SchemaError
        | FileProblem
        | Forbidden
        | NotSignedIn
        | StorageUnavailable
        | UploadNotFound
        | ImportNotFound
        | AlreadyImported
        | DraftBusy
        | RevisionAhead
        | DecisionsInConfirm
        | DraftMoved
        | AcceptsTakenBack
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError
        | StorageUnavailable,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | Models | ImportStore
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const marcus = as("mem_marcus")
        const staged = yield* upload({ client, table: yield* stage(new File([messy], "items_messy.csv")) }).pipe(marcus)
        const params = { id: staged.id }
        const confirmed = yield* client.imports
          .commit({
            params,
            payload: ConfirmRequest.make({
              ...pressed(staged),
              revision: staged.revision,
              madeOn: {},
              set: {},
              clear: []
            })
          })
          .pipe(marcus)
        yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
        const stored = yield* itemsAs("mem_marcus")
        const firstOption = A.head(stored)
        assertTrue(O.isSome(firstOption), "expected the import to have written an item")
        const first = firstOption.value
        const request = ItemEdit.make(Struct.assign(first, { name: `${first.name}, edited` }))
        const edited = yield* editAsMarcus(request)
        const retry = yield* editAsMarcus(request)
        expect(retry).toEqual(edited)
        const edits = yield* client.activity.recent().pipe(marcus)
        expect(A.filter(edits, (line) => line.action === "EditedAnItem")).toMatchObject([
          {
            actorId: "mem_marcus",
            actorName: "Marcus Oyelaran",
            operator: O.none(),
            detail: `${first.sku} ${edited.name}`
          }
        ])
        const mark = yield* logMark
        const back = yield* client.imports.takeBack({ params, payload: takeBackOf(confirmed) }).pipe(marcus)
        const walked = yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
        const logged = yield* loggedSince(mark)
        // What the person reads is D1's: one item kept and named.
        expect([back.takeBack.keptCount, A.map(back.takeBack.kept, (item) => item.sku)]).toEqual([1, [first.sku]])
        const left = yield* storedItems("org_prairie")
        expect(A.map(left, (item) => item.sku)).toEqual([first.sku])
        // The model holds the edit: its walk keeps the one item the edit changed, as D1 does.
        assertTrue(O.isSome(walked), "expected the model to hold the import")
        expect(walked.value).toMatchObject({ status: "TakenBack", removed: 154, kept: 1 })
        expect(Str.split("The catalog's model and D1 disagree")(logged)).toHaveLength(1)
        expect(A.filter(back.history, ImportEvent.guards.TakenBack)).toMatchObject([
          { removed: 154, restored: 0, kept: 1 }
        ])
        const trail = yield* trailHolding({
          read: client.activity.recent().pipe(marcus),
          holds: (lines) => A.some(lines, (line) => line.action === "TookBackAnImport")
        })
        expect(A.filter(trail, (line) => line.action === "TookBackAnImport")).toMatchObject([
          {
            detail: "items_messy.csv: removed 154 items, kept 1 that had changed since"
          }
        ])
      })
    )
  }
)

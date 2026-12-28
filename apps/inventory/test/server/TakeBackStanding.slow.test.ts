/**
 * What a take-back of an import would do, read from the model's rows: after a confirm, an edit, a second confirm and a
 * take-back. The one thing not to break: a change names whoever made it last and when, a take-back brings the earlier
 * change back with the item, and an item it kept is still named after a later confirm. While a take-back's items go one
 * by one the rows still count its confirm, and the import's view offers no second take-back.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as TestClock from "effect/testing/TestClock"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { StoredTakeBackPreview } from "@inventory/catalog-domain/Import/values/StoredTakeBackPreview.value"
import type { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import { TakeBackPreviewStoreD1 } from "@inventory/catalog-host/TakeBackPreviewStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as, heldStores, logMark, loggedSince, testAppOn } from "./support/app.ts"
import type { ConfirmFailure } from "./support/importedItems.ts"
import { confirmed, imported, renamed } from "./support/importedItems.ts"
import * as Members from "./support/members.ts"
import { itemsTakenBack, takeBackCounted } from "./support/model.ts"
import { takeBackOf } from "./support/press.ts"
import { savedIn } from "./support/saved.ts"
import { itemsAs } from "./support/stored.ts"

const organization = Members.marcus.organizationId

/** What the model's rows say a take-back of the import would do now. */
const standing = Effect.fn("test.standing")(function* (
  id: ImportId
): Effect.fn.Return<TakeBackPreviewRead, StorageUnavailable | Cause.NoSuchElementError, TakeBackPreviewStore> {
  const previews = yield* TakeBackPreviewStore
  const read = yield* previews.preview(id, organization)
  return yield* Effect.fromOption(StoredTakeBackPreview.shown(read))
})

/** The same once the walk of the import's take-back is recorded in the model's rows. */
const takenBack = (id: ImportId) =>
  Effect.andThen(TestClock.adjust("25 millis"), standing(id)).pipe(
    Effect.repeat({ until: ({ confirms }) => A.isReadonlyArrayEmpty(confirms), times: 2000 })
  )

/** Each changed item with who changed it, by SKU. */
const changes = (read: TakeBackPreviewRead) => A.map(read.changed, ({ sku, changedBy }) => [sku, changedBy])

type StandingNeeds = TestApiNeeds<"imports"> | Models | TakeBackPreviewStore | Scope.Scope

layer(TakeBackPreviewStoreD1.pipe(Layer.provideMerge(TypedApp)), { timeout: "60 seconds" })(
  "what a take-back would do, from the model's rows",
  (it) => {
    it.effect(
      "counts what is in force after a confirm, an edit, a second confirm and a take-back",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ConfirmFailure
        | Cause.NoSuchElementError
        | StorageUnavailable
        // literal-case: HttpApi endpoint names.
        | Effect.Error<ReturnType<TestClient["imports"]["reopen" | "takeBack"]>>,
        StandingNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const who = Members.marcus
        const first = yield* imported({
          client,
          who,
          items: { "BLT-0001": "Steel Bolt", "BLT-0002": "Brass Bolt", "BLT-0003": "Oak Peg" },
          replace: []
        })
        const created = yield* standing(first.id)
        expect([created.confirms.length, created.removable, created.changedCount]).toEqual([1, 3, 0])

        yield* renamed({ sku: "BLT-0003", name: "Oak Peg, edited" })
        const edited = yield* standing(first.id)
        expect([edited.removable, changes(edited)]).toEqual([2, [["BLT-0003", O.some("Marcus Oyelaran")]]])

        // The first confirm leaves row 3 undecided. The import is opened again, that row is decided and confirmed too.
        const second = yield* imported({
          client,
          who,
          items: { "BLT-0001": "Steel Bolt XL", "BLT-0002": "Brass Bolt XL", "BLT-0004": "Tin Washer" },
          replace: ["row-2"]
        })
        const params = { id: second.id }
        const once = yield* standing(second.id)
        expect([once.confirms.length, once.removable, once.restorable]).toEqual([1, 1, 1])
        yield* client.imports.reopen({ params }).pipe(as(who.id))
        yield* confirmed({ client, who, id: second.id, replace: ["row-3"], opening: 1 })
        const twice = yield* standing(second.id)
        expect([twice.confirms.length, twice.removable, twice.restorable]).toEqual([2, 1, 2])
        const replaced = yield* standing(first.id)
        expect([replaced.removable, replaced.changedCount]).toEqual([0, 3])

        yield* renamed({ sku: "BLT-0004", name: "Tin Washer, edited" })
        const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(who.id))
        yield* itemsTakenBack({ importId: second.id, memberId: who.id })
        yield* takenBack(second.id)
        const after = yield* standing(second.id)
        expect([after.confirms, after.removable, after.restorable]).toEqual([[], 0, 0])
        expect(A.map(after.kept, ({ sku }) => sku)).toEqual(["BLT-0004"])
        const givenBack = yield* standing(first.id)
        expect([givenBack.removable, changes(givenBack)]).toEqual([2, [["BLT-0003", O.some("Marcus Oyelaran")]]])
      })
    )

    it.effect(
      "an item a later import replaced names who confirmed that import, and its take-back brings back the earlier change",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ConfirmFailure
        | Cause.NoSuchElementError
        | StorageUnavailable
        | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>,
        StandingNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const first = yield* imported({
          client,
          who: Members.marcus,
          items: { "NUT-0001": "Steel Nut", "NUT-0002": "Brass Nut" },
          replace: []
        })
        yield* renamed({ sku: "NUT-0001", name: "Steel Nut, edited" })
        const before = yield* standing(first.id)
        expect([before.removable, changes(before)]).toEqual([1, [["NUT-0001", O.some("Marcus Oyelaran")]]])

        const second = yield* imported({
          client,
          who: Members.dana,
          items: { "NUT-0001": "Steel Nut XL", "NUT-0002": "Brass Nut XL" },
          replace: ["row-2", "row-3"]
        })
        const replaced = yield* standing(first.id)
        expect([replaced.removable, changes(replaced)]).toEqual([
          0,
          [
            ["NUT-0001", O.some("Dana Whitfield")],
            ["NUT-0002", O.some("Dana Whitfield")]
          ]
        ])
        // One confirm made both changes, so both carry its one time.
        const times = A.map(replaced.changed, ({ changedAt }) => changedAt)
        expect(A.every(times, O.isSome)).toBe(true)
        expect(A.dedupe(times)).toHaveLength(1)

        const params = { id: second.id }
        const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(Members.dana.id))
        yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(Members.dana.id))
        yield* itemsTakenBack({ importId: second.id, memberId: Members.dana.id })
        yield* takenBack(second.id)
        // NUT-0002 can be removed again, and NUT-0001 names Marcus and the time of the edit, as before the replace.
        const after = yield* standing(first.id)
        expect(after).toEqual(before)
      })
    )

    it.effect(
      "an item two confirms of one import replaced is back on its first values after one take-back",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ConfirmFailure
        | Cause.NoSuchElementError
        | StorageUnavailable
        // literal-case: HttpApi endpoint names.
        | Effect.Error<ReturnType<TestClient["imports"]["reopen" | "takeBack"]>>,
        StandingNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const who = Members.marcus
        const washer = Effect.map(
          itemsAs(who.id),
          A.findFirst(({ sku }) => sku === "WSH-0001")
        )
        yield* imported({ client, who, items: { "WSH-0001": "Steel Washer" }, replace: [] })
        const first = yield* washer
        const { id } = yield* imported({ client, who, items: { "WSH-0001": "Steel Washer XL" }, replace: ["row-2"] })
        const params = { id }
        const second = yield* washer
        // Opened again with no take-back, the row's name typed over, and confirmed again. The row's first decision is
        // the import's first change.
        yield* client.imports.reopen({ params }).pipe(as(who.id))
        const typed = RowDecision.fromFlags({ stored: "Replace", edits: { name: "Steel Washer XXL" } })
        yield* savedIn({ who, id, set: { "row-2": typed }, opening: 1, saw: 1 })
        yield* confirmed({ client, who, id, replace: [], opening: 1 })
        const third = yield* washer
        expect(A.map(A.getSomes([first, second, third]), ({ name }) => name)).toEqual([
          "Steel Washer",
          "Steel Washer XL",
          "Steel Washer XXL"
        ])
        const twice = yield* standing(id)
        expect([twice.confirms.length, twice.removable, twice.restorable]).toEqual([2, 0, 2])

        const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(who.id))
        yield* takeBackCounted({ importId: id, memberId: who.id })
        const after = yield* washer
        // Its revision counts every write, so it has moved on; each value is the first import's again.
        expect(O.map(after, fieldsOf)).toEqual(O.map(first, fieldsOf))
        const { history, result } = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        const takeBacks = A.filter(history, ImportEvent.guards.TakenBack)
        expect(A.map(takeBacks, ({ removed, restored, kept }) => [removed, restored, kept])).toEqual([[0, 2, 0]])
        expect(O.map(result, ({ updated, takenBack }) => [updated, takenBack])).toEqual(O.some([0, 1]))
      })
    )

    it.effect(
      "an item a take-back kept is still named once the import is opened and confirmed again",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ConfirmFailure
        | Cause.NoSuchElementError
        | StorageUnavailable
        // literal-case: HttpApi endpoint names.
        | Effect.Error<ReturnType<TestClient["imports"]["reopen" | "takeBack"]>>,
        StandingNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const who = Members.marcus
        yield* imported({ client, who, items: { "ROD-0003": "Tin Rod" }, replace: [] })
        // Row 4 differs from what is stored and is left undecided, so the first confirm creates the other two alone.
        const { id } = yield* imported({
          client,
          who,
          items: { "ROD-0001": "Steel Rod", "ROD-0002": "Brass Rod", "ROD-0003": "Tin Rod XL" },
          replace: []
        })
        const params = { id }
        const read = client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        yield* renamed({ sku: "ROD-0001", name: "Steel Rod, edited" })
        const before = yield* read
        yield* client.imports.takeBack({ params, payload: takeBackOf(before) }).pipe(as(who.id))
        yield* itemsTakenBack({ importId: id, memberId: who.id })
        yield* takenBack(id)
        const back = yield* read
        expect(back.status).toBe("TakenBack")
        expect(A.map(back.takeBack.kept, ({ sku }) => sku)).toEqual(["ROD-0001"])

        yield* client.imports.reopen({ params }).pipe(as(who.id))
        yield* confirmed({ client, who, id, replace: ["row-4"], opening: 1 })
        const { history, takeBack } = yield* read
        expect(A.map(history, (event) => ImportEvent.guards.Confirmed(event))).toEqual([true, false, true])
        expect(A.map(history, (event) => ImportEvent.guards.TakenBack(event))).toEqual([false, true, false])
        expect([takeBack.keptCount, A.map(takeBack.kept, ({ sku }) => sku)]).toEqual([1, ["ROD-0001"]])
        // The confirm in force created ROD-0002 again and replaced ROD-0003.
        expect([takeBack.confirms.length, takeBack.removable, takeBack.restorable]).toEqual([1, 1, 1])
        expect(takeBack.changedCount).toBe(0)
      })
    )
  }
)

const host = heldStores()
layer(TakeBackPreviewStoreD1.pipe(Layer.provideMerge(testAppOn(host.models))), { timeout: "60 seconds" })(
  "a take-back whose walk has not reached the items",
  (it) => {
    it.effect(
      "offers no second take-back meanwhile, and reads as taken back once the walk is recorded",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ConfirmFailure
        | Cause.NoSuchElementError
        | StorageUnavailable
        | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>,
        StandingNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const who = Members.marcus
        const { id } = yield* imported({ client, who, items: { "CAP-0001": "Steel Cap" }, replace: [] })
        const params = { id }
        const before = yield* standing(id)
        const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        yield* host.takeBackRead.close
        yield* Effect.gen(function* () {
          const back = yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(who.id))
          yield* host.readingItems.await
          const walking = yield* standing(id)
          expect(walking).toEqual(before)
          expect(walking.confirms).toHaveLength(1)
          expect(back.takeBack.confirms).toEqual([])
        }).pipe(Effect.ensuring(host.takeBackRead.open))
        yield* itemsTakenBack({ importId: id, memberId: who.id })
        const after = yield* takenBack(id)
        expect([after.confirms, after.removable, after.keptCount]).toEqual([[], 0, 0])
      })
    )

    it.effect(
      "an item edited after the press and before the walk reached it is kept, named and logged",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ConfirmFailure | Cause.NoSuchElementError | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>,
        StandingNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const who = Members.marcus
        const { id } = yield* imported({
          client,
          who,
          items: { "PIN-0001": "Steel Pin", "PIN-0002": "Brass Pin" },
          replace: []
        })
        const params = { id }
        const read = client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        const shown = yield* read
        expect([shown.takeBack.removable, shown.takeBack.changedCount]).toEqual([2, 0])
        yield* host.takeBackRead.close
        const mark = yield* logMark
        yield* Effect.gen(function* () {
          yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(who.id))
          yield* renamed({ sku: "PIN-0001", name: "Steel Pin, edited" })
        }).pipe(Effect.ensuring(host.takeBackRead.open))
        yield* itemsTakenBack({ importId: id, memberId: who.id })
        yield* takenBack(id).pipe(Effect.orDie)

        const items = yield* itemsAs(who.id)
        const pins = A.filter(items, ({ sku }) => Str.startsWith("PIN-")(sku))
        expect(A.map(pins, ({ sku, name }) => [sku, name])).toEqual([["PIN-0001", "Steel Pin, edited"]])
        const { history, takeBack } = yield* read
        const takeBacks = A.filter(history, ImportEvent.guards.TakenBack)
        expect(A.map(takeBacks, ({ removed, kept }) => [removed, kept])).toEqual([[1, 1]])
        expect([takeBack.keptCount, A.map(takeBack.kept, ({ sku }) => sku)]).toEqual([1, ["PIN-0001"]])
        const logged = yield* loggedSince(mark)
        const lines = A.filter(Str.split(logged, "\n"), Str.includes("import.take_back.kept"))
        expect(A.map(lines, Str.includes(id))).toEqual([true])
        expect(A.map(lines, Str.includes('"import.take_back.kept":1'))).toEqual([true])
      })
    )
  }
)

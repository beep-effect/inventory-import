/**
 * What the import's screen says a take-back would do, read from the model's rows, beside what the import store says of
 * the same import from its own tables: after a confirm, an edit, a second confirm and a take-back. The one thing not to
 * break: the two agree at every step, a change names whoever made it last and when, and a take-back brings the earlier
 * change back with the item. A take-back whose walk has not finished is still in force, an import the model holds no
 * confirm of keeps its Take back button, and an item a take-back finished late kept is still named after a later confirm.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import type { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import { TakeBackPreviewStoreD1 } from "@inventory/catalog-host/TakeBackPreviewStoreD1"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as, heldStores, testAppOn } from "./support/app.ts"
import { cutOffTakeBack } from "./support/cutOffTakeBack.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsTakenBack, resultWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { savedIn } from "./support/saved.ts"
import { editAsMarcus, historicalRename, itemsAs, storedItems } from "./support/stored.ts"
import { takeBackNamed } from "./support/takeBackNamed.ts"
import { upload } from "./support/upload.ts"

const organization = Members.marcus.organizationId

const header =
  "sku,name,description,category,uom,unit_cost,quantity_on_hand,reorder_point,is_active,lot_tracked,tags," +
  "first_received_on,discontinued_on,dimensions,vendors"

/** A file of items, each a SKU with its name, alike in everything else. */
const fileOf = (named: R.ReadonlyRecord<string, string>): string =>
  A.join("\n")([
    header,
    ...R.collect(named, (sku, name) => `${sku},${name},,packaging,EA,1.25,5,,true,false,,2020-02-14,,,`)
  ])

/** The choice to replace what is stored, for each row named. */
const replacing = (rows: ReadonlyArray<string>) =>
  R.fromEntries(A.map(rows, (row) => [row, RowDecision.fromFlags({ stored: "Replace" })] as const))

type ConfirmFailure =
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | S.SchemaError

/** Saves the rows to replace in the draft's opening, confirms it, and waits until the model has written its items. */
const confirmed = Effect.fn("test.confirmed")(function* (input: {
  readonly client: TestClient
  readonly who: Member
  readonly id: ImportId
  readonly replace: ReadonlyArray<string>
  readonly opening: number
}): Effect.fn.Return<void, ConfirmFailure, TestApiNeeds<"imports"> | Models | Scope.Scope> {
  const { client, id, opening, who } = input
  const params = { id }
  if (A.isReadonlyArrayNonEmpty(input.replace)) {
    yield* savedIn({ who, id, set: replacing(input.replace), opening })
  }
  const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
  yield* client.imports.commit({ params, payload: ConfirmRequest.make(pressed(shown)) }).pipe(as(who.id))
  yield* resultWritten({ importId: id, memberId: who.id })
})

/** Uploads a file and confirms it, the rows named replacing what is stored. */
const imported = Effect.fn("test.imported")(function* (input: {
  readonly client: TestClient
  readonly who: Member
  readonly items: R.ReadonlyRecord<string, string>
  readonly replace: ReadonlyArray<string>
}): Effect.fn.Return<ImportView, ConfirmFailure, TestApiNeeds<"imports"> | Models | Scope.Scope> {
  const { client, who } = input
  const table = yield* stage(new File([fileOf(input.items)], "items.csv"))
  const staged = yield* upload({ client, table }).pipe(as(who.id))
  yield* confirmed({ client, who, id: staged.id, replace: input.replace, opening: 0 })
  return staged
})

/** What the model's rows say a take-back of the import would do now. */
const standing = Effect.fn("test.standing")(function* (
  id: ImportId
): Effect.fn.Return<TakeBackPreviewRead, StorageUnavailable | Cause.NoSuchElementError, TakeBackPreviewStore> {
  const previews = yield* TakeBackPreviewStore
  const read = yield* previews.preview(id, organization)
  return yield* Effect.fromOption(read)
})

/** The same once the walk of the import's take-back is recorded in the model's rows. */
const takenBack = (id: ImportId) =>
  Effect.andThen(TestClock.adjust("25 millis"), standing(id)).pipe(
    Effect.repeat({ until: ({ confirms }) => A.isReadonlyArrayEmpty(confirms), times: 2000 })
  )

/** Reads the import both ways and expects them alike. */
const bothSay = Effect.fn("test.bothSay")(function* (
  id: ImportId
): Effect.fn.Return<
  TakeBackPreviewRead,
  StorageUnavailable | Cause.NoSuchElementError,
  ImportStore | TakeBackPreviewStore
> {
  const imports = yield* ImportStore
  const stored = yield* imports.takeBackState(id, organization)
  const read = yield* standing(id)
  expect(takeBackNamed(read)).toEqual(takeBackNamed(stored))
  return read
})

/** Renames a stored item as Marcus, on the Items page. */
const renamed = Effect.fn("test.renamed")(function* (input: {
  readonly sku: string
  readonly name: string
}): Effect.fn.Return<void, Cause.NoSuchElementError, Models | Scope.Scope> {
  const stored = yield* itemsAs(Members.marcus.id)
  const item = yield* Effect.fromOption(A.findFirst(stored, ({ sku }) => sku === input.sku))
  yield* editAsMarcus(ItemEdit.make(Struct.assign(item, { name: input.name })))
})

/** Each changed item with who changed it, by SKU. */
const changes = (read: TakeBackPreviewRead) =>
  A.map(takeBackNamed(read).changed, ({ sku, changedBy }) => [sku, changedBy])

type StandingNeeds = TestApiNeeds<"imports"> | Models | ImportStore | TakeBackPreviewStore | Scope.Scope

layer(TakeBackPreviewStoreD1.pipe(Layer.provideMerge(TypedApp)), { timeout: "60 seconds" })(
  "what a take-back would do, from the model's rows and from the import store",
  (it) => {
    it.effect(
      "the two agree after a confirm, an edit, a second confirm and a take-back",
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
        const created = yield* bothSay(first.id)
        expect([created.confirms.length, created.removable, created.changedCount]).toEqual([1, 3, 0])

        yield* renamed({ sku: "BLT-0003", name: "Oak Peg, edited" })
        const edited = yield* bothSay(first.id)
        expect([edited.removable, changes(edited)]).toEqual([2, [["BLT-0003", O.some("Marcus Oyelaran")]]])

        // The first confirm leaves row 3 undecided. The import is opened again, that row is decided and confirmed too.
        const second = yield* imported({
          client,
          who,
          items: { "BLT-0001": "Steel Bolt XL", "BLT-0002": "Brass Bolt XL", "BLT-0004": "Tin Washer" },
          replace: ["row-2"]
        })
        const params = { id: second.id }
        const once = yield* bothSay(second.id)
        expect([once.confirms.length, once.removable, once.restorable]).toEqual([1, 1, 1])
        yield* client.imports.reopen({ params }).pipe(as(who.id))
        yield* confirmed({ client, who, id: second.id, replace: ["row-3"], opening: 1 })
        const twice = yield* bothSay(second.id)
        expect([twice.confirms.length, twice.removable, twice.restorable]).toEqual([2, 1, 2])
        const replaced = yield* bothSay(first.id)
        expect([replaced.removable, replaced.changedCount]).toEqual([0, 3])

        yield* renamed({ sku: "BLT-0004", name: "Tin Washer, edited" })
        const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(who.id))
        yield* itemsTakenBack({ importId: second.id, memberId: who.id })
        yield* takenBack(second.id)
        const after = yield* bothSay(second.id)
        expect([after.confirms, after.removable, after.restorable]).toEqual([[], 0, 0])
        expect(A.map(after.kept, ({ sku }) => sku)).toEqual(["BLT-0004"])
        const givenBack = yield* bothSay(first.id)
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
        const replaced = yield* bothSay(first.id)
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
        const after = yield* bothSay(first.id)
        expect(after).toEqual(before)
      })
    )

    it.effect(
      "an import the model holds no confirm of still says what its take-back would remove",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ConfirmFailure | StorageUnavailable | SqlError.SqlError,
        StandingNeeds | SqlClient.SqlClient
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const who = Members.marcus
        const { id } = yield* imported({ client, who, items: { "PIN-0001": "Steel Pin" }, replace: [] })
        const sql = yield* SqlClient.SqlClient
        yield* sql`DELETE FROM importBatchRow WHERE organizationId = ${organization} AND importId = ${id}`
        const previews = yield* TakeBackPreviewStore
        const read = yield* previews.preview(id, organization)
        expect(read).toEqual(O.none())
        const shown = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(as(who.id))
        expect([shown.takeBack.confirms.length, shown.takeBack.removable]).toEqual([1, 1])
      })
    )

    it.effect(
      "an item kept by a take-back finished late is still named once the import is opened and confirmed again",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ConfirmFailure
        | Cause.NoSuchElementError
        | StorageUnavailable
        | Effect.Error<ReturnType<TestClient["imports"]["reopen"]>>,
        StandingNeeds | SqlClient.SqlClient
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
        const before = yield* read
        yield* cutOffTakeBack(before)
        // The model's walk removed both items. One changes in the store before a read finishes the take-back there.
        const stored = yield* storedItems(organization)
        const item = yield* Effect.fromOption(A.findFirst(stored, ({ sku }) => sku === "ROD-0001"))
        const changed = yield* historicalRename({ item, name: "Steel Rod, edited" })
        expect(changed).toBe(1)
        const late = yield* read
        expect(late.status).toBe("TakenBack")
        expect(A.map(late.takeBack.kept, ({ sku }) => sku)).toEqual(["ROD-0001"])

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
      "is still in force in the model's rows, and reads as taken back once the walk is recorded",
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
          // The person's take-back is done, so the screen offers no second one meanwhile.
          expect(back.takeBack.confirms).toEqual([])
        }).pipe(Effect.ensuring(host.takeBackRead.open))
        yield* itemsTakenBack({ importId: id, memberId: who.id })
        const after = yield* takenBack(id)
        expect([after.confirms, after.removable, after.keptCount]).toEqual([[], 0, 0])
      })
    )
  }
)

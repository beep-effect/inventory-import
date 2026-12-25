/**
 * A confirm the catalog's model took, whose D1 write is then refused, or never made.
 *
 * **Details**
 *
 * Refused: the store's write names a revision the draft is no longer at, as one made just before the draft moved on, so
 * D1 answers that the draft moved and writes nothing. The person pressed Import and the model took it, so the import is
 * finished for them: answered as imported, never as failed, with no second press. An item it replaces, edited by another
 * person in between, keeps the edit, and its row is left out and says so.
 *
 * Refused and said to have failed, as the app once did: such an import is still open under a press the model holds, and
 * the person presses again. That press is written, never answered "already imported" for an import that holds nothing.
 * An item edited since the review it was pressed on keeps the edit: a new press is refused and names the item, and the
 * same press sent again leaves the row out and says so.
 *
 * Never made: the request ends between the model's write and D1's, as a reload ends it, while the list of the
 * organization's records is slow to write. Every read of the import then says it is imported, and one of them, or the
 * schedule when no page is open, writes D1's half, once, also where the request itself comes to write it after all. A
 * read that cannot ask the model whether the press stands fails, to be tried again, and never opens the review. One
 * still unfinished a day later, its plan kept for good by the sweep, is answered the same way.
 *
 * A take-back whose D1 write failed while the model cannot be asked either fails as a read too: nobody can say that
 * nothing was changed, so Activity does not.
 *
 * On the real handlers, the catalog's model and SQL, a fresh D1, with a stand-in around the store's confirm.
 *
 * @packageDocumentation
 */

import { afterEach, beforeEach, expect, layer } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AlreadyImported, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { FinishingNeeds } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import { finishCutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { ConfirmPlanExpiryPage } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { CutOffConfirmsD1 } from "@inventory/catalog-host/CutOffConfirmsD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { aroundWrites, as, heldStores, modelsRemembering, noAi, testAppAround, testAppWithOn } from "./support/app.ts"
import { confirmedBeforeTheModel } from "./support/confirmedBefore.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { editAsMarcus, itemsAs, storedItems } from "./support/stored.ts"
import { toldFailed } from "./support/toldFailed.ts"
import { trailHolding } from "./support/trail.ts"
import { stagedBeforeTheModel, upload } from "./support/upload.ts"

/**
 * What happens right before D1 refuses the store's next confirm write, which then names the revision after the one it
 * was made on; none when the write goes through as asked, and again once it was refused.
 */
const refusedAfter = MutableRef.make(O.none<Effect.Effect<void>>())
/** While true, each write into the list of the organization's records takes a second of its two. */
const slowDirectory = MutableRef.make(false)
/** What a confirm that reached D1's write waits for before it writes; none when it writes at once. */
const waitsBeforeD1 = MutableRef.make(O.none<Effect.Effect<void>>())
/** What happens right before D1 fails the store's next take-back, which writes nothing; none when it writes. */
const takeBackFailsAfter = MutableRef.make(O.none<Effect.Effect<void>>())
const nothingWaiting = () => {
  MutableRef.set(takeBackFailsAfter, O.none())
  MutableRef.set(refusedAfter, O.none())
  MutableRef.set(slowDirectory, false)
  MutableRef.set(waitsBeforeD1, O.none())
  MutableRef.set(stateUnread, O.none())
}
beforeEach(nothingWaiting)
afterEach(nothingWaiting)

// The real store, with a stand-in around its confirm write.
const Around = aroundWrites({
  commit: (next) => (write) =>
    Effect.suspend(() =>
      MutableRef.getAndSet(refusedAfter, O.none()).pipe(
        O.match({
          onNone: () => next(write),
          onSome: (first) =>
            Effect.andThen(first, next(ConfirmWrite.make(Struct.assign(write, { expected: write.expected + 1 }))))
        })
      )
    ),
  takeBack: (next) => next
})

/** Fails the test unless D1 was asked for the confirm it was to refuse. */
const expectRefusedOnce = () => refusedAfter.pipe(MutableRef.get, assertNone)

// decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
layer(testAppAround(Around), { timeout: "60 seconds" })("a confirm the model took and D1 refused", (it) => {
  it.effect(
    "is answered as imported, written once, and never said to have failed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
      | Effect.Error<ReturnType<typeof stored>>
      | ImportView
      | Cause.NoSuchElementError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const view = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      const page = { client, view }
      // The model takes the confirm; the store's write then names a revision the draft is not at.
      MutableRef.set(refusedAfter, O.some(Effect.void))
      const answered = yield* whileDelivering(press(page))
      expectRefusedOnce()
      expect(answered.status).toBe("Imported")
      // The result is there without a second press, and adds up to the file's 25 rows, every one imported.
      const finished = yield* finishedByReads(page)
      const result = yield* Effect.fromOption(finished.result)
      expect([
        finished.status,
        result.created,
        result.notImported,
        result.created + result.updated + result.already + result.notImported + result.takenBack
      ]).toEqual(["Imported", 25, 0, 25])
      const whole = yield* stored()
      expect(A.map(whole, (one) => [one.items, one.batches, one.outcomes, one.draft])).toEqual([
        [25, 1, 25, "Imported"]
      ])
      // Pressed again from a review left open, it is refused: there is nothing left to confirm.
      const again = yield* press(page).pipe(Effect.flip, whileDelivering)
      assertTrue(AlreadyImported.is(again), "expected a second press refused as already imported")
      // Activity says the import once, and nowhere that it failed.
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: A.some((line) => line.action === "ImportedItems")
      })
      const said = A.filter(trail, (line) => line.action === "ImportedItems" || line.action === "ImportFailed")
      expect(A.map(said, (line) => [line.action, line.actorName])).toEqual([["ImportedItems", "Marcus Oyelaran"]])
    })
  )
})

/** The item the changed file replaces, by its SKU. */
const replacedSku = "SHH-9574"

/** The clean sample with another name and cost for the item of `replacedSku`. */
const changed = Str.replace(
  "SHH-9574,Oak Foam Insert,Oak foam insert for general use.,packaging,EA,12.33,",
  "SHH-9574,Oak Foam Insert XL,Oak foam insert for general use.,packaging,EA,14.10,"
)(clean)

/** The replaced item among `items`. */
const replacedIn = (items: ReadonlyArray<StoredItem>): Effect.Effect<StoredItem, Cause.NoSuchElementError> =>
  Effect.fromOption(A.findFirst(items, (item) => item.sku === replacedSku))

/** The name of the replaced item: as the Items page shows it, and as the store the confirm writes holds it. */
const replacedNames = Effect.fn("test.confirmRefused.replacedNames")(function* (): Effect.fn.Return<
  readonly [string, string],
  Cause.NoSuchElementError | StorageUnavailable,
  Models | ImportStore
> {
  const listed = yield* itemsAs("mem_marcus")
  const kept = yield* storedItems("org_prairie")
  const shown = yield* replacedIn(listed)
  const written = yield* replacedIn(kept)
  return [shown.name, written.name]
})

/** The clean sample imported, then the changed file staged with Replace chosen for its one changed row. */
const replacePreviewed = Effect.fn("test.confirmRefused.replacePreviewed")(function* (): Effect.fn.Return<
  { readonly client: TestClient; readonly view: ImportView },
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | Effect.Error<ReturnType<typeof savedBy>>,
  // literal-case: HttpApi group names.
  TestApiNeeds<"imports" | "activity"> | Models
> {
  expect(changed).not.toBe(clean)
  const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
  const marcus = as("mem_marcus")
  const first = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
  yield* client.imports.commit({ params: { id: first.id }, payload: ConfirmRequest.make(pressed(first)) }).pipe(marcus)
  const staged = yield* upload({ client, table: yield* stage(new File([changed], "items_changed.csv")) }).pipe(marcus)
  yield* itemsWritten({ importId: first.id, memberId: "mem_marcus" })
  yield* savedBy({
    who: Members.marcus,
    id: staged.id,
    set: { "row-2": RowDecision.fromFlags({ stored: "Replace" }) }
  })
  const view = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
  return { client, view }
})

/** Another tab renames the replaced item on the Items page. */
const renamed = Effect.fn("test.confirmRefused.renamed")(function* (): Effect.fn.Return<
  void,
  Cause.NoSuchElementError,
  Models
> {
  const items = yield* itemsAs("mem_marcus")
  const insert = yield* replacedIn(items)
  yield* editAsMarcus(ItemEdit.make(Struct.assign(insert, { name: "Oak Foam Insert, edited" })))
})

type ReplacePreviewed = ReturnType<typeof replacePreviewed>
type ReplaceNeeds = Effect.Services<ReplacePreviewed> | ImportStore
type ReplaceFailure = Effect.Error<ReplacePreviewed | ReturnType<typeof replacedNames>> | ImportView

// decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
layer(testAppAround(Around), { buildPerTest: true, timeout: "60 seconds" })(
  "a replacement the model took and D1 refused",
  (it) => {
    it.effect(
      "is finished without a second press, as it was reviewed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReplaceFailure, ReplaceNeeds | SqlClient.SqlClient> {
        const page = yield* replacePreviewed()
        MutableRef.set(refusedAfter, O.some(Effect.void))
        yield* whileDelivering(press(page))
        expectRefusedOnce()
        const finished = yield* finishedByReads(page)
        const result = yield* Effect.fromOption(finished.result)
        expect([result.created, result.updated, result.already, result.notImported]).toEqual([0, 1, 24, 0])
        yield* itemsWritten({ importId: page.view.id, memberId: "mem_marcus" })
        const names = yield* replacedNames()
        expect(names).toEqual(["Oak Foam Insert XL", "Oak Foam Insert XL"])
      })
    )

    it.effect(
      "keeps an edit made between the two, and leaves the row out",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReplaceFailure, ReplaceNeeds | SqlClient.SqlClient> {
        const page = yield* replacePreviewed()
        // The model writes its replacement, then another tab edits the item, and only then is D1 asked.
        const context = yield* Effect.context<Models>()
        const editedMeanwhile = itemsWritten({ importId: page.view.id, memberId: "mem_marcus" }).pipe(
          Effect.andThen(renamed()),
          Effect.orDie,
          Effect.provideContext(context)
        )
        MutableRef.set(refusedAfter, O.some(editedMeanwhile))
        yield* press(page)
        expectRefusedOnce()
        const finished = yield* finishedByReads(page)
        const result = yield* Effect.fromOption(finished.result)
        expect([result.created, result.updated, result.already, result.notImported]).toEqual([0, 0, 24, 1])
        const names = yield* replacedNames()
        expect(names).toEqual(["Oak Foam Insert, edited", "Oak Foam Insert, edited"])
      })
    )
  }
)

/** The press `payload` of the import `id`, which the model takes or lets through and D1 refuses after `first`. */
const refusedByD1 = Effect.fn("test.confirmRefused.refusedByD1")(function* ({
  client,
  id,
  payload,
  first
}: {
  readonly client: TestClient
  readonly id: ImportId
  readonly payload: ConfirmRequest
  readonly first: Effect.Effect<void>
}): Effect.fn.Return<
  void,
  ImportView,
  // literal-case: HttpApi group names.
  TestApiNeeds<"imports" | "activity">
> {
  MutableRef.set(refusedAfter, O.some(first))
  const refused = yield* client.imports.commit({ params: { id }, payload }).pipe(as("mem_marcus"), Effect.flip)
  assertTrue(DraftMoved.is(refused), "expected the press refused as DraftMoved")
  expectRefusedOnce()
})

/**
 * The replacement of `replacePreviewed` pressed, the model having taken that press and D1 refused it, and the press said
 * to have failed, as the app once did. Answers the press, and the import as Marcus reads it afterwards, open again.
 */
const refusedReplace = Effect.fn("test.confirmRefused.refusedReplace")(function* (): Effect.fn.Return<
  { readonly client: TestClient; readonly payload: ConfirmRequest; readonly after: ImportView },
  Effect.Error<ReplacePreviewed> | ImportView,
  ReplaceNeeds
> {
  const { client, view } = yield* replacePreviewed()
  const payload = ConfirmRequest.make(pressed(view))
  const store = yield* ImportStore
  const said = toldFailed({ id: view.id, confirm: payload.commandId, member: Members.marcus }).pipe(
    Effect.provideService(ImportStore, store),
    Effect.orDie
  )
  yield* refusedByD1({ client, id: view.id, payload, first: said })
  // The model took that press, and writes its replacement before anybody edits the item.
  yield* itemsWritten({ importId: view.id, memberId: "mem_marcus" })
  const after = yield* readAgain({ client, view })
  expect(after.status).toBe("Open")
  return { client, payload, after }
})

// An import that holds such a line from before is still open under the press the model holds: a new press is written.
layer(testAppAround(Around), { buildPerTest: true, timeout: "60 seconds" })(
  "a replacement the model took, once said to have failed, pressed again",
  (it) => {
    it.effect(
      "is refused, writes nothing and names the item when it was edited since the review",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReplaceFailure, ReplaceNeeds> {
        const { client, after } = yield* refusedReplace()
        yield* renamed()
        const refused = yield* client.imports
          .commit({ params: { id: after.id }, payload: ConfirmRequest.make(pressed(after)) })
          .pipe(as("mem_marcus"), Effect.flip)
        assertTrue(DraftMoved.is(refused), "expected the second press refused as DraftMoved")
        expect(refused.reason).toBe(
          "An item this import would replace, or one it compares with, changed since this review, so nothing was changed. Look again at SHH-9574 (Oak Foam Insert, edited) before you confirm."
        )
        const names = yield* replacedNames()
        expect(names).toEqual(["Oak Foam Insert, edited", "Oak Foam Insert, edited"])
        const still = yield* client.imports.get({ query: { row: [] }, params: { id: after.id } }).pipe(as("mem_marcus"))
        expect(still.status).toBe("Open")
      })
    )

    it.effect(
      "finishes the import when nothing changed since the review",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReplaceFailure, ReplaceNeeds> {
        const { client, after } = yield* refusedReplace()
        const confirmed = yield* client.imports
          .commit({ params: { id: after.id }, payload: ConfirmRequest.make(pressed(after)) })
          .pipe(as("mem_marcus"))
        const result = yield* Effect.fromOption(confirmed.result)
        expect([confirmed.status, result.created, result.updated, result.already, result.notImported]).toEqual([
          "Imported",
          0,
          1,
          24,
          0
        ])
        const names = yield* replacedNames()
        expect(names).toEqual(["Oak Foam Insert XL", "Oak Foam Insert XL"])
      })
    )

    it.effect(
      "keeps the edit and leaves the row out when the same press is sent again after it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReplaceFailure, ReplaceNeeds> {
        const { client, payload, after } = yield* refusedReplace()
        yield* renamed()
        const confirmed = yield* client.imports.commit({ params: { id: after.id }, payload }).pipe(as("mem_marcus"))
        const result = yield* Effect.fromOption(confirmed.result)
        expect([confirmed.status, result.created, result.updated, result.already, result.notImported]).toEqual([
          "Imported",
          0,
          0,
          24,
          1
        ])
        const names = yield* replacedNames()
        expect(names).toEqual(["Oak Foam Insert, edited", "Oak Foam Insert, edited"])
      })
    )

    // The model holds the first press's confirm, so it lets the second through and keeps nothing of it but its plan.
    it.effect(
      "keeps the edit and leaves the row out when a second press, refused by D1 too, is sent again after it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReplaceFailure, ReplaceNeeds> {
        const { client, after } = yield* refusedReplace()
        const payload = ConfirmRequest.make(pressed(after))
        yield* refusedByD1({ client, id: after.id, payload, first: Effect.void })
        yield* renamed()
        const confirmed = yield* client.imports.commit({ params: { id: after.id }, payload }).pipe(as("mem_marcus"))
        const result = yield* Effect.fromOption(confirmed.result)
        expect([confirmed.status, result.created, result.updated, result.already, result.notImported]).toEqual([
          "Imported",
          0,
          0,
          24,
          1
        ])
        const names = yield* replacedNames()
        expect(names).toEqual(["Oak Foam Insert, edited", "Oak Foam Insert, edited"])
      })
    )
  }
)

/** What the tables hold of the one import a test made. */
class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Int.pipe(S.annotateKey({ description: "Rows of item" })),
    batches: S.Int.pipe(S.annotateKey({ description: "Rows of importBatch, one for each confirm written" })),
    outcomes: S.Int.pipe(S.annotateKey({ description: "Rows of importOutcome" })),
    owned: S.Int.pipe(S.annotateKey({ description: "Imports in the list of the organization's records" })),
    draft: S.String.pipe(S.annotateKey({ description: "The import drafts' statuses, empty before one is staged" }))
  }).annotate({ description: "What D1 holds of a test's one import, counted from its tables" })
) {}
declare namespace Stored {
  export interface Encoded {
    readonly items: number
    readonly batches: number
    readonly outcomes: number
    readonly owned: number
    readonly draft: string
  }
}

const stored = Effect.fn("test.confirmCutOff.stored")(function* (): Effect.fn.Return<
  ReadonlyArray<Stored>,
  SqlError.SqlError | S.SchemaError,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Void,
    Result: Stored,
    execute: () => sql`SELECT
        (SELECT count(*) FROM item) AS items,
        (SELECT count(*) FROM importBatch) AS batches,
        (SELECT count(*) FROM importOutcome) AS outcomes,
        (SELECT count(*) FROM organizationRecord WHERE aggregate = 'Import') AS owned,
        (SELECT coalesce(group_concat(status), '') FROM importDraft) AS draft`
  })(undefined)
})

/** How many of those writes were slowed. */
const slowed = MutableRef.make(0)
/** Opened by a confirm that reached D1's write and waits there. */
const reached = Latch.makeUnsafe(false)

// A write's handler runs on when its client leaves, so the wait itself is what can be ended: a request interrupted there
// stops as it does when the platform drops it, and nothing after the wait runs.
const CutOff = aroundWrites({
  commit: (next) => (write) =>
    Effect.suspend(() =>
      waitsBeforeD1.pipe(
        MutableRef.get,
        O.match({
          onNone: () => next(write),
          onSome: (wait) =>
            reached.open.pipe(
              Effect.andThen(Effect.interruptible(wait)),
              Effect.andThen(Effect.suspend(() => next(write)))
            )
        })
      )
    ),
  takeBack: (next) => (write) =>
    Effect.suspend(() =>
      MutableRef.getAndSet(takeBackFailsAfter, O.none()).pipe(
        O.match({
          onNone: () => next(write),
          onSome: (first) =>
            Effect.andThen(first, Effect.die(Invariant.make({ message: "The test's D1 fails the take-back" })))
        })
      )
    )
})

/** The stores of the case whose page is read again, and of the one no page reads. */
const reloaded = heldStores()
const closed = heldStores()

const SlowDirectory = modelsRemembering({
  catalogStores: reloaded.catalogStores,
  remember: (next) => (keys) =>
    Effect.suspend(() => {
      if (!MutableRef.get(slowDirectory)) return next(keys)
      MutableRef.update(slowed, Num.increment)
      return Effect.delay(next(keys), "1 second")
    })
})

/** What every read of an import's state in the model answers instead of the state; none when it is read. */
const stateUnread = MutableRef.make(O.none<ImportNotFound | RpcClientError.RpcClientError>())

/** What a model that cannot be reached answers. */
const unreached = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Network connection lost.", cause: "unreachable" })
})

/** `SlowDirectory`, but for the reads of an import's state, which fail while `stateUnread` says so. */
const UnreadStates = Models.pipe(
  Effect.map((real) => {
    const catalogMember: ModelsShape["catalogMember"] = Effect.map(real.catalogMember, (client) =>
      Struct.assign(client, {
        ImportStatus: Struct.assign(client.ImportStatus, {
          get: (...args: Parameters<typeof client.ImportStatus.get>) =>
            Effect.suspend(() =>
              stateUnread.pipe(
                MutableRef.get,
                O.match({
                  onNone: () => client.ImportStatus.get(...args),
                  onSome: (failure) => Effect.fail(failure)
                })
              )
            )
        })
      })
    )
    return Models.of(Struct.assign(real, { catalogMember }))
  }),
  Layer.effect(Models),
  Layer.provide(SlowDirectory)
)

// The clock moved on while `effect` runs, with a read of the database at each step so the model's deliveries land.
const whileDelivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(stored()), Effect.orDie, Effect.forever))

interface OnePage {
  readonly client: Pick<TestClient, "imports">
  readonly view: ImportView
}

/** Import pressed by Marcus on the review `view` shows, as a new press. */
const press = ({ client, view }: OnePage) =>
  client.imports
    .commit({
      params: { id: view.id },
      payload: ConfirmRequest.make(pressed(view))
    })
    .pipe(as("mem_marcus"))

/** The import as the page Marcus opens reads it. */
const readAgain = ({ client, view }: OnePage) =>
  client.imports.get({ query: { row: [] }, params: { id: view.id } }).pipe(as("mem_marcus"))

/** The import as reads of it leave it once its result is there, the model's deliveries running in between. */
const finishedByReads = (page: OnePage) =>
  readAgain(page).pipe(Effect.repeat({ until: (one) => O.isSome(one.result), times: 200 }), whileDelivering)

/**
 * The clean sample staged as `fileName` and Import pressed, the request held where D1's write would begin, until `wait`
 * ends. Answers the page and the press still out.
 */
const pressedUpToD1 = Effect.fn("test.confirmCutOff.pressedUpToD1")(function* ({
  fileName,
  wait
}: {
  readonly fileName: string
  readonly wait: Effect.Effect<void>
}): Effect.fn.Return<
  {
    readonly page: { readonly client: TestClient; readonly view: ImportView }
    readonly waiting: Fiber.Fiber<ImportView, Effect.Error<ReturnType<typeof press>>>
  },
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<typeof stored>>,
  // literal-case: HttpApi group names.
  TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
  const table = yield* stage(new File([clean], fileName))
  // The clock moves while the upload is staged: staging waits, in real time, for the model's deliveries, and a slow
  // write into the organization's records sleeps on the test's clock with the deliveries behind it.
  MutableRef.set(slowDirectory, true)
  const view = yield* upload({ client, table }).pipe(as("mem_marcus"), whileDelivering)
  yield* reached.close
  MutableRef.set(waitsBeforeD1, O.some(wait))
  const waiting = yield* Effect.forkChild(press({ client, view }))
  yield* whileDelivering(reached.await)
  MutableRef.set(waitsBeforeD1, O.none())
  return { page: { client, view }, waiting }
})

/**
 * The clean sample staged and Import pressed, the request ended once the model has taken the confirm and before D1's
 * write. The model's own record of the confirm waits behind `recorded`, which is left shut.
 */
const cutOffConfirm = Effect.fn("test.confirmCutOff.cutOffConfirm")(function* (recorded: Latch.Latch): Effect.fn.Return<
  Effect.Success<ReturnType<typeof pressedUpToD1>>["page"],
  Effect.Error<ReturnType<typeof pressedUpToD1>>,
  // literal-case: HttpApi group names.
  TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
> {
  yield* recorded.close
  const { page, waiting } = yield* pressedUpToD1({ fileName: "items_clean.csv", wait: Effect.never })
  yield* Fiber.interrupt(waiting)
  const split = yield* stored()
  expect(A.map(split, (one) => [one.batches, one.outcomes, one.draft])).toEqual([[0, 0, "Open"]])
  return page
})

layer(testAppWithOn({ ai: noAi, around: O.some(CutOff), models: UnreadStates }), { timeout: "60 seconds" })(
  "a confirm the model took, whose request ends before D1's write, then the import read",
  (it) => {
    it.effect(
      "is never shown to be reviewed again, and is written once by a read of the import",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof cutOffConfirm>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | Effect.Error<ReturnType<TestClient["imports"]["open"]>>
        | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
        | ImportView
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
      > {
        const page = yield* cutOffConfirm(reloaded.batchesConfirmed)
        expect(MutableRef.get(slowed)).toBeGreaterThan(0)

        // The page asks again: the import is imported and has no result yet, which reads as being written.
        const unwritten = yield* whileDelivering(readAgain(page))
        expect([unwritten.status, O.isNone(unwritten.result)]).toEqual(["Imported", true])
        // The list of imports to review leaves it out, and counts it as nothing older.
        const listed = yield* page.client.imports.open().pipe(as("mem_marcus"), whileDelivering)
        expect([A.map(listed.views, (view) => view.id), listed.older]).toEqual([[], 0])
        // Pressed once more from a review left open, it is refused and starts no second confirm.
        const again = yield* press(page).pipe(Effect.flip, whileDelivering)
        assertTrue(AlreadyImported.is(again), "expected the second press refused as already imported")

        // The model's record lands: a read writes D1's half, and its result adds up to the file's 25 rows.
        yield* reloaded.batchesConfirmed.open
        const finished = yield* finishedByReads(page)
        const result = yield* Effect.fromOption(finished.result)
        expect([
          finished.status,
          result.created,
          result.created + result.updated + result.already + result.notImported + result.takenBack
        ]).toEqual(["Imported", 25, 25])

        // Activity says the import once, as the person who pressed.
        const trail = yield* trailHolding({
          read: page.client.activity.recent().pipe(as("mem_marcus")),
          holds: A.some((line) => line.action === "ImportedItems")
        })
        const lines = A.filter(trail, (line) => line.action === "ImportedItems")
        expect(A.map(lines, (line) => line.actorName)).toEqual(["Marcus Oyelaran"])

        // Another press and another read write nothing more, and the import is in the organization's records.
        const third = yield* press(page).pipe(Effect.flip, whileDelivering)
        assertTrue(AlreadyImported.is(third), "expected the third press refused as already imported")
        yield* whileDelivering(readAgain(page))
        const whole = yield* stored()
        expect(whole).toEqual([Stored.make({ items: 25, batches: 1, outcomes: 25, owned: 1, draft: "Imported" })])
      })
    )

    it.effect(
      "is written once, and answered as imported, when a read writes it while its own request is still out",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof pressedUpToD1>>
        | Effect.Error<ReturnType<typeof press>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
      > {
        const release = yield* Latch.make(false)
        const { page, waiting } = yield* pressedUpToD1({ fileName: "items_raced.csv", wait: release.await })
        const before = yield* stored()
        const read = yield* finishedByReads(page)
        // The read wrote it: the result is there, and in D1 once, with the request still held.
        const byTheRead = yield* Effect.fromOption(read.result)
        expect([read.status, byTheRead.created + byTheRead.already]).toEqual(["Imported", 25])
        const whileHeld = yield* stored()
        expect(A.map(whileHeld, (one) => one.batches)).toEqual(A.map(before, (one) => one.batches + 1))
        // The request reaches D1 last: it writes nothing more, and the person who pressed is answered with the import.
        yield* release.open
        const answered = yield* waiting.pipe(Fiber.join, whileDelivering)
        const result = yield* Effect.fromOption(answered.result)
        expect([
          answered.status,
          result.created + result.updated + result.already + result.notImported + result.takenBack
        ]).toEqual(["Imported", 25])
        const after = yield* stored()
        expect(A.map(after, (one) => [one.batches, one.outcomes])).toEqual(
          A.map(before, (one) => [one.batches + 1, one.outcomes + 25])
        )
      })
    )

    it.effect(
      "still opens, as being written, while its staged plan cannot be read, and is written once it can",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof pressedUpToD1>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
      > {
        const sql = yield* SqlClient.SqlClient
        const { page, waiting } = yield* pressedUpToD1({ fileName: "items_unreadable.csv", wait: Effect.never })
        yield* Fiber.interrupt(waiting)
        // The model's record of the confirm has landed, so a read of the import goes to its plan.
        const landed = yield* sql`SELECT b.id FROM importBatchRow b JOIN importDraft d
          ON d.organizationId = b.organizationId AND d.id = b.importId
          WHERE b.importId = ${page.view.id} AND d.draftStanding = 'Imported'`.pipe(
          Effect.repeat({ until: A.isReadonlyArrayNonEmpty, times: 2000 }),
          whileDelivering
        )
        expect(landed.length).toBe(1)
        // Each piece is wrapped in one more list: still JSON, and no longer a plan's rows.
        const pieces = sql`commandId IN (SELECT commandId FROM confirmPlan WHERE importId = ${page.view.id})`
        yield* sql`UPDATE confirmPlanPiece SET payload = '[' || payload || ']' WHERE ${pieces}`
        const unreadable = yield* whileDelivering(readAgain(page))
        expect([unreadable.status, O.isNone(unreadable.result)]).toEqual(["Imported", true])
        yield* sql`UPDATE confirmPlanPiece SET payload = substr(payload, 2, length(payload) - 2) WHERE ${pieces}`
        const finished = yield* finishedByReads(page)
        const result = yield* Effect.fromOption(finished.result)
        expect([finished.status, result.created + result.already]).toEqual(["Imported", 25])
      })
    )

    it.effect(
      "fails a read that cannot ask the model whether the press stands, and opens once it can",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof pressedUpToD1>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | ImportView
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
      > {
        // The model's record of the confirm waits, so only the import's own state says the press stands.
        yield* reloaded.batchesConfirmed.close
        const { page, waiting } = yield* pressedUpToD1({ fileName: "items_unasked.csv", wait: Effect.never })
        yield* Fiber.interrupt(waiting)

        MutableRef.set(stateUnread, O.some(unreached))
        const refused = yield* readAgain(page).pipe(Effect.flip, whileDelivering)
        expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))

        // An import the model has no record of has no press that stands: it opens to be reviewed.
        MutableRef.set(stateUnread, O.some(ImportNotFound.make({ reason: NoImportThere })))
        const unrecorded = yield* whileDelivering(readAgain(page))
        expect(unrecorded.status).toBe("Open")

        MutableRef.set(stateUnread, O.none())
        const asked = yield* whileDelivering(readAgain(page))
        expect([asked.status, O.isNone(asked.result)]).toEqual(["Imported", true])
        yield* reloaded.batchesConfirmed.open
        const finished = yield* finishedByReads(page)
        const result = yield* Effect.fromOption(finished.result)
        expect([finished.status, result.created + result.already]).toEqual(["Imported", 25])
      })
    )

    // The model has no record of the import, so nothing but its answer can say that it holds no take-back.
    // decision: 2026-12-10-a-cut-off-take-back-is-finished-and-said
    it.effect(
      "fails a take-back as a read, with no failure line, when its write failed and the model cannot be asked of it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<typeof stagedBeforeTheModel>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
        | ImportView,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | ImportStore | SqlClient.SqlClient
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const marcus = as("mem_marcus")
        // SKUs no other import of this layer brings, so the import has items of its own in force.
        const own = Str.replace(/^[A-Z]{3}-/gm, "UNT-")(clean)
        const table = yield* stage(new File([own], "items_unasked_back.csv"))
        const id = yield* stagedBeforeTheModel({ client, table, member: Members.marcus }).pipe(marcus)
        yield* confirmedBeforeTheModel({ id, member: Members.marcus })
        const confirmed = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(marcus)
        // The model goes out of reach as D1 fails the write: from here on nobody can say what it holds.
        const outOfReach = Effect.sync(() => {
          MutableRef.set(stateUnread, O.some(unreached))
        })
        MutableRef.set(takeBackFailsAfter, O.some(outOfReach))
        const refused = yield* client.imports
          .takeBack({ params: { id }, payload: takeBackOf(confirmed) })
          .pipe(marcus, Effect.flip, whileDelivering)
        takeBackFailsAfter.pipe(MutableRef.get, assertNone)
        expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
        MutableRef.set(stateUnread, O.none())
        const still = yield* whileDelivering(readAgain({ client, view: confirmed }))
        expect(still.status).toBe("Imported")
        const trail = yield* client.activity.recent().pipe(marcus)
        expect(A.filter(trail, (line) => line.action === "TakeBackFailed")).toEqual([])
      })
    )
  }
)

// The schedule's own stores beside the app's, as the model Worker gives them to its cron.
const Scheduled = Layer.mergeAll(CutOffConfirmsD1, ImportStoreD1, CatalogStoresD1).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto),
  Layer.provideMerge(testAppWithOn({ ai: noAi, around: O.some(CutOff), models: closed.models }))
)

/** Waits until the model's own record of a cut-off confirm has landed, the model's deliveries running meanwhile. */
const recordLanded = Effect.fn("test.confirmCutOff.recordLanded")(function* (): Effect.fn.Return<
  void,
  StorageUnavailable,
  CutOffConfirms | SqlClient.SqlClient
> {
  const cutOffs = yield* CutOffConfirms
  yield* DateTime.now.pipe(
    Effect.flatMap(cutOffs.countBefore),
    Effect.repeat({ until: Num.isGreaterThan(0), times: 200 }),
    whileDelivering
  )
})

layer(Scheduled, { timeout: "60 seconds" })(
  "a confirm the model took, whose request ends before D1's write, over the schedule's stores",
  (it) => {
    it.effect(
      "is left to its request for a minute, then written once by the schedule",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof cutOffConfirm>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | StorageUnavailable
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient | CutOffConfirms | FinishingNeeds
      > {
        const page = yield* cutOffConfirm(closed.batchesConfirmed)
        yield* closed.batchesConfirmed.open
        yield* recordLanded()
        const early = yield* finishCutOffConfirms()
        expect(early).toBe(0)
        yield* TestClock.adjust("1 minute")
        const first = yield* finishCutOffConfirms()
        const second = yield* finishCutOffConfirms()
        expect([first, second]).toEqual([1, 0])
        const whole = yield* stored()
        expect(A.map(whole, (one) => [one.items, one.batches, one.outcomes, one.draft])).toEqual([
          [25, 1, 25, "Imported"]
        ])
        const opened = yield* whileDelivering(readAgain(page))
        const result = yield* Effect.fromOption(opened.result)
        expect([result.created, result.importedBy]).toEqual([25, "Marcus Oyelaran"])
      })
    )

    it.effect(
      "is still answered as being written once the sweep has kept its plan for good, and never opens for review",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof pressedUpToD1>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | StorageUnavailable
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient | CutOffConfirms | ConfirmPlanStore
      > {
        const { page, waiting } = yield* pressedUpToD1({ fileName: "items_kept.csv", wait: Effect.never })
        yield* Fiber.interrupt(waiting)
        yield* recordLanded()
        // The sweep a day later: it keeps the plan of every press the model accepted.
        const plans = yield* ConfirmPlanStore
        const old = yield* plans.expired(
          ConfirmPlanExpiryPage.make({
            before: DateTime.makeUnsafe("2100-01-01T00:00:00.000Z"),
            after: O.none(),
            take: 100
          })
        )
        const plan = yield* Effect.fromOption(A.findFirst(old, (one) => one.importId === page.view.id))
        yield* plans.keepAccepted(plan)
        const cutOffs = yield* CutOffConfirms
        const presses = yield* cutOffs.waiting({
          organizationId: Members.marcus.organizationId,
          importId: page.view.id
        })
        expect(presses).toEqual([])
        // D1 refuses the write each time it is tried.
        const refused = Invariant.make({ message: "The test's D1 refuses the write" })
        MutableRef.set(waitsBeforeD1, refused.pipe(Effect.die, O.some))
        const unwritten = yield* whileDelivering(readAgain(page))
        expect([unwritten.status, O.isNone(unwritten.result)]).toEqual(["Imported", true])
        MutableRef.set(waitsBeforeD1, O.none())
        const finished = yield* finishedByReads(page)
        const result = yield* Effect.fromOption(finished.result)
        expect([finished.status, result.created + result.already]).toEqual(["Imported", 25])
      })
    )
  }
)

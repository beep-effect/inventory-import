/**
 * A confirm the catalog's model took, whose D1 write is then refused, or never made.
 *
 * **Details**
 *
 * Refused: the store's write names a revision the draft is no longer at, as one made just before the draft moved on, so
 * D1 answers that the draft moved and writes nothing. The person is told so, reads the import again and presses again:
 * that press is written, never answered "already imported" for an import that holds nothing.
 *
 * Never made: the request ends between the model's write and D1's, as a reload ends it, while the list of the
 * organization's records is slow to write. Every read of the import then says it is imported, and one of them, or the
 * schedule when no page is open, writes D1's half, once.
 *
 * On the real handlers, the catalog's model and SQL, a fresh D1, with a stand-in around the store's confirm.
 *
 * @packageDocumentation
 */

import { afterEach, beforeEach, expect, layer } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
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
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestClock from "effect/testing/TestClock"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AlreadyImported, DraftBusy, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import type { FinishingNeeds } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import { finishCutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { CutOffConfirmsD1 } from "@inventory/catalog-host/CutOffConfirmsD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { aroundWrites, as, heldStores, modelsRemembering, testAppAround, testAppAroundOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed } from "./support/press.ts"
import { trailHolding } from "./support/trail.ts"
import { upload } from "./support/upload.ts"

/** While true, the store's next confirm write names the revision after the one it was made on, and this turns false. */
const movedOnce = MutableRef.make(false)
/** While true, every confirm write answers that an item its judgement read changed, and writes nothing. */
const itemsKeepChanging = MutableRef.make(false)
/** While true, each write of an import into the list of the organization's records takes a second of its two. */
const slowDirectory = MutableRef.make(false)
/** While true, a confirm reaches D1's write and goes no further: its request ends there. */
const endsBeforeD1 = MutableRef.make(false)
const nothingWaiting = () => {
  MutableRef.set(movedOnce, false)
  MutableRef.set(itemsKeepChanging, false)
  MutableRef.set(slowDirectory, false)
  MutableRef.set(endsBeforeD1, false)
}
beforeEach(nothingWaiting)
afterEach(nothingWaiting)

// The real store, with a stand-in around its confirm write.
const Around = aroundWrites({
  commit: (next) => (write) =>
    Effect.suspend(() =>
      MutableRef.get(itemsKeepChanging)
        ? Effect.succeed(Confirmed.cases.ItemsChanged.make({}))
        : MutableRef.get(movedOnce)
          ? Effect.andThen(
              Effect.sync(() => MutableRef.set(movedOnce, false)),
              next(ConfirmWrite.make(Struct.assign(write, { expected: write.expected + 1 })))
            )
          : next(write)
    ),
  takeBack: (next) => next
})

layer(testAppAround(Around), { timeout: "60 seconds" })("a confirm the model took and D1 refused", (it) => {
  it.effect(
    "is said as moved, writes nothing, and the next press is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
      | ImportView
      | Cause.NoSuchElementError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const view = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      // The model takes the confirm; the store's write then names a revision the draft is not at.
      MutableRef.set(movedOnce, true)
      const refused = yield* client.imports
        .commit({
          params: { id: view.id },
          payload: ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })
        })
        .pipe(marcus, Effect.flip)
      assertTrue(DraftMoved.is(refused), "expected the confirm refused as DraftMoved")
      assertFalse(MutableRef.get(movedOnce), "expected the store's confirm write to have run")
      // Nothing was written: the import is open, at the revision it was staged at.
      const after = yield* client.imports.get({ query: { row: [] }, params: { id: view.id } }).pipe(marcus)
      expect([after.status, after.revision]).toEqual(["Open", view.revision])
      // The person has seen the newer picture and presses again: it is written.
      const confirmed = yield* client.imports
        .commit({
          params: { id: after.id },
          payload: ConfirmRequest.make({ ...pressed(after), revision: after.revision, madeOn: {}, set: {}, clear: [] })
        })
        .pipe(marcus)
      expect(confirmed.status).toBe("Imported")
      // The outcomes add up to the file's 25 rows, every one imported.
      const result = yield* Effect.fromOption(confirmed.result)
      expect([
        result.created,
        result.notImported,
        result.created + result.updated + result.already + result.notImported + result.takenBack
      ]).toEqual([25, 0, 25])
      // Activity says the refused press was tried and changed nothing, once.
      const trail = yield* client.activity.recent().pipe(marcus)
      const failed = A.filter(trail, (line) => line.action === "ImportFailed")
      expect(A.map(failed, (line) => [line.detail, line.actorName])).toEqual([["items_clean.csv", "Marcus Oyelaran"]])
    })
  )

  it.effect(
    "refused as busy after the items kept changing is said so, writes nothing, and the next press is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
      | ImportView
      | Cause.NoSuchElementError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "activity">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const view = yield* upload({ client, table: yield* stage(new File([clean], "items_busy.csv")) }).pipe(marcus)
      // Every try the model takes is answered by D1 with an item changed under the judgement, until the tries run out.
      MutableRef.set(itemsKeepChanging, true)
      const payload = ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })
      const refused = yield* client.imports.commit({ params: { id: view.id }, payload }).pipe(marcus, Effect.flip)
      assertTrue(DraftBusy.is(refused), "expected the confirm refused as DraftBusy")
      MutableRef.set(itemsKeepChanging, false)
      const after = yield* client.imports.get({ query: { row: [] }, params: { id: view.id } }).pipe(marcus)
      expect([after.status, after.revision]).toEqual(["Open", view.revision])
      // Pressed again once the items are still: it is written, and the outcomes add up to the file's
      // rows (the test before stored most of them already).
      const confirmed = yield* client.imports
        .commit({
          params: { id: after.id },
          payload: ConfirmRequest.make({ ...pressed(after), revision: after.revision, madeOn: {}, set: {}, clear: [] })
        })
        .pipe(marcus)
      const result = yield* Effect.fromOption(confirmed.result)
      expect([
        confirmed.status,
        result.created + result.already,
        result.created + result.updated + result.already + result.notImported + result.takenBack
      ]).toEqual(["Imported", 25, 25])
      const trail = yield* client.activity.recent().pipe(marcus)
      const failed = A.filter(trail, (line) => line.action === "ImportFailed" && line.detail === "items_busy.csv")
      expect(failed.length).toBe(1)
    })
  )
})

/** What the tables hold of the one import a test made. */
class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Int.pipe(S.annotateKey({ description: "Rows of item" })),
    batches: S.Int.pipe(S.annotateKey({ description: "Rows of importBatch, one for each confirm written" })),
    outcomes: S.Int.pipe(S.annotateKey({ description: "Rows of importOutcome" })),
    owned: S.Int.pipe(S.annotateKey({ description: "Imports in the list of the organization's records" })),
    draft: S.String.pipe(S.annotateKey({ description: "The import draft's status" }))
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
        (SELECT group_concat(status) FROM importDraft) AS draft`
  })(undefined)
})

/** How many of those writes were slowed. */
const slowed = MutableRef.make(0)
/** Opened by a confirm that reached D1's write while `endsBeforeD1`. */
const reached = Latch.makeUnsafe(false)

// A write's handler runs on when its client leaves, so the wait itself is what can be ended: the request stops here as
// it does when the platform drops it, and nothing after this line runs.
const CutOff = aroundWrites({
  commit: (next) => (write) =>
    Effect.suspend(() =>
      MutableRef.get(endsBeforeD1) ? reached.open.pipe(Effect.andThen(Effect.never), Effect.interruptible) : next(write)
    ),
  takeBack: (next) => next
})

/** The stores of the case whose page is read again, and of the one no page reads. */
const reloaded = heldStores()
const closed = heldStores()

const SlowDirectory = modelsRemembering({
  catalogStores: reloaded.catalogStores,
  remember: (next) => (keys) =>
    Effect.suspend(() => {
      if (!MutableRef.get(slowDirectory) || !A.some(keys, (key) => key.aggregate === "Import")) return next(keys)
      MutableRef.update(slowed, Num.increment)
      return Effect.delay(next(keys), "1 second")
    })
})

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
      payload: ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })
    })
    .pipe(as("mem_marcus"))

/** The import as the page Marcus opens reads it. */
const readAgain = ({ client, view }: OnePage) =>
  client.imports.get({ query: { row: [] }, params: { id: view.id } }).pipe(as("mem_marcus"))

/**
 * The clean sample staged and Import pressed, the request ended once the model has taken the confirm and before D1's
 * write. The model's own record of the confirm waits behind `recorded`, which is left shut.
 */
const cutOffConfirm = Effect.fn("test.confirmCutOff.cutOffConfirm")(function* (recorded: Latch.Latch): Effect.fn.Return<
  { readonly client: TestClient; readonly view: ImportView },
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<typeof stored>>,
  // literal-case: HttpApi group names.
  TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
  const table = yield* stage(new File([clean], "items_clean.csv"))
  const view = yield* upload({ client, table }).pipe(as("mem_marcus"))
  yield* recorded.close
  yield* reached.close
  MutableRef.set(endsBeforeD1, true)
  const waiting = yield* Effect.forkChild(press({ client, view }))
  yield* whileDelivering(reached.await)
  yield* Fiber.interrupt(waiting)
  MutableRef.set(endsBeforeD1, false)
  const split = yield* stored()
  expect(A.map(split, (one) => [one.batches, one.outcomes, one.draft])).toEqual([[0, 0, "Open"]])
  return { client, view }
})

layer(testAppAroundOn({ around: CutOff, models: SlowDirectory }), { timeout: "60 seconds" })(
  "a confirm the model took, whose request ends before D1's write, then the import read",
  (it) => {
    it.effect(
      "is never shown to be reviewed again, and is written once by a read of the import",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof cutOffConfirm>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
        | ImportView
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
      > {
        MutableRef.set(slowDirectory, true)
        const page = yield* cutOffConfirm(reloaded.batchesConfirmed)
        expect(MutableRef.get(slowed)).toBeGreaterThan(0)

        // The page asks again: the import is imported and has no result yet, which reads as being written.
        const unwritten = yield* whileDelivering(readAgain(page))
        expect([unwritten.status, O.isNone(unwritten.result)]).toEqual(["Imported", true])
        // Pressed once more from a review left open, it is refused and starts no second confirm.
        const again = yield* press(page).pipe(Effect.flip, whileDelivering)
        assertTrue(AlreadyImported.is(again), "expected the second press refused as already imported")

        // The model's record lands: a read writes D1's half, and its result adds up to the file's 25 rows.
        yield* reloaded.batchesConfirmed.open
        const finished = yield* readAgain(page).pipe(
          Effect.repeat({ until: (one) => O.isSome(one.result), times: 200 }),
          whileDelivering
        )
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
  }
)

// The schedule's own stores beside the app's, as the model Worker gives them to its cron.
const Scheduled = Layer.mergeAll(CutOffConfirmsD1, ImportStoreD1, CatalogStoresD1).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto),
  Layer.provideMerge(testAppAroundOn({ around: CutOff, models: closed.models }))
)

layer(Scheduled, { timeout: "60 seconds" })(
  "a confirm the model took, whose request ends before D1's write, with no page open",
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
        const cutOffs = yield* CutOffConfirms
        yield* DateTime.now.pipe(
          Effect.flatMap(cutOffs.before),
          Effect.repeat({ until: A.isReadonlyArrayNonEmpty, times: 200 }),
          whileDelivering
        )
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
  }
)

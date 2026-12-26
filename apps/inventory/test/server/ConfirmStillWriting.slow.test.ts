/**
 * A confirm the catalog's model took and whose counts are not written yet.
 *
 * **Details**
 *
 * Every read of the import then says it is imported and has no result yet, the list of imports to review leaves it out,
 * and pressing Import again is refused and starts no second confirm. A read that cannot ask the model whether the press
 * stands fails, to be tried again, and never opens the review. Once the counts are written the result adds up to the
 * file's rows, Activity says the import once, and the import's old tables hold nothing of it.
 *
 * On the real handlers, the catalog's model and SQL, a fresh D1, with the draft's row and the model's record of the confirm held back.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AlreadyImported, ImportNotFound as NoSuchImport } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { as, heldStores, noAi, testAppWithOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed } from "./support/press.ts"
import { trailHolding } from "./support/trail.ts"
import { upload } from "./support/upload.ts"

const held = heldStores()

/** What every read of an import's state in the model answers instead of the state; none when it is read. */
const stateUnread = MutableRef.make(O.none<ImportNotFound | RpcClientError.RpcClientError>())

/** What a model that cannot be reached answers. */
const unreached = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Network connection lost.", cause: "unreachable" })
})

/** The app's models, but for the reads of an import's state, which fail while `stateUnread` says so. */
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
  Layer.provide(held.models)
)

/** The rows the tables only the old write filled hold. */
const oldRows = Effect.fn("test.confirmStillWriting.oldRows")(function* (): Effect.fn.Return<
  ReadonlyArray<unknown>,
  SqlError.SqlError,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  return yield* sql`SELECT 'item' AS held FROM item UNION ALL SELECT 'batch' FROM importBatch
    UNION ALL SELECT 'outcome' FROM importOutcome`
})

/**
 * How many steps of 25 milliseconds the clock may still move, for all requests together. A clock moved by every read
 * would pass the minute after which a confirm counts as finished late, sooner the faster a read is.
 */
const stepsLeft = MutableRef.make(0)

/** The clock moved one step on, or left where it is once the steps are spent. */
const step = Effect.suspend(() => {
  if (MutableRef.get(stepsLeft) === 0) return Effect.void
  MutableRef.update(stepsLeft, Num.decrement)
  return TestClock.adjust("25 millis")
})

// The clock moved on while `effect` runs and steps are left, then only the reads go on, so the model's deliveries land.
const whileDelivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, step.pipe(Effect.andThen(oldRows()), Effect.orDie, Effect.forever))

interface OnePage {
  readonly client: Pick<TestClient, "imports">
  readonly view: ImportView
}

/** Import pressed by Marcus on the review `view` shows, as a new press. */
const press = ({ client, view }: OnePage) =>
  client.imports
    .commit({ params: { id: view.id }, payload: ConfirmRequest.make(pressed(view)) })
    .pipe(as("mem_marcus"), whileDelivering)

/** The import as the page Marcus opens reads it. */
const readAgain = ({ client, view }: OnePage) =>
  client.imports.get({ query: { row: [] }, params: { id: view.id } }).pipe(as("mem_marcus"), whileDelivering)

layer(testAppWithOn({ ai: noAi, around: O.none(), models: UnreadStates }), { timeout: "60 seconds" })(
  "a confirm the model took and has not counted yet",
  (it) => {
    it.effect(
      "is never shown to be reviewed again, and tells its result once the model has counted it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<typeof upload>>
        | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
        | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
        | Effect.Error<ReturnType<TestClient["imports"]["open"]>>
        | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
        | ImportView
        | SqlError.SqlError
        | Cause.NoSuchElementError,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports" | "activity"> | SqlClient.SqlClient
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const table = yield* stage(new File([clean], "items_clean.csv"))
        const view = yield* upload({ client, table }).pipe(as("mem_marcus"))
        const page = { client, view }
        yield* Effect.all([held.draftRows.close, held.batchesConfirmed.close], {
          concurrency: 1,
          discard: true
        })
        // Thirty seconds while the records are held back: the first press spends ten of them waiting for the draft's row.
        MutableRef.set(stepsLeft, 1200)
        const answered = yield* press(page)
        expect([answered.status, O.isNone(answered.result)]).toEqual(["Imported", true])

        // The list of imports to review leaves it out, and counts it as nothing older.
        const listed = yield* client.imports.open().pipe(as("mem_marcus"), whileDelivering)
        expect([A.map(listed.views, (one) => one.id), listed.older]).toEqual([[], 0])
        // Pressed once more from a review left open, it is refused and starts no second confirm.
        const again = yield* Effect.flip(press(page))
        assertTrue(AlreadyImported.is(again), "expected the second press refused as already imported")

        MutableRef.set(stateUnread, O.some(unreached))
        const refused = yield* Effect.flip(readAgain(page))
        expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
        // An import the model has no record of is gone, whatever the draft's own row says.
        MutableRef.set(stateUnread, O.some(ImportNotFound.make({ reason: NoImportThere })))
        const unrecorded = yield* Effect.flip(readAgain(page))
        expect(NoSuchImport.is(unrecorded)).toBe(true)
        MutableRef.set(stateUnread, O.none())
        const asked = yield* readAgain(page)
        expect([asked.status, O.isNone(asked.result)]).toEqual(["Imported", true])
        // The draft's own row is written before the confirm's: the import reads the same, with no result yet.
        yield* held.draftRows.open
        const standing = yield* readAgain(page).pipe(
          Effect.repeat({ until: (one) => one.change > view.change, times: 200 })
        )
        expect([standing.status, O.isNone(standing.result)]).toEqual(["Imported", true])

        // Twenty more for the counts: under the minute with the thirty before.
        MutableRef.set(stepsLeft, 800)
        yield* held.batchesConfirmed.open
        const finished = yield* readAgain(page).pipe(
          Effect.repeat({ until: (one) => O.isSome(one.result), times: 200 })
        )
        const result = yield* Effect.fromOption(finished.result)
        expect([
          finished.status,
          result.importedBy,
          ...[result.created, result.updated, result.already, result.notImported, result.takenBack]
        ]).toEqual(["Imported", "Marcus Oyelaran", 25, 0, 0, 0, 0])
        const trail = yield* trailHolding({
          read: client.activity.recent().pipe(as("mem_marcus")),
          holds: A.some((line) => line.action === "ImportedItems")
        })
        const said = A.filter(trail, (line) => line.action === "ImportedItems" || line.action === "ImportFailed")
        expect(A.map(said, (line) => [line.action, line.actorName])).toEqual([["ImportedItems", "Marcus Oyelaran"]])
        const old = yield* oldRows()
        expect(old).toEqual([])
      })
    )
  }
)

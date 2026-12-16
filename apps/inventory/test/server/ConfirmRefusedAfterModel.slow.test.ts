/**
 * A confirm the catalog's model took, whose D1 write is then refused: the store's write names a revision the draft is
 * no longer at, as one made just before the draft moved on, so D1 answers that the draft moved and writes nothing. The person is told so, reads the
 * import again and presses again: that press is written, never answered "already imported" for an import that holds
 * nothing. On the real handlers, the catalog's model and SQL, a fresh D1, with a stand-in around the store's confirm.
 *
 * @packageDocumentation
 */

import { afterEach, beforeEach, expect, layer } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftBusy, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { as, testAppAround } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed } from "./support/press.ts"
import { upload } from "./support/upload.ts"

/** While true, the store's next confirm write names the revision after the one it was made on, and this turns false. */
const movedOnce = MutableRef.make(false)
/** While true, every confirm write answers that an item its judgement read changed, and writes nothing. */
const itemsKeepChanging = MutableRef.make(false)
const nothingWaiting = () => {
  MutableRef.set(movedOnce, false)
  MutableRef.set(itemsKeepChanging, false)
}
beforeEach(nothingWaiting)
afterEach(nothingWaiting)

// The real store, with a stand-in around its confirm write.
const Around = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const inner = yield* ImportStore
    const commit: ImportStoreShape["commit"] = (write) =>
      Effect.suspend(() =>
        MutableRef.get(itemsKeepChanging)
          ? Effect.succeed(Confirmed.cases.ItemsChanged.make({}))
          : MutableRef.get(movedOnce)
            ? Effect.andThen(
                Effect.sync(() => MutableRef.set(movedOnce, false)),
                inner.commit(ConfirmWrite.make(Struct.assign(write, { expected: write.expected + 1 })))
              )
            : inner.commit(write)
      )
    const startedUpload: ImportStoreShape["startedUpload"] = inner.startedUpload
    const beginUpload: ImportStoreShape["beginUpload"] = inner.beginUpload
    const findUpload: ImportStoreShape["findUpload"] = inner.findUpload
    const putChunk: ImportStoreShape["putChunk"] = inner.putChunk
    const uploadChunks: ImportStoreShape["uploadChunks"] = inner.uploadChunks
    const finishUpload: ImportStoreShape["finishUpload"] = inner.finishUpload
    const discardUpload: ImportStoreShape["discardUpload"] = inner.discardUpload
    const find: ImportStoreShape["find"] = inner.find
    const listOpen: ImportStoreShape["listOpen"] = inner.listOpen
    const listPast: ImportStoreShape["listPast"] = inner.listPast
    const remove: ImportStoreShape["remove"] = inner.remove
    const decisions: ImportStoreShape["decisions"] = inner.decisions
    const choices: ImportStoreShape["choices"] = inner.choices
    const createdRows: ImportStoreShape["createdRows"] = inner.createdRows
    const reopen: ImportStoreShape["reopen"] = inner.reopen
    const changes: ImportStoreShape["changes"] = inner.changes
    const table: ImportStoreShape["table"] = inner.table
    const storedAmong: ImportStoreShape["storedAmong"] = inner.storedAmong
    const fixed: ImportStoreShape["fixed"] = inner.fixed
    const takeBack: ImportStoreShape["takeBack"] = inner.takeBack
    const confirmFailed: ImportStoreShape["confirmFailed"] = inner.confirmFailed
    const failed: ImportStoreShape["failed"] = inner.failed
    const history: ImportStoreShape["history"] = inner.history
    const takeBackState: ImportStoreShape["takeBackState"] = inner.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = inner.takeBackCounts
    const outcomes: ImportStoreShape["outcomes"] = inner.outcomes
    const items: ImportStoreShape["items"] = inner.items
    const recordDownload: ImportStoreShape["recordDownload"] = inner.recordDownload
    return ImportStore.of({
      recordDownload,
      startedUpload,
      beginUpload,
      findUpload,
      putChunk,
      uploadChunks,
      finishUpload,
      discardUpload,
      find,
      listOpen,
      listPast,
      remove,
      decisions,
      choices,
      createdRows,
      reopen,
      changes,
      table,
      storedAmong,
      fixed,
      takeBack,
      confirmFailed,
      failed,
      history,
      takeBackState,
      takeBackCounts,
      outcomes,
      items,
      commit
    })
  })
)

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

/**
 * A confirm the catalog's model took, whose D1 write is then refused: another person's save lands between the model's
 * answer and the store's write, so D1 answers that the draft moved and writes nothing. The person is told so, reads the
 * import again and presses again: that press is written, never answered "already imported" for an import that holds
 * nothing. On the real handlers, the catalog's model and SQL, a fresh D1, with a stand-in around the store's confirm.
 *
 * @packageDocumentation
 */

import { afterEach, beforeEach, expect, layer } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { as, testAppAround } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed } from "./support/press.ts"
import { upload } from "./support/upload.ts"

/** What runs once, just before the store's next confirm write. */
const beforeCommit = MutableRef.make(
  O.none<(store: ImportStore["Service"]) => Effect.Effect<unknown, StorageUnavailable>>()
)
const nothingWaiting = () => MutableRef.set(beforeCommit, O.none())
beforeEach(nothingWaiting)
afterEach(nothingWaiting)

// The real store, with a stand-in around its confirm write.
const Around = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const inner = yield* ImportStore
    const commit: ImportStoreShape["commit"] = (write) =>
      Effect.suspend(() =>
        O.match(MutableRef.get(beforeCommit), {
          onNone: () => inner.commit(write),
          onSome: (run) => {
            MutableRef.set(beforeCommit, O.none())
            return Effect.andThen(run(inner), inner.commit(write))
          }
        })
      )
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
    const matchColumn: ImportStoreShape["matchColumn"] = inner.matchColumn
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
    const decide: ImportStoreShape["decide"] = inner.decide
    return ImportStore.of({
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
      matchColumn,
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
      decide,
      commit
    })
  })
)

const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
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
      | ImportView
      | Cause.NoSuchElementError,
      TestApiNeeds<"imports">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const view = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      // Dana leaves row 3 out on another screen, between the model's answer and the store's write.
      MutableRef.set(
        beforeCommit,
        O.some((store) =>
          Effect.flatMap(store.find(view.id, dana.organizationId), (draft) =>
            O.match(draft, {
              onNone: () => Effect.void,
              onSome: (found) =>
                store.decide(
                  found,
                  dana,
                  DecisionDelta.make({ set: { "row-3": decisionFromFlags({ out: true }) }, clear: [] }),
                  noItemsRead,
                  O.none()
                )
            })
          )
        )
      )
      const refused = yield* client.imports
        .commit({
          params: { id: view.id },
          payload: ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })
        })
        .pipe(marcus, Effect.flip)
      assertTrue(S.is(DraftMoved)(refused), "expected the confirm refused as DraftMoved")
      assertNone(beforeCommit.pipe(MutableRef.get))
      // Nothing was written: the import is open, one revision on, with Dana's row left out.
      const after = yield* client.imports.get({ params: { id: view.id } }).pipe(marcus)
      expect([after.status, after.revision > view.revision]).toEqual(["open", true])
      // The person has seen the newer picture and presses again: it is written.
      const confirmed = yield* client.imports
        .commit({
          params: { id: after.id },
          payload: ConfirmRequest.make({ ...pressed(after), revision: after.revision, madeOn: {}, set: {}, clear: [] })
        })
        .pipe(marcus)
      expect([confirmed.status, O.map(confirmed.result, (result) => result.created)]).toEqual(["imported", O.some(24)])
    })
  )
})

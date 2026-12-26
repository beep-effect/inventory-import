/**
 * What the model's rows say an import created, fixed and went through: after a confirm, an edit, a second confirm, one
 * take-back of both and a reopening. The one thing not to break: a take-back of two confirms is told once with the
 * walk's own numbers, and a number or a time that is not stored yet is none.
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
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { BatchCounts, TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as, heldStores, testAppOn } from "./support/app.ts"
import type { ConfirmFailure } from "./support/importedItems.ts"
import { confirmed, imported, renamed } from "./support/importedItems.ts"
import * as Members from "./support/members.ts"
import { itemsTakenBack } from "./support/model.ts"
import { takeBackOf } from "./support/press.ts"

const who = Members.marcus
const organizationId = who.organizationId

/** The import's history in the model's rows. */
const told = Effect.fn("test.told")(function* (
  id: ImportId
): Effect.fn.Return<ReadonlyArray<StoredEvent>, StorageUnavailable, ImportResultStore> {
  const results = yield* ImportResultStore
  return yield* results.history({ importId: id, organizationId })
})

/** The same once the walk of the import's take-back is recorded there. */
const walked = (id: ImportId) =>
  Effect.andThen(TestClock.adjust("25 millis"), told(id)).pipe(
    Effect.repeat({
      until: A.some((event) => StoredEvent.guards.TakenBack(event) && O.isSome(event.counts)),
      times: 2000
    })
  )

type ReadNeeds = TestApiNeeds<"imports"> | Models | ImportResultStore | Scope.Scope

layer(ImportResultStoreD1.pipe(Layer.provideMerge(TypedApp)), { timeout: "60 seconds" })(
  "what an import created, fixed and went through, from the model's rows",
  (it) => {
    it.effect(
      "names the rows created and counts each event, over two confirms, one take-back of both and a reopening",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ConfirmFailure
        | Cause.NoSuchElementError
        | StorageUnavailable
        // literal-case: HttpApi endpoint names.
        | Effect.Error<ReturnType<TestClient["imports"]["reopen" | "takeBack"]>>,
        ReadNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        yield* imported({ client, who, items: { "BLT-0001": "Steel Bolt" }, replace: [] })
        // Row 2 differs from what is stored and is left undecided, so the first confirm creates the other two alone.
        // A rule takes the space before row 3's name away.
        const { id } = yield* imported({
          client,
          who,
          items: { "BLT-0001": "Steel Bolt XL", "BLT-0002": " Brass Bolt", "BLT-0003": "Oak Peg" },
          replace: []
        })
        const params = { id }
        const read = client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        const created = ["row-3", "row-4"]
        const once = yield* read
        expect([once.createdIds, once.createdRows]).toEqual([created, [3, 4]])
        const { fixed } = yield* Effect.fromOption(once.result)
        expect([fixed.rows, fixed.cells]).toEqual([1, 1])

        yield* renamed({ sku: "BLT-0003", name: "Oak Peg, edited" })
        yield* client.imports.reopen({ params }).pipe(as(who.id))
        const open = yield* read
        expect(open.createdIds).toEqual(created)
        yield* confirmed({ client, who, id, replace: ["row-2"], opening: 1 })
        const twice = yield* told(id)
        // The second confirm meets the two rows the first one created: they are already there.
        const counted = A.map(A.filter(twice, StoredEvent.guards.Confirmed), ({ counts }) => counts)
        expect(counted).toEqual([
          O.some(BatchCounts.make({ created: 2, updated: 0, already: 0, notImported: 1 })),
          O.some(BatchCounts.make({ created: 0, updated: 1, already: 2, notImported: 0 }))
        ])

        const shown = yield* read
        yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(who.id))
        yield* itemsTakenBack({ importId: id, memberId: who.id })
        const events = yield* walked(id)
        // One take-back of two confirms: BLT-0002 removed, BLT-0001 put back, the edited BLT-0003 kept.
        const backs = A.filter(events, StoredEvent.guards.TakenBack)
        expect(A.map(backs, ({ counts }) => counts)).toEqual([
          O.some(TakeBackCounts.make({ removed: 1, restored: 1, kept: 1 }))
        ])
        expect(A.every(backs, ({ finishedAt }) => O.isSome(finishedAt))).toBe(true)
        const confirms = A.filter(events, StoredEvent.guards.Confirmed)
        expect(A.map(confirms, ({ writtenAt }) => O.isSome(writtenAt))).toEqual([true, true])
        const after = yield* read
        expect(after.createdIds).toEqual(["row-4"])

        yield* client.imports.reopen({ params }).pipe(as(who.id))
        const again = yield* read
        expect(again.createdIds).toEqual(["row-4"])
      })
    )

    it.effect(
      "a line that names no press gives its confirm's counts and no time",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ConfirmFailure | StorageUnavailable | SqlError.SqlError,
        ReadNeeds | SqlClient.SqlClient
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const { id } = yield* imported({ client, who, items: { "ROD-0001": "Steel Rod" }, replace: [] })
        const confirms = Effect.map(told(id), A.filter(StoredEvent.guards.Confirmed))
        const before = yield* confirms
        expect(A.map(before, ({ writtenAt }) => O.isSome(writtenAt))).toEqual([true])
        const sql = yield* SqlClient.SqlClient
        yield* Effect.forEach(
          before,
          ({ confirm }) =>
            sql`UPDATE importLineRow SET pressId = NULL WHERE organizationId = ${organizationId} AND pressId = ${confirm}`,
          { concurrency: 1 }
        )
        const after = yield* confirms
        expect(after).toEqual(A.map(before, (event) => ({ ...event, writtenAt: O.none() })))
      })
    )
  }
)

const host = heldStores()
layer(ImportResultStoreD1.pipe(Layer.provideMerge(testAppOn(host.models))), { timeout: "60 seconds" })(
  "a take-back whose walk has not reached the items",
  (it) => {
    it.effect(
      "has no numbers and no time in the model's rows until the walk is recorded",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ConfirmFailure | StorageUnavailable | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>,
        ReadNeeds
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const { id } = yield* imported({ client, who, items: { "CAP-0001": "Steel Cap" }, replace: [] })
        const params = { id }
        const numbers = (events: ReadonlyArray<StoredEvent>) =>
          A.map(A.filter(events, StoredEvent.guards.TakenBack), ({ counts, finishedAt }) => [
            counts,
            O.isSome(finishedAt)
          ])
        const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
        yield* host.takeBackRead.close
        yield* Effect.gen(function* () {
          yield* client.imports.takeBack({ params, payload: takeBackOf(shown) }).pipe(as(who.id))
          yield* host.readingItems.await
          const walking = yield* told(id).pipe(
            Effect.tap(TestClock.adjust("25 millis")),
            Effect.repeat({ until: A.some(StoredEvent.guards.TakenBack), times: 2000 })
          )
          expect(numbers(walking)).toEqual([[O.none(), false]])
        }).pipe(Effect.ensuring(host.takeBackRead.open))
        yield* itemsTakenBack({ importId: id, memberId: who.id })
        const done = yield* walked(id)
        expect(numbers(done)).toEqual([[O.some(TakeBackCounts.make({ removed: 1, restored: 0, kept: 0 })), true]])
      })
    )
  }
)

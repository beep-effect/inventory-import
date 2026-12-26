/**
 * What the model's rows say an import created, fixed and went through, beside what the import store says of the same
 * import from its own tables: after a confirm, an edit, a second confirm, one take-back of both and a reopening. The
 * one thing not to break: the two agree at every step, a take-back of two confirms is told once with the walk's own
 * numbers, and a number or a time that is not stored yet is none.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { splitPartOf } from "@inventory/catalog-domain/values/SplitPart.value"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import { TakeBackPreviewStoreD1 } from "@inventory/catalog-host/TakeBackPreviewStoreD1"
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

/** The items created, by row id, and what the rules fixed, of the import's last confirm. */
type Said = {
  readonly created: ReadonlyArray<string>
  readonly fixed: O.Option<{ readonly rows: number; readonly cells: number }>
}

/** What the import store says of the import, from its own tables. */
const storeSays = Effect.fn("test.storeSays")(function* (
  id: ImportId
): Effect.fn.Return<Said, StorageUnavailable, ImportStore> {
  const imports = yield* ImportStore
  const rows = yield* imports.createdRows(id, organizationId)
  const fixed = yield* imports.fixed(id, organizationId)
  const created = A.map(rows, ({ rowNumber, part }): string => rowId({ rowNumber, part: splitPartOf(part) }))
  return { created: A.sort(created, Order.String), fixed: O.some(Struct.pick(fixed, ["rows", "cells"])) }
})

/** What the model's rows say of it: the items still stored that it created, and the last confirm's fixed values. */
const modelSays = Effect.fn("test.modelSays")(function* (
  id: ImportId
): Effect.fn.Return<
  Said,
  StorageUnavailable | Cause.NoSuchElementError,
  ImportResultStore | ImportStore | TakeBackPreviewStore
> {
  const asked = { importId: id, organizationId }
  const previews = yield* TakeBackPreviewStore
  const rows = yield* previews.created(asked)
  const imports = yield* ImportStore
  const history = yield* imports.history(id, organizationId)
  const { batchId } = yield* Effect.fromOption(A.findLast(history, ImportEvent.guards.Confirmed))
  const results = yield* ImportResultStore
  const fixed = yield* results.fixed(Struct.assign(asked, { confirm: batchId }))
  const created = A.map(rows, ({ rowNumber, part }): string => rowId({ rowNumber, part: splitPartOf(part) }))
  return { created: A.sort(created, Order.String), fixed: O.map(fixed, Struct.pick(["rows", "cells"])) }
})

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

/**
 * An event of the import store's history as the model's rows would tell it, without its time. The rows a confirm found
 * already there are left out: the two stores count them differently from the second confirm on, see `alreadyOf`.
 */
const asTold = ImportEvent.match({
  Confirmed: (event) => ({
    confirm: event.batchId,
    by: event.by,
    counts: O.some<object>(Struct.pick(event, ["created", "updated", "notImported"]))
  }),
  TakenBack: (event) => ({
    confirm: event.batchId,
    by: event.by,
    counts: O.some<object>(TakeBackCounts.make(Struct.pick(event, ["removed", "restored", "kept"])))
  })
})

/** An event of the model's rows as `asTold` writes the import store's. */
const asRead = StoredEvent.match({
  Confirmed: ({ confirm, by, counts }) => ({
    confirm,
    by,
    counts: O.map(counts, (all): object => Struct.pick(all, ["created", "updated", "notImported"]))
  }),
  TakenBack: ({ confirm, by, counts }) => ({ confirm, by, counts: O.map(counts, (all): object => all) })
})

/**
 * The rows each confirm found already there, by the import store and by the model's rows. A second confirm meets the
 * rows the first one created: the model counts them, the import store counts them nowhere.
 */
const alreadyOf = Effect.fn("test.alreadyOf")(function* (
  id: ImportId
): Effect.fn.Return<
  { readonly store: ReadonlyArray<number>; readonly model: ReadonlyArray<O.Option<number>> },
  StorageUnavailable,
  ImportStore | ImportResultStore
> {
  const imports = yield* ImportStore
  const history = yield* imports.history(id, organizationId)
  const events = yield* told(id)
  return {
    store: A.map(A.filter(history, ImportEvent.guards.Confirmed), ({ already }) => already),
    model: A.map(A.filter(events, StoredEvent.guards.Confirmed), ({ counts }) =>
      O.map(counts, ({ already }) => already)
    )
  }
})

/** Reads the import both ways, expects them alike, and answers what they say. */
const bothSay = Effect.fn("test.bothSay")(function* (
  id: ImportId
): Effect.fn.Return<
  Said,
  StorageUnavailable | Cause.NoSuchElementError,
  ImportStore | ImportResultStore | TakeBackPreviewStore
> {
  const stored = yield* storeSays(id)
  const read = yield* modelSays(id)
  expect(read).toEqual(stored)
  const imports = yield* ImportStore
  const history = yield* imports.history(id, organizationId)
  const events = yield* told(id)
  expect(A.map(events, asRead)).toEqual(A.map(history, asTold))
  return read
})

const ModelReads = Layer.mergeAll(ImportResultStoreD1, TakeBackPreviewStoreD1)

type ReadNeeds = TestApiNeeds<"imports"> | Models | ImportStore | ImportResultStore | TakeBackPreviewStore | Scope.Scope

layer(ModelReads.pipe(Layer.provideMerge(TypedApp)), { timeout: "60 seconds" })(
  "what an import created and fixed, from the model's rows and from the import store",
  (it) => {
    it.effect(
      "the two agree after a confirm, an edit, a second confirm, one take-back of both and a reopening",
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
        const once = yield* bothSay(id)
        expect(once).toEqual({ created: ["row-3", "row-4"], fixed: O.some({ rows: 1, cells: 1 }) })
        const first = yield* read
        expect([first.createdIds, first.createdRows]).toEqual([once.created, [3, 4]])

        yield* renamed({ sku: "BLT-0003", name: "Oak Peg, edited" })
        const edited = yield* bothSay(id)
        expect(edited).toEqual(once)

        yield* client.imports.reopen({ params }).pipe(as(who.id))
        const open = yield* read
        expect(open.createdIds).toEqual(once.created)
        yield* confirmed({ client, who, id, replace: ["row-2"], opening: 1 })
        const twice = yield* bothSay(id)
        expect(twice.created).toEqual(once.created)
        const already = yield* alreadyOf(id)
        expect(already).toEqual({ store: [0, 0], model: [O.some(0), O.some(2)] })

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
        const after = yield* bothSay(id)
        expect(after.created).toEqual(["row-4"])

        yield* client.imports.reopen({ params }).pipe(as(who.id))
        const again = yield* read
        expect(again.createdIds).toEqual(["row-4"])
      })
    )

    it.effect(
      "an import whose confirm the model's rows do not hold yet says the rows created and leaves its result out",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ConfirmFailure | Cause.NoSuchElementError | StorageUnavailable | SqlError.SqlError,
        ReadNeeds | SqlClient.SqlClient
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const { id } = yield* imported({ client, who, items: { "PIN-0001": " Steel Pin" }, replace: [] })
        const read = client.imports.get({ query: { row: [] }, params: { id } }).pipe(as(who.id))
        const before = yield* read
        yield* Effect.fromOption(before.result)
        const sql = yield* SqlClient.SqlClient
        yield* sql`DELETE FROM importBatchRow WHERE organizationId = ${organizationId} AND importId = ${id}`
        const events = yield* told(id)
        expect(events).toEqual([])
        const after = yield* read
        expect(after.createdIds).toEqual(["row-2"])
        assertNone(after.result)
        expect(after.history).toEqual(before.history)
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
layer(ModelReads.pipe(Layer.provideMerge(testAppOn(host.models))), { timeout: "60 seconds" })(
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

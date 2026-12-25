/**
 * A confirm whose D1 batch fails part-way, or loses its answer, after the catalog's model took it is finished for the
 * person: answered as imported, written once, and never said to have failed. So is a take-back: answered as taken back
 * with the counts it stored, its items gone, and said once, also for an import the model has no record of. The one
 * thing not to break: no line says that nothing was written, or changed, of a press the model took, and a refusal
 * leaves none. On the real handlers and SQL, a fresh D1, with a D1 that breaks the store's next batch when a test says:
 * a statement that fails when it runs, put in just before the last, or an answer lost after the batch landed.
 *
 * @packageDocumentation
 */

import { afterEach, beforeEach, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import * as TestClock from "effect/testing/TestClock"

import type { D1Shape, Pending } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import type { RequestRejected } from "@beep/locale/RequestValidation"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AlreadyImported,
  DraftBusy,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import type { CrossSiteRequest, NotSignedIn } from "@inventory/kernel/AccessError"
import { Forbidden } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { ModelsSeeding, as, noAi, seedNow, testAppAround, testAppWithOn } from "./support/app.ts"
import { confirmedBeforeTheModel } from "./support/confirmedBefore.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { itemsAs, storedItems } from "./support/stored.ts"
import { trailHolding } from "./support/trail.ts"
import { stagedBeforeTheModel, upload } from "./support/upload.ts"

/** The defect a lost answer is, here: the batch landed, and what it answered never came back. */
class AnswerLost extends S.TaggedError<AnswerLost, { readonly brand: unique symbol }>()("AnswerLost", {
  message: S.String
}) {}
declare namespace AnswerLost {
  export interface Encoded {
    readonly _tag: "AnswerLost"
    readonly message: string
  }
}

/** How the next confirm's or take-back's batch breaks: part-way inside D1, or after it landed. */
const Break = LiteralKit(["Midway", "Afterward"]).annotate({
  description: "How the next batch breaks: part-way inside D1, or after it landed"
})
type Break = typeof Break.Type
/** Which write's batch breaks: a confirm's or a take-back's. */
const BatchAt = LiteralKit(["Commit", "TakeBack"]).annotate({ description: "Which write's batch breaks" })
type BatchAt = typeof BatchAt.Type
/** What a test asked for, waiting for the store's next confirm or take-back. */
class Armed extends S.Opaque<Armed, { readonly brand: unique symbol }>()(
  S.Struct({
    at: BatchAt.pipe(S.annotateKey({ description: "The write whose batch breaks" })),
    how: Break.pipe(S.annotateKey({ description: "How it breaks" }))
  }).annotate({ description: "A break a test asked for, waiting for the store's next confirm or take-back" })
) {}
declare namespace Armed {
  export interface Encoded {
    readonly at: BatchAt
    readonly how: Break
  }
}
const armed = MutableRef.make<O.Option<Armed>>(O.none())
/** What the next batch does, once that write has begun. */
const nextBatch = MutableRef.make<O.Option<Break>>(O.none())
const arm = (next: Armed.Encoded) => Effect.sync(() => MutableRef.set(armed, O.some(Armed.make(next))))
const nothingArmed = () => {
  MutableRef.set(armed, O.none())
  MutableRef.set(nextBatch, O.none())
}
beforeEach(nothingArmed)
afterEach(nothingArmed)

/**
 * The batch with `failing` put in just before its last statement. The first signature is stated over the second, which
 * is the one checked: the batch it is given to never answers (it fails at `failing`), so its answers keep the types of
 * the statements as given.
 */
function failingBeforeLast<const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(input: {
  readonly queries: Queries
  readonly failing: Pending<unknown, never>
}): Queries
function failingBeforeLast<E, R>(input: {
  readonly queries: ReadonlyArray<Pending<unknown, E, R>>
  readonly failing: Pending<unknown, never>
}): ReadonlyArray<Pending<unknown, E, R>> {
  return A.appendAll(A.append(A.dropRight(input.queries, 1), input.failing), A.takeRight(input.queries, 1))
}

// D1 as it is, but the batch after an armed write began breaks as it says.
const BreakingD1 = Layer.effect(
  D1,
  Effect.gen(function* () {
    const d1 = yield* D1
    const sql = yield* SqlClient.SqlClient
    // Fails when it runs, not when it is prepared (malformed JSON), so the statements before it in the batch ran.
    const failing: Pending<unknown, never> = Effect.succeed({
      statement: sql`SELECT json_extract('{', '$')`,
      decode: () => Effect.succeed([])
    })
    const batch: D1Shape["batch"] = <const Queries extends ReadonlyArray<Pending<unknown, unknown, unknown>>>(
      queries: Queries
    ) =>
      Effect.suspend(() => {
        const how = MutableRef.get(nextBatch)
        MutableRef.set(nextBatch, O.none())
        return O.match(how, {
          onNone: () => d1.batch(queries),
          onSome: (how) =>
            Break.is.Midway(how)
              ? Effect.andThen(
                  d1.batch(failingBeforeLast({ queries, failing })),
                  Effect.die(AnswerLost.make({ message: "the batch with a failing statement answered" }))
                )
              : Effect.andThen(
                  d1.batch(queries),
                  Effect.die(AnswerLost.make({ message: "the batch's answer was lost" }))
                )
        })
      })
    const run: D1Shape["run"] = d1.run
    return D1.of({ run, batch })
  })
)

// The real D1 store, built afresh on the breaking D1: an armed confirm or take-back breaks its own batch.
const Around = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const inner = yield* ImportStore
    const begin = (at: BatchAt) =>
      Effect.sync(() =>
        armed.pipe(
          MutableRef.get,
          O.filter((armedFor) => armedFor.at === at),
          O.match({
            onNone: () => undefined,
            onSome: (waiting) => {
              MutableRef.set(armed, O.none())
              MutableRef.set(nextBatch, O.some(waiting.how))
            }
          })
        )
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
    const confirmFailed: ImportStoreShape["confirmFailed"] = inner.confirmFailed
    const failed: ImportStoreShape["failed"] = inner.failed
    const history: ImportStoreShape["history"] = inner.history
    const takeBackState: ImportStoreShape["takeBackState"] = inner.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = inner.takeBackCounts
    const outcomes: ImportStoreShape["outcomes"] = inner.outcomes
    const items: ImportStoreShape["items"] = inner.items
    const commit: ImportStoreShape["commit"] = (write) => Effect.andThen(begin("Commit"), inner.commit(write))
    const takeBack: ImportStoreShape["takeBack"] = (write) => Effect.andThen(begin("TakeBack"), inner.takeBack(write))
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
      commit,
      takeBack,
      failed,
      confirmFailed,
      history,
      takeBackState,
      takeBackCounts,
      outcomes,
      items
    })
  })
).pipe(Layer.provide(Layer.fresh(ImportStoreD1).pipe(Layer.provide(BreakingD1))))

const App = testAppAround(Around)

/** A new press of Confirm on what `view` shows. */
const confirmOf = (view: ImportView): ConfirmRequest => ConfirmRequest.make(pressed(view))

/** The import as reads of it leave it once its result is there, the test's clock moved on so the model's writes land. */
const finishedByReads = ({ client, id }: { readonly client: Pick<TestClient, "imports">; readonly id: ImportId }) =>
  Effect.andThen(TestClock.adjust("25 millis"), client.imports.get({ query: { row: [] }, params: { id } })).pipe(
    Effect.repeat({ until: (view) => O.isSome(view.result), times: 2000 }),
    as("mem_marcus")
  )

type ConfirmFailure =
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
  | Cause.NoSuchElementError

/** The clean sample under SKUs no other import of it brings, so a take-back has items of its own to remove. */
const underPrefix = (prefix: string) => {
  const fileName = `${prefix}taken.csv`
  return { fileName, file: new File([Str.replace(/^[A-Z]{3}-/gm, prefix)(clean)], fileName) }
}

/** The SKUs stored for the organization that begin with `prefix`. */
const storedUnder = Effect.fn("test.failedWrites.storedUnder")(function* (
  prefix: string
): Effect.fn.Return<ReadonlyArray<string>, StorageUnavailable, ImportStore> {
  const items = yield* storedItems("org_prairie")
  const skus = A.map(items, (item) => item.sku)
  return A.filter(skus, Str.startsWith(prefix))
})

type TakeBackFailure = ConfirmFailure | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>

/**
 * Marcus takes back the import `confirmed` shows, its 25 items under `prefix`, and the batch breaks as `how` says. He
 * is answered with the import taken back and the 25 it removed; the items are gone, and Activity says it once.
 */
const expectTakenBackOnce = Effect.fn("test.failedWrites.expectTakenBackOnce")(function* ({
  client,
  confirmed,
  how,
  prefix
}: {
  readonly client: Pick<TestClient, "activity" | "imports">
  readonly confirmed: ImportView
  readonly how: Break
  readonly prefix: string
}): Effect.fn.Return<void, TakeBackFailure, TestApiNeeds<"activity" | "imports"> | ImportStore> {
  const marcus = as("mem_marcus")
  const before = yield* storedUnder(prefix)
  expect(before.length).toBe(25)
  yield* arm({ at: "TakeBack", how })
  const answered = yield* client.imports
    .takeBack({ params: { id: confirmed.id }, payload: takeBackOf(confirmed) })
    .pipe(marcus)
  // The take-back began and its batch broke: both were taken up.
  expect([MutableRef.get(armed), MutableRef.get(nextBatch)]).toEqual([O.none(), O.none()])
  expect(answered.status).toBe("TakenBack")
  const reversed = A.filter(answered.history, ImportEvent.guards.TakenBack)
  expect(A.map(reversed, ({ removed, restored, kept }) => [removed, restored, kept])).toEqual([[25, 0, 0]])
  const after = yield* storedUnder(prefix)
  expect(after).toEqual([])
  const takeBackSaid = (line: { readonly action: string; readonly detail: string }) =>
    A.contains(["TookBackAnImport", "FinishedACutOffTakeBack", "TakeBackFailed"], line.action) &&
    Str.includes(confirmed.fileName)(line.detail)
  const trail = yield* trailHolding({ read: client.activity.recent().pipe(marcus), holds: A.some(takeBackSaid) })
  const said = A.filter(trail, takeBackSaid)
  expect(A.map(said, (line) => [line.action, line.actorName])).toEqual([["TookBackAnImport", "Marcus Oyelaran"]])
})

/** An import the catalog's model holds, confirmed with its items written, then taken back as `how` says. */
const takenBackAfter = Effect.fn("test.failedWrites.takenBackAfter")(function* ({
  how,
  prefix
}: {
  readonly how: Break
  readonly prefix: string
}): Effect.fn.Return<
  void,
  TakeBackFailure,
  // literal-case: HttpApi group names.
  TestApiNeeds<"activity" | "imports"> | Models | ImportStore
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
  const marcus = as("mem_marcus")
  const staged = yield* upload({ client, table: yield* stage(underPrefix(prefix).file) }).pipe(marcus)
  const confirmed = yield* client.imports.commit({ params: { id: staged.id }, payload: confirmOf(staged) }).pipe(marcus)
  yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
  yield* expectTakenBackOnce({ client, confirmed, how, prefix })
})

layer(App)("a confirm or take-back whose batch fails on our side", (it) => {
  // decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
  it.effect(
    "a confirm that fails part-way is finished for the person, and Activity says the import and no failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ConfirmFailure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      yield* arm({ at: "Commit", how: "Midway" })
      const answered = yield* client.imports
        .commit({ params: { id: staged.id }, payload: confirmOf(staged) })
        .pipe(marcus)
      // The confirm began and its batch broke: both were taken up.
      expect([MutableRef.get(armed), MutableRef.get(nextBatch)]).toEqual([O.none(), O.none()])
      expect(answered.status).toBe("Imported")
      const finished = yield* finishedByReads({ client, id: staged.id })
      const result = yield* Effect.fromOption(finished.result)
      expect([result.created, result.notImported]).toEqual([25, 0])
      const items = yield* storedItems("org_prairie")
      expect(items.length).toBe(25)
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: A.some((line) => line.action === "ImportedItems")
      })
      const said = A.filter(trail, (line) => line.action === "ImportedItems" || line.action === "ImportFailed")
      expect(A.map(said, (line) => [line.action, line.actorName, line.actorId])).toEqual([
        ["ImportedItems", "Marcus Oyelaran", "mem_marcus"]
      ])
    })
  )

  it.effect(
    "a confirm whose batch landed and then lost its answer is answered as the import it made",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      ConfirmFailure,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "landed.csv")) }).pipe(marcus)
      const before = yield* client.activity.recent().pipe(marcus)
      yield* arm({ at: "Commit", how: "Afterward" })
      const answered = yield* client.imports
        .commit({ params: { id: staged.id }, payload: confirmOf(staged) })
        .pipe(marcus)
      expect([MutableRef.get(armed), MutableRef.get(nextBatch)]).toEqual([O.none(), O.none()])
      const result = yield* Effect.fromOption(answered.result)
      expect([answered.status, result.created + result.already]).toEqual(["Imported", 25])
      // The model took the press and its batch landed in D1: the model's line says it, once the items are written.
      const landed = (line: (typeof before)[number]) =>
        line.action === "ImportedItems" && Str.includes("landed.csv")(line.detail)
      const trail = yield* trailHolding({ read: client.activity.recent().pipe(marcus), holds: A.some(landed) })
      expect(A.filter(trail, (line) => line.action === "ImportFailed")).toEqual([])
      expect(A.filter(trail, landed).length).toBe(1)
    })
  )

  // decision: 2026-12-10-a-cut-off-take-back-is-finished-and-said
  it.effect(
    "a take-back that fails part-way is finished for the person, and Activity says it once and no failure",
    () => takenBackAfter({ how: "Midway", prefix: "TKN-" })
  )

  // The second read of what is stored must not count anew: the items are gone by then, and it would say none.
  it.effect(
    "a take-back whose batch landed and then lost its answer keeps the counts it stored, and is said once",
    () => takenBackAfter({ how: "Afterward", prefix: "LND-" })
  )

  it.effect(
    "a refusal leaves no failure line: a confirm on a draft that moved on, a viewer's confirm and take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | ImportView
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | Cause.NoSuchElementError,
      // literal-case: HttpApi group names.
      Models | TestApiNeeds<"activity" | "imports">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "refused.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      // Dana decides a row Marcus's screen has not shown: the import's record moves on by one act.
      const set = { "row-2": RowDecision.fromFlags({ out: true }) }
      yield* savedBy({ who: Members.dana, id: staged.id, set })
      const before = yield* client.activity.recent().pipe(marcus)
      const moved = yield* Effect.flip(client.imports.commit({ params, payload: confirmOf(staged) }).pipe(marcus))
      expect(DraftMoved.is(moved)).toBe(true)
      const viewer = as("mem_priya")
      const forbidden = yield* Effect.flip(client.imports.commit({ params, payload: confirmOf(staged) }).pipe(viewer))
      const backForbidden = yield* Effect.flip(
        client.imports.takeBack({ params, payload: takeBackOf(staged) }).pipe(viewer)
      )
      expect([Forbidden.is(forbidden), Forbidden.is(backForbidden)]).toEqual([true, true])
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(trail.length).toBe(before.length)
    })
  )
})

// The model has no record of the import, so D1's batch holds the take-back's own Activity line, and the copies the seed
// made of its items leave the model only after that write.
layer(testAppWithOn({ ai: noAi, around: O.some(Around), models: ModelsSeeding }))(
  "a take-back of an import confirmed before the model, whose batch landed and then lost its answer",
  (it) => {
    // decision: 2026-12-15-a-take-back-removes-the-seeded-items-too
    it.effect(
      "keeps the counts it stored, is said once, and its seeded copies leave the Items page",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        TakeBackFailure | Effect.Error<ReturnType<typeof stagedBeforeTheModel>>,
        // literal-case: HttpApi group names.
        TestApiNeeds<"activity" | "imports"> | Models | ImportStore
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
        const marcus = as("mem_marcus")
        const prefix = "OLD-"
        const table = yield* stage(underPrefix(prefix).file)
        const id = yield* stagedBeforeTheModel({ client, table, member: Members.marcus }).pipe(marcus)
        yield* confirmedBeforeTheModel({ id, member: Members.marcus })
        const confirmed = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(marcus)
        const seeded = yield* seedNow
        expect(seeded.created).toBe(25)
        const listed = yield* itemsAs("mem_marcus")
        expect(listed.length).toBe(25)
        yield* expectTakenBackOnce({ client, confirmed, how: "Afterward", prefix })
        const left = yield* itemsAs("mem_marcus")
        expect(left).toEqual([])
      })
    )
  }
)

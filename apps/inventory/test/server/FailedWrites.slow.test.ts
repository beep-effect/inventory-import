/**
 * A confirm or take-back whose D1 batch fails part-way leaves its audit line, "ImportFailed" or
 * "TakeBackFailed", with the file's name, who tried and the reference, and the stored items
 * are as they were (decisions "failed-confirm-in-activity" and "failed-activity-words" of the observability packet).
 * The one thing not to break: the line is written only when nothing was, so a batch that landed and then lost its
 * answer leaves no such line, and a refusal leaves none. On the real handlers and SQL, a fresh D1, with a D1 that
 * breaks the store's next batch when a test says: a statement that fails when it runs, put in just before the last.
 *
 * @packageDocumentation
 */

import { afterEach, beforeEach, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"

import type { D1Shape, Pending } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import type { RequestRejected } from "@beep/locale/RequestValidation"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import type { CrossSiteRequest, NotSignedIn } from "@inventory/kernel/AccessError"
import { Forbidden } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, testAppAround } from "./support/app.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsTakenBack, itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { storedItems } from "./support/stored.ts"
import { trailHolding } from "./support/trail.ts"
import { upload } from "./support/upload.ts"

/** The defect a lost answer is, here: the batch landed, and what it answered never came back. */
class AnswerLost extends S.TaggedError<AnswerLost, { readonly brand: unique symbol }>()("AnswerLost", {
  message: S.String
}) {
  static readonly is = S.is(AnswerLost)
}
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

/** The refusal an exit fails with: what the caller receives when the batch itself failed in D1. */
const refusalOf = <A, E>(exit: Exit.Exit<A, E>) => Exit.findErrorOption(exit).pipe(O.filter(StorageUnavailable.is))

/** A new press of Confirm on what `view` shows, naming `revision`. */
const confirmOf: {
  (revision: number): (view: ImportView) => ConfirmRequest
  (view: ImportView, revision: number): ConfirmRequest
} = dual(2, (view: ImportView, revision: number): ConfirmRequest =>
  ConfirmRequest.make({ ...pressed(view), revision, madeOn: {}, set: {}, clear: [] })
)

layer(App)("a confirm or take-back whose batch fails on our side", (it) => {
  it.effect(
    "a confirm that fails part-way leaves 'ImportFailed' with the file, who and the reference, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      const itemsBefore = yield* storedItems("org_prairie")
      yield* arm({ at: "Commit", how: "Midway" })
      const exit = yield* client.imports
        .commit({ params, payload: confirmOf(staged, staged.revision) })
        .pipe(marcus, Effect.exit)
      // The person still gets the failure: the write's refusal, nothing in its place.
      expect(refusalOf(exit)).toEqual(O.some(StorageUnavailable.make({ during: "Write" })))
      expect(MutableRef.get(nextBatch)).toEqual(O.none())
      const trail = yield* client.activity.recent().pipe(marcus)
      const failed = A.filter(trail, (line) => line.action === "ImportFailed")
      expect(A.map(failed, (line) => [line.detail, line.actorName, line.actorId])).toEqual([
        ["items_clean.csv", "Marcus Oyelaran", "mem_marcus"]
      ])
      expect(A.map(failed, (line) => O.exists(line.reference, (id) => /^[0-9a-f]{32}$/.test(id)))).toEqual([true])
      // The batch ran up to the failing statement and was rolled back: no item, no line for an import, the import
      // open at the revision it had.
      const itemsAfter = yield* storedItems("org_prairie")
      const still = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      expect([
        itemsAfter.length,
        itemsBefore.length,
        A.filter(trail, (line) => line.action === "ImportedItems").length,
        still.status,
        still.revision
      ]).toEqual([0, 0, 0, "Open", staged.revision])
      // Confirmed again with nothing broken, it imports: the failed one held nothing back.
      const confirmed = yield* client.imports
        .commit({ params, payload: confirmOf(staged, staged.revision) })
        .pipe(marcus)
      expect(confirmed.status).toBe("Imported")
    })
  )

  it.effect(
    "a confirm whose batch landed and then lost its answer leaves no failure line: its own is there",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | DraftBusy
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "landed.csv")) }).pipe(marcus)
      const before = yield* client.activity.recent().pipe(marcus)
      yield* arm({ at: "Commit", how: "Afterward" })
      const exit = yield* client.imports
        .commit({ params: { id: staged.id }, payload: confirmOf(staged, staged.revision) })
        .pipe(marcus, Effect.exit)
      expect(
        Exit.findDefect(exit).pipe(
          Result.getSuccess,
          O.filter(AnswerLost.is),
          O.map((lost) => lost.message)
        )
      ).toEqual(O.some("the batch's answer was lost"))
      // The model took the press and its batch landed in D1: the model's line says it, once the items are written.
      const landed = (line: (typeof before)[number]) =>
        line.action === "ImportedItems" && Str.includes("landed.csv")(line.detail)
      const trail = yield* trailHolding({
        read: client.activity.recent().pipe(marcus),
        holds: (lines) => A.some(lines, landed)
      })
      const failedCount = (lines: typeof trail) => A.filter(lines, (line) => Str.includes("failed")(line.action)).length
      expect(failedCount(trail)).toBe(failedCount(before))
      expect(A.filter(trail, landed).length).toBe(1)
      const still = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      expect(still.status).toBe("Imported")
    })
  )

  it.effect(
    "a take-back that fails part-way leaves 'TakeBackFailed' and every item stays",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DecisionsInConfirm
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | ImportStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "taken.csv")) }).pipe(marcus)
      const params = { id: staged.id }
      const confirmed = yield* client.imports
        .commit({ params, payload: confirmOf(staged, staged.revision) })
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
      const itemsBefore = yield* storedItems("org_prairie")
      yield* arm({ at: "TakeBack", how: "Midway" })
      const exit = yield* client.imports.takeBack({ params, payload: takeBackOf(confirmed) }).pipe(marcus, Effect.exit)
      expect(refusalOf(exit)).toEqual(O.some(StorageUnavailable.make({ during: "Write" })))
      const trail = yield* client.activity.recent().pipe(marcus)
      const failed = A.filter(trail, (line) => line.action === "TakeBackFailed")
      expect(A.map(failed, (line) => [line.detail, line.actorName, O.isSome(line.reference)])).toEqual([
        ["taken.csv", "Marcus Oyelaran", true]
      ])
      expect(A.filter(trail, (line) => line.action === "TookBackAnImport").length).toBe(0)
      const itemsAfter = yield* storedItems("org_prairie")
      expect(itemsAfter.length).toBe(itemsBefore.length)
      // The model took the import back before D1's batch failed: once its walk is recorded, the next read finishes
      // D1's take-back as a take-back cut off between the two (decision "a cut-off take-back is finished and said").
      yield* itemsTakenBack({ importId: staged.id, memberId: "mem_marcus" })
      const finished = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      expect(finished.status).toBe("TakenBack")
    })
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
      | RevisionAhead
      | DecisionsInConfirm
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
      const moved = yield* Effect.flip(
        client.imports.commit({ params, payload: confirmOf(staged, staged.revision) }).pipe(marcus)
      )
      expect(DraftMoved.is(moved)).toBe(true)
      const viewer = as("mem_priya")
      const forbidden = yield* Effect.flip(
        client.imports.commit({ params, payload: confirmOf(staged, staged.revision + 1) }).pipe(viewer)
      )
      const backForbidden = yield* Effect.flip(
        client.imports.takeBack({ params, payload: takeBackOf(staged) }).pipe(viewer)
      )
      expect([Forbidden.is(forbidden), Forbidden.is(backForbidden)]).toEqual([true, true])
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(trail.length).toBe(before.length)
    })
  )
})

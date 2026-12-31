/**
 * What the delivery makes of each answer the server can give over HTTP, and what it says on every request. The server
 * here is a function: it speaks the wire's own format and keeps nothing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestClock from "effect/testing/TestClock"

import type { DatabaseFailure } from "@beep/pglite/Database"
import { UnknownValue } from "@beep/schema/Wire"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StagingOutcome } from "@inventory/catalog-contract/Staging/FileProblem.read"
import { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { matchBuild } from "@inventory/catalog-domain/Delivery/ChoiceCommand.rules"
import { columnsAfter } from "@inventory/catalog-domain/Delivery/ColumnPick.rules"
import { columnsNow } from "@inventory/catalog-domain/Delivery/UnseenChange.rules"
import { ChoiceCommand, FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import {
  ImportNotFound,
  MatchedSince,
  NoImportThere,
  NotOpen,
  NotPermitted,
  WithdrawnSince
} from "@inventory/catalog-domain/Import/Import.rejection"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { ColumnsText } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { Source } from "@inventory/catalog-local/Draft"

import type { DraftDeliveryShape, StopReason } from "../src/internal/draftDelivery.ts"
import { DeliveryStopped, DraftDelivery, FileNotTaken } from "../src/internal/draftDelivery.ts"
import { layer, memberHeader, modelPath, uploadsPath } from "../src/internal/draftDeliveryHttp.ts"
import { DeliveryServer } from "../src/internal/draftDeliveryMemory.ts"
import type { KeptDraft } from "../src/internal/draftRecord.ts"
import { $I } from "../src/internal/identity.ts"
import { Kept, colleagueDecides, delivered, newRequest, newWorld, picks, row } from "./deliveredDraft.ts"
import { draftSource } from "./savedDraft.ts"

type Failure = DatabaseFailure | S.SchemaError

const origin = "https://inventory.test"
const sharesAs = "ana/org_prairie"
const importId = ImportId.make("00000000-0000-4000-8000-000000000001")

/** One request as the server read it. */
interface Heard {
  readonly method: string
  readonly path: string
  readonly member: string | undefined
  readonly body: string
}

/** The adapter in front of a server that answers as the function says, and the requests that server read. */
const talking = Effect.fnUntraced(function* (
  answer: (heard: Heard) => Effect.Effect<Response, S.SchemaError>
): Effect.fn.Return<
  { readonly delivery: DraftDeliveryShape; readonly heard: MutableRef.MutableRef<ReadonlyArray<Heard>> },
  never,
  Scope.Scope
> {
  const heard = MutableRef.make<ReadonlyArray<Heard>>([])
  const handler = HttpEffect.toWebHandler(
    Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest
      const body = yield* request.text
      const { pathname } = new URL(request.originalUrl)
      const one = { method: request.method, path: pathname, member: request.headers[memberHeader], body }
      MutableRef.update(heard, A.append(one))
      const response = yield* answer(one)
      return HttpServerResponse.fromWeb(response)
    })
  )
  const fetch: typeof globalThis.fetch = (input, init) => handler(new Request(input, init))
  const services = yield* layer({ origin, sharesAs }).pipe(
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch)),
    Layer.build
  )
  const delivery = yield* DraftDelivery.pipe(Effect.provideContext(services))
  return { delivery, heard }
})

/** An upload's answer with a body. */
const uploaded = <A, I>(success: S.Codec<A, I>) => {
  const encode = S.encodeEffect(S.toCodecJson(StagingOutcome(success)))
  return Effect.fnUntraced(function* (
    outcome: Parameters<typeof encode>[0]
  ): Effect.fn.Return<Response, S.SchemaError> {
    const body = yield* encode(outcome)
    return Response.json(body)
  })
}
const begunAs = uploaded(AttemptAnswer)
const storedAs = uploaded(S.Struct({ seq: S.Int }))
const importAs = uploaded(S.Struct({ id: ImportId }))

const status = (code: number) => () => Effect.succeed(new Response("no", { status: code }))

// The error is the kernel's, which this package reaches by the middleware that declares it.
const [notSignedIn] = Session.error.members
const [signIn] = notSignedIn.fields.detail.members

const CallId = S.Union([S.String, S.Finite])
const askedIn = S.decodeEffect(
  S.fromJsonString(
    S.Struct({ id: CallId, tag: S.String, payload: S.Unknown, headers: S.Array(S.Tuple([S.String, S.String])) })
  )
)

/** The line the model's server ends a call with. */
class Ended extends S.Opaque<Ended, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Exit", { requestId: CallId, exit: S.Unknown }).pipe(
    $I.annotate("Ended", { description: "The last line of an answer to one call" })
  )
) {}

declare namespace Ended {
  export interface Encoded {
    readonly _tag: "Exit"
    readonly requestId: string | number
    readonly exit: unknown
  }
}

const Rejection = S.Union([NotPermitted, notSignedIn, MatchedSince, ImportNotFound, NotOpen, WithdrawnSince])

/** The model's answer to a command or a read, in the wire's own shape. */
const exits = <A, I>(success: S.Codec<A, I>) => {
  const encode = S.encodeEffect(S.toCodecJson(S.Exit(success, Rejection, S.Defect())))
  return (exit: Parameters<typeof encode>[0]) =>
    Effect.fnUntraced(function* (heard: Heard): Effect.fn.Return<Response, S.SchemaError> {
      const { id: requestId } = yield* askedIn(heard.body)
      const encoded = yield* encode(exit)
      const line = yield* UnknownValue.FromJson.encodeEffect(Ended.make({ requestId, exit: encoded }))
      return new Response(`${line}\n`, { headers: { "content-type": "application/ndjson" } })
    })
}
const ends = exits(S.Json)
const reviews = exits(ImportReviewRead)

const commits = [{ stream: `Import/${importId}`, version: 4 }]
const committed = (reply: S.Json) => ({ reply, stream: `Import/${importId}`, version: 4, commits })

const decide = FrozenCommand.make({
  id: newRequest(),
  command: DecideRow.Command.make({
    importId,
    row,
    step: "00000000-0000-4000-8000-00000000000a",
    flags: "{}",
    madeOn: 0,
    saw: 0,
    sawGroup: 0,
    sawUndone: 0,
    opening: 0,
    covered: false,
    asItReads: false,
    label: "Value changed"
  })
})
const step = "9a1d6e52-7c38-4f0b-8e24-b5f3c60d17a9"

const stopped = (why: StopReason) => DeliveryStopped.make({ why })

describe("an upload", () => {
  // Breaks when a request goes to another address, or does not say whose draft it carries.
  it.effect(
    "is begun, filled and finished for the one member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | FileNotTaken | DeliveryStopped, Scope.Scope> {
      const { chunks, start } = yield* draftSource
      const { delivery, heard } = yield* talking(({ path }) => {
        if (Str.endsWith("/finish")(path)) return importAs(Result.succeed({ id: importId }))
        if (Str.endsWith("/chunks")(path)) return storedAs(Result.succeed({ seq: 0 }))
        return begunAs(Result.succeed(AttemptAnswer.make({ id: importId, stands: "Uploading" })))
      })
      const begun = yield* delivery.begin(start)
      expect(begun).toEqual({ id: importId, stands: "Uploading" })
      yield* Effect.forEach(chunks, (chunk) => delivery.put({ uploadId: importId, chunk }), { concurrency: 1 })
      const finished = yield* delivery.finish(importId)
      expect(finished).toBe(importId)
      expect(A.map(heard.current, Struct.omit(["body"]))).toEqual([
        { method: "POST", path: uploadsPath, member: sharesAs },
        { method: "PUT", path: `${uploadsPath}/${importId}/chunks`, member: sharesAs },
        { method: "POST", path: `${uploadsPath}/${importId}/finish`, member: sharesAs }
      ])
    })
  )

  // Breaks when an answer that settles nothing is taken for a refusal, or a refused role for a server that is down.
  it.effect.each([
    [401, "SessionEnded"],
    [403, "NotPermitted"],
    [404, "NotFound"],
    [500, "NoAnswer"],
    [200, "NoAnswer"]
  ] as const)(
    "that is answered %i without a body to read stops with %s",
    Effect.fnUntraced(function* ([code, why]): Effect.fn.Return<void, Failure, Scope.Scope> {
      const { start } = yield* draftSource
      const { delivery } = yield* talking(status(code))
      const begun = yield* delivery.begin(start).pipe(Effect.result)
      assertFailure(begun, stopped(why))
    })
  )

  // Breaks when a body that stops after its headers holds up the delivery for ever.
  it.effect(
    "whose answer never ends stops when the longest wait is over",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const isRead = yield* Deferred.make<void>()
      const pull = () => {
        Deferred.doneUnsafe(isRead, Exit.void)
      }
      const endless = () => new Response(new ReadableStream<Uint8Array>({ pull }, { highWaterMark: 0 }))
      const { delivery } = yield* talking(() => Effect.sync(endless))
      const finishing = yield* delivery.finish(importId).pipe(Effect.result, Effect.forkScoped)
      yield* Deferred.await(isRead)
      yield* TestClock.adjust("30 seconds")
      const finished = yield* Fiber.join(finishing)
      assertFailure(finished, stopped("NoAnswer"))
    })
  )

  // Breaks when an upload that ended under the finish is taken for a fault of the file, which is then never sent again.
  it.effect(
    "whose pieces are gone at the finish is asked about again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const reason = fileProblem.Incomplete({ fileName: "test.csv", how: "Missing" })
      const { delivery } = yield* talking(() => importAs(Result.fail(reason)))
      const finished = yield* delivery.finish(importId).pipe(Effect.result)
      assertFailure(finished, stopped("NoAnswer"))
    })
  )

  // Breaks when a file the server will never take is sent again for ever.
  it.effect(
    "that is refused for good says why",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const { start } = yield* draftSource
      const reused = yield* talking(status(409))
      const again = yield* reused.delivery.begin(start).pipe(Effect.result)
      assertFailure(again, FileNotTaken.make({ reason: UploadKeyReused.make({}) }))
      // A draft saved when an import took more rows: refused with its count and what to do, not asked about again.
      const tooLong = fileProblem.tooManyRows({ fileName: "test.csv", sheet: O.none(), rows: 3_001, limit: 3_000 })
      const over = yield* talking(() => begunAs(Result.fail(tooLong)))
      const long = yield* over.delivery.begin(start).pipe(Effect.result)
      assertFailure(long, FileNotTaken.make({ reason: tooLong }))
      const reason = fileProblem.noRows({ fileName: "test.csv", sheet: O.none() })
      const empty = yield* talking(() => importAs(Result.fail(reason)))
      const finished = yield* empty.delivery.finish(importId).pipe(Effect.result)
      assertFailure(finished, FileNotTaken.make({ reason }))
    })
  )
})

describe("a choice", () => {
  // Breaks when the model gets another id than the saved one, for a copy would then be recorded twice, or no member.
  it.effect(
    "goes out under its saved id and comes back with its change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const recorded = ends(Exit.succeed(committed({ change: 7 })))
      const { delivery, heard } = yield* talking(recorded)
      const answer = yield* delivery.send({ step, sent: decide }).pipe(Effect.result)
      assertSuccess(answer, SendAnswer.cases.Recorded.make({ change: 7 }))
      expect(A.map(heard.current, ({ path }) => path)).toEqual([`${modelPath}/`])
      const asked = yield* Effect.forEach(heard.current, ({ body }) => askedIn(body), { concurrency: 1 })
      expect(asked).toMatchObject([{ tag: "DecideRow", payload: { commandId: decide.id } }])
      // The model reads the member from the call itself, as it does for the page's own calls.
      const members = A.flatMap(asked, ({ headers }) => A.filter(headers, ([name]) => name === memberHeader))
      expect(members).toEqual([[memberHeader, sharesAs]])
    })
  )

  // Breaks when a refusal is taken for a lost answer, and the choice is sent for ever instead of shown.
  it.effect(
    "that the import refuses is answered with the refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const refused = ends(MatchedSince.make({ matching: 2 }).pipe(Exit.fail))
      const { delivery } = yield* talking(refused)
      const answer = yield* delivery.send({ step, sent: decide }).pipe(Effect.result)
      assertSuccess(answer, SendAnswer.cases.Refused.make({ reason: MatchedSince.make({ matching: 2 }) }))
    })
  )

  // Breaks when a member who may not write, or who is signed out, loses a choice to it.
  it.effect.each<readonly [string, StopReason, Parameters<typeof ends>[0]]>([
    ["a role that is too low", "NotPermitted", Exit.fail(NotPermitted.make({ required: "editor" }))],
    ["a session that ended", "SessionEnded", Exit.fail(notSignedIn.make({ detail: signIn.make({}) }))],
    ["a server that broke", "NoAnswer", Exit.die("broken")]
  ])(
    "stays unsettled at %s",
    Effect.fnUntraced(function* ([, why, exit]): Effect.fn.Return<void, Failure, Scope.Scope> {
      const ended = ends(exit)
      const { delivery } = yield* talking(ended)
      const answer = yield* delivery.send({ step, sent: decide }).pipe(Effect.result)
      assertFailure(answer, stopped(why))
    })
  )

  // Breaks when an answer that is no answer of the model settles a choice.
  it.effect(
    "stays unsettled when the answer is not the model's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const { delivery } = yield* talking(status(502))
      const answer = yield* delivery.send({ step, sent: decide }).pipe(Effect.result)
      assertFailure(answer, stopped("NoAnswer"))
    })
  )

  // Breaks when the number of a colleague's match is taken for the device's own, whose take-back would then undo it.
  it.effect(
    "of a column finds its change in the review, and none where the columns were the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | DeliveryStopped, Scope.Scope> {
      const world = yield* newWorld
      const { read, receipts, sent } = yield* Effect.gen(function* () {
        yield* picks({ field: "description", column: O.some(2) })
        yield* delivered([])
        const server = yield* DeliveryServer
        const state = yield* server.state
        const own = yield* Effect.fromOption(A.head(state.heard)).pipe(Effect.orDie)
        const inMemory = yield* DraftDelivery
        const review = yield* inMemory.read({ importId: own.sent.command.importId, after: O.none() })
        return { read: review, receipts: state.receipts, sent: own.sent }
      }).pipe(Effect.provideContext(world))
      const reviewed = reviews(Exit.succeed(read))
      const matched = ends(Exit.succeed(committed(null)))
      const { delivery } = yield* talking((heard) =>
        askedIn(heard.body).pipe(
          Effect.flatMap(({ tag }) => (tag === "ImportReview" ? reviewed(heard) : matched(heard)))
        )
      )
      const answer = yield* delivery.send({ step, sent }).pipe(Effect.result)
      const { change } = yield* receipts.pipe(HashMap.get(sent.id), Effect.fromOption, Effect.orDie)
      expect(change).toBeGreaterThan(0)
      assertSuccess(answer, SendAnswer.cases.Recorded.make({ change }))
      const command = ChoiceCommand.guards.MatchColumn(sent.command)
        ? MatchColumn.Command.make({ ...sent.command, saw: 1 })
        : yield* Effect.die(sent)
      const same = yield* delivery.send({ step, sent: Struct.assign(sent, { command }) }).pipe(Effect.result)
      assertSuccess(same, SendAnswer.cases.Recorded.make({ change: 0 }))
    })
  )
})

describe("a match that was recorded", () => {
  // Breaks when what the read after it says is taken for the import's refusal of the match.
  it.effect(
    "stays unsettled when the import is gone from the read after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const source = yield* draftSource
      const head = StagedHead.make(source.start.head)
      const [{ columns: read }] = columnsAfter({ head, picks: [] })
      const columns = yield* ColumnsText.encodeEffect(read)
      const command = MatchColumn.Command.make({ importId, columns, saw: 0, opening: 0 })
      const match = FrozenCommand.make({ id: newRequest(), command })
      const matched = ends(Exit.succeed(committed(null)))
      const gone = ends(Exit.fail(ImportNotFound.make({ reason: NoImportThere })))
      const { delivery } = yield* talking((heard) =>
        askedIn(heard.body).pipe(Effect.flatMap(({ tag }) => (tag === "ImportReview" ? gone(heard) : matched(heard))))
      )
      const answer = yield* delivery.send({ step, sent: match }).pipe(Effect.result)
      assertFailure(answer, stopped("NotFound"))
    })
  )
})

describe("a read of the import", () => {
  // Breaks when an import the server does not show is taken for one that has no decisions.
  it.effect(
    "that finds none stops the delivery",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const missing = Exit.fail(ImportNotFound.make({ reason: NoImportThere }))
      const none = ends(missing)
      const { delivery } = yield* talking(none)
      const answer = yield* delivery.read({ importId, after: O.none() }).pipe(Effect.result)
      assertFailure(answer, stopped("NotFound"))
    })
  )
})

/** The file's item as the organization has it: another unit cost than the file's row. */
const storedItem = (sku: string) =>
  ItemFields.make({
    sku,
    name: "Oak",
    description: O.none(),
    category: "Packaging",
    uom: "EA",
    unitCost: BigDecimal.fromStringUnsafe("11"),
    quantityOnHand: 3845,
    reorderPoint: O.none(),
    stocking: active,
    lotTracked: false,
    tags: [],
    firstReceivedOn: O.none(),
    dimensions: O.none(),
    vendors: []
  })

const pages = exits(S.Struct({ entries: S.Array(ItemFields), cursor: S.NullOr(S.String) }))

/** A draft whose import a colleague decided on, and that import's review as a server sends it in two answers. */
const inTwoAnswers = Effect.fnUntraced(function* (choice: "Keep" | "Replace"): Effect.fn.Return<
  {
    readonly kept: KeptDraft
    readonly review: ReturnType<typeof ends>
    readonly page: ReturnType<typeof ends>
  },
  Failure | DeliveryStopped,
  Scope.Scope
> {
  const world = yield* newWorld
  return yield* Effect.gen(function* () {
    yield* delivered([])
    yield* colleagueDecides(Patch.cases.Stored.make({ choice }))
    const server = yield* DeliveryServer
    const { imports } = yield* server.state
    const inMemory = yield* DraftDelivery
    const [shared] = yield* imports.pipe(HashMap.toEntries, A.head, Effect.fromOption, Effect.orDie)
    const read = yield* inMemory.read({ importId: shared, after: O.none() })
    const { kept } = yield* Kept
    const first = ImportReviewRead.make(
      Struct.assign(read, { storedItems: [storedItem("AAA-0001")], itemsAfter: O.some("AAA-0001") })
    )
    return {
      kept: yield* kept,
      review: reviews(Exit.succeed(first)),
      page: pages(Exit.succeed({ entries: [storedItem("SHH-9574")], cursor: null }))
    }
  }).pipe(Effect.provideContext(world))
})

describe("a read of a review whose stored items come in two answers", () => {
  // Breaks when the first answer is taken for the whole: the match then goes out, and the import takes the
  // colleague's decision back without anyone having been told.
  it.effect.each(["Replace", "Keep"] as const)(
    "holds a match that would take back a colleague's %s of an item in the second",
    Effect.fnUntraced(function* (choice): Effect.fn.Return<void, Failure | DeliveryStopped, Scope.Scope> {
      const { kept, page, review } = yield* inTwoAnswers(choice)
      const { delivery, heard } = yield* talking((one) =>
        askedIn(one.body).pipe(Effect.flatMap(({ tag }) => (tag === "ImportReview" ? review(one) : page(one))))
      )
      const read = yield* delivery.read({ importId, after: O.none() })
      const asked = yield* Effect.forEach(heard.current, ({ body }) => askedIn(body), { concurrency: 1 })
      expect(asked).toMatchObject([
        { tag: "ImportReview" },
        { tag: "ImportReviewItems", payload: { after: "AAA-0001" } }
      ])
      const built = yield* matchBuild({
        draft: kept.draft,
        id: step,
        read,
        importId,
        table: Source.table(kept.source),
        choice: { field: "unitCost", column: O.none() },
        device: columnsNow(read).columns
      })
      const rows = [{ row, field: "unitCost", part: "Stored", by: O.some("colleague") }]
      expect(built).toMatchObject({
        kind: "Held",
        hold: { why: { kind: "DecisionsLost", field: "unitCost", mine: O.none(), rows } }
      })
    })
  )

  // Breaks when the longest wait is the whole read's: a large import would then never be read, and never sent.
  it.effect(
    "waits the longest wait for each answer, not for all of them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | DeliveryStopped, Scope.Scope> {
      const { page, review } = yield* inTwoAnswers("Replace")
      const isAsked = { ImportReview: yield* Deferred.make<void>(), ImportReviewItems: yield* Deferred.make<void>() }
      const mayAnswer = { ImportReview: yield* Deferred.make<void>(), ImportReviewItems: yield* Deferred.make<void>() }
      const { delivery } = yield* talking(
        Effect.fnUntraced(function* (one: Heard): Effect.fn.Return<Response, S.SchemaError> {
          const { tag } = yield* askedIn(one.body)
          const [query, answer] =
            tag === "ImportReview" ? (["ImportReview", review] as const) : (["ImportReviewItems", page] as const)
          yield* Deferred.succeed(isAsked[query], undefined)
          yield* Deferred.await(mayAnswer[query])
          return yield* answer(one)
        })
      )
      const reading = yield* delivery.read({ importId, after: O.none() }).pipe(Effect.forkScoped)
      yield* Effect.forEach(
        ["ImportReview", "ImportReviewItems"] as const,
        (query) =>
          Deferred.await(isAsked[query]).pipe(
            Effect.andThen(TestClock.adjust("20 seconds")),
            Effect.andThen(Deferred.succeed(mayAnswer[query], undefined))
          ),
        { concurrency: 1, discard: true }
      )
      const read = yield* Fiber.join(reading)
      expect(A.map(read.storedItems, ({ sku }) => sku)).toEqual(["AAA-0001", "SHH-9574"])
    })
  )
})

describe("a withdrawal", () => {
  // Breaks when the model is not asked, or gets another id or step than the saved ones.
  it.effect(
    "names the choice's step under its own saved id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const id = newRequest()
      const taken = ends(Exit.succeed(committed(null)))
      const { delivery, heard } = yield* talking(taken)
      const answer = yield* delivery.cancel({ id, importId, step }).pipe(Effect.result)
      assertSuccess(answer, "Withdrawn")
      const asked = yield* Effect.forEach(heard.current, ({ body }) => askedIn(body), { concurrency: 1 })
      expect(asked).toMatchObject([{ tag: "WithdrawAct", payload: { commandId: id, input: { importId, step } } }])
    })
  )

  // Breaks when a confirmed import is taken for one that never answers, or for one that took the withdrawal.
  it.effect(
    "is answered as closed by an import that takes no choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const closed = ends(Exit.fail(NotOpen.make({})))
      const { delivery } = yield* talking(closed)
      const answer = yield* delivery.cancel({ id: newRequest(), importId, step }).pipe(Effect.result)
      assertSuccess(answer, "Closed")
    })
  )

  // Breaks when an import that is gone and a lost answer read alike: only the first one settles the choice.
  it.effect.each<readonly [string, StopReason, Parameters<typeof ends>[0]]>([
    ["an import that is gone", "NotFound", Exit.fail(ImportNotFound.make({ reason: NoImportThere }))],
    ["a role that is too low", "NotPermitted", Exit.fail(NotPermitted.make({ required: "editor" }))],
    ["a server that broke", "NoAnswer", Exit.die("broken")]
  ])(
    "stops at %s",
    Effect.fnUntraced(function* ([, why, exit]): Effect.fn.Return<void, Failure, Scope.Scope> {
      const ended = ends(exit)
      const { delivery } = yield* talking(ended)
      const answer = yield* delivery.cancel({ id: newRequest(), importId, step }).pipe(Effect.result)
      assertFailure(answer, stopped(why))
    })
  )

  // Breaks when a choice that was stopped is shown as refused instead of cancelled.
  it.effect(
    "is what a later copy of the choice is answered with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Scope.Scope> {
      const withdrawn = ends(Exit.fail(WithdrawnSince.make({})))
      const { delivery } = yield* talking(withdrawn)
      const answer = yield* delivery.send({ step, sent: decide }).pipe(Effect.result)
      assertSuccess(answer, SendAnswer.cases.Withdrawn.make({}))
    })
  )
})

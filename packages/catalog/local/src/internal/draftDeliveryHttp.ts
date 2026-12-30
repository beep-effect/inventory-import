/**
 * `DraftDelivery` over HTTP: the file by the upload routes and each choice by the model's own route, on the page's
 * origin and for the one member the page belongs to.
 *
 * **Details**
 *
 * An answer that cannot be read is no answer. The next run then asks again under the same id, so the server settles
 * what it recorded.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import { StagingOutcome } from "@inventory/catalog-contract/Staging/FileProblem.read"
import { UploadChunk, UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { FileProblem, FileProblemKind } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import type { CancelAnswer } from "@inventory/catalog-domain/Delivery/values/CancelAnswer.value"
import { ChoiceRefusal } from "@inventory/catalog-domain/Delivery/values/ChoiceRefusal.value"
import type { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { ChoiceCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { wholeReviewBy } from "@inventory/catalog-domain/Draft/WholeReview.rules"
import type { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import {
  ImportNotFound,
  NotOpen,
  NotPermitted,
  WithdrawnSince
} from "@inventory/catalog-domain/Import/Import.rejection"
import type * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { ColumnsText, FieldColumns } from "@inventory/catalog-domain/Import/values/FieldColumns.value"

import type { DraftDeliveryShape, StopReason } from "./draftDelivery.ts"
import { DeliveryStopped, DraftDelivery, FileNotTaken } from "./draftDelivery.ts"

/**
 * Where a file is uploaded, on the page's own origin.
 *
 * @category constants
 */
export const uploadsPath = "/api/v1/imports/uploads"

/**
 * Where a member's commands and reads reach the catalog's model.
 *
 * @category constants
 */
export const modelPath = "/api/model/catalog/member"

/**
 * Names the member and the organization the draft was made for. The server refuses a session that is anyone else's.
 *
 * @category constants
 */
export const memberHeader = "x-page-member"

const sameOrigin = {
  mode: "same-origin",
  credentials: "same-origin",
  cache: "no-store",
  redirect: "error"
} satisfies RequestInit

const longestAnswer = "30 seconds"

const stop = (why: StopReason) => DeliveryStopped.make({ why })
const noAnswer = () => stop("NoAnswer")

const stopAt = (status: number): DeliveryStopped =>
  Match.value(status).pipe(
    Match.when(401, () => stop("SessionEnded")),
    Match.when(403, () => stop("NotPermitted")),
    Match.when(404, () => stop("NotFound")),
    Match.orElse(noAnswer)
  )

/**
 * What the adapter is made for.
 *
 * @category models
 */
export interface DeliveryAddress {
  readonly origin: string
  /** The member and the organization the draft belongs to, as the page names them: `<member>/<organization>`. */
  readonly sharesAs: string
}

type CatalogClient = Effect.Services<typeof CatalogMemberApi.Client>

/** Reads an upload's answer: what the server made of the request, or what is wrong with the file. */
const outcomeOf = <A, I>(success: S.Codec<A, I>) => {
  const outcome = StagingOutcome(success)
  return Effect.fnUntraced(function* (
    response: HttpClientResponse.HttpClientResponse
  ): Effect.fn.Return<A, FileNotTaken | DeliveryStopped> {
    const { status } = response
    if (status === 409) return yield* FileNotTaken.make({ reason: UploadKeyReused.make({}) })
    if (status !== 200) return yield* stopAt(status)
    // The headers can arrive long before the body, or without it.
    const answer = yield* HttpClientResponse.schemaBodyJson(outcome)(response).pipe(
      Effect.timeout(longestAnswer),
      Effect.mapError(noAnswer)
    )
    return yield* Result.match(answer, {
      onFailure: (reason) => Effect.fail(FileNotTaken.make({ reason })),
      onSuccess: (made) => Effect.succeed(made)
    })
  })
}

const begunOf = outcomeOf(AttemptAnswer)
const storedOf = outcomeOf(S.Struct({ seq: S.Int }))
// The answer is the whole import. The delivery needs its name only.
const importOf = outcomeOf(S.Struct({ id: ImportId }))

/** Whether the server lacks pieces of the file, which says how the upload stands and nothing of the file. */
const lacksPieces = ({ reason }: FileNotTaken): boolean =>
  FileProblem.is(reason) && FileProblemKind.is.Incomplete(reason.kind)

const sameColumns = S.toEquivalence(FieldColumns)

/**
 * The change that recorded a match, found in a read that includes it: the receipt of a match names no change.
 *
 * **Details**
 *
 * A match takes the number after the one its sender saw. When the columns were the same already it recorded nothing,
 * and that number may be a colleague's.
 */
const changeOfMatch = Effect.fnUntraced(function* (input: {
  readonly command: Pick<MatchColumn.Command, "columns" | "saw">
  readonly read: Pick<ImportReviewRead, "columnsAt">
}): Effect.fn.Return<number, S.SchemaError | Cause.NoSuchElementError> {
  const { command, read } = input
  const columns = yield* ColumnsText.decodeEffect(command.columns)
  const at = (matching: number) => Effect.fromOption(A.findFirst(read.columnsAt, (made) => made.matching === matching))
  const seen = yield* at(command.saw)
  if (sameColumns(seen.columns, columns)) return 0
  const made = yield* at(command.saw + 1)
  return made.change
}, Effect.mapError(noAnswer))

const isRefusal = S.is(ChoiceRefusal)

// The error is the kernel's, which this package reaches by the middleware that declares it.
const [notSignedIn] = Session.error.members

/** What a failure of the model's client says. One that names no cause here may have lost the answer. */
const stoppedBy = Match.type<unknown>().pipe(
  Match.when(DeliveryStopped.is, (stopped) => stopped),
  Match.when(S.is(notSignedIn), () => stop("SessionEnded")),
  Match.when(NotPermitted.is, () => stop("NotPermitted")),
  Match.when(ImportNotFound.is, () => stop("NotFound")),
  Match.orElse(noAnswer)
)

/**
 * What the model's client is asked, ended after the longest answer and with its failures told as the delivery's. A
 * server that broke on the request answers with a defect, which says nothing of what it recorded.
 */
const modelAnswer = <A, E, R>(asked: Effect.Effect<A, E, R>): Effect.Effect<A, DeliveryStopped, R> =>
  asked.pipe(
    Effect.timeout(longestAnswer),
    Effect.mapError(stoppedBy),
    Effect.catchDefect(() => Effect.fail(noAnswer()))
  )

/**
 * A review with every stored item. A match is held where it would take a colleague's Replace or Keep stored back, which
 * no part of the items can tell. The longest wait is each answer's own: a large import has several, one after another.
 */
const readWhole = wholeReviewBy(modelAnswer)

/** Every request goes to the page's own origin and no answer is kept by the browser. */
const onOwnOrigin = Effect.map(
  HttpClient.HttpClient,
  HttpClient.transformResponse(Effect.provideService(FetchHttpClient.RequestInit, sameOrigin))
)

const uploads = Effect.fnUntraced(function* (
  address: DeliveryAddress
): Effect.fn.Return<Pick<DraftDeliveryShape, "begin" | "put" | "finish">, never, HttpClient.HttpClient> {
  const http = yield* onOwnOrigin
  const ask = flow(
    HttpClientRequest.setHeader(memberHeader, address.sharesAs),
    http.execute,
    Effect.timeout(longestAnswer),
    Effect.mapError(noAnswer)
  )
  const at = (path: string) => new URL(`${uploadsPath}${path}`, address.origin)

  const begin: DraftDeliveryShape["begin"] = Effect.fn("DraftDelivery.begin")(function* (start): Effect.fn.Return<
    AttemptAnswer,
    FileNotTaken | DeliveryStopped
  > {
    const body = yield* UploadStart.encodeEffect(start).pipe(Effect.mapError(noAnswer))
    const response = yield* ask(HttpClientRequest.post(at(""), { body: HttpBody.jsonUnsafe(body) }))
    const answer = yield* begunOf(response)
    return AttemptAnswer.make(answer)
  })

  const put: DraftDeliveryShape["put"] = Effect.fn("DraftDelivery.put")(function* ({
    chunk,
    uploadId
  }): Effect.fn.Return<void, FileNotTaken | DeliveryStopped> {
    const body = yield* UploadChunk.encodeEffect(chunk).pipe(Effect.mapError(noAnswer))
    const response = yield* ask(HttpClientRequest.put(at(`/${uploadId}/chunks`), { body: HttpBody.jsonUnsafe(body) }))
    yield* storedOf(response)
  })

  const finish: DraftDeliveryShape["finish"] = Effect.fn("DraftDelivery.finish")(function* (uploadId): Effect.fn.Return<
    ImportId,
    FileNotTaken | DeliveryStopped
  > {
    const response = yield* ask(HttpClientRequest.post(at(`/${uploadId}/finish`)))
    // An upload that ends while it is being finished loses its pieces. The next begin says that it has ended.
    const { id } = yield* importOf(response).pipe(
      Effect.catchTag("FileNotTaken", (refused) => Effect.fail(lacksPieces(refused) ? noAnswer() : refused))
    )
    return id
  })

  return { begin, put, finish }
})

/** What the model answered to a command: where it was committed, and the change it made where the reply names one. */
interface Committed {
  readonly commits: ReadonlyArray<{ readonly stream: string; readonly version: number }>
  readonly change: O.Option<number>
}

const choices = Effect.fnUntraced(function* (): Effect.fn.Return<
  Pick<DraftDeliveryShape, "read" | "under" | "send" | "cancel">,
  never,
  CatalogClient
> {
  const model = yield* CatalogMemberApi.Client

  /** Sends the command under its own id. Sent again, the model gives the answer it gave the first time. */
  const commit = ({ command, id: commandId }: FrozenCommand) =>
    ChoiceCommand.match(command, {
      MatchColumn: (match) =>
        Effect.map(model.MatchColumn(match, { commandId }), ({ commits }): Committed => ({
          commits,
          change: O.none()
        })),
      DecideRow: (decide) =>
        Effect.map(model.DecideRow(decide, { commandId }), ({ commits, reply }): Committed => ({
          commits,
          change: O.some(reply.change)
        })),
      UndoRowStep: (undo) =>
        Effect.map(model.UndoRowStep(undo, { commandId }), ({ commits, reply }): Committed => ({
          commits,
          change: O.some(reply.change)
        }))
    })

  // Of what the read after a match holds, only the columns are looked at, which its first answer has whole.
  const reviewAt = ({ commits, importId }: Pick<Committed, "commits"> & { readonly importId: ImportId }) =>
    model.ImportReview({ importId }, { atLeast: commits })

  type ChangeUnread = Cause.NoSuchElementError | DeliveryStopped | Effect.Error<ReturnType<typeof reviewAt>>
  const changeIn = ({
    change,
    command,
    commits
  }: Committed & Pick<FrozenCommand, "command">): Effect.Effect<number, ChangeUnread> =>
    ChoiceCommand.guards.MatchColumn(command)
      ? Effect.flatMap(reviewAt({ commits, importId: command.importId }), (read) => changeOfMatch({ command, read }))
      : Effect.fromOption(change)

  const receiptOf = (sent: FrozenCommand) =>
    commit(sent).pipe(
      Effect.map(({ commits }) => commits),
      modelAnswer
    )

  const read: DraftDeliveryShape["read"] = ({ after, importId }) =>
    after.pipe(
      O.match({ onNone: () => Effect.succeed<Committed["commits"]>([]), onSome: receiptOf }),
      Effect.flatMap((atLeast) => readWhole({ client: model, importId, atLeast })),
      Effect.withSpan("DraftDelivery.read")
    )

  const under: DraftDeliveryShape["under"] = ({ change, importId }) =>
    model.MyStepUnder({ importId, change }).pipe(modelAnswer, Effect.withSpan("DraftDelivery.under"))

  const send: DraftDeliveryShape["send"] = ({ sent }) =>
    commit(sent).pipe(
      // The command is recorded by now, so nothing that this read says can be a refusal of it.
      Effect.flatMap((committed) => changeIn({ ...committed, command: sent.command }).pipe(Effect.mapError(stoppedBy))),
      Effect.map((change) => SendAnswer.cases.Recorded.make({ change })),
      Effect.catchIf(WithdrawnSince.is, () => Effect.succeed(SendAnswer.cases.Withdrawn.make({}))),
      Effect.catchIf(isRefusal, (reason) => Effect.succeed(SendAnswer.cases.Refused.make({ reason }))),
      modelAnswer,
      Effect.withSpan("DraftDelivery.send")
    )

  const cancel: DraftDeliveryShape["cancel"] = ({ id: commandId, importId, step }) =>
    model.WithdrawAct({ importId, step }, { commandId }).pipe(
      Effect.map((): CancelAnswer => "Withdrawn"),
      Effect.catchIf(NotOpen.is, (): Effect.Effect<CancelAnswer> => Effect.succeed("Closed")),
      modelAnswer,
      Effect.withSpan("DraftDelivery.cancel")
    )

  return { read, under, send, cancel }
})

/** The page's member on every call to the model, for the server to refuse a session that is anyone else's. */
const sessionOf = (sharesAs: string) =>
  RpcMiddleware.layerClient(Session, ({ next, request }) =>
    next({ ...request, headers: Headers.set(request.headers, memberHeader, sharesAs) })
  )

/**
 * The delivery's requests over HTTP, for the one member `sharesAs` names.
 *
 * @category layers
 */
export const layer = (address: DeliveryAddress): Layer.Layer<DraftDelivery, never, HttpClient.HttpClient> =>
  Effect.all([uploads(address), choices()], { concurrency: 1 }).pipe(
    Effect.map(([file, made]) => DraftDelivery.of({ ...file, ...made })),
    Layer.effect(DraftDelivery),
    Layer.provide(CatalogMemberApi.layerClientHttp(new URL(modelPath, address.origin).href)),
    Layer.provide(Layer.merge(Layer.effect(HttpClient.HttpClient, onOwnOrigin), sessionOf(address.sharesAs)))
  )

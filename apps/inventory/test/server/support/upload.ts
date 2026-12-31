import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
// Stages a table the way the browser does, through the real upload endpoints: begin with the head, send every
// chunk, finish. Tests that need an import to work on start here, so they exercise the one staging path there is.
// Each step answers a StagingOutcome; these helpers turn a FileProblem into the test's failure, as the browser does.
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpApiClient from "effect/http-api/HttpApiClient"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadChunk } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { itemsOfRow, needsAtStart } from "@inventory/catalog-domain/Review/Review.rules"
import { uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Api } from "../../../src/api/v1/Api.contract.ts"
type Client = HttpApiClient.ForApi<typeof Api>

// Each upload a test starts gets its own key, a fresh version 4 UUID, as each file the browser starts to send does.
const nextKey = Effect.sync(() => UploadKey.make(SecureRandom.uuidV4Unsafe()))

/** The rows in the pieces the browser sends them in. A test's file has no row too long to store. */
export const piecesOf = Effect.fn("piecesOf")(function* (
  rows: StagedTable["rows"]
): Effect.fn.Return<ReadonlyArray<StagedTable["rows"]>, S.SchemaError | Cause.NoSuchElementError> {
  const wire = yield* S.encodeEffect(StagedRow.Collection)(rows)
  const cut = yield* uploadChunks({ rows: wire })
  const pieces = yield* Effect.fromOption(cut)
  return yield* S.decodeEffect(S.Array(StagedRow.Collection))(pieces)
}, Effect.orDie)

interface BegunUpload {
  readonly id: ImportId
  readonly stands: UploadStanding
  readonly chunks: ReadonlyArray<StagedTable["rows"]>
  readonly key: UploadKey
}

/**
 * Begins an upload of `table` and sends no rows. Returns the upload id, the chunks to send and the key it began with;
 * pass `key` to begin again with the same one, as a browser retrying a begin whose answer was lost does.
 */
export const beginUpload = Effect.fn("beginUpload")(function* (input: {
  readonly client: Client
  readonly table: StagedTable
  readonly key: O.Option<UploadKey>
}): Effect.fn.Return<BegunUpload, Effect.Error<ReturnType<Client["imports"]["beginUpload"]>> | FileProblem> {
  const { client, table } = input
  const { rows, ...head } = table
  const chunks = yield* piecesOf(rows)
  const key = yield* O.match(input.key, { onNone: () => nextKey, onSome: Effect.succeed })
  const begun = yield* client.imports.beginUpload({
    payload: { key, head: UploadHead.make(head), rowCount: rows.length, chunkCount: chunks.length }
  })
  const { id, stands } = yield* Effect.fromResult(begun)
  return { id, stands, chunks, key }
})

/** Begins an upload under a key drawn for it alone, so a refusal of the key is a broken test. */
export const beginNew = (input: { readonly client: Client; readonly table: StagedTable }) =>
  beginUpload({ ...input, key: O.none() }).pipe(Effect.catchTag("UploadKeyReused", Effect.die))

/** Sends chunk `seq` of an upload. Answers the step's StagingOutcome as it is. */
export const putChunk = (input: {
  readonly client: Client
  readonly id: ImportId
  readonly chunks: ReadonlyArray<StagedTable["rows"]>
  readonly seq: number
}) => {
  const rows = A.get(input.chunks, input.seq)
  assertTrue(O.isSome(rows), "expected the requested upload chunk")
  return input.client.imports.putChunk({
    params: { id: input.id },
    payload: UploadChunk.make({ seq: input.seq, rows: rows.value })
  })
}

/** The whole upload of `table`, as the upload screen sends it. Returns the import it became. */
export const upload = Effect.fn("upload")(function* (input: {
  readonly client: Client
  readonly table: StagedTable
}): Effect.fn.Return<
  ImportView,
  | Effect.Error<ReturnType<typeof beginNew>>
  // literal-case: HttpApi endpoint names.
  | Effect.Error<ReturnType<Client["imports"]["putChunk" | "finishUpload"]>>
  | FileProblem
> {
  const { client } = input
  const { id, chunks } = yield* beginNew(input)
  yield* Effect.forEach(chunks, (_, seq) => Effect.flatMap(putChunk({ client, id, chunks, seq }), Effect.fromResult), {
    concurrency: 1,
    discard: true
  })
  const finished = yield* client.imports.finishUpload({ params: { id } })
  return yield* Effect.fromResult(finished)
})

/** Finishes an upload: the import it became, or its FileProblem as the failure. */
export const finishUpload = (input: { readonly client: Client; readonly id: ImportId }) =>
  Effect.flatMap(input.client.imports.finishUpload({ params: { id: input.id } }), Effect.fromResult)

/** Sends chunk `seq` of an upload: what was stored, or its FileProblem as the failure. */
export const sendChunk = (input: Parameters<typeof putChunk>[0]) => Effect.flatMap(putChunk(input), Effect.fromResult)

/**
 * An upload of `table` sent as the browser sends it, then finished in D1 alone, as `member`: the catalog's model
 * records nothing of it (no `ImportStaged`), as of an import staged before the model ran, or before a server that keeps
 * its models in memory restarted. Answers the import's id.
 */
export const stagedBeforeTheModel = Effect.fn("stagedBeforeTheModel")(function* (input: {
  readonly client: Client
  readonly table: StagedTable
  readonly member: Member
}): Effect.fn.Return<
  ImportId,
  Effect.Error<ReturnType<typeof beginNew>> | Effect.Error<ReturnType<typeof sendChunk>> | StorageUnavailable,
  ImportStore
> {
  const { client, table, member } = input
  const begun = yield* beginNew({ client, table })
  yield* Effect.forEach(begun.chunks, (_, seq) => sendChunk({ client, id: begun.id, chunks: begun.chunks, seq }), {
    concurrency: 1,
    discard: true
  })
  const store = yield* ImportStore
  const found = yield* store.findUpload(begun.id, member)
  // The upload's pieces are stored in D1: a test that finds none has a broken upload, not a refusal to check.
  const pending = yield* Effect.fromOption(found).pipe(Effect.orDie)
  yield* store.finishUpload(pending, member, needsAtStart({ table, itemsOf: itemsOfRow }))
  return begun.id
})

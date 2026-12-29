/**
 * The upload's endpoints against the real catalog model on the memory host, on D1, through the site's own adapter of
 * the model (`UploadCommandsOverCatalog`). A key names one upload for good: begun again while it is on its way, after
 * it was finished, cancelled or ran out, or after its import was removed, it answers the first upload's id and how that
 * upload stands, and leaves nothing behind. A begin that failed halfway goes on under the id its key already has. A
 * cancel records the cancelling and leaves neither the row nor a piece. What the model committed is read from the
 * memory host itself, each event as its instance and its place there: an upload's first event can only be its
 * beginning.
 *
 * Said plainly: a test, not a proof. That an instance is begun once whatever is sent again is the model's own refusal,
 * told by the upload's stories in the catalog's domain package. This test says what the site sends and stores.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import type { DraftMoved, ImportKept, UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadStart, uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { uploadStartDigest } from "@inventory/catalog-contract/Staging/UploadStartDigest.rules"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { UploadAttempts } from "@inventory/catalog-domain/Delivery/UploadAttempts.port"
import { UploadAttempt } from "@inventory/catalog-domain/Delivery/values/UploadAttempt.value"
import { uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import { UploadAttemptsD1 } from "@inventory/catalog-host/UploadAttemptsD1"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { removeOf } from "./support/press.ts"
import { beginNew, beginUpload, finishUpload, sendChunk } from "./support/upload.ts"

/** What the memory host the test's models run on can be asked: set when the app's Layer is built. */
const hostHeld = MutableRef.make(O.none<InMemoryPlatform.Control>())

/** The app's models on the fixture's D1 and clock, on a memory host whose commits the test reads. */
const modelsWatched = Layer.unwrap(
  Effect.clockWith((clock) =>
    Effect.sync(() => {
      const memory = InMemoryPlatform.make({ now: () => clock.currentTimeMillisUnsafe() })
      MutableRef.set(hostHeld, O.some(memory.control))
      return Models.inMemoryOn({ platform: memory.layer, catalogStores: CatalogStoresD1 })
    })
  )
)

/** The memory host the app's models run on. */
const hostControl = Effect.suspend(() => hostHeld.pipe(MutableRef.get, Effect.fromOption)).pipe(Effect.orDie)

/** Every event the model committed on an upload so far, oldest first, as its instance and its place there. */
const uploadCommits = hostControl.pipe(
  Effect.map((control) => A.filter(control.commits, (commit) => commit.aggregate === Upload.aggregateName))
)

/** The places of the events the model committed on the upload `id`: 0 alone is an upload begun once and still going. */
const commitsOf = (id: ImportId) =>
  Effect.map(uploadCommits, (all) =>
    A.map(
      A.filter(all, (commit) => commit.id === id),
      (commit) => commit.index
    )
  )

/** How many rows of the upload `id` D1 holds, and how many of its pieces. */
const storedOf = Effect.fn("test.storedOf")(function* (
  id: ImportId
): Effect.fn.Return<{ readonly upload: number; readonly pieces: number }, SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const rows = yield* sql`SELECT id FROM importUpload WHERE id = ${id}`
  const pieces = yield* sql`SELECT seq FROM importUploadChunk WHERE uploadId = ${id}`
  return { upload: rows.length, pieces: pieces.length }
})

type Errors =
  | S.SchemaError
  | SqlError.SqlError
  | FileProblem
  | Forbidden
  | ImportNotFound
  | DraftMoved
  | StagedTable
  | ImportKept
  | UploadKeyReused
  | NotSignedIn
  | StorageUnavailable
  | UploadNotFound
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError
  // A begin D1 should refuse that answered instead: `Effect.flip` makes its answer the failure.
  | Effect.Success<ReturnType<typeof beginUpload>>

type Needs = TestApiNeeds<"imports"> | UploadAttempts | Digest.Digest | SqlClient.SqlClient | Scope.Scope

const App = Layer.mergeAll(UploadAttemptsD1, Digest.layerWebCrypto).pipe(Layer.provideMerge(testAppOn(modelsWatched)))

layer(App)("An upload's begin and cancel on the catalog model, on D1", (it) => {
  it.effect(
    "a begin sent twice with one key answers one upload, and the model holds one beginning of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_twice.csv"))

      const first = yield* beginNew({ client, table }).pipe(marcus)
      const again = yield* beginUpload({ client, table, key: O.some(first.key) }).pipe(marcus)
      expect(again.id).toBe(first.id)
      const committed = yield* uploadCommits
      expect(A.filter(committed, (commit) => commit.id === first.id)).toEqual([
        { aggregate: Upload.aggregateName, id: first.id, index: 0 }
      ])
      const stored = yield* storedOf(first.id)
      expect(stored).toEqual({ upload: 1, pieces: 0 })
    })
  )

  // Breaks when a begin is not given the id its key is bound to: the retry would be a second upload of the file.
  it.effect(
    "a begin whose row D1 refuses goes on under the same id when it is sent again, begun once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const sql = yield* SqlClient.SqlClient
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_refused.csv"))
      // The key the browser keeps for this file, and sends again when a begin fails.
      const key = O.some(UploadKey.make("6f1c2b9e-3d4a-4e8b-9c7d-2a5b8e1f0c34"))
      const before = yield* uploadCommits

      // D1 refuses every new upload row while the trigger is there: the begin fails after its fact was recorded.
      yield* sql`CREATE TRIGGER uploadRowRefused BEFORE INSERT ON importUpload
        BEGIN SELECT RAISE(ABORT, 'refused by the test'); END`
      const refused = yield* beginUpload({ client, table, key }).pipe(
        marcus,
        Effect.flip,
        Effect.ensuring(sql`DROP TRIGGER uploadRowRefused`.pipe(Effect.orDie))
      )
      expect(StorageUnavailable.is(refused)).toBe(true)

      const retried = yield* beginUpload({ client, table, key }).pipe(marcus)
      expect(retried.stands).toBe("Uploading")
      const after = yield* uploadCommits
      expect(A.drop(after, before.length)).toEqual([{ aggregate: Upload.aggregateName, id: retried.id, index: 0 }])
      const stored = yield* storedOf(retried.id)
      expect(stored).toEqual({ upload: 1, pieces: 0 })
    })
  )

  // Breaks when the upload is begun under a new id although its key is bound: the bound one would never be used.
  it.effect(
    "a key bound to an upload that never began starts it under the bound id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([clean], "items_clean_bound.csv"))
      const { rows, ...head } = table
      const key = UploadKey.make("6f1c2b9e-3d4a-4e8b-9c7d-2a5b8e1f0c35")
      const uploadId = ImportId.make("6f1c2b9e-3d4a-4e8b-9c7d-2a5b8e1f0c36")
      const chunkCount = uploadChunks({ rows }).length
      const start = UploadStart.make({ key, head: UploadHead.make(head), rowCount: rows.length, chunkCount })
      const digest = yield* uploadStartDigest(start)
      const organizationId = OrganizationId.make("org_prairie")
      const memberId = MemberId.make("mem_marcus")
      // What a server that stopped between binding the key and beginning the upload left behind.
      yield* Effect.flatMap(UploadAttempts, (attempts) =>
        attempts.bind(UploadAttempt.make({ organizationId, memberId, key, uploadId, digest }))
      )

      const begun = yield* beginUpload({ client, table, key: O.some(key) }).pipe(as("mem_marcus"))
      expect({ id: begun.id, stands: begun.stands }).toEqual({ id: uploadId, stands: "Uploading" })
      const committed = yield* commitsOf(uploadId)
      expect(committed).toEqual([0])
    })
  )

  // Breaks when reading the key's binding and writing it are two steps, or when the loser stores its own upload.
  it.effect(
    "two begins at once with one key are one upload, begun once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([clean], "items_clean_at_once.csv"))
      const key = O.some(UploadKey.make("6f1c2b9e-3d4a-4e8b-9c7d-2a5b8e1f0c37"))
      const before = yield* uploadCommits
      const begin = beginUpload({ client, table, key }).pipe(as("mem_marcus"))
      const [one, other] = yield* Effect.all([begin, begin], { concurrency: 2 })
      expect(other.id).toBe(one.id)
      const after = yield* uploadCommits
      expect(A.drop(after, before.length)).toEqual([{ aggregate: Upload.aggregateName, id: one.id, index: 0 }])
    })
  )

  // Breaks when the key alone finds the upload: another file, or another person's, would be answered with this one.
  it.effect(
    "the key refuses another file, and is another upload for a colleague and for another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([clean], "items_clean_mine.csv"))
      const another = yield* stage(new File([clean], "items_clean_other.csv"))
      const mine = yield* beginNew({ client, table }).pipe(as("mem_marcus"))
      const key = O.some(mine.key)
      const refused = yield* beginUpload({ client, table: another, key }).pipe(as("mem_marcus"), Effect.flip)
      assertTrue(S.is(UploadKeyReused)(refused))
      const colleague = yield* beginUpload({ client, table, key }).pipe(as("mem_dana"))
      const elsewhere = yield* beginUpload({ client, table, key }).pipe(as("mem_tom"))
      expect(HashSet.size(HashSet.make(mine.id, colleague.id, elsewhere.id))).toBe(3)
    })
  )

  // Breaks when the endpoint stores a row without asking how the upload stands: a removed import could be staged again.
  it.effect(
    "a finished upload's key answers it as finished, and again after its import was removed, and stores nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_finished.csv"))
      const { id, chunks, key } = yield* beginNew({ client, table }).pipe(marcus)
      yield* Effect.forEach(chunks, (_, seq) => sendChunk({ client, id, chunks, seq }), {
        concurrency: 1,
        discard: true
      }).pipe(marcus)
      const staged = yield* finishUpload({ client, id }).pipe(marcus)
      const begin = beginUpload({ client, table, key: O.some(key) }).pipe(marcus)

      const afterFinish = yield* begin
      expect({ id: afterFinish.id, stands: afterFinish.stands }).toEqual({ id, stands: "Finished" })
      const left = yield* storedOf(id)
      expect(left).toEqual({ upload: 0, pieces: 0 })
      const open = yield* client.imports.table({ params: { id } }).pipe(marcus)
      expect(open).toEqual(table)

      yield* client.imports.remove({ params: { id }, payload: removeOf(staged) }).pipe(marcus)
      const afterRemoval = yield* begin
      expect({ id: afterRemoval.id, stands: afterRemoval.stands }).toEqual({ id, stands: "Finished" })
      const stillNone = yield* storedOf(id)
      expect(stillNone).toEqual({ upload: 0, pieces: 0 })
      const gone = yield* client.imports.table({ params: { id } }).pipe(marcus, Effect.flip)
      expect(ImportNotFound.is(gone)).toBe(true)
    })
  )

  it.effect(
    "a cancel records the cancelling, then leaves neither the upload's row nor any of its pieces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_cancelled.csv"))
      const { id, chunks, key } = yield* beginNew({ client, table }).pipe(marcus)
      yield* sendChunk({ client, id, chunks, seq: 0 }).pipe(marcus)
      const sent = yield* storedOf(id)
      expect(sent).toEqual({ upload: 1, pieces: 1 })

      const discarded = yield* client.imports.discardUpload({ params: { id } }).pipe(marcus)
      expect(discarded).toEqual(uploadDiscard(true))
      const committed = yield* uploadCommits
      expect(A.filter(committed, (commit) => commit.id === id)).toEqual([
        { aggregate: Upload.aggregateName, id, index: 0 },
        { aggregate: Upload.aggregateName, id, index: 1 }
      ])
      const left = yield* storedOf(id)
      expect(left).toEqual({ upload: 0, pieces: 0 })

      // Breaks when the endpoint does not ask how the upload stands: the late begin would put its row back.
      const late = yield* beginUpload({ client, table, key: O.some(key) }).pipe(marcus)
      expect({ id: late.id, stands: late.stands }).toEqual({ id, stands: "Discarded" })
      const stillNone = yield* storedOf(id)
      expect(stillNone).toEqual({ upload: 0, pieces: 0 })
    })
  )

  // Breaks when an upload that ran out is begun anew under its key, or answered without asking how it stands.
  it.effect(
    "an upload that ran out answers its key as expired and stores nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Errors, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_expired.csv"))
      const { id, key } = yield* beginNew({ client, table }).pipe(marcus)
      yield* TestClock.adjust("61 minutes")
      yield* hostControl.pipe(Effect.flatMap((control) => control.drain))
      const late = yield* beginUpload({ client, table, key: O.some(key) }).pipe(marcus)
      expect({ id: late.id, stands: late.stands }).toEqual({ id, stands: "Expired" })
      const left = yield* storedOf(id)
      expect(left).toEqual({ upload: 0, pieces: 0 })
    })
  )
})

/**
 * The upload's two endpoints against the real catalog model on the memory host, on D1, through the site's own
 * adapter of the model (`UploadCommandsOverCatalog`): a begin sent twice with one key answers one upload and the model
 * holds one beginning of it; a begin whose row D1 refuses has recorded its beginning, and sent again with the same key
 * is an upload of its own, begun once, while the first is left to its deadline (each instance is begun once; two are
 * begun in all); a cancel records the cancelling and
 * leaves neither the row nor a piece. What the model committed is read from the memory host itself, each event as its
 * instance and its place there: an upload's first event can only be its beginning, and its second, here, its
 * cancelling.
 *
 * Said plainly: a test, not a proof. That an instance is begun once whatever is sent again is the model's own refusal
 * (`AlreadyBegun`), told by the upload's stories in the catalog's domain package; this test says what the site sends.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import type { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { beginUpload, sendChunk } from "./support/upload.ts"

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

/** Every event the model committed on an upload so far, oldest first, as its instance and its place there. */
const uploadCommits = Effect.suspend(() => hostHeld.pipe(MutableRef.get, Effect.fromOption)).pipe(
  Effect.orDie,
  Effect.map((control) => A.filter(control.commits, (commit) => commit.aggregate === Upload.aggregateName))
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

layer(testAppOn(modelsWatched))("An upload's begin and cancel on the catalog model, on D1", (it) => {
  it.effect(
    "a begin sent twice with one key answers one upload, and the model holds one beginning of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Errors,
      TestApiNeeds<"imports"> | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_twice.csv"))

      const first = yield* beginUpload({ client, table, key: O.none() }).pipe(marcus)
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

  it.effect(
    "a begin whose row D1 refuses has recorded its beginning; sent again with its key it is an upload of its own, begun once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Errors,
      TestApiNeeds<"imports"> | SqlClient.SqlClient | Scope.Scope
    > {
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
      const afterRefusal = yield* uploadCommits
      const refusedBegun = A.drop(afterRefusal, before.length)
      // One beginning, on an upload no row names: the browser never learnt its id, and its deadline ends it.
      expect(A.map(refusedBegun, (commit) => commit.index)).toEqual([0])

      // Sent again with the key, no row is found under it: the upload answered is begun once, with its row stored.
      const retried = yield* beginUpload({ client, table, key }).pipe(marcus)
      const afterRetry = yield* uploadCommits
      expect(A.drop(afterRetry, afterRefusal.length)).toEqual([
        { aggregate: Upload.aggregateName, id: retried.id, index: 0 }
      ])
      expect(A.map(refusedBegun, (commit) => commit.id)).not.toEqual([retried.id])
      const stored = yield* storedOf(retried.id)
      expect(stored).toEqual({ upload: 1, pieces: 0 })

      // Sent a third time, the key names the stored row: the same upload, and nothing more recorded.
      const third = yield* beginUpload({ client, table, key }).pipe(marcus)
      expect(third.id).toBe(retried.id)
      const afterThird = yield* uploadCommits
      expect(A.drop(afterThird, afterRetry.length)).toEqual([])
    })
  )

  it.effect(
    "a cancel records the cancelling, then leaves neither the upload's row nor any of its pieces",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Errors,
      TestApiNeeds<"imports"> | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean_cancelled.csv"))
      const { id, chunks } = yield* beginUpload({ client, table, key: O.none() }).pipe(marcus)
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
    })
  )
})

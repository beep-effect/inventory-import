/**
 * An import the catalog's model has no record of is gone from the app. Its page, its rows, its result, each press on it
 * and each piece of its upload are answered in words, neither list names it, and nothing stored of it changes.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import * as English from "@beep/locale/English"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ImportNotFound, UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { DownloadRequest, ReviewDownloadRequest } from "@inventory/catalog-contract/Import/Press.payload"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { confirmedBeforeTheModel } from "./support/confirmedBefore.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { pressed, removeOf, takeBackOf } from "./support/press.ts"
import { putChunk, stagedBeforeTheModel } from "./support/upload.ts"

const marcus = as("mem_marcus")
const { organizationId } = marcusMember

const importGone = ImportNotFound.make({ detail: ReviewFailure.cases.MissingImport.make({}), organizationId })

/** What is stored of the import: its draft, its decisions, and what a confirm from before left in the retired tables. */
const storedOf = Effect.fnUntraced(function* (id: ImportId): Effect.fn.Return<
  {
    readonly draft: Effect.Success<ReturnType<ImportStoreShape["find"]>>
    readonly decisions: Effect.Success<ReturnType<ImportStoreShape["decisions"]>>
    readonly confirms: ReadonlyArray<unknown>
    readonly outcomes: ReadonlyArray<unknown>
    readonly items: ReadonlyArray<unknown>
  },
  SqlError.SqlError | StorageUnavailable,
  ImportStore | SqlClient.SqlClient
> {
  const imports = yield* ImportStore
  const sql = yield* SqlClient.SqlClient
  return yield* Effect.all(
    {
      draft: imports.find(id, organizationId),
      decisions: imports.decisions(id, organizationId),
      confirms: sql`SELECT * FROM importBatch WHERE organizationId = ${organizationId} AND importId = ${id} ORDER BY id`,
      outcomes: sql`SELECT * FROM importOutcome WHERE organizationId = ${organizationId} AND importId = ${id}
        ORDER BY rowNumber, part`,
      items: sql`SELECT * FROM item WHERE organizationId = ${organizationId} AND importId = ${id} ORDER BY skuKey`
    },
    { concurrency: 1 }
  )
})

/** What each route that takes an import's id answers for `id`, by the route's name. */
const answersFor = Effect.fn("answersFor")((input: { readonly client: TestClient; readonly id: ImportId }) => {
  const { imports } = input.client
  const params = { id: input.id }
  // The screen has no view of it to press from: the presses name what a screen left open from before would.
  const seen = { press: O.none() }
  const shown = { commandId: SecureRandom.uuidV4Unsafe(), change: 0, revision: 1 }
  const stamp = stampFor(English.words.tag)
  return Effect.all(
    {
      get: imports.get({ params, query: { row: [] } }),
      table: imports.table({ params }),
      download: imports.download({ params, payload: DownloadRequest.make(shown) }),
      recordReviewDownload: imports.recordReviewDownload({
        params,
        payload: ReviewDownloadRequest.make({
          ...shown,
          locale: stamp.locale,
          catalogHash: stamp.catalogHash,
          csvHash: stamp.catalogHash,
          rows: 1
        })
      }),
      commit: imports.commit({ params, payload: ConfirmRequest.make(pressed(seen)) }),
      takeBack: imports.takeBack({ params, payload: takeBackOf(seen) }),
      reopen: imports.reopen({ params }),
      remove: imports.remove({ params, payload: removeOf(seen) })
    },
    { concurrency: 1, mode: "result" }
  ).pipe(marcus)
})

layer(TypedApp)("an import the catalog's model has no record of", (it) => {
  it.effect(
    "is answered as gone on every route that takes its id, is in no list, and keeps what is stored of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof stagedBeforeTheModel>>
      | Effect.Error<ReturnType<typeof confirmedBeforeTheModel>>
      | Effect.Error<ReturnType<TestClient["imports"]["open"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["discardUpload"]>>
      | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | ImportStore | SqlClient.SqlClient
    > {
      expect(importGone.reason).toBe("No import with that id in your organization.")
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const open = yield* stagedBeforeTheModel({ client, table, member: marcusMember }).pipe(marcus)
      const imported = yield* stagedBeforeTheModel({ client, table, member: marcusMember }).pipe(marcus)
      yield* confirmedBeforeTheModel({ id: imported, member: marcusMember })
      const before = yield* Effect.all([storedOf(open), storedOf(imported)], { concurrency: 1 })
      // The clean sample's 25 items are there to be kept, and the open import has none.
      expect(A.map(before, (held) => [held.confirms.length, held.outcomes.length, held.items.length])).toEqual([
        [0, 0, 0],
        [1, 25, 25]
      ])
      const trail = yield* client.activity.recent().pipe(marcus)

      const forOpen = yield* answersFor({ client, id: open })
      expect(forOpen).toEqual(R.map(forOpen, () => Result.fail(importGone)))
      const forImported = yield* answersFor({ client, id: imported })
      expect(forImported).toEqual(R.map(forImported, () => Result.fail(importGone)))

      // The routes of its upload say to choose the file again.
      const chunks = uploadChunks(table)
      const piece = yield* putChunk({ client, id: open, chunks, seq: 0 }).pipe(marcus, Effect.result)
      const finish = yield* client.imports.finishUpload({ params: { id: open } }).pipe(marcus, Effect.result)
      const uploadGone = Result.fail(UploadNotFound.make({ detail: ReviewFailure.cases.MissingUpload.make({}) }))
      expect([piece, finish]).toEqual([uploadGone, uploadGone])
      const discarded = yield* client.imports.discardUpload({ params: { id: open } }).pipe(marcus)
      expect(discarded.kind).toBe("NothingToDiscard")

      const waiting = yield* client.imports.open().pipe(marcus)
      const past = yield* client.imports.confirmed().pipe(marcus)
      expect([waiting.views, waiting.older, past]).toEqual([[], 0, []])
      const after = yield* Effect.all([storedOf(open), storedOf(imported)], { concurrency: 1 })
      const trailAfter = yield* client.activity.recent().pipe(marcus)
      expect([after, trailAfter]).toEqual([before, trail])
    })
  )
})

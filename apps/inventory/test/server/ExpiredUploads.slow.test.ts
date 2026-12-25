/**
 * The batch that deletes an expired upload's rows, on a fresh local D1: it deletes the upload and its pieces in the
 * upload's own organization, leaves the organization's other uploads and no Activity line, and handed the same event
 * twice deletes once.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"
import { stage } from "./support/files.ts"

const dana = "mem_dana"
const org = "org_prairie"
const otherOrg = "org_northline"
const fileName = "expired-upload.csv"
const at = "2026-11-17T00:00:00.000Z"

const draftDatabase = DraftStoreD1.pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provideMerge(TestDatabase))

layer(draftDatabase, { timeout: "60 seconds" })("expired uploads on D1", (it) => {
  it.effect(
    "deletes an expired upload and its pieces once, in its own organization, and leaves another upload there",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      Layer.Success<typeof draftDatabase>
    > {
      const d1 = yield* DraftStore
      const sql = yield* SqlClient.SqlClient
      const id = yield* Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
      const otherId = yield* Effect.sync(() => ImportId.make(SecureRandom.uuidV4Unsafe()))
      const table = yield* stage(
        new File(["SKU,Name,Category,UOM,Unit Cost\nABC-1234,Bracket,components,EA,1.20"], fileName)
      )
      const { rows, ...head } = table
      const headJson = yield* StagedHeadJson.encodeEffect(StagedHead.make(head))
      const rowsJson = yield* StagedRow.Collection.FromJson.encodeEffect(rows)
      const begin = Effect.fnUntraced(function* (uploadId: ImportId): Effect.fn.Return<void, SqlError.SqlError> {
        yield* sql`INSERT INTO importUpload
          (organizationId, id, actorId, actorName, requestKey, fileName, headJson, rowCount, chunkCount, createdAt)
          VALUES (${org}, ${uploadId}, ${dana}, 'Dana Whitfield', ${uploadId}, ${fileName}, ${headJson}, 1, 1, ${at})`
        yield* sql`INSERT INTO importUploadChunk (organizationId, uploadId, seq, rowCount, rowsJson)
          VALUES (${org}, ${uploadId}, 0, 1, ${rowsJson})`
      })
      const stored = Effect.fnUntraced(function* (
        uploadId: ImportId
      ): Effect.fn.Return<{ readonly uploads: number; readonly pieces: number }, SqlError.SqlError> {
        const uploads = yield* sql`SELECT id FROM importUpload WHERE organizationId = ${org} AND id = ${uploadId}`
        const pieces =
          yield* sql`SELECT seq FROM importUploadChunk WHERE organizationId = ${org} AND uploadId = ${uploadId}`
        return { uploads: uploads.length, pieces: pieces.length }
      })
      const lines = sql`SELECT id FROM activity WHERE organizationId = ${org}`
      const place = InputPlace.make({ stream: `Upload/${id}`, seq: 2 })
      yield* begin(id)
      yield* begin(otherId)
      const linesBefore = yield* lines

      // The event names its organization: one that names another deletes nothing of this one.
      yield* d1.dropExpiredUpload({
        place: InputPlace.make({ stream: `Upload/${id}-other`, seq: 2 }),
        uploadId: id,
        organizationId: otherOrg
      })
      const seen1 = yield* stored(id)
      expect(seen1).toEqual({ uploads: 1, pieces: 1 })

      yield* d1.dropExpiredUpload({ place, uploadId: id, organizationId: org })
      const seen2 = yield* stored(id)
      expect(seen2).toEqual({ uploads: 0, pieces: 0 })
      // Another upload of the same organization is still on its way: it keeps its row and its piece.
      const otherUpload = yield* stored(otherId)
      expect(otherUpload).toEqual({ uploads: 1, pieces: 1 })
      const seen3 = yield* lines
      expect(seen3).toEqual(linesBefore)

      // The same event handed again deletes nothing: rows stored since under that id stay.
      yield* begin(id)
      yield* d1.dropExpiredUpload({ place, uploadId: id, organizationId: org })
      const seen4 = yield* stored(id)
      expect(seen4).toEqual({ uploads: 1, pieces: 1 })
    })
  )
})

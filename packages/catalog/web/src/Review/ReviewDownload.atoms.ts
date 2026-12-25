/**
 * A Review download saves the exact CSV prepared from the rows at the press after recording its digest.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { SourceHash } from "@beep/locale/Entry"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ReviewDownloadRequest } from "@inventory/catalog-contract/Import/Press.payload"
import type { CatalogStamp } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { DeliverHeldCsv } from "@inventory/review/Region/HeldDownload.browser"

import { catalogApi } from "../Catalog.runtime.ts"
import { saveCsvAfter } from "../Catalog/Download.runtime.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { onceActsAnswered } from "./LiveReview.atoms.ts"

/**
 * Record the browser's Review CSV digest, then save those same bytes.
 *
 * @category programs
 */
export const saveReviewCsv = apiRuntime.fn<{
  readonly view: ImportView
  readonly file: Parameters<DeliverHeldCsv>[0]
  readonly stamp: CatalogStamp
}>()(({ view, file, stamp }, get) => {
  const commandId = SecureRandom.uuidV4Unsafe()
  const { registry } = get
  const digested = Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(file.csv)))
  // The rows show a decision before the server has it, so the press waits for those on their way: named before, it
  // would be refused as a press on an older review.
  return onceActsAnswered({ registry, id: view.id }).pipe(
    Effect.andThen(digested),
    Effect.flatMap((digest) => S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(digest))),
    Effect.flatMap((hex) => {
      // The review's change where the screen holds one: the import's view can be a read behind it.
      const change = O.match(importReviewOf(view.id).peek(registry), {
        onNone: () => view.change,
        onSome: ({ press }) => press.seen
      })
      const payload = ReviewDownloadRequest.make(
        Struct.assign(
          Struct.assign(
            {
              commandId,
              change,
              revision: view.revision
            },
            stamp
          ),
          {
            csvHash: SourceHash.make(hex),
            rows: file.rows
          }
        )
      )
      return catalogApi.send((api) => api.imports.recordReviewDownload({ params: { id: view.id }, payload }))
    }),
    Effect.as(file.csv),
    saveCsvAfter({ id: view.id, registry, fileName: file.fileName, reader: get(readerWording) })
  )
})

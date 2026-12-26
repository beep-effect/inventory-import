/**
 * A Review download saves the exact CSV prepared from the rows on screen once the decisions on their way are
 * answered, after recording its digest and the change those rows are from.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"
import { SourceHash } from "@beep/locale/Entry"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ReviewDownloadRequest } from "@inventory/catalog-contract/Import/Press.payload"
import type { CatalogStamp } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { apiRuntime } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { DeliverHeldCsv, HeldDelivery } from "@inventory/review/Region/HeldDownload.browser"

import { catalogApi } from "../Catalog.runtime.ts"
import { saveCsvAfter } from "../Catalog/Download.runtime.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { onceActsAnswered } from "./LiveReview.atoms.ts"

/**
 * Record the digest of the browser's Review CSV under the change its rows were read at, then save those same bytes.
 *
 * **Details**
 *
 * One per import: a new press ends the run before it, so a download of one import would otherwise end another
 * import's that is still being recorded, and its file would never be saved.
 *
 * @category programs
 */
export const saveReviewCsvOf = perKey((id: ImportId) =>
  apiRuntime.fn<{
    readonly view: ImportView
    /** The change of the review the file's rows were taken from. */
    readonly change: number
    readonly file: Parameters<DeliverHeldCsv>[0]
    readonly stamp: CatalogStamp
  }>()(({ view, change, file, stamp }, get) => {
    const commandId = SecureRandom.uuidV4Unsafe()
    return Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(file.csv))).pipe(
      Effect.flatMap((digest) => S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(digest))),
      Effect.flatMap((hex) => {
        const payload = ReviewDownloadRequest.make(
          Struct.assign(Struct.assign({ commandId, change, revision: view.revision }, stamp), {
            csvHash: SourceHash.make(hex),
            rows: file.rows
          })
        )
        return catalogApi.send((api) => api.imports.recordReviewDownload({ params: { id }, payload }))
      }),
      Effect.as(file.csv),
      saveCsvAfter({ id, registry: get.registry, fileName: file.fileName, reader: get(readerWording) })
    )
  })
)

/**
 * How the region delivers the Review CSV of the import on screen.
 *
 * **Details**
 *
 * The rows show a decision before the server has it, so the press first waits for those on their way. The change is
 * then read in the step the region takes its rows in, so the record names the change the file's rows are from, also
 * where another decision or somebody else's change came meanwhile. A decision that could not be saved holds nothing
 * back: the file has the choices on screen.
 *
 * @category constructors
 */
export const reviewDeliveryOf = ({
  registry,
  view,
  stamp
}: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly view: ImportView
  readonly stamp: CatalogStamp
}): HeldDelivery => ({
  ready: onceActsAnswered({ registry, id: view.id }),
  take: () => {
    // The review's change where the screen holds one: the import's view can be a read behind it.
    const change = O.match(importReviewOf(view.id).peek(registry), {
      onNone: () => view.change,
      onSome: ({ press }) => press.seen
    })
    return (file) =>
      Effect.sync(() => registry.set(saveReviewCsvOf(view.id), { view, change, file, stamp })).pipe(
        Effect.andThen(AtomRegistry.getResult(registry, saveReviewCsvOf(view.id), { suspendOnWaiting: true }))
      )
  }
})

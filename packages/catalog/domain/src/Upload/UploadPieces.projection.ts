/**
 * Deletes the stored pieces of an upload that ended at its deadline. Keyed by the upload, so the handler is given one
 * upload's events at a time and in order. Delivery is at least once, so the delete carries its event's place and the
 * store deletes for each place once. A cancelled upload is not here: Cancel deletes its pieces at once, in the
 * endpoint's own batch; and a finished upload's pieces became the import's rows.
 *
 * **Details**
 *
 * The one thing not to break: the delete is after the fact, never one write with it. `UploadExpired` is recorded
 * first; until this projection has run, the pieces are still stored, and the model already refuses to finish them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"

import { DraftStore } from "../Draft/DraftStore.port.ts"
import { InputPlace } from "../Draft/values/InputPlace.value.ts"
import { $I } from "../internal/identity.ts"
import { Upload } from "./Upload.aggregate.ts"
import * as UploadExpired from "./events/UploadExpired.event.ts"

/**
 * The stored pieces of an upload that ended at its deadline, deleted
 *
 * **Details**
 *
 * It reads one event, `UploadExpired`, which carries the upload's organization: the delete is scoped by it without
 * another read.
 *
 * @category models
 */
export class UploadPieces extends Domain.Projection(
  "UploadPieces",
  {
    from: [Upload],
    key: Upload,
    on: [UploadExpired.Event]
  },
  $I.named("UploadPieces", { description: "The stored pieces of an upload that ended at its deadline, deleted" })
) {}

/**
 * One input of `UploadPieces`: an upload's `UploadExpired`, the upload it is of, and its place.
 *
 * @category models
 */
export type UploadPiecesInput = Projection.InputOf<typeof UploadPieces>

/**
 * `UploadPieces` on the store `DraftStore` gives, one input a batch.
 * Version 1, the first; a replay over kept markers deletes nothing.
 *
 * @category layers
 */
export const UploadPiecesLive = UploadPieces.toLayer(
  Effect.gen(function* () {
    const store = yield* DraftStore
    const dropOne = Effect.fn("UploadPieces.dropOne")(function* (
      input: UploadPiecesInput
    ): Effect.fn.Return<void, StorageUnavailable> {
      yield* store.dropExpiredUpload({
        place: InputPlace.make({ stream: input.envelope.stream, seq: input.envelope.seq }),
        uploadId: input.key.id,
        organizationId: input.event.organizationId
      })
    }, storageInBackground)
    const write = Effect.fn("UploadPieces.drop")(function* (
      batch: ReadonlyArray<UploadPiecesInput>
    ): Effect.fn.Return<void> {
      yield* Effect.forEach(batch, dropOne, { concurrency: 1, discard: true })
    })
    // Organization departure sweeps the rows and markers together after every model has settled.
    return { write, rewrite: () => Effect.void }
  }),
  { batch: { size: 1 }, version: 1 }
)

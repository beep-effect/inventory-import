/**
 * A blob store in memory behind the `FileBlobTransfer` port, for suites that upload and download through the results
 * backend without a real blob host.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"

import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
import { BlobTransferError } from "@beep/github-actions/BlobTransfer"

/**
 * An in-memory blob store: `blobs` holds the bytes each upload stored, by url, and `transfer` gives, over a
 * filesystem, a transfer whose upload reads the file into `blobs` and whose download writes back what the url holds.
 *
 * **Details**
 *
 * A download of a url nothing was uploaded to fails `DownloadFailed` and names the url. The lookup runs when the
 * download runs, not when it is built, so an upload earlier in the same program is seen.
 *
 * @category constructors
 */
export const memoryFileTransfer = (): {
  readonly blobs: MutableHashMap.MutableHashMap<string, Uint8Array>
  readonly transfer: (fs: FileSystem.FileSystem) => FileBlobTransfer
} => {
  const blobs = MutableHashMap.empty<string, Uint8Array>()
  const transfer = (fs: FileSystem.FileSystem): FileBlobTransfer => ({
    uploadFile: dual(2, (url: string, file: string) =>
      fs.readFile(file).pipe(
        Effect.tap((bytes) => Effect.sync(() => MutableHashMap.set(blobs, url, bytes))),
        Effect.asVoid,
        Effect.mapError((cause) => BlobTransferError.make({ reason: "UploadFailed", cause }))
      )
    ),
    downloadToFile: dual(2, (url: string, file: string) =>
      Effect.suspend(() =>
        blobs.pipe(
          MutableHashMap.get(url),
          O.match({
            onNone: () =>
              Effect.fail(
                BlobTransferError.make({ reason: "DownloadFailed", cause: `nothing was uploaded to ${url}` })
              ),
            onSome: (found) =>
              fs
                .writeFile(file, found)
                .pipe(Effect.mapError((cause) => BlobTransferError.make({ reason: "DownloadFailed", cause })))
          })
        )
      )
    )
  })
  return { blobs, transfer }
}

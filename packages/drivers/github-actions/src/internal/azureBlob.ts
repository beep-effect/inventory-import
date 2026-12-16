/**
 * The package's only Azure blob client: file and in-memory transfers against a signed blob url.
 *
 * **Gotchas**
 *
 * This module owns the package's only Azure blob SDK import. Only the cache, artifact and blob-cache services reach
 * it; light consumers such as ActionOutputs must never link the blob client.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import { BlobClient, BlockBlobClient } from "@azure/storage-blob"

import type { DataBlobTransfer, FileBlobTransfer } from "../BlobTransfer.errors.ts"
import { BlobTransferError } from "../BlobTransfer.errors.ts"

/**
 * File transfers against a signed blob URL, with the block size and concurrency `actions/cache` itself uses: a
 * multi-gigabyte toolchain cache is the normal case, not the exceptional one.
 *
 * **Example** (Reference the file transfer)
 *
 * ```ts
 * import { azureFileTransfer } from "./azureBlob.ts"
 *
 * typeof azureFileTransfer.uploadFile // => "function"
 * ```
 *
 * @category layers
 */
export const azureFileTransfer: FileBlobTransfer = {
  uploadFile: dual(2, (url: string, file: string): Effect.Effect<void, BlobTransferError> =>
    Effect.tryPromise({
      try: () =>
        new BlockBlobClient(url).uploadFile(file, {
          blockSize: 64 * 1024 * 1024,
          concurrency: 8,
          maxSingleShotSize: 128 * 1024 * 1024
        }),
      catch: (cause) => BlobTransferError.make({ reason: "UploadFailed", cause })
    }).pipe(Effect.asVoid)
  ),
  downloadToFile: dual(2, (url: string, file: string): Effect.Effect<void, BlobTransferError> =>
    Effect.tryPromise({
      try: () => new BlobClient(url).downloadToFile(file),
      catch: (cause) => BlobTransferError.make({ reason: "DownloadFailed", cause })
    }).pipe(Effect.asVoid)
  )
}

/**
 * In-memory transfers against a signed blob URL, for payloads small enough to hold whole: the blob store's framed
 * envelopes.
 *
 * **Example** (Reference the data transfer)
 *
 * ```ts
 * import { azureDataTransfer } from "./azureBlob.ts"
 *
 * typeof azureDataTransfer.downloadToBuffer // => "function"
 * ```
 *
 * @category layers
 */
export const azureDataTransfer: DataBlobTransfer = {
  uploadData: dual(2, (url: string, data: Uint8Array): Effect.Effect<void, BlobTransferError> =>
    Effect.tryPromise({
      try: () => new BlockBlobClient(url).uploadData(data),
      catch: (cause) => BlobTransferError.make({ reason: "UploadFailed", cause })
    }).pipe(Effect.asVoid)
  ),
  downloadToBuffer: (url) =>
    Effect.tryPromise({
      try: () => new BlobClient(url).downloadToBuffer(),
      catch: (cause) => BlobTransferError.make({ reason: "DownloadFailed", cause })
    }).pipe(Effect.map((buffer) => new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)))
}

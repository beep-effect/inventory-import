/**
 * The blob transfer contracts the archive-backed services upload and download through.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Which direction of a signed blob transfer failed.
 *
 * **Example** (Recognise a failed upload)
 *
 * ```ts
 * import { BlobTransferDirection } from "@beep/github-actions/BlobTransfer"
 *
 * BlobTransferDirection.is.UploadFailed("UploadFailed") // => true
 * ```
 *
 * @see {@link BlobTransferDirection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const BlobTransferDirection = LiteralKit(["UploadFailed", "DownloadFailed"]).pipe(
  $I.annotate("BlobTransferDirection", { description: "Which direction of a signed blob transfer failed." })
)

export type BlobTransferDirection = typeof BlobTransferDirection.Type

export declare namespace BlobTransferDirection {
  /**
   * {@link BlobTransferDirection} as it is encoded.
   *
   * @see {@link BlobTransferDirection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "UploadFailed" | "DownloadFailed"
}

/**
 * Bytes could not be moved to or from a signed blob url.
 *
 * **Example** (Identify a failed upload)
 *
 * ```ts
 * import { BlobTransferError } from "@beep/github-actions/BlobTransfer"
 *
 * BlobTransferError.make({ reason: "UploadFailed" }).message // => "Could not upload to the signed blob url"
 * ```
 *
 * @see {@link BlobTransferError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class BlobTransferError extends S.TaggedError<BlobTransferError, { readonly brand: unique symbol }>(
  $I.id("BlobTransferError")
)(
  "BlobTransferError",
  {
    reason: BlobTransferDirection.pipe(S.annotateKey({ description: "Which direction failed." })),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Bytes could not be moved to or from a signed blob url." }
) {
  /**
   * Guards whether an unknown value is a {@link BlobTransferError}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Describes whether uploading or downloading the signed blob failed.
   *
   * **Example** (Describe a failed download)
   *
   * ```ts
   * import { BlobTransferError } from "@beep/github-actions/BlobTransfer"
   *
   * BlobTransferError.make({ reason: "DownloadFailed" }).message // => "Could not download from the signed blob url"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return BlobTransferDirection.match(this.reason, {
      UploadFailed: () => "Could not upload to the signed blob url",
      DownloadFailed: () => "Could not download from the signed blob url"
    })
  }
}

export declare namespace BlobTransferError {
  /**
   * {@link BlobTransferError} as it is encoded.
   *
   * @see {@link BlobTransferError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BlobTransferError"
    readonly reason: BlobTransferDirection.Encoded
    readonly cause?: S.Json
  }
}

/**
 * Moving whole files to and from the signed blob url a results-backend RPC hands back.
 *
 * **Details**
 *
 * The seam exists because the *protocol* is what this package owns and the *transport* is not: the Actions results
 * backend answers a Twirp RPC with a pre-signed Azure url, and everything interesting (the RPC sequence, the conflict
 * handling, the retry policy, the version hash) happens on this side of it. Taking the transport as an argument means
 * all of that is exercised by a test rather than described by one, and the Azure client stays confined to the three
 * modules permitted to import it.
 *
 * A url is a plain string on purpose: it is a **credential** (the signature is in the query), and it is never logged,
 * annotated on a span, or carried on an error.
 *
 * @category services
 */
export interface FileBlobTransfer {
  /**
   * Download the url's contents into a file.
   *
   * **Details**
   *
   * Data-first `downloadToFile(url, file)`; data-last `downloadToFile(file)(url)`.
   */
  readonly downloadToFile: {
    /**
     * Data-first: the signed url and the file to write.
     *
     * **Example** (Download a blob into a file)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
     *
     * const transfer: FileBlobTransfer = {
     *   downloadToFile: dual(2, (_url: string, _file: string) => Effect.void),
     *   uploadFile: dual(2, (_url: string, _file: string) => Effect.void)
     * }
     * Effect.isEffect(transfer.downloadToFile("https://blob.example/a", "/tmp/a.zip")) // => true
     * ```
     */
    (url: string, file: string): Effect.Effect<void, BlobTransferError>
    /**
     * Data-last: the file to write, giving a function of the signed url.
     *
     * **Example** (Download a blob into a file in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
     *
     * const transfer: FileBlobTransfer = {
     *   downloadToFile: dual(2, (_url: string, _file: string) => Effect.void),
     *   uploadFile: dual(2, (_url: string, _file: string) => Effect.void)
     * }
     * Effect.isEffect(transfer.downloadToFile("/tmp/a.zip")("https://blob.example/a")) // => true
     * ```
     */
    (file: string): (url: string) => Effect.Effect<void, BlobTransferError>
  }
  /**
   * Upload a file's contents to the url.
   *
   * **Details**
   *
   * Data-first `uploadFile(url, file)`; data-last `uploadFile(file)(url)`.
   */
  readonly uploadFile: {
    /**
     * Data-first: the signed url and the file to read.
     *
     * **Example** (Upload a file to a blob)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
     *
     * const transfer: FileBlobTransfer = {
     *   downloadToFile: dual(2, (_url: string, _file: string) => Effect.void),
     *   uploadFile: dual(2, (_url: string, _file: string) => Effect.void)
     * }
     * Effect.isEffect(transfer.uploadFile("https://blob.example/a", "/tmp/a.zip")) // => true
     * ```
     */
    (url: string, file: string): Effect.Effect<void, BlobTransferError>
    /**
     * Data-last: the file to read, giving a function of the signed url.
     *
     * **Example** (Upload a file to a blob in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
     *
     * const transfer: FileBlobTransfer = {
     *   downloadToFile: dual(2, (_url: string, _file: string) => Effect.void),
     *   uploadFile: dual(2, (_url: string, _file: string) => Effect.void)
     * }
     * Effect.isEffect(transfer.uploadFile("/tmp/a.zip")("https://blob.example/a")) // => true
     * ```
     */
    (file: string): (url: string) => Effect.Effect<void, BlobTransferError>
  }
}

/**
 * Moving in-memory bytes to and from a signed blob url.
 *
 * **Details**
 *
 * The {@link FileBlobTransfer} counterpart for payloads that never touch the filesystem. Split rather than merged
 * because the cache and artifact protocols only ever move files and the blob store only ever moves buffers: a single
 * four-member interface would make every implementation stub two members it can never be asked for.
 *
 * @category services
 */
export interface DataBlobTransfer {
  /** Download the url's contents. */
  readonly downloadToBuffer: (url: string) => Effect.Effect<Uint8Array, BlobTransferError>
  /**
   * Upload bytes to the url.
   *
   * **Details**
   *
   * Data-first `uploadData(url, data)`; data-last `uploadData(data)(url)`.
   */
  readonly uploadData: {
    /**
     * Data-first: the signed url and the bytes.
     *
     * **Example** (Upload bytes to a blob)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { DataBlobTransfer } from "@beep/github-actions/BlobTransfer"
     *
     * const transfer: DataBlobTransfer = {
     *   downloadToBuffer: () => Effect.succeed(new Uint8Array()),
     *   uploadData: dual(2, (_url: string, _data: Uint8Array) => Effect.void)
     * }
     * Effect.isEffect(transfer.uploadData("https://blob.example/a", new Uint8Array([1]))) // => true
     * ```
     */
    (url: string, data: Uint8Array): Effect.Effect<void, BlobTransferError>
    /**
     * Data-last: the bytes, giving a function of the signed url.
     *
     * **Example** (Upload bytes to a blob in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { DataBlobTransfer } from "@beep/github-actions/BlobTransfer"
     *
     * const transfer: DataBlobTransfer = {
     *   downloadToBuffer: () => Effect.succeed(new Uint8Array()),
     *   uploadData: dual(2, (_url: string, _data: Uint8Array) => Effect.void)
     * }
     * Effect.isEffect(transfer.uploadData(new Uint8Array([1]))("https://blob.example/a")) // => true
     * ```
     */
    (data: Uint8Array): (url: string) => Effect.Effect<void, BlobTransferError>
  }
}

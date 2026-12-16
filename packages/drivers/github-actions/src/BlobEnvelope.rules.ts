/**
 * The schema-versioned frame that gives a stored blob a metadata channel.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * Bytes cannot be read as an envelope.
 *
 * **Example** (Inspect the NotABlobEnvelopeError message)
 *
 * ```ts
 * import { NotABlobEnvelopeError } from "@beep/github-actions/BlobEnvelope"
 *
 * NotABlobEnvelopeError.make({}).message // => "Bytes are not an @effected/github-actions blob envelope"
 * ```
 *
 * @see {@link NotABlobEnvelopeError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class NotABlobEnvelopeError extends S.TaggedError<NotABlobEnvelopeError, { readonly brand: unique symbol }>(
  $I.id("NotABlobEnvelopeError")
)(
  "NotABlobEnvelopeError",
  {
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Bytes cannot be read as an envelope." }
) {
  /**
   * Explains that the bytes lack a recognized blob-envelope prefix.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { NotABlobEnvelopeError } from "@beep/github-actions/BlobEnvelope"
   *
   * NotABlobEnvelopeError.make({}).message // => "Bytes are not an @effected/github-actions blob envelope"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return "Bytes are not an @effected/github-actions blob envelope"
  }
}

export declare namespace NotABlobEnvelopeError {
  /**
   * {@link NotABlobEnvelopeError} as it is encoded.
   *
   * @see {@link NotABlobEnvelopeError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotABlobEnvelopeError"
    readonly cause?: S.Json
  }
}

/**
 * The frame ends mid-header or mid-metadata.
 *
 * **Example** (Inspect the TruncatedBlobEnvelopeError message)
 *
 * ```ts
 * import { TruncatedBlobEnvelopeError } from "@beep/github-actions/BlobEnvelope"
 *
 * TruncatedBlobEnvelopeError.make({}).message // => "Blob envelope is truncated"
 * ```
 *
 * @see {@link TruncatedBlobEnvelopeError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class TruncatedBlobEnvelopeError extends S.TaggedError<
  TruncatedBlobEnvelopeError,
  { readonly brand: unique symbol }
>($I.id("TruncatedBlobEnvelopeError"))(
  "TruncatedBlobEnvelopeError",
  {
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "The frame ends mid-header or mid-metadata." }
) {
  /**
   * Explains that the frame ended before its header or metadata was complete.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { TruncatedBlobEnvelopeError } from "@beep/github-actions/BlobEnvelope"
   *
   * TruncatedBlobEnvelopeError.make({}).message // => "Blob envelope is truncated"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return "Blob envelope is truncated"
  }
}

export declare namespace TruncatedBlobEnvelopeError {
  /**
   * {@link TruncatedBlobEnvelopeError} as it is encoded.
   *
   * @see {@link TruncatedBlobEnvelopeError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TruncatedBlobEnvelopeError"
    readonly cause?: S.Json
  }
}

/**
 * The envelope came from a newer revision of the format.
 *
 * **Example** (Inspect the UnsupportedBlobEnvelopeVersionError message)
 *
 * ```ts
 * import { UnsupportedBlobEnvelopeVersionError } from "@beep/github-actions/BlobEnvelope"
 *
 * UnsupportedBlobEnvelopeVersionError.make({ version: 2 }).message // => "Blob envelope version 2 is not supported"
 * ```
 *
 * @see {@link UnsupportedBlobEnvelopeVersionError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class UnsupportedBlobEnvelopeVersionError extends S.TaggedError<
  UnsupportedBlobEnvelopeVersionError,
  { readonly brand: unique symbol }
>($I.id("UnsupportedBlobEnvelopeVersionError"))(
  "UnsupportedBlobEnvelopeVersionError",
  {
    version: S.Finite.pipe(S.annotateKey({ description: "The envelope version found." })),
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "The envelope came from a newer revision of the format." }
) {
  /**
   * Reports the unsupported envelope version found in the frame.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { UnsupportedBlobEnvelopeVersionError } from "@beep/github-actions/BlobEnvelope"
   *
   * UnsupportedBlobEnvelopeVersionError.make({ version: 2 }).message // => "Blob envelope version 2 is not supported"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `Blob envelope version ${this.version} is not supported`
  }
}

export declare namespace UnsupportedBlobEnvelopeVersionError {
  /**
   * {@link UnsupportedBlobEnvelopeVersionError} as it is encoded.
   *
   * @see {@link UnsupportedBlobEnvelopeVersionError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnsupportedBlobEnvelopeVersionError"
    readonly version: number
    readonly cause?: S.Json
  }
}

/**
 * Well-framed metadata does not satisfy the caller's schema.
 *
 * **Example** (Inspect the BlobMetadataDecodeError message)
 *
 * ```ts
 * import { BlobMetadataDecodeError } from "@beep/github-actions/BlobEnvelope"
 *
 * BlobMetadataDecodeError.make({}).message // => "Blob envelope metadata did not satisfy the schema"
 * ```
 *
 * @see {@link BlobMetadataDecodeError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class BlobMetadataDecodeError extends S.TaggedError<BlobMetadataDecodeError, { readonly brand: unique symbol }>(
  $I.id("BlobMetadataDecodeError")
)(
  "BlobMetadataDecodeError",
  {
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Well-framed metadata does not satisfy the caller's schema." }
) {
  /**
   * Explains that the stored metadata failed the caller's schema.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { BlobMetadataDecodeError } from "@beep/github-actions/BlobEnvelope"
   *
   * BlobMetadataDecodeError.make({}).message // => "Blob envelope metadata did not satisfy the schema"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return "Blob envelope metadata did not satisfy the schema"
  }
}

export declare namespace BlobMetadataDecodeError {
  /**
   * {@link BlobMetadataDecodeError} as it is encoded.
   *
   * @see {@link BlobMetadataDecodeError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BlobMetadataDecodeError"
    readonly cause?: S.Json
  }
}

/**
 * The value being stored does not satisfy its schema.
 *
 * **Example** (Inspect the BlobMetadataEncodeError message)
 *
 * ```ts
 * import { BlobMetadataEncodeError } from "@beep/github-actions/BlobEnvelope"
 *
 * BlobMetadataEncodeError.make({}).message // => "Blob metadata could not be encoded"
 * ```
 *
 * @see {@link BlobMetadataEncodeError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class BlobMetadataEncodeError extends S.TaggedError<BlobMetadataEncodeError, { readonly brand: unique symbol }>(
  $I.id("BlobMetadataEncodeError")
)(
  "BlobMetadataEncodeError",
  {
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "The value being stored does not satisfy its schema." }
) {
  /**
   * Explains that metadata could not be encoded for storage.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { BlobMetadataEncodeError } from "@beep/github-actions/BlobEnvelope"
   *
   * BlobMetadataEncodeError.make({}).message // => "Blob metadata could not be encoded"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return "Blob metadata could not be encoded"
  }
}

export declare namespace BlobMetadataEncodeError {
  /**
   * {@link BlobMetadataEncodeError} as it is encoded.
   *
   * @see {@link BlobMetadataEncodeError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BlobMetadataEncodeError"
    readonly cause?: S.Json
  }
}

/**
 * Anything that can go wrong reading or writing a blob envelope.
 *
 * **Details**
 *
 * **One class per failure, rather than one class with a `reason` field.** Each member carries exactly the fields its
 * own message needs (the version is required on the one member that reports it), so a value short a field is a
 * compile error rather than a message reading `"undefined"`.
 *
 * @category errors
 */
export type BlobEnvelopeError =
  | NotABlobEnvelopeError
  | TruncatedBlobEnvelopeError
  | UnsupportedBlobEnvelopeVersionError
  | BlobMetadataDecodeError
  | BlobMetadataEncodeError

/**
 * A blob read back from its frame: the caller's metadata and a copy of the body.
 *
 * @category models
 */
export interface UnframedBlob<A> {
  /** The caller's own metadata, decoded through the caller's own schema. */
  readonly metadata: A
  /** The payload, copied out of the frame. */
  readonly body: Uint8Array
}

const MAGIC = Uint8Array.from([0x45, 0x46, 0x42, 0x53])

const VERSION = 1

const HEADER_BYTES = MAGIC.length + 1 + 4

const hasMagic = (bytes: Uint8Array): boolean =>
  bytes.length >= MAGIC.length && MAGIC.every((byte, index) => bytes[index] === byte)

/**
 * The schema-versioned frame that gives a stored blob a **metadata channel**.
 *
 * **Details**
 *
 * Layout:
 *
 * `[4B magic "EFBS"][1B version][4B metadata length, big-endian][metadata JSON][body]`
 *
 * Three properties earn the format:
 *
 * - **The magic prefix makes an unframed blob legible.** Raw, unframed bytes decode as {@link NotABlobEnvelopeError}
 *   rather than as garbage metadata, so a store holding entries written without an envelope produces a clean miss
 *   instead of a corrupt read.
 * - **The version lives in the blob, not in the key.** A format revision is detected on read and reported typed
 *   ({@link UnsupportedBlobEnvelopeVersionError}), so **keys stay stable** and old entries age out naturally rather
 *   than needing a `v2/...` key prefix.
 * - **The metadata is the caller's own schema.** This module owns *framing*; the caller owns *meaning*. Fields like a
 *   cache tag or a duration are schema fields, not bytes at fixed offsets in a private codec.
 *
 * **Pure**: `Result`-returning, no IO, no service. The framing is testable from a byte array, which is the point.
 *
 * **Example** (Encode and decode a blob with typed metadata)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * import { BlobEnvelope } from "@beep/github-actions/BlobEnvelope"
 *
 * const framed = BlobEnvelope.encodeResult("v1", new Uint8Array([1, 2, 3]), S.String)
 * const read = Result.flatMap(framed, BlobEnvelope.decodeResult(S.String))
 * Result.isSuccess(read) // => true
 * ```
 *
 * @category converting
 */
export class BlobEnvelope {
  private constructor() {}

  /**
   * The envelope version this build writes and accepts.
   *
   * **Example** (Inspect the accepted envelope version)
   *
   * ```ts
   * import { BlobEnvelope } from "@beep/github-actions/BlobEnvelope"
   *
   * BlobEnvelope.version // => 1
   * ```
   *
   * @category constants
   */
  static readonly version: number = VERSION

  /**
   * Frame metadata and a body into a single blob.
   *
   * **Details**
   *
   * Answers the framed bytes, or a {@link BlobMetadataEncodeError} when `metadata` does not satisfy `schema`.
   * Data-first `encodeResult(metadata, body, schema)`; data-last `encodeResult(body, schema)(metadata)`.
   *
   * @category converting
   */
  static readonly encodeResult: {
    /**
     * Data-first: the metadata, the body and the metadata's schema.
     *
     * **Example** (Frame typed metadata and payload bytes)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     *
     * import { BlobEnvelope } from "@beep/github-actions/BlobEnvelope"
     *
     * Result.isSuccess(BlobEnvelope.encodeResult("v1", new Uint8Array([1, 2, 3]), S.String)) // => true
     * ```
     */
    <A, I>(metadata: A, body: Uint8Array, schema: S.Codec<A, I>): Result.Result<Uint8Array, BlobEnvelopeError>
    /**
     * Data-last: the body and the schema, giving a function of the metadata.
     *
     * **Example** (Frame metadata in a pipe)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     *
     * import { BlobEnvelope } from "@beep/github-actions/BlobEnvelope"
     *
     * Result.isSuccess(BlobEnvelope.encodeResult(new Uint8Array([1]), S.String)("v1")) // => true
     * ```
     */
    <A, I>(body: Uint8Array, schema: S.Codec<A, I>): (metadata: A) => Result.Result<Uint8Array, BlobEnvelopeError>
  } = dual(
    3,
    <A, I>(metadata: A, body: Uint8Array, schema: S.Codec<A, I>): Result.Result<Uint8Array, BlobEnvelopeError> => {
      const encoded = S.encodeUnknownResult(S.fromJsonString(schema))(metadata)
      if (Result.isFailure(encoded)) {
        return Result.fail(BlobMetadataEncodeError.make({ cause: encoded.failure }))
      }
      const decoded = S.decodeResult(S.fromJsonString(schema))(encoded.success)
      if (Result.isFailure(decoded)) {
        return Result.fail(BlobMetadataEncodeError.make({ cause: decoded.failure }))
      }
      const metaBytes = new TextEncoder().encode(encoded.success)
      const out = new Uint8Array(HEADER_BYTES + metaBytes.length + body.length)
      out.set(MAGIC, 0)
      out.set([VERSION], MAGIC.length)
      new DataView(out.buffer).setUint32(MAGIC.length + 1, metaBytes.length, false)
      out.set(metaBytes, HEADER_BYTES)
      out.set(body, HEADER_BYTES + metaBytes.length)
      return Result.succeed(out)
    }
  )

  /**
   * Read a framed blob back into its metadata and body.
   *
   * **Details**
   *
   * Answers the decoded metadata and a copy of the body, or a {@link BlobEnvelopeError}:
   * {@link NotABlobEnvelopeError} for unframed bytes, {@link TruncatedBlobEnvelopeError},
   * {@link UnsupportedBlobEnvelopeVersionError}, or {@link BlobMetadataDecodeError} when the metadata fails `schema`.
   * Data-first `decodeResult(bytes, schema)`; data-last `decodeResult(schema)(bytes)`.
   *
   * **Gotchas**
   *
   * The decoded body is copied explicitly. `Buffer.slice` returns a view, so delegating to an input slice would let a
   * caller mutate the original frame through the returned body.
   *
   * @category converting
   */
  static readonly decodeResult: {
    /**
     * Data-first: the framed bytes and the metadata's schema.
     *
     * **Example** (Recover metadata from a framed blob)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     *
     * import { BlobEnvelope } from "@beep/github-actions/BlobEnvelope"
     *
     * const framed = BlobEnvelope.encodeResult("v1", new Uint8Array([1, 2, 3]), S.String)
     * const decoded = Result.flatMap(framed, (bytes) => BlobEnvelope.decodeResult(bytes, S.String))
     * Result.isSuccess(decoded) // => true
     * ```
     */
    <A, I>(bytes: Uint8Array, schema: S.Codec<A, I>): Result.Result<UnframedBlob<A>, BlobEnvelopeError>
    /**
     * Data-last: the metadata's schema, giving a function of the framed bytes.
     *
     * **Example** (Recover metadata in a pipe)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import * as S from "effect/Schema"
     *
     * import { BlobEnvelope } from "@beep/github-actions/BlobEnvelope"
     *
     * const framed = BlobEnvelope.encodeResult("v1", new Uint8Array([1, 2, 3]), S.String)
     * framed.pipe(Result.flatMap(BlobEnvelope.decodeResult(S.String)), Result.isSuccess) // => true
     * ```
     */
    <A, I>(schema: S.Codec<A, I>): (bytes: Uint8Array) => Result.Result<UnframedBlob<A>, BlobEnvelopeError>
  } = dual(2, <A, I>(bytes: Uint8Array, schema: S.Codec<A, I>): Result.Result<UnframedBlob<A>, BlobEnvelopeError> => {
    if (!hasMagic(bytes)) {
      return Result.fail(NotABlobEnvelopeError.make({}))
    }
    if (bytes.length < HEADER_BYTES) {
      return Result.fail(TruncatedBlobEnvelopeError.make({}))
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset)
    const version = view.getUint8(MAGIC.length)
    if (version !== VERSION) {
      return Result.fail(UnsupportedBlobEnvelopeVersionError.make({ version }))
    }
    const metaLength = view.getUint32(MAGIC.length + 1, false)
    if (bytes.length < HEADER_BYTES + metaLength) {
      return Result.fail(TruncatedBlobEnvelopeError.make({}))
    }
    const metaText = new TextDecoder().decode(bytes.subarray(HEADER_BYTES, HEADER_BYTES + metaLength))
    const decoded = S.decodeResult(S.fromJsonString(schema))(metaText)
    if (Result.isFailure(decoded)) {
      return Result.fail(BlobMetadataDecodeError.make({ cause: decoded.failure }))
    }
    return Result.succeed({
      metadata: decoded.success,
      body: Uint8Array.from(bytes.subarray(HEADER_BYTES + metaLength))
    })
  })
}

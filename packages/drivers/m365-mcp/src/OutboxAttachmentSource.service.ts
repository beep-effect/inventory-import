/**
 * The local attachment source of the Microsoft 365 outbox server.
 *
 * **Details**
 *
 * A session names attachments by absolute path. Every path is resolved through its symlinks and must land on a
 * regular file under one of the configured roots, so a session that has read an untrusted document cannot be talked
 * into attaching an arbitrary private file. All paths are checked before any file is read, and all files are read
 * before any Graph call.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import catalog from "mime-db/db.json" with { type: "json" }

import { FileType } from "@beep/schema/FileType"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { PosInt } from "@beep/schema/PosInt"
import { Sha256Hex } from "@beep/schema/Sha256"

import { $I } from "./internal/identity.ts"
import { lowerCased, textOrEmpty } from "./internal/outboxFields.ts"

const FALLBACK_CONTENT_TYPE = "application/octet-stream"
const ROOT_DIRECTORY_MODE = 0o700

/**
 * Why the outbox attachment source refused a path or a list of paths.
 *
 * **Example** (Guarding an attachment refusal reason)
 *
 * ```ts
 * import { OutboxAttachmentErrorReason } from "@beep/m365-mcp/OutboxAttachmentSource"
 *
 * OutboxAttachmentErrorReason.is.OutsideRoots("OutsideRoots")
 * // => true
 * ```
 *
 * @see {@link OutboxAttachmentErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export const OutboxAttachmentErrorReason = LiteralKit([
  "NotAbsolute",
  "OutsideRoots",
  "NotAFile",
  "Empty",
  "TooLarge",
  "TooMany",
  "TotalTooLarge",
  "Unreadable"
]).pipe(
  $I.annotate("OutboxAttachmentErrorReason", {
    description: "Why the outbox attachment source refused a path or a list of paths."
  })
)

export type OutboxAttachmentErrorReason = typeof OutboxAttachmentErrorReason.Type

export declare namespace OutboxAttachmentErrorReason {
  /**
   * Encoded representation of {@link OutboxAttachmentErrorReason}.
   *
   * @see {@link OutboxAttachmentErrorReason} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export type Encoded =
    | "NotAbsolute"
    | "OutsideRoots"
    | "NotAFile"
    | "Empty"
    | "TooLarge"
    | "TooMany"
    | "TotalTooLarge"
    | "Unreadable"
}

/**
 * Typed refusal raised by the outbox attachment source.
 *
 * **Details**
 *
 * The message may name the offending path, which is the caller's own input. Spans never carry it.
 *
 * **Example** (Constructing an attachment refusal)
 *
 * ```ts
 * import { OutboxAttachmentError } from "@beep/m365-mcp/OutboxAttachmentSource"
 *
 * OutboxAttachmentError.make({ message: "Attachment path is not absolute: notes.pdf", reason: "NotAbsolute" }).reason
 * // => "NotAbsolute"
 * ```
 *
 * @see {@link OutboxAttachmentError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OutboxAttachmentError extends S.TaggedError<OutboxAttachmentError, { readonly brand: unique symbol }>(
  $I.id("OutboxAttachmentError")
)(
  "OutboxAttachmentError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Human-readable refusal; may name the caller's own path." })),
    reason: OutboxAttachmentErrorReason.pipe(S.annotateKey({ description: "Stable refusal category." }))
  },
  { description: "Typed refusal raised by the outbox attachment source." }
) {}

export declare namespace OutboxAttachmentError {
  /**
   * Encoded representation of {@link OutboxAttachmentError}.
   *
   * @see {@link OutboxAttachmentError} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export interface Encoded {
    readonly _tag: "OutboxAttachmentError"
    readonly message: string
    readonly reason: OutboxAttachmentErrorReason.Encoded
  }
}

/**
 * Name, size and SHA-256 digest of one attached file.
 *
 * **Details**
 *
 * These three values are what the server records when it attaches a file and what a send expectation restates.
 *
 * **Example** (Describing an attached file)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { OutboxAttachmentDigest } from "@beep/m365-mcp/OutboxAttachmentSource"
 * import { Sha256Hex } from "@beep/schema/Sha256"
 *
 * OutboxAttachmentDigest.make({ name: "receipt.pdf", sha256: Sha256Hex.make(Str.repeat("0", 64)), size: 4 }).name
 * // => "receipt.pdf"
 * ```
 *
 * @see {@link OutboxAttachmentDigest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxAttachmentDigest extends S.Opaque<OutboxAttachmentDigest, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "Attachment file name." })),
    sha256: Sha256Hex.pipe(S.annotateKey({ description: "Lowercase hex SHA-256 digest of the attached bytes." })),
    size: S.Natural.pipe(S.annotateKey({ description: "Attachment size in bytes." }))
  }).pipe($I.annotate("OutboxAttachmentDigest", { description: "Name, size and SHA-256 digest of one attached file." }))
) {}

export declare namespace OutboxAttachmentDigest {
  /**
   * Encoded representation of {@link OutboxAttachmentDigest}.
   *
   * @see {@link OutboxAttachmentDigest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly sha256: string
    readonly size: number
  }
}

/**
 * One local file read and hashed for attaching.
 *
 * **Example** (Constructing a resolved attachment)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { OutboxAttachment } from "@beep/m365-mcp/OutboxAttachmentSource"
 * import { Sha256Hex } from "@beep/schema/Sha256"
 *
 * OutboxAttachment.make({
 *   content: new Uint8Array([37, 80, 68, 70]),
 *   contentType: "application/pdf",
 *   name: "receipt.pdf",
 *   sha256: Sha256Hex.make(Str.repeat("0", 64)),
 *   size: 4
 * }).digest.size
 * // => 4
 * ```
 *
 * @see {@link OutboxAttachment.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxAttachment extends S.Class<OutboxAttachment, { readonly brand: unique symbol }>(
  $I.id("OutboxAttachment")
)(
  {
    content: S.Uint8Array.pipe(S.annotateKey({ description: "File bytes (never logged)." })),
    contentType: S.NonEmptyString.pipe(
      S.annotateKey({ description: "MIME type by file extension; `application/octet-stream` when unknown." })
    ),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "File base name." })),
    sha256: Sha256Hex.pipe(S.annotateKey({ description: "Lowercase hex SHA-256 digest of the bytes." })),
    size: S.Natural.pipe(S.annotateKey({ description: "File size in bytes." }))
  },
  { description: "One local file read and hashed for attaching." }
) {
  /**
   * The name, size and digest of this attachment, without its bytes.
   *
   * @category getters
   */
  get digest(): OutboxAttachmentDigest {
    return OutboxAttachmentDigest.make({ name: this.name, sha256: this.sha256, size: this.size })
  }
}

export declare namespace OutboxAttachment {
  /**
   * Encoded representation of {@link OutboxAttachment}.
   *
   * @see {@link OutboxAttachment} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly content: Uint8Array
    readonly contentType: string
    readonly name: string
    readonly sha256: string
    readonly size: number
  }
}

/**
 * The default largest single attachment, and the default largest attachment total per message, in bytes (25 MiB).
 *
 * **Example** (Reading the default size limit)
 *
 * ```ts
 * import { OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES } from "@beep/m365-mcp/OutboxAttachmentSource"
 *
 * OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES
 * // => 26214400
 * ```
 *
 * @category constants
 */
export const OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES: number = 25 * 1024 * 1024

/**
 * The default largest number of attachments on one message.
 *
 * **Example** (Reading the default count limit)
 *
 * ```ts
 * import { OUTBOX_DEFAULT_MAX_ATTACHMENTS } from "@beep/m365-mcp/OutboxAttachmentSource"
 *
 * OUTBOX_DEFAULT_MAX_ATTACHMENTS
 * // => 20
 * ```
 *
 * @category constants
 */
export const OUTBOX_DEFAULT_MAX_ATTACHMENTS: number = 20

/**
 * Attachment roots and size limits of the outbox attachment source.
 *
 * **Example** (Allowing one staging directory)
 *
 * ```ts
 * import { OutboxAttachmentPolicy } from "@beep/m365-mcp/OutboxAttachmentSource"
 *
 * OutboxAttachmentPolicy.make({ roots: ["/srv/outbox-staging"] }).maxAttachments
 * // => 20
 * ```
 *
 * @see {@link OutboxAttachmentPolicy.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxAttachmentPolicy extends S.Opaque<OutboxAttachmentPolicy, { readonly brand: unique symbol }>()(
  S.Struct({
    createMissingRoots: S.Boolean.pipe(
      S.annotateKey({
        description: "Create a missing root (mode 0700) instead of failing; used only for the default staging root."
      }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    maxAttachmentBytes: PosInt.pipe(
      S.annotateKey({ description: "Largest single attachment in bytes." }),
      S.withConstructorDefault(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES)),
      S.withDecodingDefaultTypeKey(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES))
    ),
    maxAttachments: PosInt.pipe(
      S.annotateKey({ description: "Largest number of attachments on one message." }),
      S.withConstructorDefault(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENTS)),
      S.withDecodingDefaultTypeKey(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENTS))
    ),
    maxMessageAttachmentBytes: PosInt.pipe(
      S.annotateKey({ description: "Largest total attachment size on one message, in bytes." }),
      S.withConstructorDefault(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES)),
      S.withDecodingDefaultTypeKey(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES))
    ),
    roots: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Absolute directories attachments may be read from." })
    )
  }).pipe(
    $I.annotate("OutboxAttachmentPolicy", {
      description: "Attachment roots and size limits of the outbox attachment source."
    })
  )
) {
  /**
   * Decode an unknown value into an attachment policy, failing with the schema's issue.
   *
   * **Example** (Decoding a policy)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { OutboxAttachmentPolicy } from "@beep/m365-mcp/OutboxAttachmentSource"
   *
   * const policy = Effect.runSync(
   *   OutboxAttachmentPolicy.decodeUnknownEffect({
   *     createMissingRoots: false,
   *     maxAttachmentBytes: 1_048_576,
   *     maxAttachments: 3,
   *     maxMessageAttachmentBytes: 3_145_728,
   *     roots: ["/srv/outbox"]
   *   })
   * )
   * policy.maxAttachments
   * // => 3
   * ```
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace OutboxAttachmentPolicy {
  /**
   * Encoded representation of {@link OutboxAttachmentPolicy}.
   *
   * @see {@link OutboxAttachmentPolicy} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly createMissingRoots?: boolean
    readonly maxAttachmentBytes?: number
    readonly maxAttachments?: number
    readonly maxMessageAttachmentBytes?: number
    readonly roots: readonly [string, ...ReadonlyArray<string>]
  }
}

/**
 * The {@link OutboxAttachmentSource} service shape.
 *
 * @category services
 */
export interface OutboxAttachmentSourceShape {
  /**
   * Check every path against the roots and limits, then read and hash each file, in the order given.
   */
  readonly resolve: (
    paths: ReadonlyArray<string>
  ) => Effect.Effect<ReadonlyArray<OutboxAttachment>, OutboxAttachmentError>
}

// What mime-db records of one media type; its source and its extensions are what is read.
type MimeCatalogEntry = {
  readonly charset?: string
  readonly compressible?: boolean
  readonly extensions?: ReadonlyArray<string>
  readonly source?: string
}

const mimeCatalog: R.ReadonlyRecord<string, MimeCatalogEntry> = catalog

// mime-db's sources from least to most preferred; a media type with no source ranks between apache and iana.
const SOURCE_PREFERENCE: ReadonlyArray<string> = ["nginx", "apache", "", "iana"]

const sourceRank = (source: O.Option<string>): number => {
  const name = textOrEmpty(source)
  return A.length(A.takeWhile(SOURCE_PREFERENCE, (preferred) => preferred !== name))
}

// One media type chosen for an extension, with the rank of its source.
type MimeChoice = readonly [mediaType: string, rank: number]

// An extension keeps the media type it holds unless that is application/octet-stream, or the newcomer's source ranks
// higher, or ranks the same and the held type is not under application/.
const keepsHeld = (contest: { readonly held: MimeChoice; readonly rank: number }): boolean => {
  const [heldType, heldRank] = contest.held
  return (
    heldType !== FALLBACK_CONTENT_TYPE &&
    (heldRank > contest.rank || (heldRank === contest.rank && Str.startsWith("application/")(heldType)))
  )
}

const MIME_BY_EXTENSION: HashMap.HashMap<string, MimeChoice> = A.reduce(
  R.toEntries(mimeCatalog),
  HashMap.empty<string, MimeChoice>(),
  (table, [mediaType, entry]) => {
    const rank = sourceRank(O.fromUndefinedOr(entry.source))
    const choice: MimeChoice = [mediaType, rank]
    return O.fromUndefinedOr(entry.extensions).pipe(
      O.toArray,
      A.flatten,
      A.reduce(table, (byExtension, extension) => {
        const kept = byExtension.pipe(
          HashMap.get(extension),
          O.match({
            onNone: () => choice,
            onSome: (held) => (keepsHeld({ held, rank }) ? held : choice)
          })
        )
        return HashMap.set(byExtension, extension, kept)
      })
    )
  }
)

const refusal = (refused: {
  readonly reason: OutboxAttachmentErrorReason
  readonly message: string
}): OutboxAttachmentError => OutboxAttachmentError.make(refused)

const refuse = (refused: {
  readonly reason: OutboxAttachmentErrorReason
  readonly message: string
}): Effect.Effect<never, OutboxAttachmentError> => Effect.fail(refusal(refused))

const totalSize = (sizes: ReadonlyArray<number>): number => Num.sumAll(sizes)

// A file found under a root: the path the caller named, its real path and its size.
type LocatedFile = { readonly candidate: string; readonly real: string; readonly size: number }

const makeSource = Effect.fnUntraced(function* (
  policy: OutboxAttachmentPolicy
): Effect.fn.Return<
  OutboxAttachmentSourceShape,
  OutboxAttachmentError,
  FileSystem.FileSystem | Path.Path | Digest.Digest
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const crypto = yield* Digest.Digest

  // The content type of a file name, by its extension as mime-db names it.
  const contentTypeOf = (name: string): string => {
    const extension = Str.slice(1)(lowerCased(path.extname(`x.${name}`)))
    return MIME_BY_EXTENSION.pipe(
      HashMap.get(extension),
      O.match({
        onNone: () => FALLBACK_CONTENT_TYPE,
        onSome: ([mediaType]) => mediaType
      })
    )
  }

  const realRoot = Effect.fnUntraced(function* (root: string): Effect.fn.Return<string, OutboxAttachmentError> {
    if (!path.isAbsolute(root)) {
      return yield* refuse({ message: `Attachment root is not absolute: ${root}`, reason: "NotAbsolute" })
    }
    if (policy.createMissingRoots) {
      yield* fs
        .makeDirectory(root, { mode: ROOT_DIRECTORY_MODE, recursive: true })
        .pipe(
          Effect.mapError(() =>
            refusal({ message: `Attachment root cannot be created: ${root}`, reason: "Unreadable" })
          )
        )
    }
    const real = yield* fs
      .realPath(root)
      .pipe(
        Effect.mapError(() =>
          refusal({ message: `Attachment root does not exist or cannot be read: ${root}`, reason: "Unreadable" })
        )
      )
    const info = yield* fs
      .stat(real)
      .pipe(
        Effect.mapError(() => refusal({ message: `Attachment root cannot be read: ${root}`, reason: "Unreadable" }))
      )
    return FileType.is.Directory(info.type)
      ? real
      : yield* refuse({ message: `Attachment root is not a directory: ${root}`, reason: "NotAFile" })
  })

  const roots = yield* Effect.forEach(policy.roots, realRoot, { concurrency: 1 })

  const isSegmentWiseUnderRoot =
    (real: string) =>
    (root: string): boolean => {
      const relative = path.relative(root, real)
      return (
        Str.isNonEmpty(relative) &&
        relative !== ".." &&
        !Str.startsWith(`..${path.sep}`)(relative) &&
        !path.isAbsolute(relative)
      )
    }

  const locate = Effect.fnUntraced(function* (candidate: string): Effect.fn.Return<LocatedFile, OutboxAttachmentError> {
    if (!path.isAbsolute(candidate)) {
      return yield* refuse({ message: `Attachment path is not absolute: ${candidate}`, reason: "NotAbsolute" })
    }
    const real = yield* fs
      .realPath(candidate)
      .pipe(
        Effect.mapError(() =>
          refusal({ message: `Attachment does not exist or cannot be read: ${candidate}`, reason: "Unreadable" })
        )
      )
    if (!A.some(roots, isSegmentWiseUnderRoot(real))) {
      return yield* refuse({
        message: `Attachment is outside the configured attachment roots: ${candidate}`,
        reason: "OutsideRoots"
      })
    }
    const info = yield* fs
      .stat(real)
      .pipe(
        Effect.mapError(() => refusal({ message: `Attachment cannot be read: ${candidate}`, reason: "Unreadable" }))
      )
    if (!FileType.is.File(info.type)) {
      return yield* refuse({ message: `Attachment is not a regular file: ${candidate}`, reason: "NotAFile" })
    }
    const size = Number(ByteSize.toBigInt(info.size))
    if (size === 0) {
      return yield* refuse({ message: `Attachment is empty: ${candidate}`, reason: "Empty" })
    }
    if (size > policy.maxAttachmentBytes) {
      return yield* refuse({
        message: `Attachment is ${size} bytes, over the ${policy.maxAttachmentBytes}-byte limit: ${candidate}`,
        reason: "TooLarge"
      })
    }
    return { candidate, real, size }
  })

  const read = Effect.fnUntraced(function* (
    located: LocatedFile
  ): Effect.fn.Return<OutboxAttachment, OutboxAttachmentError> {
    const content = yield* fs
      .readFile(located.real)
      .pipe(
        Effect.mapError(() =>
          refusal({ message: `Attachment cannot be read: ${located.candidate}`, reason: "Unreadable" })
        )
      )
    if (content.byteLength === 0 || content.byteLength > policy.maxAttachmentBytes) {
      return yield* refuse({
        message: `Attachment changed size while it was read: ${located.candidate}`,
        reason: "TooLarge"
      })
    }
    const digest = yield* crypto.digestHex(Digest.sha256, content)
    const name = path.basename(located.real)
    return OutboxAttachment.make({
      content,
      contentType: contentTypeOf(name),
      name,
      sha256: Sha256Hex.make(digest),
      size: content.byteLength
    })
  })

  const resolve: OutboxAttachmentSourceShape["resolve"] = Effect.fn("OutboxAttachmentSource.resolve")(function* (
    paths: ReadonlyArray<string>
  ): Effect.fn.Return<ReadonlyArray<OutboxAttachment>, OutboxAttachmentError> {
    if (A.length(paths) > policy.maxAttachments) {
      return yield* refuse({
        message: `${A.length(paths)} attachments were named; the limit is ${policy.maxAttachments}.`,
        reason: "TooMany"
      })
    }
    const located = yield* Effect.forEach(paths, locate, { concurrency: 1 })
    const total = totalSize(A.map(located, (file) => file.size))
    if (total > policy.maxMessageAttachmentBytes) {
      return yield* refuse({
        message: `Attachments total ${total} bytes, over the ${policy.maxMessageAttachmentBytes}-byte message limit.`,
        reason: "TotalTooLarge"
      })
    }
    const attachments = yield* Effect.forEach(located, read, { concurrency: 1 })
    const readTotal = totalSize(A.map(attachments, (attachment) => attachment.size))
    return readTotal > policy.maxMessageAttachmentBytes
      ? yield* refuse({ message: "Attachments changed size while they were read.", reason: "TotalTooLarge" })
      : attachments
  })

  return OutboxAttachmentSource.of({ resolve })
})

/**
 * Reads, bounds and hashes local attachment files for the outbox server.
 *
 * **Example** (Building the attachment source layer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { OutboxAttachmentPolicy, OutboxAttachmentSource } from "@beep/m365-mcp/OutboxAttachmentSource"
 *
 * Layer.isLayer(OutboxAttachmentSource.layer(OutboxAttachmentPolicy.make({ roots: ["/srv/outbox-staging"] })))
 * // => true
 * ```
 *
 * @category services
 */
export class OutboxAttachmentSource extends Context.Service<OutboxAttachmentSource, OutboxAttachmentSourceShape>()(
  $I.id("OutboxAttachmentSource")
) {
  /**
   * The attachment source for a policy.
   *
   * **Details**
   *
   * Every root is resolved through its symlinks when the layer is built. A root that is missing, unreadable or not a
   * directory fails the layer, so the server does not start with a root it cannot enforce. A file's content type is
   * read from its extension through mime-db, and is `application/octet-stream` when the extension is unknown.
   *
   * **Example** (Building the layer for one root)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { OutboxAttachmentPolicy, OutboxAttachmentSource } from "@beep/m365-mcp/OutboxAttachmentSource"
   *
   * Layer.isLayer(OutboxAttachmentSource.layer(OutboxAttachmentPolicy.make({ roots: ["/srv/outbox-staging"] })))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layer = (
    policy: OutboxAttachmentPolicy
  ): Layer.Layer<OutboxAttachmentSource, OutboxAttachmentError, FileSystem.FileSystem | Path.Path | Digest.Digest> =>
    Layer.effect(OutboxAttachmentSource, makeSource(policy))
}

/**
 * Summaries of the attachments a draft actually stores.
 *
 * **Details**
 *
 * The size Graph reports for an attachment includes storage overhead and is not the length of the uploaded bytes,
 * and the ids Graph returns from an upload and from a listing are not a reliable join. So the outbox never trusts a
 * record of what it uploaded: it downloads each stored attachment and takes the name Graph stores, the length of the
 * downloaded bytes and their SHA-256 digest. That also covers an attachment added in Outlook.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import {
  GraphPathSegment,
  M365,
  M365DownloadMessageAttachmentRequest,
  M365ListMessageAttachmentsRequest
} from "@beep/m365/M365"
import type { M365Error } from "@beep/m365/M365Error"
import type { GraphAttachment } from "@beep/m365/M365Graph"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { PosInt } from "@beep/schema/PosInt"
import { Sha256Hex } from "@beep/schema/Sha256"

import { OutboxAttachmentDigest } from "./OutboxAttachmentSource.service.ts"
import { $I } from "./internal/identity.ts"
import { textOrEmpty } from "./internal/outboxFields.ts"

// literal-case: the OData type Graph gives a plain file attachment, compared as Graph sends it.
const FILE_ATTACHMENT_ODATA_TYPE = "#microsoft.graph.fileAttachment"

/**
 * Why the stored attachments of a draft could not be summarized.
 *
 * **Example** (Guarding a stored-attachment failure reason)
 *
 * ```ts
 * import { OutboxStoredAttachmentErrorReason } from "@beep/m365-mcp/OutboxStoredAttachments"
 *
 * OutboxStoredAttachmentErrorReason.is.TooMany("TooMany")
 * // => true
 * ```
 *
 * @see {@link OutboxStoredAttachmentErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export const OutboxStoredAttachmentErrorReason = LiteralKit(["Unsupported", "TooMany", "TooLarge", "Unreadable"]).pipe(
  $I.annotate("OutboxStoredAttachmentErrorReason", {
    description: "Why the stored attachments of a draft could not be summarized."
  })
)

export type OutboxStoredAttachmentErrorReason = typeof OutboxStoredAttachmentErrorReason.Type

export declare namespace OutboxStoredAttachmentErrorReason {
  /**
   * Encoded representation of {@link OutboxStoredAttachmentErrorReason}.
   *
   * @see {@link OutboxStoredAttachmentErrorReason} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export type Encoded = "Unsupported" | "TooMany" | "TooLarge" | "Unreadable"
}

/**
 * Typed failure to summarize the stored attachments of a draft.
 *
 * **Details**
 *
 * `count` is the number of attachments at fault. The message never names a file.
 *
 * **Example** (Constructing a stored-attachment failure)
 *
 * ```ts
 * import { OutboxStoredAttachmentError } from "@beep/m365-mcp/OutboxStoredAttachments"
 *
 * OutboxStoredAttachmentError.make({ count: 3, message: "The draft holds 3 attachments.", reason: "TooMany" }).count
 * // => 3
 * ```
 *
 * @see {@link OutboxStoredAttachmentError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OutboxStoredAttachmentError extends S.TaggedError<
  OutboxStoredAttachmentError,
  { readonly brand: unique symbol }
>($I.id("OutboxStoredAttachmentError"))(
  "OutboxStoredAttachmentError",
  {
    count: S.Natural.pipe(S.annotateKey({ description: "Number of attachments at fault." })),
    message: S.String.pipe(S.annotateKey({ description: "Human-readable failure; never a file name." })),
    reason: OutboxStoredAttachmentErrorReason.pipe(S.annotateKey({ description: "Stable failure category." }))
  },
  { description: "Typed failure to summarize the stored attachments of a draft." }
) {}

export declare namespace OutboxStoredAttachmentError {
  /**
   * Encoded representation of {@link OutboxStoredAttachmentError}.
   *
   * @see {@link OutboxStoredAttachmentError} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export interface Encoded {
    readonly _tag: "OutboxStoredAttachmentError"
    readonly count: number
    readonly message: string
    readonly reason: OutboxStoredAttachmentErrorReason.Encoded
  }
}

/**
 * A draft whose stored attachments are to be downloaded and hashed, with download limits.
 *
 * **Example** (Naming a draft to summarize)
 *
 * ```ts
 * import { OutboxStoredAttachmentsRequest } from "@beep/m365-mcp/OutboxStoredAttachments"
 *
 * OutboxStoredAttachmentsRequest.make({
 *   draftId: "draft-id",
 *   mailbox: "outbox@example.test",
 *   maxAttachments: 20,
 *   maxReportedBytes: 26214400
 * }).maxAttachments
 * // => 20
 * ```
 *
 * @see {@link OutboxStoredAttachmentsRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxStoredAttachmentsRequest extends S.Opaque<
  OutboxStoredAttachmentsRequest,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    draftId: GraphPathSegment.pipe(S.annotateKey({ description: "Graph id of the draft." })),
    mailbox: GraphPathSegment.pipe(S.annotateKey({ description: "The configured mailbox." })),
    maxAttachments: PosInt.pipe(S.annotateKey({ description: "Largest number of stored attachments to download." })),
    maxReportedBytes: PosInt.pipe(
      S.annotateKey({
        description: "Largest sum of the sizes Graph reports for the stored attachments; checked before any download."
      })
    )
  }).pipe(
    $I.annotate("OutboxStoredAttachmentsRequest", {
      description: "A draft whose stored attachments are to be downloaded and hashed, with download limits."
    })
  )
) {}

export declare namespace OutboxStoredAttachmentsRequest {
  /**
   * Encoded representation of {@link OutboxStoredAttachmentsRequest}.
   *
   * @see {@link OutboxStoredAttachmentsRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draftId: GraphPathSegment.Encoded
    readonly mailbox: GraphPathSegment.Encoded
    readonly maxAttachments: number
    readonly maxReportedBytes: number
  }
}

const isVerifiable = (attachment: GraphAttachment): boolean =>
  O.contains(attachment["@odata.type"], FILE_ATTACHMENT_ODATA_TYPE) &&
  !O.contains(attachment.isInline, true) &&
  O.exists(attachment.name, Str.isNonEmpty) &&
  O.isSome(attachment.size) &&
  GraphPathSegment.is(attachment.id)

const failure = (failed: {
  readonly reason: OutboxStoredAttachmentErrorReason
  readonly count: number
  readonly message: string
}): OutboxStoredAttachmentError => OutboxStoredAttachmentError.make(failed)

const reportedBytes = (attachments: ReadonlyArray<GraphAttachment>): number =>
  Num.sumAll(A.getSomes(A.map(attachments, (attachment) => attachment.size)))

/**
 * Download and hash every attachment a draft stores.
 *
 * **Details**
 *
 * Each summary is the name Graph stores, the byte length of the downloaded content and the SHA-256 digest of that
 * content. The call fails, before any download, when the listing continues on another page (`Unreadable`), when the
 * draft holds more attachments than `maxAttachments`, when the sizes Graph reports sum to more than
 * `maxReportedBytes`, or when an attachment is not a plain file attachment (an item or reference attachment, an
 * inline one, or one without a name). A failed listing is the driver's own `M365Error`; a failed download is
 * `Unreadable`.
 *
 * @category programs
 */
export const readStoredAttachments = Effect.fn("OutboxStoredAttachments.read")(function* (
  request: OutboxStoredAttachmentsRequest
): Effect.fn.Return<
  ReadonlyArray<OutboxAttachmentDigest>,
  M365Error | OutboxStoredAttachmentError,
  M365 | Digest.Digest
> {
  const m365 = yield* M365
  const crypto = yield* Digest.Digest
  const userId = O.some(request.mailbox)
  const listed = yield* m365.listMessageAttachments(
    M365ListMessageAttachmentsRequest.make({ messageId: request.draftId, userId })
  )
  const attachments = listed.value
  const count = A.length(attachments)
  if (O.isSome(listed["@odata.nextLink"])) {
    return yield* failure({
      count,
      message: "The draft's attachment listing continues on another page, so its attachments cannot all be verified.",
      reason: "Unreadable"
    })
  }
  const reported = reportedBytes(attachments)
  if (count > request.maxAttachments) {
    return yield* failure({
      count,
      message: `The draft holds ${count} attachments; the limit is ${request.maxAttachments}.`,
      reason: "TooMany"
    })
  }
  if (reported > request.maxReportedBytes) {
    return yield* failure({
      count,
      message: `The draft's attachments are reported as ${reported} bytes, over the ${request.maxReportedBytes}-byte download limit.`,
      reason: "TooLarge"
    })
  }
  const unsupported = count - A.length(A.filter(attachments, isVerifiable))
  if (unsupported > 0) {
    return yield* failure({
      count: unsupported,
      message: `${unsupported} attachment(s) on the draft are not plain file attachments (item, reference, inline or unnamed) and cannot be verified.`,
      reason: "Unsupported"
    })
  }

  const summarize = Effect.fnUntraced(function* (
    attachment: GraphAttachment
  ): Effect.fn.Return<OutboxAttachmentDigest, M365Error> {
    const content = yield* m365.downloadMessageAttachment(
      M365DownloadMessageAttachmentRequest.make({ attachmentId: attachment.id, messageId: request.draftId, userId })
    )
    const digest = yield* crypto.digestHex(Digest.sha256, content.bytes)
    return OutboxAttachmentDigest.make({
      name: textOrEmpty(attachment.name),
      sha256: Sha256Hex.make(digest),
      size: content.bytes.byteLength
    })
  })

  return yield* Effect.forEach(
    attachments,
    (attachment) =>
      summarize(attachment).pipe(
        Effect.mapError(() =>
          failure({
            count: 1,
            message: "A stored attachment could not be downloaded and hashed.",
            reason: "Unreadable"
          })
        )
      ),
    { concurrency: 1 }
  )
})

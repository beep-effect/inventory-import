/**
 * The send guard of the Microsoft 365 outbox server.
 *
 * **Details**
 *
 * A send restates the recipients, subject and attachments the caller means to send. {@link checkSendExpectation}
 * compares that restatement with the draft as Graph stores it and with the name, byte length and SHA-256 digest of
 * each stored attachment, computed from the stored bytes at check time. It is a pure function: it reads nothing and
 * sends nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Equivalence from "effect/Equivalence"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import type { GraphRecipient } from "@beep/m365/M365Graph"
import { GraphMessage } from "@beep/m365/M365Graph"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { OutboxAttachmentDigest } from "./OutboxAttachmentSource.service.ts"
import { $I } from "./internal/identity.ts"
import { addressKey, textOrEmpty, trimmedText } from "./internal/outboxFields.ts"

/**
 * The exact recipients, subject and attachments a send is expected to deliver.
 *
 * **Example** (Restating a draft before sending)
 *
 * ```ts
 * import { OutboxSendExpectation } from "@beep/m365-mcp/OutboxSendGuard"
 *
 * OutboxSendExpectation.make({
 *   attachments: [],
 *   bcc: [],
 *   cc: [],
 *   subject: "Filing receipt",
 *   to: ["counsel@example.test"]
 * }).to.length
 * // => 1
 * ```
 *
 * @see {@link OutboxSendExpectation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxSendExpectation extends S.Opaque<OutboxSendExpectation, { readonly brand: unique symbol }>()(
  S.Struct({
    attachments: S.Array(OutboxAttachmentDigest).pipe(
      S.annotateKey({
        description:
          "Every attachment the message must carry: its name, size and sha256 exactly as create_draft or get_draft returned them."
      })
    ),
    bcc: S.Array(S.String).pipe(
      S.annotateKey({ description: "Every blind-carbon-copy address; empty when there is none." })
    ),
    cc: S.Array(S.String).pipe(S.annotateKey({ description: "Every carbon-copy address; empty when there is none." })),
    subject: S.String.pipe(S.annotateKey({ description: "The subject, compared after trimming." })),
    to: S.Array(S.String).pipe(S.annotateKey({ description: "Every primary recipient address." }))
  }).pipe(
    $I.annotate("OutboxSendExpectation", {
      description: "The exact recipients, subject and attachments a send is expected to deliver."
    })
  )
) {}

export declare namespace OutboxSendExpectation {
  /**
   * Encoded representation of {@link OutboxSendExpectation}.
   *
   * @see {@link OutboxSendExpectation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attachments: ReadonlyArray<OutboxAttachmentDigest.Encoded>
    readonly bcc: ReadonlyArray<string>
    readonly cc: ReadonlyArray<string>
    readonly subject: string
    readonly to: ReadonlyArray<string>
  }
}

/**
 * A reason a send is refused: a mismatched draft field, an unrecorded draft, or an unversioned Graph send operation.
 *
 * **Details**
 *
 * `NotCreatedHere` means this server has no record of creating the draft. The handler reports it alone, before it
 * reads the draft; {@link checkSendExpectation} never returns it, nor `VersionUnbound`.
 *
 * **Example** (Guarding a mismatch field)
 *
 * ```ts
 * import { OutboxSendMismatchField } from "@beep/m365-mcp/OutboxSendGuard"
 *
 * OutboxSendMismatchField.is.Subject("Subject")
 * // => true
 * ```
 *
 * @see {@link OutboxSendMismatchField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxSendMismatchField = LiteralKit([
  "NotCreatedHere",
  "VersionUnbound",
  "NotADraft",
  "To",
  "Cc",
  "Bcc",
  "Subject",
  "Attachments",
  "AttachmentDigest"
]).pipe(
  $I.annotate("OutboxSendMismatchField", {
    description:
      "A reason a send is refused: a mismatched draft field, an unrecorded draft, or an unversioned Graph send operation."
  })
)

export type OutboxSendMismatchField = typeof OutboxSendMismatchField.Type

export declare namespace OutboxSendMismatchField {
  /**
   * Encoded representation of {@link OutboxSendMismatchField}.
   *
   * @see {@link OutboxSendMismatchField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "NotCreatedHere"
    | "VersionUnbound"
    | "NotADraft"
    | "To"
    | "Cc"
    | "Bcc"
    | "Subject"
    | "Attachments"
    | "AttachmentDigest"
}

/**
 * Refusal of the send guard, naming the fields in which the stored draft differs.
 *
 * **Example** (Constructing a mismatch)
 *
 * ```ts
 * import { OutboxSendMismatch } from "@beep/m365-mcp/OutboxSendGuard"
 *
 * OutboxSendMismatch.make({ fields: ["To", "Subject"] }).fields.length
 * // => 2
 * ```
 *
 * @see {@link OutboxSendMismatch.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxSendMismatch extends S.Opaque<OutboxSendMismatch, { readonly brand: unique symbol }>()(
  S.Struct({
    fields: S.NonEmptyArray(OutboxSendMismatchField).pipe(
      S.annotateKey({ description: "The differing fields, in a fixed order, each at most once." })
    )
  }).pipe(
    $I.annotate("OutboxSendMismatch", {
      description: "Refusal of the send guard, naming the fields in which the stored draft differs."
    })
  )
) {}

export declare namespace OutboxSendMismatch {
  /**
   * Encoded representation of {@link OutboxSendMismatch}.
   *
   * @see {@link OutboxSendMismatch} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly fields: readonly [OutboxSendMismatchField.Encoded, ...ReadonlyArray<OutboxSendMismatchField.Encoded>]
  }
}

/**
 * Input of the send guard.
 *
 * **Details**
 *
 * Everything the guard compares: the stored draft, the summaries of its stored attachments, and the caller's
 * expectation.
 *
 * **Example** (Assembling a guard input)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { GraphMessage } from "@beep/m365/M365Graph"
 * import { OutboxSendCheck, OutboxSendExpectation } from "@beep/m365-mcp/OutboxSendGuard"
 *
 * OutboxSendCheck.make({
 *   draft: GraphMessage.make({ id: "message-id", isDraft: O.some(true), subject: O.some("Filing receipt") }),
 *   expect: OutboxSendExpectation.make({ attachments: [], bcc: [], cc: [], subject: "Filing receipt", to: [] }),
 *   stored: []
 * }).draft.id
 * // => "message-id"
 * ```
 *
 * @see {@link OutboxSendCheck.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxSendCheck extends S.Opaque<OutboxSendCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: GraphMessage.pipe(S.annotateKey({ description: "The draft as Graph stores it." })),
    expect: OutboxSendExpectation.pipe(S.annotateKey({ description: "What the caller expects to send." })),
    stored: S.Array(OutboxAttachmentDigest).pipe(
      S.annotateKey({
        description: "Name, byte length and digest of each stored attachment, computed from the stored bytes."
      })
    )
  }).pipe($I.annotate("OutboxSendCheck", { description: "Input of the send guard." }))
) {}

export declare namespace OutboxSendCheck {
  /**
   * Encoded representation of {@link OutboxSendCheck}.
   *
   * @see {@link OutboxSendCheck} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draft: GraphMessage.Encoded
    readonly expect: OutboxSendExpectation.Encoded
    readonly stored: ReadonlyArray<OutboxAttachmentDigest.Encoded>
  }
}

const sortStrings = A.sort(Order.String)

const sameStrings = A.makeEquivalence(Equivalence.String)

const addressSet = (addresses: ReadonlyArray<string>): ReadonlyArray<string> =>
  sortStrings(A.dedupe(A.map(addresses, addressKey)))

/**
 * The addresses of a stored recipient list.
 *
 * **Details**
 *
 * An absent list is empty. A recipient without an address becomes `""`, which no expected address equals, so it can
 * never pass the guard unnoticed.
 *
 * **Example** (Reading stored addresses)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { GraphEmailAddress, GraphRecipient } from "@beep/m365/M365Graph"
 * import { storedRecipientAddresses } from "@beep/m365-mcp/OutboxSendGuard"
 *
 * storedRecipientAddresses(
 *   O.some([GraphRecipient.make({ emailAddress: O.some(GraphEmailAddress.make({ address: O.some("counsel@example.test") })) })])
 * )
 * // => ["counsel@example.test"]
 * ```
 *
 * @category getters
 */
export const storedRecipientAddresses = (recipients: O.Option<ReadonlyArray<GraphRecipient>>): ReadonlyArray<string> =>
  recipients.pipe(
    O.toArray,
    A.flatten,
    A.map((recipient) =>
      recipient.emailAddress.pipe(
        O.flatMap((emailAddress) => emailAddress.address),
        textOrEmpty
      )
    )
  )

const sameAddressSet = (pair: {
  readonly stored: O.Option<ReadonlyArray<GraphRecipient>>
  readonly expected: ReadonlyArray<string>
}): boolean => {
  const stored = pair.stored.pipe(storedRecipientAddresses, addressSet)
  return sameStrings(stored, addressSet(pair.expected))
}

const sizeAndName = (attachment: OutboxAttachmentDigest): string => `${attachment.size}\u0000${attachment.name}`

const sizeNameAndDigest = (attachment: OutboxAttachmentDigest): string =>
  `${sizeAndName(attachment)}\u0000${attachment.sha256}`

const sameMultiset = (comparison: {
  readonly left: ReadonlyArray<OutboxAttachmentDigest>
  readonly right: ReadonlyArray<OutboxAttachmentDigest>
  readonly key: (attachment: OutboxAttachmentDigest) => string
}): boolean =>
  sameStrings(sortStrings(A.map(comparison.left, comparison.key)), sortStrings(A.map(comparison.right, comparison.key)))

/**
 * Whether two attachment lists hold the same names, sizes and digests, counting duplicates and ignoring order.
 *
 * @category predicates
 */
export const sameAttachments: {
  /**
   * Data-last: the expected list first, for a pipe.
   *
   * **Example** (Comparing attachment lists in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Str from "effect/String"
   *
   * import { OutboxAttachmentDigest } from "@beep/m365-mcp/OutboxAttachmentSource"
   * import { sameAttachments } from "@beep/m365-mcp/OutboxSendGuard"
   * import { Sha256Hex } from "@beep/schema/Sha256"
   *
   * const receipt = OutboxAttachmentDigest.make({ name: "receipt.pdf", sha256: Sha256Hex.make(Str.repeat("0", 64)), size: 4 })
   * pipe([receipt, receipt], sameAttachments([receipt]))
   * // => false
   * ```
   */
  (right: ReadonlyArray<OutboxAttachmentDigest>): (left: ReadonlyArray<OutboxAttachmentDigest>) => boolean
  /**
   * Data-first: both lists.
   *
   * **Example** (Comparing attachment lists)
   *
   * ```ts
   * import * as Str from "effect/String"
   *
   * import { OutboxAttachmentDigest } from "@beep/m365-mcp/OutboxAttachmentSource"
   * import { sameAttachments } from "@beep/m365-mcp/OutboxSendGuard"
   * import { Sha256Hex } from "@beep/schema/Sha256"
   *
   * const receipt = OutboxAttachmentDigest.make({ name: "receipt.pdf", sha256: Sha256Hex.make(Str.repeat("0", 64)), size: 4 })
   * sameAttachments([receipt], [receipt])
   * // => true
   * ```
   */
  (left: ReadonlyArray<OutboxAttachmentDigest>, right: ReadonlyArray<OutboxAttachmentDigest>): boolean
} = dual(2, (left: ReadonlyArray<OutboxAttachmentDigest>, right: ReadonlyArray<OutboxAttachmentDigest>): boolean =>
  sameMultiset({ key: sizeNameAndDigest, left, right })
)

/**
 * Compare a stored draft with what the caller expects to send.
 *
 * **Details**
 *
 * The result is `Option.none` when the draft may be sent, and otherwise the fields that differ. The draft passes only
 * when all of these hold:
 *
 * - it is still a draft (`NotADraft` otherwise);
 * - each recipient list equals the expected list as a set, ignoring case and surrounding whitespace of an address;
 * - the subject is equal after trimming;
 * - the stored attachments' names and byte lengths equal the expected ones, counting duplicates (`Attachments`
 *   otherwise);
 * - with names and sizes equal, the digests of the stored bytes equal the expected digests (`AttachmentDigest`
 *   otherwise).
 *
 * **Example** (Refusing a draft whose subject changed)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 *
 * import { GraphMessage } from "@beep/m365/M365Graph"
 * import { checkSendExpectation, OutboxSendCheck, OutboxSendExpectation } from "@beep/m365-mcp/OutboxSendGuard"
 *
 * const mismatch = checkSendExpectation(
 *   OutboxSendCheck.make({
 *     draft: GraphMessage.make({ id: "message-id", isDraft: O.some(true), subject: O.some("Edited in Outlook") }),
 *     expect: OutboxSendExpectation.make({ attachments: [], bcc: [], cc: [], subject: "Filing receipt", to: [] }),
 *     stored: []
 *   })
 * )
 * O.map(mismatch, (found) => A.join(found.fields, ", "))
 * // => O.some("Subject")
 * ```
 *
 * @category predicates
 */
export const checkSendExpectation = (check: OutboxSendCheck): O.Option<OutboxSendMismatch> => {
  const { draft, expect, stored } = check
  const sameNamesAndSizes = sameMultiset({ key: sizeAndName, left: stored, right: expect.attachments })
  const differs: ReadonlyArray<readonly [OutboxSendMismatchField, boolean]> = [
    [OutboxSendMismatchField.Enum.NotADraft, !O.contains(draft.isDraft, true)],
    [OutboxSendMismatchField.Enum.To, !sameAddressSet({ expected: expect.to, stored: draft.toRecipients })],
    [OutboxSendMismatchField.Enum.Cc, !sameAddressSet({ expected: expect.cc, stored: draft.ccRecipients })],
    [OutboxSendMismatchField.Enum.Bcc, !sameAddressSet({ expected: expect.bcc, stored: draft.bccRecipients })],
    [
      OutboxSendMismatchField.Enum.Subject,
      draft.subject.pipe(textOrEmpty, trimmedText) !== trimmedText(expect.subject)
    ],
    [OutboxSendMismatchField.Enum.Attachments, !sameNamesAndSizes],
    [OutboxSendMismatchField.Enum.AttachmentDigest, sameNamesAndSizes && !sameAttachments(stored, expect.attachments)]
  ]

  return pipe(
    A.filter(differs, ([, isDifferent]) => isDifferent),
    A.map(([field]) => field),
    A.match({
      onEmpty: O.none,
      onNonEmpty: (fields) => O.some(OutboxSendMismatch.make({ fields }))
    })
  )
}

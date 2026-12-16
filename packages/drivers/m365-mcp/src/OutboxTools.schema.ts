/**
 * The outbox tools' contract for an AI caller: prepare, read and delete a mail draft; check a send request; create
 * and update a calendar event; recheck every open draft.
 *
 * **Details**
 *
 * A draft can be pinned to the Graph items it rests on, as the caller read them: creation refuses a pin whose item
 * changed since, `get_draft` reports later changes, and `check_drafts` marks a stale draft with one Outlook category.
 * Sending is fail-closed while Graph's draft-send action cannot bind the checked version. No tool takes a mailbox or
 * attendees. `get_draft` reads any draft id; deleting is limited to drafts this server created, and updating to
 * events it created that have no attendee.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import { GraphPathSegment, M365EventDraft, M365EventPatch, M365MailAddress } from "@beep/m365/M365"
import { GraphBodyContentType } from "@beep/m365/M365Graph"
import {
  FourHintAnnotations,
  annotateFourHints,
  destructiveWriteToolHints,
  readOnlyToolHints
} from "@beep/mcp-kit/ToolAnnotations"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { OutboxAttachmentDigest } from "./OutboxAttachmentSource.service.ts"
import { OutboxDraftClosedReason, OutboxSendOutcome } from "./OutboxAuditLog.service.ts"
import { OutboxBasisPin, OutboxBasisPinRef, OutboxBasisReport, OutboxBasisVerdict } from "./OutboxBasis.rules.ts"
import { OutboxSendExpectation, OutboxSendMismatchField } from "./OutboxSendGuard.rules.ts"
import { emptyByDefault } from "./internal/OutboxFields.ts"
import { $I } from "./internal/identity.ts"

const draftId = GraphPathSegment.annotateKey({ description: "Graph id of the draft, as create_draft returned it." })

const optionalWebLink = (description: string) =>
  S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({ description })

const additiveWriteToolHints = FourHintAnnotations.make({
  destructive: false,
  idempotent: false,
  openWorld: true,
  readOnly: false
})

/**
 * Structured Microsoft 365 outbox tool failure.
 *
 * **Details**
 *
 * `reason` is a stable word a caller can branch on: the driver's reason, an attachment or stored-attachment refusal,
 * a basis refusal, an audit failure, or one of the handlers' own (`RoundTripMismatch`, `NotADraft`,
 * `NotCreatedHere`, `HasAttendees`, `Audit`). A send is never retryable.
 *
 * **Example** (An attachment outside the configured roots)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { OutboxToolError } from "@beep/m365-mcp/OutboxTools"
 *
 * OutboxToolError.make({
 *   message: "Attachment is outside the configured attachment roots.",
 *   operation: "createDraft",
 *   reason: O.some("OutsideRoots"),
 *   retryable: false,
 *   toolName: "m365_outbox_create_draft"
 * }).retryable
 * // => false
 * ```
 *
 * @see {@link OutboxToolError.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxToolError extends S.Opaque<OutboxToolError, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.NonEmptyString.annotateKey({
      description: "Human-readable failure message safe to return to an MCP tool caller."
    }),
    operation: S.NonEmptyString.annotateKey({ description: "Step that failed." }),
    reason: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description:
        "Stable failure category: a driver error reason, an attachment refusal reason, or an audit failure reason."
    }),
    retryable: S.Boolean.annotateKey({
      description: "Whether repeating the same tool call may reasonably succeed. Never true for a send."
    }),
    toolName: S.NonEmptyString.annotateKey({ description: "MCP tool that returned the failure." })
  }).pipe($I.annotate("OutboxToolError", { description: "Structured Microsoft 365 outbox tool failure." }))
) {
  static readonly is = S.is(this)
}

export declare namespace OutboxToolError {
  /**
   * {@link OutboxToolError} as it is encoded.
   *
   * @see {@link OutboxToolError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly message: string
    readonly operation: string
    readonly reason?: string
    readonly retryable: boolean
    readonly toolName: string
  }
}

/**
 * Parameters for preparing a mail draft.
 *
 * **Details**
 *
 * The lists a caller leaves out (attachments, basis, carbon copies) are empty.
 *
 * **Example** (A draft with one attachment)
 *
 * ```ts
 * import { OutboxCreateDraftParams } from "@beep/m365-mcp/OutboxTools"
 *
 * OutboxCreateDraftParams.make({
 *   attachmentPaths: ["/srv/outbox-staging/receipt.pdf"],
 *   body: "Please find the filing attached.",
 *   bodyType: "text",
 *   subject: "Filing receipt",
 *   to: ["counsel@example.test"]
 * }).cc
 * // => []
 * ```
 *
 * @see {@link OutboxCreateDraftParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxCreateDraftParams extends S.Opaque<OutboxCreateDraftParams, { readonly brand: unique symbol }>()(
  S.Struct({
    attachmentPaths: emptyByDefault(
      S.NonEmptyString,
      "Absolute paths of files to attach. Each must be a regular file under a configured attachment root."
    ),
    basis: emptyByDefault(
      OutboxBasisPinRef,
      "Graph items the draft rests on: the calendar event a date came from, the message being answered. Give each its kind, its Graph id and the view you composed the draft from. For an event: subject, start and end (dateTime and timeZone exactly as Graph returned them with no time-zone preference, so UTC), isAllDay and isCancelled. For a message: its internetMessageId and, if you saw one, the internetMessageId of the newest later message from another sender as newestOtherReply (omit it when you saw none). The server reads each item itself and keeps its own read; if the item no longer matches your view, creation is refused with BasisChanged naming the fields, and you should read the item again and redo the draft. get_draft reports when a pinned item changes later. Empty when the draft rests on nothing in Microsoft 365."
    ),
    bcc: emptyByDefault(M365MailAddress, "Blind-carbon-copy addresses."),
    body: S.String.annotateKey({ description: "Message body." }),
    bodyType: GraphBodyContentType.annotateKey({ description: "Body format: `text` or `html`." }),
    cc: emptyByDefault(M365MailAddress, "Carbon-copy addresses."),
    subject: S.NonEmptyString.annotateKey({ description: "Message subject." }),
    to: S.Array(M365MailAddress).annotateKey({ description: "Primary recipient addresses." })
  }).pipe($I.annotate("OutboxCreateDraftParams", { description: "Parameters for preparing a mail draft." }))
) {}

export declare namespace OutboxCreateDraftParams {
  /**
   * {@link OutboxCreateDraftParams} as it is encoded.
   *
   * @see {@link OutboxCreateDraftParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attachmentPaths?: ReadonlyArray<string>
    readonly basis?: ReadonlyArray<OutboxBasisPinRef.Encoded>
    readonly bcc?: ReadonlyArray<string>
    readonly body: string
    readonly bodyType: GraphBodyContentType.Encoded
    readonly cc?: ReadonlyArray<string>
    readonly subject: string
    readonly to: ReadonlyArray<string>
  }
}

/**
 * A prepared draft and the digests of its attachments.
 *
 * **Example** (A draft with no attachment)
 *
 * ```ts
 * import { OutboxDraftCreated } from "@beep/m365-mcp/OutboxTools"
 *
 * OutboxDraftCreated.make({ attachments: [], draftId: "message-id" }).draftId
 * // => "message-id"
 * ```
 *
 * @see {@link OutboxDraftCreated.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftCreated extends S.Opaque<OutboxDraftCreated, { readonly brand: unique symbol }>()(
  S.Struct({
    attachments: S.Array(OutboxAttachmentDigest).annotateKey({
      description: "Name, size and sha256 of each attached file. Restate these in send_draft's expect block."
    }),
    basis: emptyByDefault(
      OutboxBasisPin,
      "Each pinned Graph item as the server observed it before creating the draft."
    ),
    draftId,
    webLink: optionalWebLink("Outlook web URL of the draft.")
  }).pipe($I.annotate("OutboxDraftCreated", { description: "A prepared draft and the digests of its attachments." }))
) {
  static readonly is = S.is(this)
}

export declare namespace OutboxDraftCreated {
  /**
   * {@link OutboxDraftCreated} as it is encoded.
   *
   * @see {@link OutboxDraftCreated} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attachments: ReadonlyArray<OutboxAttachmentDigest.Encoded>
    readonly basis?: ReadonlyArray<OutboxBasisPin.Encoded>
    readonly draftId: string
    readonly webLink?: string
  }
}

/**
 * A draft addressed by its Graph id.
 *
 * @see {@link OutboxDraftRef.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftRef extends S.Opaque<OutboxDraftRef, { readonly brand: unique symbol }>()(
  S.Struct({ draftId }).pipe($I.annotate("OutboxDraftRef", { description: "A draft addressed by its Graph id." }))
) {}

export declare namespace OutboxDraftRef {
  /**
   * {@link OutboxDraftRef} as it is encoded.
   *
   * @see {@link OutboxDraftRef} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draftId: string
  }
}

/**
 * A stored draft's recipients, subject and attachments.
 *
 * **Details**
 *
 * The body is not returned, only its length.
 *
 * @see {@link OutboxDraftView.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftView extends S.Opaque<OutboxDraftView, { readonly brand: unique symbol }>()(
  S.Struct({
    attachments: S.Array(OutboxAttachmentDigest).annotateKey({
      description: "Attachments as stored: name, byte length and sha256 of the stored bytes."
    }),
    basis: OutboxBasisReport.annotateKey({
      description:
        "Each pin recorded by create_draft, rechecked now, and the verdict: Unpinned, PinnedCurrent, PinnedStale (a pinned item changed or is gone; review the draft) or PinnedUnverified (a pinned item could not be read)."
    }),
    bcc: S.Array(S.String).annotateKey({ description: "Blind-carbon-copy addresses as stored." }),
    bodyLength: S.Natural.annotateKey({
      description: "Length of the stored body in characters; the body is not returned."
    }),
    cc: S.Array(S.String).annotateKey({ description: "Carbon-copy addresses as stored." }),
    draftId,
    isDraft: S.Boolean.annotateKey({ description: "False once the message has been sent." }),
    subject: S.OptionFromOptionalKey(S.String)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({ description: "Subject as stored; absent when the draft has none." }),
    to: S.Array(S.String).annotateKey({ description: "Primary recipient addresses as stored." }),
    webLink: optionalWebLink("Outlook web URL of the draft.")
  }).pipe($I.annotate("OutboxDraftView", { description: "A stored draft's recipients, subject and attachments." }))
) {
  static readonly is = S.is(this)
}

export declare namespace OutboxDraftView {
  /**
   * {@link OutboxDraftView} as it is encoded.
   *
   * @see {@link OutboxDraftView} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attachments: ReadonlyArray<OutboxAttachmentDigest.Encoded>
    readonly basis: OutboxBasisReport.Encoded
    readonly bcc: ReadonlyArray<string>
    readonly bodyLength: number
    readonly cc: ReadonlyArray<string>
    readonly draftId: string
    readonly isDraft: boolean
    readonly subject?: string
    readonly to: ReadonlyArray<string>
    readonly webLink?: string
  }
}

/**
 * Parameters for sending a draft.
 *
 * @see {@link OutboxSendDraftParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxSendDraftParams extends S.Opaque<OutboxSendDraftParams, { readonly brand: unique symbol }>()(
  S.Struct({
    draftId,
    expect: OutboxSendExpectation.annotateKey({
      description: "The exact recipients, subject and attachments this send must deliver."
    })
  }).pipe($I.annotate("OutboxSendDraftParams", { description: "Parameters for sending a draft." }))
) {}

export declare namespace OutboxSendDraftParams {
  /**
   * {@link OutboxSendDraftParams} as it is encoded.
   *
   * @see {@link OutboxSendDraftParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draftId: string
    readonly expect: OutboxSendExpectation.Encoded
  }
}

/**
 * How a send ended, with its audit id.
 *
 * **Example** (A refused send)
 *
 * ```ts
 * import { OutboxSendResult } from "@beep/m365-mcp/OutboxTools"
 *
 * OutboxSendResult.make({ auditId: "audit-4", auditRecorded: true, mismatches: ["Subject"], outcome: "Refused" })
 *   .outcome
 * // => "Refused"
 * ```
 *
 * @see {@link OutboxSendResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxSendResult extends S.Opaque<OutboxSendResult, { readonly brand: unique symbol }>()(
  S.Struct({
    auditId: S.NonEmptyString.annotateKey({ description: "Id of this send's audit records." }),
    auditRecorded: S.Boolean.annotateKey({
      description: "False when the outcome record could not be appended to the audit log."
    }),
    mismatches: emptyByDefault(
      OutboxSendMismatchField,
      "When refused: differing draft fields, `NotCreatedHere`, or `VersionUnbound` when a matching draft cannot be sent atomically."
    ),
    outcome: OutboxSendOutcome.annotateKey({
      description:
        "`Sent`: Graph accepted the send. `Refused`: nothing was sent. `Unknown`: the send may or may not have happened; call get_draft (a draft that is gone was probably sent: confirm in Sent Items) and do not send again blindly."
    })
  }).pipe($I.annotate("OutboxSendResult", { description: "How a send ended, with its audit id." }))
) {
  static readonly is = S.is(this)
}

export declare namespace OutboxSendResult {
  /**
   * {@link OutboxSendResult} as it is encoded.
   *
   * @see {@link OutboxSendResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly auditId: string
    readonly auditRecorded: boolean
    readonly mismatches?: ReadonlyArray<OutboxSendMismatchField.Encoded>
    readonly outcome: OutboxSendOutcome.Encoded
  }
}

/**
 * A created calendar event.
 *
 * @see {@link OutboxEventCreated.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventCreated extends S.Opaque<OutboxEventCreated, { readonly brand: unique symbol }>()(
  S.Struct({
    eventId: GraphPathSegment.annotateKey({ description: "Graph id of the event." }),
    webLink: optionalWebLink("Outlook web URL of the event.")
  }).pipe($I.annotate("OutboxEventCreated", { description: "A created calendar event." }))
) {}

export declare namespace OutboxEventCreated {
  /**
   * {@link OutboxEventCreated} as it is encoded.
   *
   * @see {@link OutboxEventCreated} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly eventId: string
    readonly webLink?: string
  }
}

/**
 * An event id and the fields to change; absent fields are left as they are.
 *
 * @see {@link OutboxUpdateEventParams.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxUpdateEventParams extends S.Opaque<OutboxUpdateEventParams, { readonly brand: unique symbol }>()(
  S.Struct({
    ...M365EventPatch.fields,
    eventId: GraphPathSegment.annotateKey({ description: "Graph id of the event to change." })
  }).pipe(
    $I.annotate("OutboxUpdateEventParams", {
      description: "An event id and the fields to change; absent fields are left as they are."
    })
  )
) {}

export declare namespace OutboxUpdateEventParams {
  /**
   * {@link OutboxUpdateEventParams} as it is encoded.
   *
   * @see {@link OutboxUpdateEventParams} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded extends M365EventPatch.Encoded {
    readonly eventId: string
  }
}

/**
 * An updated calendar event.
 *
 * @see {@link OutboxEventUpdated.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventUpdated extends S.Opaque<OutboxEventUpdated, { readonly brand: unique symbol }>()(
  S.Struct({
    eventId: GraphPathSegment.annotateKey({ description: "Graph id of the event." })
  }).pipe($I.annotate("OutboxEventUpdated", { description: "An updated calendar event." }))
) {}

export declare namespace OutboxEventUpdated {
  /**
   * {@link OutboxEventUpdated} as it is encoded.
   *
   * @see {@link OutboxEventUpdated} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly eventId: string
  }
}

/**
 * The Outlook category `check_drafts` sets on a draft whose basis changed.
 *
 * **Details**
 *
 * The person reads this label in the Drafts folder, so it says what to do. Its colour comes from a category of the
 * same name created once by hand in that person's Outlook; the server only writes the name.
 *
 * @category constants
 */
export const OUTBOX_BASIS_STALE_CATEGORY = "Draft - recheck before sending"

/**
 * What check_drafts did to the stale-basis category of one draft.
 *
 * **Details**
 *
 * `Set`: the category was added. `Cleared`: the category this server added was removed. `AlreadySet`: the draft is
 * stale and already carries it. `None`: no category was written. `Failed`: nothing was set, because the mark record
 * could not be appended or the category write was refused or failed; the next call retries. `ClearedUnrecorded`: the
 * category was removed but its record could not be appended, even on a retry; the next call records it.
 *
 * **Example** (Recognise a category that was already there)
 *
 * ```ts
 * import { OutboxDraftMarkOutcome } from "@beep/m365-mcp/OutboxTools"
 *
 * OutboxDraftMarkOutcome.is.AlreadySet("AlreadySet")
 * // => true
 * ```
 *
 * @see {@link OutboxDraftMarkOutcome.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxDraftMarkOutcome = LiteralKit([
  "Set",
  "Cleared",
  "AlreadySet",
  "None",
  "Failed",
  "ClearedUnrecorded"
]).pipe(
  $I.annotate("OutboxDraftMarkOutcome", {
    description: "What check_drafts did to the stale-basis category of one draft."
  })
)

export type OutboxDraftMarkOutcome = typeof OutboxDraftMarkOutcome.Type

export declare namespace OutboxDraftMarkOutcome {
  /**
   * {@link OutboxDraftMarkOutcome} as it is encoded.
   *
   * @see {@link OutboxDraftMarkOutcome} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Set" | "Cleared" | "AlreadySet" | "None" | "Failed" | "ClearedUnrecorded"
}

const recordedDraftId = S.NonEmptyString.annotateKey({
  description: "Graph id of the draft as the audit log recorded it, reported even when it is not a valid Graph path."
})

const recordedSubject = S.String.annotateKey({
  description: "Subject as this server recorded it when it created the draft; never read from the mailbox."
})

/**
 * One open draft as check_drafts found it.
 *
 * @see {@link OutboxDraftCheck.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftCheck extends S.Opaque<OutboxDraftCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    draftId: recordedDraftId,
    markFailure: S.OptionFromOptionalKey(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
      description:
        "Why nothing was set or cleared when mark is Failed: Audit (the record could not be appended), ChangedSinceRead (the draft was edited after it was read), NoChangeKey, or a driver failure reason."
    }),
    mark: OutboxDraftMarkOutcome.annotateKey({ description: "What was done to the stale-basis category." }),
    subject: recordedSubject,
    verdict: OutboxBasisVerdict.annotateKey({ description: "Basis verdict of the draft now." })
  }).pipe($I.annotate("OutboxDraftCheck", { description: "One open draft as check_drafts found it." }))
) {}

export declare namespace OutboxDraftCheck {
  /**
   * {@link OutboxDraftCheck} as it is encoded.
   *
   * @see {@link OutboxDraftCheck} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draftId: string
    readonly markFailure?: string
    readonly mark: OutboxDraftMarkOutcome.Encoded
    readonly subject: string
    readonly verdict: OutboxBasisVerdict.Encoded
  }
}

/**
 * A draft check_drafts retired.
 *
 * **Details**
 *
 * A draft is retired once it is found sent, or missing from the mailbox.
 *
 * @see {@link OutboxDraftClosed.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftClosed extends S.Opaque<OutboxDraftClosed, { readonly brand: unique symbol }>()(
  S.Struct({
    draftId: recordedDraftId,
    reason: OutboxDraftClosedReason.annotateKey({
      description: "`Sent`: no longer a draft. `Missing`: no such message in the mailbox."
    }),
    recorded: S.Boolean.annotateKey({
      description: "False when the closing record could not be appended; the draft is checked again next call."
    }),
    subject: recordedSubject
  }).pipe($I.annotate("OutboxDraftClosed", { description: "A draft check_drafts retired." }))
) {}

export declare namespace OutboxDraftClosed {
  /**
   * {@link OutboxDraftClosed} as it is encoded.
   *
   * @see {@link OutboxDraftClosed} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draftId: string
    readonly reason: OutboxDraftClosedReason.Encoded
    readonly recorded: boolean
    readonly subject: string
  }
}

/**
 * A draft check_drafts could not read; nothing was marked, cleared or closed.
 *
 * @see {@link OutboxDraftUnreadable.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftUnreadable extends S.Opaque<OutboxDraftUnreadable, { readonly brand: unique symbol }>()(
  S.Struct({
    draftId: recordedDraftId,
    reason: S.NonEmptyString.annotateKey({ description: "Redacted reason the draft could not be read." }),
    subject: recordedSubject
  }).pipe(
    $I.annotate("OutboxDraftUnreadable", {
      description: "A draft check_drafts could not read; nothing was marked, cleared or closed."
    })
  )
) {}

export declare namespace OutboxDraftUnreadable {
  /**
   * {@link OutboxDraftUnreadable} as it is encoded.
   *
   * @see {@link OutboxDraftUnreadable} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly draftId: string
    readonly reason: string
    readonly subject: string
  }
}

const verdictCount = (description: string) => S.Natural.annotateKey({ description })

/**
 * Checked drafts per basis verdict.
 *
 * **Details**
 *
 * Each key is one value of the basis verdict, so the counts add up to the checked drafts.
 *
 * @see {@link OutboxVerdictCounts.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxVerdictCounts extends S.Opaque<OutboxVerdictCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    PinnedCurrent: verdictCount("Checked drafts whose pinned items are as they were."),
    PinnedStale: verdictCount("Checked drafts with a pinned item that changed or is gone."),
    PinnedUnverified: verdictCount("Checked drafts with a pinned item that could not be read."),
    Unpinned: verdictCount("Checked drafts created without pins.")
  }).pipe($I.annotate("OutboxVerdictCounts", { description: "Checked drafts per basis verdict." }))
) {}

export declare namespace OutboxVerdictCounts {
  /**
   * {@link OutboxVerdictCounts} as it is encoded.
   *
   * @see {@link OutboxVerdictCounts} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly PinnedCurrent: number
    readonly PinnedStale: number
    readonly PinnedUnverified: number
    readonly Unpinned: number
  }
}

/**
 * What check_drafts found for every unsent draft this server created.
 *
 * **Example** (A check that found nothing)
 *
 * ```ts
 * import { OutboxDraftsChecked, OutboxVerdictCounts } from "@beep/m365-mcp/OutboxTools"
 *
 * OutboxDraftsChecked.make({
 *   closed: [],
 *   counts: OutboxVerdictCounts.make({ PinnedCurrent: 0, PinnedStale: 0, PinnedUnverified: 0, Unpinned: 0 }),
 *   drafts: [],
 *   unreadable: []
 * }).drafts
 * // => []
 * ```
 *
 * @see {@link OutboxDraftsChecked.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftsChecked extends S.Opaque<OutboxDraftsChecked, { readonly brand: unique symbol }>()(
  S.Struct({
    closed: S.Array(OutboxDraftClosed).annotateKey({
      description: "Drafts found sent or missing; they are retired and not checked again."
    }),
    counts: OutboxVerdictCounts.annotateKey({ description: "Checked drafts per basis verdict." }),
    drafts: S.Array(OutboxDraftCheck).annotateKey({
      description: "Every open draft that was read, with its verdict and what was done to its category."
    }),
    unreadable: S.Array(OutboxDraftUnreadable).annotateKey({
      description: "Drafts that could not be read this time; they are checked again next call."
    })
  }).pipe(
    $I.annotate("OutboxDraftsChecked", {
      description: "What check_drafts found for every unsent draft this server created."
    })
  )
) {
  static readonly is = S.is(this)
}

export declare namespace OutboxDraftsChecked {
  /**
   * {@link OutboxDraftsChecked} as it is encoded.
   *
   * @see {@link OutboxDraftsChecked} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly closed: ReadonlyArray<OutboxDraftClosed.Encoded>
    readonly counts: OutboxVerdictCounts.Encoded
    readonly drafts: ReadonlyArray<OutboxDraftCheck.Encoded>
    readonly unreadable: ReadonlyArray<OutboxDraftUnreadable.Encoded>
  }
}

/**
 * The tool that prepares a mail draft with attachments; it sends nothing.
 *
 * @category constants
 */
export const OutboxCreateDraftTool = annotateFourHints(
  Tool.make("m365_outbox_create_draft", {
    description:
      "Prepare a mail draft in the configured mailbox's Drafts folder, with files attached from absolute local paths under the configured attachment roots. This does not send anything. Automated draft sending is currently disabled because Graph cannot bind the send to the checked draft version. Returns the draft id and the name, size and sha256 of each attachment. The attachments are read back and compared with the local files; if an attachment fails or does not round-trip, the draft is deleted and the call fails. Pass basis to pin the draft to the calendar events and messages it was written from, each with the view you read: each one is read before the draft is created, and a pin that cannot be read (BasisUnreadable), names a recurring series master (BasisSeriesMaster) or no longer matches your view (BasisChanged) refuses the call and creates nothing.",
    failure: OutboxToolError,
    failureMode: "return",
    parameters: OutboxCreateDraftParams,
    success: OutboxDraftCreated
  }),
  additiveWriteToolHints
)

/**
 * The tool that reads a draft's recipients, subject and attachments as the mailbox stores them.
 *
 * @category constants
 */
export const OutboxGetDraftTool = annotateFourHints(
  Tool.make("m365_outbox_get_draft", {
    description:
      "Read a draft as the mailbox stores it: whether it is still a draft, its recipients, subject and attachments (name, size and sha256 of the stored bytes, downloaded and hashed on each call). The body is not returned, only its length. The basis report rechecks every item the draft was pinned to when this server created it and gives a verdict: Unpinned, PinnedCurrent, PinnedStale (review the draft before it is sent) or PinnedUnverified (a pinned item could not be read). This reads any draft id in the mailbox; only a draft created by this server's create_draft can be deleted through this server. Automated sending is disabled.",
    failure: OutboxToolError,
    failureMode: "return",
    parameters: OutboxDraftRef,
    success: OutboxDraftView
  }),
  readOnlyToolHints
)

/**
 * The tool that deletes a draft this server created.
 *
 * @category constants
 */
export const OutboxDeleteDraftTool = annotateFourHints(
  Tool.make("m365_outbox_delete_draft", {
    description:
      "Delete a draft that this server created and that is still a draft. Outlook moves it to Deleted Items. Any other message is refused.",
    failure: OutboxToolError,
    failureMode: "return",
    parameters: OutboxDraftRef,
    success: OutboxDraftRef
  }),
  destructiveWriteToolHints
)

/**
 * The tool that checks a stored draft against the caller's expectation; while sending is disabled it never sends.
 *
 * @category constants
 */
export const OutboxSendDraftTool = annotateFourHints(
  Tool.make("m365_outbox_send_draft", {
    description:
      "SENDING DISABLED. Graph's send-draft action accepts only a mutable message id and cannot bind the checked draft version. This tool still checks the draft and records a refusal, but never calls Graph's send action. A matching draft returns outcome Refused with VersionUnbound. Other mismatches are reported as before. A person can review and send the draft in Outlook. Every call is written to a local audit log.",
    failure: OutboxToolError,
    failureMode: "return",
    parameters: OutboxSendDraftParams,
    success: OutboxSendResult
  }),
  destructiveWriteToolHints
)

/**
 * The tool that creates a calendar event without attendees.
 *
 * @category constants
 */
export const OutboxCreateEventTool = annotateFourHints(
  Tool.make("m365_outbox_create_event", {
    description:
      "Create an event in the configured mailbox's default calendar. Every date-time needs an explicit time zone; there is no default. Attendees are not accepted, so no invitation is ever mailed.",
    failure: OutboxToolError,
    failureMode: "return",
    parameters: M365EventDraft,
    success: OutboxEventCreated
  }),
  additiveWriteToolHints
)

/**
 * The tool that changes fields of a calendar event this server created, when the event has no attendee.
 *
 * @category constants
 */
export const OutboxUpdateEventTool = annotateFourHints(
  Tool.make("m365_outbox_update_event", {
    description:
      "Change fields of an event that this server's create_event created and that has no attendees. Any other event is refused with reason NotCreatedHere, and an event that has gained attendees (for example in Outlook) is refused with reason HasAttendees, because Microsoft 365 mails attendees when a meeting changes; nothing is changed in either case. Absent fields are left as they are; categories replaces the whole category list. Attendees are not accepted.",
    failure: OutboxToolError,
    failureMode: "return",
    parameters: OutboxUpdateEventParams,
    success: OutboxEventUpdated
  }),
  additiveWriteToolHints
)

/**
 * The tool that rechecks every unsent draft this server created and sets or clears its stale-basis category.
 *
 * @category constants
 */
export const OutboxCheckDraftsTool = annotateFourHints(
  Tool.make("m365_outbox_check_drafts", {
    description: `Recheck every unsent draft this server created against the calendar events and messages it was pinned to, and mark it in Outlook: a draft whose basis changed gets the category "${OUTBOX_BASIS_STALE_CATEGORY}", and the category this server set is removed once the basis is current again (if the local audit log keeps failing, a set is not attempted and a removal is reported as ClearedUnrecorded). A draft whose pinned item could not be read keeps its category as it is; an unpinned draft is never touched. Categories a person added are kept, and no subject or body is changed. A draft moved to another folder is found again by its message id, while one deleted in Outlook counts as missing; drafts found sent or missing are reported and retired. The mark is advisory: Outlook's Send is not blocked, and a draft that changes between calls is marked only on the next call. Call this before preparing or reviewing outbox drafts; use get_draft for one draft's per-pin detail.`,
    failure: OutboxToolError,
    failureMode: "return",
    success: OutboxDraftsChecked
  }),
  additiveWriteToolHints
)

/**
 * The Effect AI toolkit of the seven outbox tools.
 *
 * **Details**
 *
 * `makeOutboxToolkitHandlers` provides its handlers for one mailbox; the outbox server mounts it.
 *
 * **Example** (Find the one tool that could send)
 *
 * ```ts
 * import { OutboxToolkit } from "@beep/m365-mcp/OutboxTools"
 *
 * OutboxToolkit.tools.m365_outbox_send_draft.name
 * // => "m365_outbox_send_draft"
 * ```
 *
 * @category constants
 */
export const OutboxToolkit = Toolkit.make(
  OutboxCreateDraftTool,
  OutboxGetDraftTool,
  OutboxDeleteDraftTool,
  OutboxSendDraftTool,
  OutboxCreateEventTool,
  OutboxUpdateEventTool,
  OutboxCheckDraftsTool
)

export type OutboxToolkit = typeof OutboxToolkit

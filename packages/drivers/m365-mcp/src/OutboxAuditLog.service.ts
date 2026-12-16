/**
 * The local audit log of the Microsoft 365 outbox server.
 *
 * **Details**
 *
 * The log is append-only JSON Lines, one file per month, in a directory on the workstation. A send writes a
 * `SendIntent` record that is flushed to disk before the Graph call, then a `SendOutcome` record with the same audit
 * id. Records hold recipients, subjects, attachment names, sizes and digests; they never hold a message body or
 * attachment bytes. The log is never committed and never leaves the workstation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { flow, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Hex from "effect/encoding/Hex"

import { Line } from "@beep/jsonl/Line"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { OutboxAttachmentDigest } from "./OutboxAttachmentSource.service.ts"
import type { OutboxBasisPin } from "./OutboxBasis.rules.ts"
import { OutboxBasisChangedField, basisField } from "./OutboxBasis.rules.ts"
import { OutboxSendMismatchField } from "./OutboxSendGuard.rules.ts"
import { $I } from "./internal/identity.ts"
import { emptyByDefault } from "./internal/outboxFields.ts"

const AUDIT_DIRECTORY_MODE = 0o700
const AUDIT_FILE_MODE = 0o600
const AUDIT_FILE_SUFFIX = ".jsonl"
const AUDIT_ID_BYTES = 16
const MONTH_PREFIX_LENGTH = 7

const textEncoder = new TextEncoder()

/**
 * How a send through the outbox ended.
 *
 * **Details**
 *
 * `Sent`: Graph accepted the send. `Refused`: nothing was sent, because the guard found a mismatch or Graph rejected
 * the request. `Unknown`: the send request may or may not have reached Graph.
 *
 * **Example** (Guarding a send outcome)
 *
 * ```ts
 * import { OutboxSendOutcome } from "@beep/m365-mcp/OutboxAuditLog"
 *
 * OutboxSendOutcome.is.Unknown("Unknown")
 * // => true
 * ```
 *
 * @see {@link OutboxSendOutcome.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxSendOutcome = LiteralKit(["Sent", "Refused", "Unknown"]).pipe(
  $I.annotate("OutboxSendOutcome", { description: "How a send through the outbox ended." })
)

export type OutboxSendOutcome = typeof OutboxSendOutcome.Type

export declare namespace OutboxSendOutcome {
  /**
   * Encoded representation of {@link OutboxSendOutcome}.
   *
   * @see {@link OutboxSendOutcome} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Sent" | "Refused" | "Unknown"
}

const stamp = {
  at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the record was written (UTC, ISO-8601)." })),
  auditId: S.NonEmptyString.pipe(S.annotateKey({ description: "Audit id; a send's intent and outcome share one." })),
  version: S.tag(1).pipe(S.annotateKey({ description: "Record schema version." }))
}

const addresses = (description: string): S.$Array<S.String> => S.Array(S.String).pipe(S.annotateKey({ description }))

const draftIdField = S.NonEmptyString.pipe(S.annotateKey({ description: "Graph id of the draft." }))

/**
 * Audit record of a draft the outbox server created.
 *
 * **Details**
 *
 * Its existence is what lets `send_draft` send the draft and `delete_draft` delete it later. The attachment digests
 * are a record of what was attached; the send guard does not read them, it hashes the stored bytes. `basis` holds the
 * Graph items the draft rested on, as observed when it was created; `get_draft` rechecks them. A record with no
 * `basis` key decodes with an empty basis.
 *
 * **Example** (Recording a created draft)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 *
 * import { OutboxDraftCreatedRecord } from "@beep/m365-mcp/OutboxAuditLog"
 *
 * OutboxDraftCreatedRecord.make({
 *   at: DateTime.makeUnsafe("2030-01-15T00:00:00Z"),
 *   attachments: [],
 *   auditId: "audit-1",
 *   bcc: [],
 *   cc: [],
 *   draftId: "message-id",
 *   subject: "Filing receipt",
 *   to: ["counsel@example.test"]
 * })._tag
 * // => "DraftCreated"
 * ```
 *
 * @see {@link OutboxDraftCreatedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftCreatedRecord extends S.Opaque<OutboxDraftCreatedRecord, { readonly brand: unique symbol }>()(
  S.TaggedStruct("DraftCreated", {
    ...stamp,
    attachments: S.Array(OutboxAttachmentDigest).pipe(S.annotateKey({ description: "Files the server attached." })),
    basis: basisField,
    bcc: addresses("Blind-carbon-copy addresses."),
    cc: addresses("Carbon-copy addresses."),
    draftId: draftIdField,
    internetMessageId: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          "RFC 5322 message id of the draft, when Graph returned one; finds the draft again after it moves to another folder."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    subject: S.String.pipe(S.annotateKey({ description: "Draft subject." })),
    to: addresses("Primary recipient addresses.")
  }).pipe(
    $I.annotate("OutboxDraftCreatedRecord", { description: "Audit record of a draft the outbox server created." })
  )
) {}

export declare namespace OutboxDraftCreatedRecord {
  /**
   * Encoded representation of {@link OutboxDraftCreatedRecord}.
   *
   * @see {@link OutboxDraftCreatedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftCreated"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly attachments: ReadonlyArray<OutboxAttachmentDigest.Encoded>
    readonly basis?: ReadonlyArray<OutboxBasisPin.Encoded>
    readonly bcc: ReadonlyArray<string>
    readonly cc: ReadonlyArray<string>
    readonly draftId: string
    readonly internetMessageId?: string
    readonly subject: string
    readonly to: ReadonlyArray<string>
  }
}

/**
 * Audit record of a draft the outbox server deleted.
 *
 * @see {@link OutboxDraftDeletedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftDeletedRecord extends S.Opaque<OutboxDraftDeletedRecord, { readonly brand: unique symbol }>()(
  S.TaggedStruct("DraftDeleted", { ...stamp, draftId: draftIdField }).pipe(
    $I.annotate("OutboxDraftDeletedRecord", { description: "Audit record of a draft the outbox server deleted." })
  )
) {}

export declare namespace OutboxDraftDeletedRecord {
  /**
   * Encoded representation of {@link OutboxDraftDeletedRecord}.
   *
   * @see {@link OutboxDraftDeletedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftDeleted"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly draftId: string
  }
}

/**
 * Audit record written before the outbox server asks Graph to send a draft.
 *
 * **Details**
 *
 * It is written and flushed before the send reaches Graph.
 *
 * @see {@link OutboxSendIntentRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxSendIntentRecord extends S.Opaque<OutboxSendIntentRecord, { readonly brand: unique symbol }>()(
  S.TaggedStruct("SendIntent", {
    ...stamp,
    attachments: S.Array(OutboxAttachmentDigest).pipe(
      S.annotateKey({
        description: "Attachments of the draft about to be sent: name, byte length and digest of the stored bytes."
      })
    ),
    bcc: addresses("Blind-carbon-copy addresses."),
    cc: addresses("Carbon-copy addresses."),
    draftId: draftIdField,
    subject: S.String.pipe(S.annotateKey({ description: "Subject of the draft about to be sent." })),
    to: addresses("Primary recipient addresses.")
  }).pipe(
    $I.annotate("OutboxSendIntentRecord", {
      description: "Audit record written before the outbox server asks Graph to send a draft."
    })
  )
) {}

export declare namespace OutboxSendIntentRecord {
  /**
   * Encoded representation of {@link OutboxSendIntentRecord}.
   *
   * @see {@link OutboxSendIntentRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SendIntent"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly attachments: ReadonlyArray<OutboxAttachmentDigest.Encoded>
    readonly bcc: ReadonlyArray<string>
    readonly cc: ReadonlyArray<string>
    readonly draftId: string
    readonly subject: string
    readonly to: ReadonlyArray<string>
  }
}

/**
 * Audit record of how a send through the outbox ended.
 *
 * @see {@link OutboxSendOutcomeRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxSendOutcomeRecord extends S.Opaque<OutboxSendOutcomeRecord, { readonly brand: unique symbol }>()(
  S.TaggedStruct("SendOutcome", {
    ...stamp,
    draftId: draftIdField,
    graphStatus: S.Int.pipe(
      S.annotateKey({ description: "HTTP status of a Graph rejection, when Graph answered." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    internetMessageId: S.String.pipe(
      S.annotateKey({ description: "RFC 2822 message id of the sent message, when known." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    mismatches: emptyByDefault(OutboxSendMismatchField, "Fields the guard found different; empty unless it refused."),
    outcome: OutboxSendOutcome.pipe(S.annotateKey({ description: "How the send ended." }))
  }).pipe(
    $I.annotate("OutboxSendOutcomeRecord", { description: "Audit record of how a send through the outbox ended." })
  )
) {}

export declare namespace OutboxSendOutcomeRecord {
  /**
   * Encoded representation of {@link OutboxSendOutcomeRecord}.
   *
   * @see {@link OutboxSendOutcomeRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SendOutcome"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly draftId: string
    readonly graphStatus?: number
    readonly internetMessageId?: string
    readonly mismatches?: ReadonlyArray<OutboxSendMismatchField.Encoded>
    readonly outcome: OutboxSendOutcome.Encoded
  }
}

/**
 * Audit record of an event the outbox server created.
 *
 * **Details**
 *
 * Its existence is what lets `update_event` change the event later.
 *
 * @see {@link OutboxEventCreatedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventCreatedRecord extends S.Opaque<OutboxEventCreatedRecord, { readonly brand: unique symbol }>()(
  S.TaggedStruct("EventCreated", {
    ...stamp,
    eventId: S.NonEmptyString.pipe(S.annotateKey({ description: "Graph id of the event." })),
    subject: S.String.pipe(S.annotateKey({ description: "Event subject." }))
  }).pipe(
    $I.annotate("OutboxEventCreatedRecord", { description: "Audit record of an event the outbox server created." })
  )
) {}

export declare namespace OutboxEventCreatedRecord {
  /**
   * Encoded representation of {@link OutboxEventCreatedRecord}.
   *
   * @see {@link OutboxEventCreatedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EventCreated"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly eventId: string
    readonly subject: string
  }
}

/**
 * Audit record of an event the outbox server updated.
 *
 * @see {@link OutboxEventUpdatedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventUpdatedRecord extends S.Opaque<OutboxEventUpdatedRecord, { readonly brand: unique symbol }>()(
  S.TaggedStruct("EventUpdated", {
    ...stamp,
    eventId: S.NonEmptyString.pipe(S.annotateKey({ description: "Graph id of the event." })),
    subject: S.String.pipe(
      S.annotateKey({ description: "New subject, when the update changed it." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("OutboxEventUpdatedRecord", { description: "Audit record of an event the outbox server updated." })
  )
) {}

export declare namespace OutboxEventUpdatedRecord {
  /**
   * Encoded representation of {@link OutboxEventUpdatedRecord}.
   *
   * @see {@link OutboxEventUpdatedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EventUpdated"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly eventId: string
    readonly subject?: string
  }
}

/**
 * Why check_drafts retired a draft.
 *
 * **Details**
 *
 * `Sent`: the message is no longer a draft, because a person sent it from Outlook. `Missing`: the mailbox has no such
 * message any more.
 *
 * **Example** (Guarding a closing reason)
 *
 * ```ts
 * import { OutboxDraftClosedReason } from "@beep/m365-mcp/OutboxAuditLog"
 *
 * OutboxDraftClosedReason.is.Missing("Missing")
 * // => true
 * ```
 *
 * @see {@link OutboxDraftClosedReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxDraftClosedReason = LiteralKit(["Sent", "Missing"]).pipe(
  $I.annotate("OutboxDraftClosedReason", { description: "Why check_drafts retired a draft." })
)

export type OutboxDraftClosedReason = typeof OutboxDraftClosedReason.Type

export declare namespace OutboxDraftClosedReason {
  /**
   * Encoded representation of {@link OutboxDraftClosedReason}.
   *
   * @see {@link OutboxDraftClosedReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Sent" | "Missing"
}

/**
 * Audit record of the stale-basis category being set on a draft.
 *
 * **Details**
 *
 * Its existence, as the latest mark or clear record of the draft, is how the server knows the category on the draft
 * is one it added and may remove. `fields` names the view fields that changed across the draft's pins; it is empty
 * when only a pinned item is gone.
 *
 * @see {@link OutboxDraftBasisMarkedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftBasisMarkedRecord extends S.Opaque<
  OutboxDraftBasisMarkedRecord,
  { readonly brand: unique symbol }
>()(
  S.TaggedStruct("DraftBasisMarked", {
    ...stamp,
    draftId: draftIdField,
    fields: S.Array(OutboxBasisChangedField).pipe(
      S.annotateKey({
        description: "View fields that changed across the draft's pins; empty when only a pinned item is gone."
      })
    )
  }).pipe(
    $I.annotate("OutboxDraftBasisMarkedRecord", {
      description: "Audit record of the stale-basis category being set on a draft."
    })
  )
) {}

export declare namespace OutboxDraftBasisMarkedRecord {
  /**
   * Encoded representation of {@link OutboxDraftBasisMarkedRecord}.
   *
   * @see {@link OutboxDraftBasisMarkedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftBasisMarked"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly draftId: string
    readonly fields: ReadonlyArray<OutboxBasisChangedField.Encoded>
  }
}

/**
 * Audit record of the stale-basis category being removed from a draft.
 *
 * @see {@link OutboxDraftBasisClearedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftBasisClearedRecord extends S.Opaque<
  OutboxDraftBasisClearedRecord,
  { readonly brand: unique symbol }
>()(
  S.TaggedStruct("DraftBasisCleared", { ...stamp, draftId: draftIdField }).pipe(
    $I.annotate("OutboxDraftBasisClearedRecord", {
      description: "Audit record of the stale-basis category being removed from a draft."
    })
  )
) {}

export declare namespace OutboxDraftBasisClearedRecord {
  /**
   * Encoded representation of {@link OutboxDraftBasisClearedRecord}.
   *
   * @see {@link OutboxDraftBasisClearedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftBasisCleared"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly draftId: string
  }
}

/**
 * Audit record of check_drafts retiring a sent or missing draft.
 *
 * **Details**
 *
 * A closed draft is no longer checked. Drafts are sent from Outlook, so this record is how the log learns that a
 * draft left Drafts.
 *
 * @see {@link OutboxDraftClosedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftClosedRecord extends S.Opaque<OutboxDraftClosedRecord, { readonly brand: unique symbol }>()(
  S.TaggedStruct("DraftClosed", {
    ...stamp,
    draftId: draftIdField,
    reason: OutboxDraftClosedReason.pipe(S.annotateKey({ description: "Why the draft was retired." }))
  }).pipe(
    $I.annotate("OutboxDraftClosedRecord", {
      description: "Audit record of check_drafts retiring a sent or missing draft."
    })
  )
) {}

export declare namespace OutboxDraftClosedRecord {
  /**
   * Encoded representation of {@link OutboxDraftClosedRecord}.
   *
   * @see {@link OutboxDraftClosedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftClosed"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly draftId: string
    readonly reason: OutboxDraftClosedReason.Encoded
  }
}

/**
 * Audit record of the message id check_drafts learned for a draft recorded without one.
 *
 * **Details**
 *
 * A draft whose `DraftCreated` record has no RFC 5322 message id learns it the next time `check_drafts` reads it, so
 * it can still be found after it moves to another folder.
 *
 * @see {@link OutboxDraftIdentifiedRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxDraftIdentifiedRecord extends S.Opaque<
  OutboxDraftIdentifiedRecord,
  { readonly brand: unique symbol }
>()(
  S.TaggedStruct("DraftIdentified", {
    ...stamp,
    draftId: S.NonEmptyString.pipe(S.annotateKey({ description: "Graph id of the draft, as recorded at creation." })),
    internetMessageId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "RFC 5322 message id Graph returned for it." })
    )
  }).pipe(
    $I.annotate("OutboxDraftIdentifiedRecord", {
      description: "Audit record of the message id check_drafts learned for a draft recorded without one."
    })
  )
) {}

export declare namespace OutboxDraftIdentifiedRecord {
  /**
   * Encoded representation of {@link OutboxDraftIdentifiedRecord}.
   *
   * @see {@link OutboxDraftIdentifiedRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DraftIdentified"
    readonly at: string
    readonly auditId: string
    readonly version: 1
    readonly draftId: string
    readonly internetMessageId: string
  }
}

/**
 * One versioned line of the outbox audit log.
 *
 * **Details**
 *
 * Branch on a record with `OutboxAuditRecord.match`, or test it with `OutboxAuditRecord.guards`.
 *
 * @see {@link OutboxAuditRecord.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxAuditRecord = S.Union([
  OutboxDraftCreatedRecord,
  OutboxDraftDeletedRecord,
  OutboxSendIntentRecord,
  OutboxSendOutcomeRecord,
  OutboxEventCreatedRecord,
  OutboxEventUpdatedRecord,
  OutboxDraftBasisMarkedRecord,
  OutboxDraftBasisClearedRecord,
  OutboxDraftClosedRecord,
  OutboxDraftIdentifiedRecord
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("OutboxAuditRecord", { description: "One versioned line of the outbox audit log." })
)

export type OutboxAuditRecord = typeof OutboxAuditRecord.Type

export declare namespace OutboxAuditRecord {
  /**
   * Encoded representation of {@link OutboxAuditRecord}.
   *
   * @see {@link OutboxAuditRecord} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | OutboxDraftCreatedRecord.Encoded
    | OutboxDraftDeletedRecord.Encoded
    | OutboxSendIntentRecord.Encoded
    | OutboxSendOutcomeRecord.Encoded
    | OutboxEventCreatedRecord.Encoded
    | OutboxEventUpdatedRecord.Encoded
    | OutboxDraftBasisMarkedRecord.Encoded
    | OutboxDraftBasisClearedRecord.Encoded
    | OutboxDraftClosedRecord.Encoded
    | OutboxDraftIdentifiedRecord.Encoded
}

/**
 * A draft the server created and has not seen deleted, sent or closed.
 *
 * **Details**
 *
 * It carries whether the stale-basis category on it is one the server added.
 *
 * @see {@link OutboxOpenDraft.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxOpenDraft extends S.Opaque<OutboxOpenDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    basisMarked: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the latest mark or clear record of the draft is a mark." })
    ),
    created: OutboxDraftCreatedRecord.pipe(
      S.annotateKey({ description: "The latest DraftCreated record of the draft." })
    ),
    internetMessageId: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          "The draft's RFC 5322 message id: its DraftCreated record's own, else the latest one check_drafts learned."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("OutboxOpenDraft", {
      description: "A draft the server created and has not seen deleted, sent or closed."
    })
  )
) {}

export declare namespace OutboxOpenDraft {
  /**
   * Encoded representation of {@link OutboxOpenDraft}.
   *
   * @see {@link OutboxOpenDraft} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly basisMarked: boolean
    readonly created: OutboxDraftCreatedRecord.Encoded
    readonly internetMessageId?: string
  }
}

const isDraftCreated = OutboxAuditRecord.guards.DraftCreated
const isBasisMarked = OutboxAuditRecord.guards.DraftBasisMarked
const isDraftIdentified = OutboxAuditRecord.guards.DraftIdentified
const isEventCreated = OutboxAuditRecord.guards.EventCreated

const isTerminal = (
  record: OutboxAuditRecord
): record is OutboxDraftDeletedRecord | OutboxDraftClosedRecord | OutboxSendOutcomeRecord =>
  OutboxAuditRecord.guards.DraftDeleted(record) ||
  OutboxAuditRecord.guards.DraftClosed(record) ||
  (OutboxAuditRecord.guards.SendOutcome(record) && OutboxSendOutcome.is.Sent(record.outcome))

const isMarkOrClear = (
  record: OutboxAuditRecord
): record is OutboxDraftBasisMarkedRecord | OutboxDraftBasisClearedRecord =>
  isBasisMarked(record) || OutboxAuditRecord.guards.DraftBasisCleared(record)

/**
 * The open drafts in a log, in the order of their latest `DraftCreated` record.
 *
 * **Details**
 *
 * A draft is open while it has a `DraftCreated` record and no `DraftDeleted`, `DraftClosed` or `Sent` `SendOutcome`
 * record. Its `basisMarked` flag is true when its latest `DraftBasisMarked` or `DraftBasisCleared` record is a mark.
 * Its `internetMessageId` is the `DraftCreated` record's own, else the latest `DraftIdentified` one.
 *
 * **Example** (Reading an empty log)
 *
 * ```ts
 * import { openOutboxDrafts } from "@beep/m365-mcp/OutboxAuditLog"
 *
 * openOutboxDrafts([])
 * // => []
 * ```
 *
 * @category getters
 */
export const openOutboxDrafts = (records: ReadonlyArray<OutboxAuditRecord>): ReadonlyArray<OutboxOpenDraft> => {
  const closed = HashSet.fromIterable(A.map(A.filter(records, isTerminal), (record) => record.draftId))
  const marked = A.reduce(A.filter(records, isMarkOrClear), HashMap.empty<string, boolean>(), (states, record) =>
    HashMap.set(states, record.draftId, isBasisMarked(record))
  )
  const learned = A.reduce(A.filter(records, isDraftIdentified), HashMap.empty<string, string>(), (ids, record) =>
    HashMap.set(ids, record.draftId, record.internetMessageId)
  )
  return pipe(
    A.filter(records, isDraftCreated),
    A.reverse,
    A.dedupeWith((left, right) => left.draftId === right.draftId),
    A.reverse,
    A.filter((created) => !HashSet.has(closed, created.draftId)),
    A.map((created) =>
      OutboxOpenDraft.make({
        basisMarked: marked.pipe(HashMap.get(created.draftId), O.contains(true)),
        created,
        internetMessageId: O.orElse(created.internetMessageId, () => HashMap.get(learned, created.draftId))
      })
    )
  )
}

/**
 * Which outbox audit log step failed.
 *
 * **Example** (Guarding an audit failure reason)
 *
 * ```ts
 * import { OutboxAuditErrorReason } from "@beep/m365-mcp/OutboxAuditLog"
 *
 * OutboxAuditErrorReason.is.Append("Append")
 * // => true
 * ```
 *
 * @see {@link OutboxAuditErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export const OutboxAuditErrorReason = LiteralKit(["Directory", "Append", "Read"]).pipe(
  $I.annotate("OutboxAuditErrorReason", { description: "Which outbox audit log step failed." })
)

export type OutboxAuditErrorReason = typeof OutboxAuditErrorReason.Type

export declare namespace OutboxAuditErrorReason {
  /**
   * Encoded representation of {@link OutboxAuditErrorReason}.
   *
   * @see {@link OutboxAuditErrorReason} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export type Encoded = "Directory" | "Append" | "Read"
}

/**
 * Typed failure of the outbox audit log.
 *
 * **Example** (Constructing an audit failure)
 *
 * ```ts
 * import { OutboxAuditError } from "@beep/m365-mcp/OutboxAuditLog"
 *
 * OutboxAuditError.make({ message: "The audit log could not be read.", reason: "Read" }).reason
 * // => "Read"
 * ```
 *
 * @see {@link OutboxAuditError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OutboxAuditError extends S.TaggedError<OutboxAuditError, { readonly brand: unique symbol }>(
  $I.id("OutboxAuditError")
)(
  "OutboxAuditError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Human-readable failure; never record content." })),
    reason: OutboxAuditErrorReason.pipe(S.annotateKey({ description: "Which step failed." }))
  },
  { description: "Typed failure of the outbox audit log." }
) {}

export declare namespace OutboxAuditError {
  /**
   * Encoded representation of {@link OutboxAuditError}.
   *
   * @see {@link OutboxAuditError} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export interface Encoded {
    readonly _tag: "OutboxAuditError"
    readonly message: string
    readonly reason: OutboxAuditErrorReason.Encoded
  }
}

/**
 * The {@link OutboxAuditIds} service shape.
 *
 * @category services
 */
export interface OutboxAuditIdsShape {
  /**
   * A fresh audit id.
   */
  readonly next: Effect.Effect<string>
}

/**
 * Generates audit ids. Injectable so tests are deterministic.
 *
 * @category services
 */
export class OutboxAuditIds extends Context.Service<OutboxAuditIds, OutboxAuditIdsShape>()($I.id("OutboxAuditIds")) {
  /**
   * Random 128-bit audit ids, hex encoded.
   *
   * **Example** (Using random audit ids)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { OutboxAuditIds } from "@beep/m365-mcp/OutboxAuditLog"
   *
   * Layer.isLayer(OutboxAuditIds.layer)
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<OutboxAuditIds, never, SecureRandom.SecureRandom> = SecureRandom.SecureRandom.pipe(
    Effect.map((random) => {
      const next: OutboxAuditIdsShape["next"] = random.randomBytes(AUDIT_ID_BYTES).pipe(Effect.map(Hex.encode))
      return OutboxAuditIds.of({ next })
    }),
    Layer.effect(OutboxAuditIds)
  )
}

/**
 * The {@link OutboxAuditLog} service shape.
 *
 * @category services
 */
export interface OutboxAuditLogShape {
  /**
   * Append one record to its month's file and flush it to disk.
   */
  readonly append: (record: OutboxAuditRecord) => Effect.Effect<void, OutboxAuditError>
  /**
   * The latest `DraftCreated` record of a draft, when there is one.
   */
  readonly createdDraft: (draftId: string) => Effect.Effect<O.Option<OutboxDraftCreatedRecord>, OutboxAuditError>
  /**
   * Whether the log holds a `DraftCreated` record for a draft.
   */
  readonly hasCreatedDraft: (draftId: string) => Effect.Effect<boolean, OutboxAuditError>
  /**
   * Whether the log holds an `EventCreated` record for an event.
   */
  readonly hasCreatedEvent: (eventId: string) => Effect.Effect<boolean, OutboxAuditError>
  /**
   * The open drafts in the log.
   */
  readonly openDrafts: Effect.Effect<ReadonlyArray<OutboxOpenDraft>, OutboxAuditError>
  /**
   * A fresh audit id.
   */
  readonly nextAuditId: Effect.Effect<string>
}

const AuditLine = S.fromJsonString(OutboxAuditRecord).pipe(
  withStatics((schema) => ({
    /**
     * Encode an audit record as one JSON line.
     *
     * @category converting
     */
    encodeEffect: S.encodeEffect(schema),
    /**
     * Decode one JSON line into an audit record, or none when the line is torn or unknown.
     *
     * @category converting
     */
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

const failure =
  (failed: { readonly reason: OutboxAuditErrorReason; readonly message: string }) => (): OutboxAuditError =>
    OutboxAuditError.make(failed)

/**
 * The file name of the monthly audit log that holds a record.
 *
 * **Example** (Naming the month's file)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 *
 * import { OutboxDraftDeletedRecord, outboxAuditFileName } from "@beep/m365-mcp/OutboxAuditLog"
 *
 * outboxAuditFileName(
 *   OutboxDraftDeletedRecord.make({ at: DateTime.makeUnsafe("2030-01-15T00:00:00Z"), auditId: "audit-2", draftId: "message-id" })
 * )
 * // => "2030-01.jsonl"
 * ```
 *
 * @category formatting
 */
export const outboxAuditFileName = (record: OutboxAuditRecord): string =>
  `${record.at.pipe(DateTime.formatIso, Str.slice(0, MONTH_PREFIX_LENGTH))}${AUDIT_FILE_SUFFIX}`

const makeLog = Effect.fnUntraced(function* (
  directory: string
): Effect.fn.Return<OutboxAuditLogShape, OutboxAuditError, FileSystem.FileSystem | Path.Path | OutboxAuditIds> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const ids = yield* OutboxAuditIds
  const gate = yield* Semaphore.make(1)

  yield* fs
    .makeDirectory(directory, { mode: AUDIT_DIRECTORY_MODE, recursive: true })
    .pipe(Effect.mapError(failure({ message: "The audit log directory could not be created.", reason: "Directory" })))

  const appendLine = Effect.fnUntraced(function* (entry: {
    readonly fileName: string
    readonly line: string
  }): Effect.fn.Return<void, PlatformError.PlatformError, Scope.Scope> {
    const file = yield* fs.open(path.join(directory, entry.fileName), { flag: "a", mode: AUDIT_FILE_MODE })
    yield* file.writeAll(textEncoder.encode(Line.frameAfterBreak([entry.line])))
    yield* file.sync
  }, Effect.scoped)

  const readRecords = Effect.fnUntraced(function* (): Effect.fn.Return<
    ReadonlyArray<OutboxAuditRecord>,
    PlatformError.PlatformError
  > {
    const names = yield* fs.readDirectory(directory)
    const texts = yield* Effect.forEach(
      pipe(A.filter(names, Str.endsWith(AUDIT_FILE_SUFFIX)), A.sort(Order.String)),
      (name) => fs.readFileString(path.join(directory, name)),
      { concurrency: 1 }
    )
    return pipe(
      texts,
      A.flatMap(Line.records),
      A.map((line) => AuditLine.decodeUnknownOption(line)),
      A.getSomes
    )
  })

  const fromRecords = <Answer>(
    read: (records: ReadonlyArray<OutboxAuditRecord>) => Answer
  ): Effect.Effect<Answer, OutboxAuditError> =>
    readRecords().pipe(
      Effect.mapBoth({
        onFailure: failure({ message: "The audit log could not be read.", reason: "Read" }),
        onSuccess: read
      })
    )

  const hasRecord = (matches: (record: OutboxAuditRecord) => boolean): Effect.Effect<boolean, OutboxAuditError> =>
    fromRecords(A.some(matches))

  const append: OutboxAuditLogShape["append"] = Effect.fn("OutboxAuditLog.append")(function* (
    record: OutboxAuditRecord
  ): Effect.fn.Return<void, OutboxAuditError> {
    const line = yield* AuditLine.encodeEffect(record).pipe(
      Effect.mapError(failure({ message: "The audit record could not be encoded.", reason: "Append" }))
    )
    yield* gate
      .withPermits(1)(appendLine({ fileName: outboxAuditFileName(record), line }))
      .pipe(Effect.mapError(failure({ message: "The audit record could not be appended.", reason: "Append" })))
  })

  const createdDraft: OutboxAuditLogShape["createdDraft"] = Effect.fn("OutboxAuditLog.createdDraft")(
    (draftId: string) =>
      fromRecords(
        flow(
          A.filter(isDraftCreated),
          A.findLast((record) => record.draftId === draftId)
        )
      )
  )

  const hasCreatedDraft: OutboxAuditLogShape["hasCreatedDraft"] = Effect.fn("OutboxAuditLog.hasCreatedDraft")(
    (draftId: string) => hasRecord((record) => isDraftCreated(record) && record.draftId === draftId)
  )

  const hasCreatedEvent: OutboxAuditLogShape["hasCreatedEvent"] = Effect.fn("OutboxAuditLog.hasCreatedEvent")(
    (eventId: string) => hasRecord((record) => isEventCreated(record) && record.eventId === eventId)
  )

  const nextAuditId: OutboxAuditLogShape["nextAuditId"] = ids.next

  const openDrafts: OutboxAuditLogShape["openDrafts"] = Effect.withSpan(
    fromRecords(openOutboxDrafts),
    "OutboxAuditLog.openDrafts"
  )

  return OutboxAuditLog.of({ append, createdDraft, hasCreatedDraft, hasCreatedEvent, nextAuditId, openDrafts })
})

/**
 * Append-only audit log of the outbox server.
 *
 * @category services
 */
export class OutboxAuditLog extends Context.Service<OutboxAuditLog, OutboxAuditLogShape>()($I.id("OutboxAuditLog")) {
  /**
   * The audit log over a directory.
   *
   * **Details**
   *
   * The directory is created with mode 0700 when the layer is built, and the layer fails when it cannot be. Each
   * append opens the month's file in append mode, writes a newline, the record's line and a newline, and flushes them
   * to disk before it returns. The leading newline keeps the record on a line of its own when a crash left the file's
   * last line unterminated; readers skip empty lines and any line that does not decode, so a torn write never blocks a
   * later send. Appends are serialized.
   *
   * **Example** (Building the layer over a directory)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { OutboxAuditLog } from "@beep/m365-mcp/OutboxAuditLog"
   *
   * Layer.isLayer(OutboxAuditLog.layer("/var/lib/outbox/audit"))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layer = (
    directory: string
  ): Layer.Layer<OutboxAuditLog, OutboxAuditError, FileSystem.FileSystem | Path.Path | OutboxAuditIds> =>
    Layer.effect(OutboxAuditLog, makeLog(directory))
}

/**
 * Tool handlers of the Microsoft 365 outbox server.
 *
 * **Details**
 *
 * The handlers compose the `@beep/m365` driver's app-only verbs with the attachment source, the basis reader, the
 * send guard, the event update guard and the audit log. A draft's pins are read and checked against the caller's view
 * before the draft is created, and rechecked whenever it is read. Draft sending is fail-closed until a Graph operation
 * can bind the sent content to the checked snapshot. An event is updated only when this server recorded creating it
 * and it has no attendee, because Graph mails a meeting's attendees when it changes. The send guard sees the stored
 * attachments as they are: each one is downloaded and hashed on every read and every send.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import type * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Tool from "effect/ai/Tool"
import * as Digest from "effect/crypto/Digest"

import type { M365EventDraft } from "@beep/m365/M365"
import {
  GraphPathSegment,
  M365,
  M365AddMessageAttachmentRequest,
  M365CreateDraftMessageRequest,
  M365CreateEventRequest,
  M365DeleteDraftMessageRequest,
  M365EventPatch,
  M365GetEventRequest,
  M365GetMailFolderRequest,
  M365GetMessageRequest,
  M365IdempotencyKey,
  M365ListMessagesRequest,
  M365MailBody,
  M365MailDraft,
  M365UpdateEventRequest,
  M365UpdateMessageCategoriesRequest
} from "@beep/m365/M365"
import type { M365Error } from "@beep/m365/M365Error"
import type { GraphMessage } from "@beep/m365/M365Graph"
import { PosInt } from "@beep/schema/PosInt"

import type { OutboxAttachmentError } from "./OutboxAttachmentSource.service.ts"
import {
  OUTBOX_DEFAULT_MAX_ATTACHMENTS,
  OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES,
  OutboxAttachmentSource
} from "./OutboxAttachmentSource.service.ts"
import type { OutboxAuditError, OutboxDraftClosedReason, OutboxOpenDraft } from "./OutboxAuditLog.service.ts"
import {
  OutboxAuditLog,
  OutboxDraftBasisClearedRecord,
  OutboxDraftBasisMarkedRecord,
  OutboxDraftClosedRecord,
  OutboxDraftCreatedRecord,
  OutboxDraftDeletedRecord,
  OutboxDraftIdentifiedRecord,
  OutboxEventCreatedRecord,
  OutboxEventUpdatedRecord,
  OutboxSendOutcomeRecord
} from "./OutboxAuditLog.service.ts"
import type {
  OutboxBasisChangedField,
  OutboxBasisError,
  OutboxBasisReport,
  OutboxBasisVerdict
} from "./OutboxBasis.rules.ts"
import { OutboxBasisStatus, makeBasisReport } from "./OutboxBasis.rules.ts"
import { OutboxBasisReader } from "./OutboxBasisReader.service.ts"
import { OutboxEventUpdateCheck, OutboxEventUpdateRefusalReason, checkEventUpdate } from "./OutboxEventGuard.rules.ts"
import type { OutboxSendMismatchField } from "./OutboxSendGuard.rules.ts"
import {
  OutboxSendCheck,
  checkSendExpectation,
  sameAttachments,
  storedRecipientAddresses
} from "./OutboxSendGuard.rules.ts"
import type { OutboxStoredAttachmentError } from "./OutboxStoredAttachments.rules.ts"
import { OutboxStoredAttachmentsRequest, readStoredAttachments } from "./OutboxStoredAttachments.rules.ts"
import type { OutboxCreateDraftParams, OutboxSendDraftParams, OutboxUpdateEventParams } from "./OutboxTools.schema.ts"
import {
  OUTBOX_BASIS_STALE_CATEGORY,
  OutboxDraftCheck,
  OutboxDraftClosed,
  OutboxDraftCreated,
  OutboxDraftMarkOutcome,
  OutboxDraftRef,
  OutboxDraftUnreadable,
  OutboxDraftView,
  OutboxDraftsChecked,
  OutboxEventCreated,
  OutboxEventUpdated,
  OutboxSendResult,
  OutboxToolError,
  OutboxToolkit,
  OutboxVerdictCounts
} from "./OutboxTools.schema.ts"
import { $I } from "./internal/identity.ts"
import { odataEquals } from "./internal/oDataFilter.ts"

const NOT_FOUND_STATUS = 404

const PRECONDITION_FAILED_STATUS = 412

const STORED_BYTES_ALLOWANCE = 2

const MESSAGE_ID_COPIES_PAGE_SIZE = 5

const DRAFT_METADATA_ONLY_SELECT = "id,isDraft,categories,changeKey,internetMessageId"

const MOVED_DRAFT_WITH_FOLDER_SELECT = `${DRAFT_METADATA_ONLY_SELECT},parentFolderId`

const DELETED_ITEMS_FOLDER = "deleteditems"

const INTERNET_MESSAGE_ID_SELECT = "id,internetMessageId"

class OutboxRefusal extends S.TaggedError<OutboxRefusal, { readonly brand: unique symbol }>($I.id("OutboxRefusal"))(
  "OutboxRefusal",
  {
    message: S.String.annotateKey({ description: "Message returned to the caller." }),
    reason: S.String.annotateKey({ description: "Stable word naming why the handler refused." })
  },
  { description: "A refusal raised by an outbox tool handler itself." }
) {}

class OutboxGraphItem extends S.Opaque<OutboxGraphItem, { readonly brand: unique symbol }>()(
  S.Struct({
    id: GraphPathSegment.annotateKey({ description: "Graph id of the item, safe to put in a request path." })
  }).pipe($I.annotate("OutboxGraphItem", { description: "A Graph item id checked as a request path segment." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class OutboxEventKey extends S.Opaque<OutboxEventKey, { readonly brand: unique symbol }>()(
  S.Struct({
    idempotencyKey: M365IdempotencyKey.annotateKey({ description: "Key stored on an event this server creates." })
  }).pipe($I.annotate("OutboxEventKey", { description: "The idempotency key of an event this server creates." }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

type OutboxFailure =
  | M365Error
  | OutboxAttachmentError
  | OutboxAuditError
  | OutboxBasisError
  | OutboxRefusal
  | OutboxStoredAttachmentError

interface OutboxToolCall {
  readonly operation: string
  readonly retryableWhenTransient: boolean
  readonly toolName: string
}

const driverMessage = ({ error, operation }: { readonly error: M365Error; readonly operation: string }): string =>
  Match.value(error.reason).pipe(
    Match.when(
      "AmbiguousWrite",
      () =>
        `Microsoft 365 ${operation} may or may not have happened (AmbiguousWrite). Check the mailbox before trying again.`
    ),
    Match.when(
      (reason) => reason === "ResponseStatus" && O.contains(error.status, NOT_FOUND_STATUS),
      () =>
        `Microsoft 365 ${operation} failed: no such item in the mailbox. A draft that was sent or deleted is no longer there.`
    ),
    Match.orElse((reason) => `Microsoft 365 ${operation} failed: ${reason}`)
  )

const toOutboxToolError = (tool: OutboxToolCall) =>
  Match.type<OutboxFailure>().pipe(
    Match.tag("M365Error", (error) =>
      OutboxToolError.make({
        message: driverMessage({ error, operation: tool.operation }),
        operation: tool.operation,
        reason: O.some(error.reason),
        retryable: tool.retryableWhenTransient && (error.reason === "Throttled" || error.reason === "Transport"),
        toolName: tool.toolName
      })
    ),
    Match.orElse((error) =>
      OutboxToolError.make({
        message: error.message,
        operation: tool.operation,
        reason: O.some(error.reason),
        retryable: false,
        toolName: tool.toolName
      })
    )
  )

const finalizeOutboxTool =
  (tool: OutboxToolCall) =>
  <A2, R>(effect: Effect.Effect<A2, OutboxFailure, R>): Effect.Effect<A2, OutboxToolError, R> =>
    effect.pipe(Effect.mapError(toOutboxToolError(tool)))

const completedWithoutAudit = (what: string) => (): OutboxRefusal =>
  OutboxRefusal.make({
    message: `${what}, but its audit record could not be written. Do not repeat the call.`,
    reason: "Audit"
  })

const eventUpdateRefusalMessage = OutboxEventUpdateRefusalReason.match({
  HasAttendees: () =>
    "The event has attendees, and Microsoft 365 mails them when it changes, so it was not updated. This server sends mail only through m365_outbox_send_draft.",
  NotCreatedHere: () => "This server has no record of creating that event, so it was not updated."
})

const nonEmpty = O.filter(Str.isNonEmpty)

const MarkPlan = S.TaggedUnion({
  Clear: { categories: S.Array(S.String) },
  Keep: { outcome: OutboxDraftMarkOutcome },
  Reconcile: {},
  Set: { categories: S.Array(S.String) }
})

type MarkPlan = typeof MarkPlan.Type

const planMark = ({
  basisMarked,
  categories,
  verdict
}: {
  readonly basisMarked: boolean
  readonly categories: ReadonlyArray<string>
  readonly verdict: OutboxBasisVerdict
}): MarkPlan =>
  Match.value({
    basisMarked,
    carries: A.contains(categories, OUTBOX_BASIS_STALE_CATEGORY),
    current: verdict === "PinnedCurrent",
    stale: verdict === "PinnedStale"
  }).pipe(
    Match.when({ carries: true, stale: true }, (): MarkPlan => MarkPlan.cases.Keep.make({ outcome: "AlreadySet" })),
    Match.when({ stale: true }, (): MarkPlan =>
      MarkPlan.cases.Set.make({ categories: A.append(categories, OUTBOX_BASIS_STALE_CATEGORY) })
    ),
    Match.when({ basisMarked: true, carries: true, current: true }, (): MarkPlan =>
      MarkPlan.cases.Clear.make({
        categories: A.filter(categories, (category) => category !== OUTBOX_BASIS_STALE_CATEGORY)
      })
    ),
    Match.when({ basisMarked: true, carries: false }, (): MarkPlan => MarkPlan.cases.Reconcile.make({})),
    Match.orElse((): MarkPlan => MarkPlan.cases.Keep.make({ outcome: "None" }))
  )

const changedFieldsOf = (report: OutboxBasisReport): ReadonlyArray<OutboxBasisChangedField> =>
  pipe(
    report.pins,
    A.flatMap(({ status }) => (OutboxBasisStatus.guards.Changed(status) ? status.fields : A.empty())),
    A.dedupe
  )

const DraftOutcome = S.TaggedUnion({
  Checked: { entry: OutboxDraftCheck },
  Closed: { entry: OutboxDraftClosed },
  Unreadable: { entry: OutboxDraftUnreadable }
})

type DraftOutcome = typeof DraftOutcome.Type

const entryOf = <Entry>(outcome: { readonly entry: Entry }): Entry => outcome.entry

interface MarkResult {
  readonly mark: OutboxDraftMarkOutcome
  readonly markFailure: O.Option<string>
}

const marked = (mark: OutboxDraftMarkOutcome): MarkResult => ({ mark, markFailure: O.none() })

const markFailed = (reason: string): MarkResult => ({ mark: "Failed", markFailure: O.some(reason) })

/**
 * The mailbox and download limits the outbox tool handlers are bound to.
 *
 * **Details**
 *
 * The mailbox comes from server configuration, never from a tool parameter. The limits say how much a read or a
 * send may download when it verifies a draft's stored attachments.
 *
 * **Example** (Bind the handlers to a mailbox)
 *
 * ```ts
 * import { OutboxHandlerSettings } from "@beep/m365-mcp/OutboxHandlers"
 *
 * OutboxHandlerSettings.make({ mailbox: "mailbox@example.test" }).maxAttachments
 * // => 20
 * ```
 *
 * @see {@link OutboxHandlerSettings.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxHandlerSettings extends S.Opaque<OutboxHandlerSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    mailbox: GraphPathSegment.annotateKey({
      description: "The only mailbox any handler addresses; from server configuration, never a tool parameter."
    }),
    maxAttachments: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENTS)),
      S.annotateKey({ description: "Largest number of stored attachments a read or send will download." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENTS))
    ),
    maxMessageAttachmentBytes: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES)),
      S.annotateKey({
        description:
          "Per-message attachment byte limit. A draft whose attachments Graph reports as more than twice this is not downloaded."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(OUTBOX_DEFAULT_MAX_ATTACHMENT_BYTES))
    )
  }).pipe(
    $I.annotate("OutboxHandlerSettings", {
      description: "The mailbox and download limits the outbox tool handlers are bound to."
    })
  )
) {}

export declare namespace OutboxHandlerSettings {
  /**
   * {@link OutboxHandlerSettings} as it is encoded.
   *
   * @see {@link OutboxHandlerSettings} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly mailbox: string
    readonly maxAttachments?: number
    readonly maxMessageAttachmentBytes?: number
  }
}

/**
 * Build the handler layer of the outbox toolkit.
 *
 * **Gotchas**
 *
 * check_drafts appends the mark record before it sets the stale-basis category and removes the category before it
 * records the clear, so a failure leaves a record without a category (reconciled on the next call), never a category
 * without a record. Graph gives a message a new id when it moves to another folder, so after a 404 a draft is found
 * by the RFC 5322 message id recorded when it was created. send_draft refuses a draft this server did not record
 * creating before it reads anything: the expectation guard proves only that the caller restated the draft, not that
 * the draft is this server's own.
 *
 * **Example** (Compose the handler layer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { OutboxHandlerSettings, makeOutboxToolkitHandlers } from "@beep/m365-mcp/OutboxHandlers"
 *
 * Layer.isLayer(makeOutboxToolkitHandlers(OutboxHandlerSettings.make({ mailbox: "mailbox@example.test" })))
 * // => true
 * ```
 *
 * @category layers
 */
export const makeOutboxToolkitHandlers = (
  settings: OutboxHandlerSettings
): Layer.Layer<
  Tool.HandlersFor<typeof OutboxToolkit.tools>,
  never,
  M365 | OutboxAttachmentSource | OutboxAuditLog | OutboxBasisReader | Digest.Digest
> =>
  OutboxToolkit.toLayer(
    Effect.gen(function* () {
      const m365 = yield* M365
      const crypto = yield* Digest.Digest
      const source = yield* OutboxAttachmentSource
      const audit = yield* OutboxAuditLog
      const reader = yield* OutboxBasisReader
      const userId = O.some(settings.mailbox)

      const readMessage = (draftId: GraphPathSegment) =>
        m365.getMessage(M365GetMessageRequest.make({ messageId: draftId, userId }))

      const readStored = (draftId: GraphPathSegment) =>
        readStoredAttachments(
          OutboxStoredAttachmentsRequest.make({
            draftId,
            mailbox: settings.mailbox,
            maxAttachments: settings.maxAttachments,
            maxReportedBytes: settings.maxMessageAttachmentBytes * STORED_BYTES_ALLOWANCE
          })
        ).pipe(Effect.provideService(M365, m365), Effect.provideService(Digest.Digest, crypto))

      const deleteDraft = (draftId: GraphPathSegment) =>
        m365.deleteDraftMessage(M365DeleteDraftMessageRequest.make({ messageId: draftId, userId }))

      const closeDraft = Effect.fnUntraced(function* ({
        open,
        reason
      }: {
        readonly open: OutboxOpenDraft
        readonly reason: OutboxDraftClosedReason
      }): Effect.fn.Return<OutboxDraftClosed> {
        const { draftId, subject } = open.created
        const recorded = yield* Effect.isSuccess(
          audit.append(
            OutboxDraftClosedRecord.make({
              at: yield* DateTime.now,
              auditId: yield* audit.nextAuditId,
              draftId,
              reason
            })
          )
        )
        return OutboxDraftClosed.make({ draftId, reason, recorded, subject })
      })

      const appendMark = Effect.fnUntraced(function* ({
        draftId,
        fields
      }: {
        readonly draftId: string
        readonly fields: ReadonlyArray<OutboxBasisChangedField>
      }): Effect.fn.Return<void, OutboxAuditError> {
        const at = yield* DateTime.now
        const auditId = yield* audit.nextAuditId
        return yield* audit.append(OutboxDraftBasisMarkedRecord.make({ at, auditId, draftId, fields }))
      })

      const appendIdentified = Effect.fnUntraced(function* ({
        draftId,
        internetMessageId
      }: {
        readonly draftId: string
        readonly internetMessageId: string
      }): Effect.fn.Return<void, OutboxAuditError> {
        const at = yield* DateTime.now
        const auditId = yield* audit.nextAuditId
        return yield* audit.append(OutboxDraftIdentifiedRecord.make({ at, auditId, draftId, internetMessageId }))
      })

      const appendClear = Effect.fnUntraced(function* (draftId: string): Effect.fn.Return<void, OutboxAuditError> {
        const at = yield* DateTime.now
        const auditId = yield* audit.nextAuditId
        return yield* audit.append(OutboxDraftBasisClearedRecord.make({ at, auditId, draftId }))
      })

      const writeCategoriesIfUnchanged = ({
        categories,
        changeKey,
        messageId
      }: {
        readonly categories: ReadonlyArray<string>
        readonly changeKey: string
        readonly messageId: GraphPathSegment
      }): Effect.Effect<void, string> =>
        m365
          .updateMessageCategories(
            M365UpdateMessageCategoriesRequest.make({ categories, changeKey: O.some(changeKey), messageId, userId })
          )
          .pipe(
            Effect.asVoid,
            Effect.mapError((error): string =>
              O.contains(error.status, PRECONDITION_FAILED_STATUS) ? "ChangedSinceRead" : error.reason
            )
          )

      const setCategory = Effect.fnUntraced(function* ({
        categories,
        changeKey,
        draftId,
        fields,
        messageId
      }: {
        readonly categories: ReadonlyArray<string>
        readonly changeKey: string
        readonly draftId: string
        readonly fields: ReadonlyArray<OutboxBasisChangedField>
        readonly messageId: GraphPathSegment
      }): Effect.fn.Return<MarkResult> {
        const recorded = yield* Effect.isSuccess(appendMark({ draftId, fields }))
        if (!recorded) {
          return markFailed("Audit")
        }
        return yield* writeCategoriesIfUnchanged({ categories, changeKey, messageId }).pipe(
          Effect.match({
            onFailure: markFailed,
            onSuccess: () => marked("Set")
          })
        )
      })

      const clearCategory = Effect.fnUntraced(function* ({
        categories,
        changeKey,
        draftId,
        messageId
      }: {
        readonly categories: ReadonlyArray<string>
        readonly changeKey: string
        readonly draftId: string
        readonly messageId: GraphPathSegment
      }): Effect.fn.Return<MarkResult> {
        const cleared = yield* Effect.result(writeCategoriesIfUnchanged({ categories, changeKey, messageId }))
        if (Result.isFailure(cleared)) {
          return markFailed(cleared.failure)
        }
        const recorded = yield* Effect.isSuccess(appendClear(draftId).pipe(Effect.retry({ times: 1 })))
        return marked(recorded ? "Cleared" : "ClearedUnrecorded")
      })

      const applyMark = ({
        changeKey,
        draftId,
        fields,
        messageId,
        plan
      }: {
        readonly changeKey: O.Option<string>
        readonly draftId: string
        readonly fields: ReadonlyArray<OutboxBasisChangedField>
        readonly messageId: GraphPathSegment
        readonly plan: MarkPlan
      }): Effect.Effect<MarkResult> =>
        MarkPlan.match(plan, {
          Clear: ({ categories }) =>
            O.match(changeKey, {
              onNone: () => Effect.succeed(markFailed("NoChangeKey")),
              onSome: (key) => clearCategory({ categories, changeKey: key, draftId, messageId })
            }),
          Keep: ({ outcome }) => Effect.succeed(marked(outcome)),
          Reconcile: () =>
            appendClear(draftId).pipe(
              Effect.ignore({
                log: "Warn",
                message: "A stale-basis mark with no category could not be cleared; the next check tries again"
              }),
              Effect.as(marked("None"))
            ),
          Set: ({ categories }) =>
            O.match(changeKey, {
              onNone: () => Effect.succeed(markFailed("NoChangeKey")),
              onSome: (key) => setCategory({ categories, changeKey: key, draftId, fields, messageId })
            })
        })

      const liveDraftHit = ({
        deletedItemsId,
        drafts
      }: {
        readonly deletedItemsId: Effect.Effect<string, string>
        readonly drafts: ReadonlyArray<GraphMessage>
      }): Effect.Effect<O.Option<GraphMessage>, string> =>
        A.some(drafts, (message) => O.isSome(message.parentFolderId))
          ? Effect.map(deletedItemsId, (deleted) =>
              A.findFirst(drafts, (message) => !O.contains(message.parentFolderId, deleted))
            )
          : Effect.succeed(A.head(drafts))

      const findMoved = ({
        deletedItemsId,
        internetMessageId
      }: {
        readonly deletedItemsId: Effect.Effect<string, string>
        readonly internetMessageId: O.Option<string>
      }): Effect.Effect<O.Option<GraphMessage>, string> =>
        O.match(internetMessageId, {
          onNone: () => Effect.succeedNone,
          onSome: (id) =>
            m365
              .listMessages(
                M365ListMessagesRequest.make({
                  filter: O.some(odataEquals("internetMessageId", id)),
                  select: O.some(MOVED_DRAFT_WITH_FOLDER_SELECT),
                  top: O.some(MESSAGE_ID_COPIES_PAGE_SIZE),
                  userId
                })
              )
              .pipe(
                Effect.mapError((error): string => error.reason),
                Effect.flatMap((page) => {
                  const isStillDraft = (message: GraphMessage): boolean => O.contains(message.isDraft, true)
                  const drafts = A.filter(page.value, isStillDraft)
                  const others = A.filter(page.value, (message) => !isStillDraft(message))
                  return A.isReadonlyArrayEmpty(drafts)
                    ? Effect.succeed(A.head(others))
                    : Effect.map(liveDraftHit({ deletedItemsId, drafts }), (live) =>
                        O.orElse(live, () => A.findFirst(others, (message) => O.contains(message.isDraft, false)))
                      )
                })
              )
        })

      const locateDraft = ({
        deletedItemsId,
        open
      }: {
        readonly deletedItemsId: Effect.Effect<string, string>
        readonly open: OutboxOpenDraft
      }): Effect.Effect<O.Option<{ readonly message: GraphMessage; readonly messageId: GraphPathSegment }>, string> =>
        OutboxGraphItem.decodeUnknownEffect({ id: open.created.draftId }).pipe(
          Effect.mapError((): string => "InvalidId"),
          Effect.flatMap(({ id }) =>
            m365
              .getMessage(
                M365GetMessageRequest.make({ messageId: id, select: O.some(DRAFT_METADATA_ONLY_SELECT), userId })
              )
              .pipe(
                Effect.asSome,
                Effect.catch((error) =>
                  error.reason === "ResponseStatus" && O.contains(error.status, NOT_FOUND_STATUS)
                    ? findMoved({ deletedItemsId, internetMessageId: open.internetMessageId })
                    : Effect.fail(error.reason)
                )
              )
          ),
          Effect.flatMap(
            O.match({
              onNone: () => Effect.succeedNone,
              onSome: (message) =>
                OutboxGraphItem.decodeUnknownEffect({ id: message.id }).pipe(
                  Effect.mapBoth({
                    onFailure: (): string => "InvalidId",
                    onSuccess: ({ id }) => O.some({ message, messageId: id })
                  })
                )
            })
          )
        )

      const checkOpenDraft = Effect.fnUntraced(function* ({
        deletedItemsId,
        open
      }: {
        readonly deletedItemsId: Effect.Effect<string, string>
        readonly open: OutboxOpenDraft
      }): Effect.fn.Return<DraftOutcome> {
        const { basis, draftId, subject } = open.created
        const unreadable = (reason: string): DraftOutcome =>
          DraftOutcome.cases.Unreadable.make({ entry: OutboxDraftUnreadable.make({ draftId, reason, subject }) })
        const closed = (reason: OutboxDraftClosedReason): Effect.Effect<DraftOutcome> =>
          closeDraft({ open, reason }).pipe(Effect.map((entry) => DraftOutcome.cases.Closed.make({ entry })))
        const located = yield* Effect.result(locateDraft({ deletedItemsId, open }))
        if (Result.isFailure(located)) {
          return unreadable(located.failure)
        }
        if (O.isNone(located.success)) {
          return yield* closed("Missing")
        }
        const { message, messageId } = located.success.value
        if (O.isNone(message.isDraft)) {
          return unreadable("IncompleteDraft")
        }
        if (!message.isDraft.value) {
          return yield* closed("Sent")
        }
        if (O.isNone(open.internetMessageId)) {
          yield* message.internetMessageId.pipe(
            nonEmpty,
            O.match({
              onNone: () => Effect.void,
              onSome: (internetMessageId) =>
                appendIdentified({ draftId, internetMessageId }).pipe(
                  Effect.ignore({
                    log: "Debug",
                    message: "The draft message id could not be recorded; the next check tries again"
                  })
                )
            })
          )
        }
        const statuses = yield* Effect.forEach(basis, reader.recheck, { concurrency: 1 })
        const report = makeBasisReport(basis, statuses)
        const plan = planMark({
          basisMarked: open.basisMarked,
          categories: O.match(message.categories, { onNone: A.empty, onSome: A.filter(Str.isNonEmpty) }),
          verdict: report.verdict
        })
        const markResult = yield* applyMark({
          changeKey: nonEmpty(message.changeKey),
          draftId,
          fields: changedFieldsOf(report),
          messageId,
          plan
        })
        return DraftOutcome.cases.Checked.make({
          entry: OutboxDraftCheck.make({
            draftId,
            mark: markResult.mark,
            markFailure: markResult.markFailure,
            subject,
            verdict: report.verdict
          })
        })
      })

      const m365_outbox_create_draft = Effect.fn("M365Outbox.m365_outbox_create_draft")(
        function* (params: OutboxCreateDraftParams): Effect.fn.Return<OutboxDraftCreated, OutboxFailure> {
          const attachments = yield* source.resolve(params.attachmentPaths)
          const basis = yield* Effect.forEach(params.basis, reader.observe, { concurrency: 1 })
          const message = yield* m365.createDraftMessage(
            M365CreateDraftMessageRequest.make({
              draft: M365MailDraft.make({
                bccRecipients: params.bcc,
                body: M365MailBody.make({ content: params.body, contentType: params.bodyType }),
                ccRecipients: params.cc,
                subject: params.subject,
                toRecipients: params.to
              }),
              userId
            })
          )
          const internetMessageId = yield* message.internetMessageId.pipe(
            nonEmpty,
            O.match({
              onNone: () =>
                m365
                  .getMessage(
                    M365GetMessageRequest.make({
                      messageId: message.id,
                      select: O.some(INTERNET_MESSAGE_ID_SELECT),
                      userId
                    })
                  )
                  .pipe(
                    Effect.map((read) => nonEmpty(read.internetMessageId)),
                    Effect.orElseSucceed(O.none<string>)
                  ),
              onSome: Effect.succeedSome
            })
          )
          const digests = A.map(attachments, (attachment) => attachment.digest)
          const attachAndRecord = Effect.fnUntraced(function* (): Effect.fn.Return<void, OutboxFailure> {
            yield* Effect.forEach(
              attachments,
              (attachment) =>
                m365.addMessageAttachment(
                  M365AddMessageAttachmentRequest.make({
                    content: attachment.content,
                    contentType: attachment.contentType,
                    messageId: message.id,
                    name: attachment.name,
                    userId
                  })
                ),
              { concurrency: 1, discard: true }
            )
            const stored = yield* readStored(message.id)
            if (!sameAttachments(stored, digests)) {
              return yield* OutboxRefusal.make({
                message: "The attachments Microsoft 365 stored do not match the local files, so the draft was deleted.",
                reason: "RoundTripMismatch"
              })
            }
            yield* audit.append(
              OutboxDraftCreatedRecord.make({
                at: yield* DateTime.now,
                attachments: digests,
                auditId: yield* audit.nextAuditId,
                basis,
                bcc: params.bcc,
                cc: params.cc,
                draftId: message.id,
                internetMessageId,
                subject: params.subject,
                to: params.to
              })
            )
          })
          yield* attachAndRecord().pipe(
            Effect.onError(() =>
              deleteDraft(message.id).pipe(
                Effect.ignore({ log: "Warn", message: "A draft that failed its checks could not be deleted" })
              )
            )
          )

          return OutboxDraftCreated.make({
            attachments: digests,
            basis,
            draftId: message.id,
            webLink: message.webLink
          })
        },
        finalizeOutboxTool({
          operation: "createDraft",
          retryableWhenTransient: false,
          toolName: "m365_outbox_create_draft"
        })
      )

      const m365_outbox_create_event = Effect.fn("M365Outbox.m365_outbox_create_event")(
        function* (params: M365EventDraft): Effect.fn.Return<OutboxEventCreated, OutboxFailure> {
          const auditId = yield* audit.nextAuditId
          const event = yield* m365.createEvent(
            M365CreateEventRequest.make({
              event: params,
              idempotencyKey: O.map(
                OutboxEventKey.decodeUnknownOption({ idempotencyKey: `outbox:${auditId}` }),
                (key) => key.idempotencyKey
              ),
              userId
            })
          )
          yield* audit
            .append(
              OutboxEventCreatedRecord.make({
                at: yield* DateTime.now,
                auditId,
                eventId: event.id,
                subject: params.subject
              })
            )
            .pipe(Effect.mapError(completedWithoutAudit("The event was created")))

          return OutboxEventCreated.make({ eventId: event.id, webLink: event.webLink })
        },
        finalizeOutboxTool({
          operation: "createEvent",
          retryableWhenTransient: false,
          toolName: "m365_outbox_create_event"
        })
      )

      const m365_outbox_delete_draft = Effect.fn("M365Outbox.m365_outbox_delete_draft")(
        function* (params: OutboxDraftRef): Effect.fn.Return<OutboxDraftRef, OutboxFailure> {
          const message = yield* readMessage(params.draftId)
          if (!O.contains(message.isDraft, true)) {
            return yield* OutboxRefusal.make({
              message: "The message is not a draft, so it was not deleted.",
              reason: "NotADraft"
            })
          }
          if (!(yield* audit.hasCreatedDraft(params.draftId))) {
            return yield* OutboxRefusal.make({
              message: "This server has no record of creating that draft, so it was not deleted.",
              reason: "NotCreatedHere"
            })
          }
          yield* deleteDraft(params.draftId)
          yield* audit
            .append(
              OutboxDraftDeletedRecord.make({
                at: yield* DateTime.now,
                auditId: yield* audit.nextAuditId,
                draftId: params.draftId
              })
            )
            .pipe(Effect.mapError(completedWithoutAudit("The draft was deleted")))

          return OutboxDraftRef.make({ draftId: params.draftId })
        },
        finalizeOutboxTool({
          operation: "deleteDraft",
          retryableWhenTransient: true,
          toolName: "m365_outbox_delete_draft"
        })
      )

      const m365_outbox_get_draft = Effect.fn("M365Outbox.m365_outbox_get_draft")(
        function* (params: OutboxDraftRef): Effect.fn.Return<OutboxDraftView, OutboxFailure> {
          const draft = yield* readMessage(params.draftId)
          const stored = yield* readStored(params.draftId)
          const created = yield* audit.createdDraft(params.draftId)
          const pins = O.match(created, { onNone: A.empty, onSome: (record) => record.basis })
          const statuses = yield* Effect.forEach(pins, reader.recheck, { concurrency: 1 })

          return OutboxDraftView.make({
            attachments: stored,
            basis: makeBasisReport(pins, statuses),
            bcc: storedRecipientAddresses(draft.bccRecipients),
            bodyLength: pipe(
              draft.body,
              O.flatMap((body) => body.content),
              O.match({ onNone: () => 0, onSome: Str.length })
            ),
            cc: storedRecipientAddresses(draft.ccRecipients),
            draftId: params.draftId,
            isDraft: O.contains(draft.isDraft, true),
            subject: draft.subject,
            to: storedRecipientAddresses(draft.toRecipients),
            webLink: draft.webLink
          })
        },
        finalizeOutboxTool({ operation: "getDraft", retryableWhenTransient: true, toolName: "m365_outbox_get_draft" })
      )

      const m365_outbox_send_draft = Effect.fn("M365Outbox.m365_outbox_send_draft")(
        function* (params: OutboxSendDraftParams): Effect.fn.Return<OutboxSendResult, OutboxFailure> {
          const auditId = yield* audit.nextAuditId
          const refused = Effect.fnUntraced(function* (
            mismatches: ReadonlyArray<OutboxSendMismatchField>
          ): Effect.fn.Return<OutboxSendResult> {
            const auditRecorded = yield* Effect.isSuccess(
              audit.append(
                OutboxSendOutcomeRecord.make({
                  at: yield* DateTime.now,
                  auditId,
                  draftId: params.draftId,
                  mismatches,
                  outcome: "Refused"
                })
              )
            )
            return OutboxSendResult.make({ auditId, auditRecorded, mismatches, outcome: "Refused" })
          })

          if (!(yield* audit.hasCreatedDraft(params.draftId))) {
            return yield* refused(["NotCreatedHere"])
          }
          const draft = yield* readMessage(params.draftId)
          const stored = yield* readStored(params.draftId).pipe(
            Effect.asSome,
            Effect.catchTag("OutboxStoredAttachmentError", () => Effect.succeedNone)
          )
          if (O.isNone(stored)) {
            return yield* refused(["Attachments"])
          }
          const mismatch = checkSendExpectation(
            OutboxSendCheck.make({ draft, expect: params.expect, stored: stored.value })
          )
          if (O.isSome(mismatch)) {
            return yield* refused(mismatch.value.fields)
          }

          return yield* refused(["VersionUnbound"])
        },
        finalizeOutboxTool({
          operation: "sendDraft",
          retryableWhenTransient: false,
          toolName: "m365_outbox_send_draft"
        })
      )

      const m365_outbox_check_drafts = Effect.fn("M365Outbox.m365_outbox_check_drafts")(
        function* (): Effect.fn.Return<OutboxDraftsChecked, OutboxFailure> {
          const open = yield* audit.openDrafts
          const deletedItemsId = yield* Effect.cached(
            m365
              .getMailFolder(M365GetMailFolderRequest.make({ folder: DELETED_ITEMS_FOLDER, userId }))
              .pipe(Effect.mapBoth({ onFailure: (error): string => error.reason, onSuccess: (folder) => folder.id }))
          )
          const outcomes = yield* Effect.forEach(open, (draft) => checkOpenDraft({ deletedItemsId, open: draft }), {
            concurrency: 1
          })
          const drafts = A.map(A.filter(outcomes, DraftOutcome.guards.Checked), entryOf)
          const countOf = (verdict: OutboxBasisVerdict): number =>
            A.length(A.filter(drafts, (draft) => draft.verdict === verdict))

          return OutboxDraftsChecked.make({
            closed: A.map(A.filter(outcomes, DraftOutcome.guards.Closed), entryOf),
            counts: OutboxVerdictCounts.make({
              PinnedCurrent: countOf("PinnedCurrent"),
              PinnedStale: countOf("PinnedStale"),
              PinnedUnverified: countOf("PinnedUnverified"),
              Unpinned: countOf("Unpinned")
            }),
            drafts,
            unreadable: A.map(A.filter(outcomes, DraftOutcome.guards.Unreadable), entryOf)
          })
        },
        finalizeOutboxTool({
          operation: "checkDrafts",
          retryableWhenTransient: true,
          toolName: "m365_outbox_check_drafts"
        })
      )

      const m365_outbox_update_event = Effect.fn("M365Outbox.m365_outbox_update_event")(
        function* (params: OutboxUpdateEventParams): Effect.fn.Return<OutboxEventUpdated, OutboxFailure> {
          const createdHere = yield* audit.hasCreatedEvent(params.eventId)
          const stored = yield* m365.getEvent(M365GetEventRequest.make({ eventId: params.eventId, userId }))
          const refusal = checkEventUpdate(OutboxEventUpdateCheck.make({ createdHere, event: stored }))
          if (O.isSome(refusal)) {
            return yield* OutboxRefusal.make({
              message: eventUpdateRefusalMessage(refusal.value.reason),
              reason: refusal.value.reason
            })
          }
          const event = yield* m365.updateEvent(
            M365UpdateEventRequest.make({
              eventId: params.eventId,
              patch: M365EventPatch.make(Struct.omit(params, ["eventId"])),
              userId
            })
          )
          yield* audit
            .append(
              OutboxEventUpdatedRecord.make({
                at: yield* DateTime.now,
                auditId: yield* audit.nextAuditId,
                eventId: event.id,
                subject: params.subject
              })
            )
            .pipe(Effect.mapError(completedWithoutAudit("The event was updated")))

          return OutboxEventUpdated.make({ eventId: event.id })
        },
        finalizeOutboxTool({
          operation: "updateEvent",
          retryableWhenTransient: true,
          toolName: "m365_outbox_update_event"
        })
      )

      return {
        m365_outbox_check_drafts,
        m365_outbox_create_draft,
        m365_outbox_create_event,
        m365_outbox_delete_draft,
        m365_outbox_get_draft,
        m365_outbox_send_draft,
        m365_outbox_update_event
      }
    })
  )

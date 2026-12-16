/**
 * Scripted stand-ins for the services the outbox handlers use: a recording Microsoft 365 driver that stores
 * attachment bytes the way Graph does, an in-memory audit log, a synthetic attachment source and the real basis
 * reader over the recording driver.
 *
 * @packageDocumentation
 */

import * as NodeCrypto from "@effect/platform-node/NodeCrypto"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as Hex from "effect/encoding/Hex"

import type { OutboxAttachmentDigest, OutboxAttachmentSourceShape } from "@beep/m365-mcp/OutboxAttachmentSource"
import { OutboxAttachment, OutboxAttachmentSource } from "@beep/m365-mcp/OutboxAttachmentSource"
import type { OutboxAuditLogShape } from "@beep/m365-mcp/OutboxAuditLog"
import {
  OutboxAuditError,
  OutboxAuditLog,
  OutboxAuditRecord,
  OutboxDraftCreatedRecord,
  OutboxEventCreatedRecord,
  openOutboxDrafts
} from "@beep/m365-mcp/OutboxAuditLog"
import { OutboxBasisReader } from "@beep/m365-mcp/OutboxBasisReader"
import { OutboxHandlerSettings } from "@beep/m365-mcp/OutboxHandlers"
import type {
  M365AddMessageAttachmentRequest,
  M365CreateDraftMessageRequest,
  M365CreateEventRequest,
  M365DeleteDraftMessageRequest,
  M365DownloadMessageAttachmentRequest,
  M365GetEventRequest,
  M365GetMailFolderRequest,
  M365GetMessageRequest,
  M365ListMessageAttachmentsRequest,
  M365ListMessagesRequest,
  M365SendDraftMessageRequest,
  M365Shape,
  M365UpdateEventRequest,
  M365UpdateMessageCategoriesRequest
} from "@beep/m365/M365"
import { M365, M365AttachmentCollection, M365AttachmentContent, M365MessageCollection } from "@beep/m365/M365"
import { M365Error } from "@beep/m365/M365Error"
import {
  GraphAttachment,
  GraphEmailAddress,
  GraphEvent,
  GraphMailFolder,
  GraphMessage,
  GraphRecipient
} from "@beep/m365/M365Graph"
import { Sha256Hex } from "@beep/schema/Sha256"

import { $I } from "../../src/internal/identity.ts"

/**
 * The one mailbox the handlers address.
 *
 * @category constants
 */
export const MAILBOX = "mailbox@example.test"

/**
 * Id of the stored draft.
 *
 * @category constants
 */
export const DRAFT_ID = "draft-1"

/**
 * Id of the stored event.
 *
 * @category constants
 */
export const EVENT_ID = "event-1"

/**
 * The id the recording driver gives the mailbox's Deleted Items folder.
 *
 * @category constants
 */
export const DELETED_ITEMS_FOLDER_ID = "deleteditems-folder"

/**
 * The handler settings every test uses.
 *
 * @category constants
 */
export const SETTINGS = OutboxHandlerSettings.make({
  mailbox: MAILBOX,
  maxAttachments: 4,
  maxMessageAttachmentBytes: 1024
})

const GRAPH_SIZE_OVERHEAD = 200

const FILE_ATTACHMENT = "#microsoft.graph.fileAttachment"

class NotScripted extends S.TaggedError<NotScripted, { readonly brand: unique symbol }>($I.id("NotScripted"))(
  "NotScripted",
  {},
  { description: "The outbox handlers called a Microsoft 365 verb they must never call." }
) {}

/**
 * A fixed digest made of one repeated digit.
 *
 * @category constructors
 */
export const digestOf = (seed: number): Sha256Hex => Sha256Hex.make(Str.repeat(64)(`${seed % 10}`))

/**
 * The SHA-256 of some bytes, as lowercase hex.
 *
 * @category combinators
 */
export const sha256Of = Effect.fnUntraced(function* (
  content: Uint8Array
): Effect.fn.Return<Sha256Hex, never, Digest.Digest> {
  const crypto = yield* Digest.Digest
  const digest = yield* crypto.digest(Digest.sha256, content)
  return Sha256Hex.make(Hex.encode(digest))
})

/**
 * Graph recipients for some addresses.
 *
 * @category constructors
 */
export const recipients = (addresses: ReadonlyArray<string>): ReadonlyArray<GraphRecipient> =>
  A.map(addresses, (address) =>
    GraphRecipient.make({ emailAddress: GraphEmailAddress.makeOption({ address: O.some(address) }) })
  )

/**
 * The draft the mailbox stores until a test scripts another.
 *
 * @category constants
 */
export const storedDraft = GraphMessage.make({
  bccRecipients: O.some([]),
  ccRecipients: O.some(recipients(["copy@example.test"])),
  id: DRAFT_ID,
  internetMessageId: O.some("<fixture@example.test>"),
  isDraft: O.some(true),
  subject: O.some("Fixture subject"),
  toRecipients: O.some(recipients(["first@example.test"])),
  webLink: O.some("https://outlook.example.test/owa/?ItemID=draft-1")
})

/**
 * One attachment as the recording driver stores it.
 *
 * @category models
 */
export interface StoredFile {
  readonly content: Uint8Array
  readonly id: string
  readonly isInline: boolean
  readonly name: string
  readonly odataType: string
  readonly reportsSize: boolean
}

/**
 * A stored file attachment with a given id.
 *
 * @category constructors
 */
export const storedFileWithId = (file: {
  readonly content: Uint8Array
  readonly id: string
  readonly name: string
}): StoredFile => ({
  content: file.content,
  id: file.id,
  isInline: false,
  name: file.name,
  odataType: FILE_ATTACHMENT,
  reportsSize: true
})

/**
 * A stored file attachment whose id is named after the file.
 *
 * @category constructors
 */
export const storedFile = (file: { readonly content: Uint8Array; readonly name: string }): StoredFile =>
  storedFileWithId({ content: file.content, id: `stored-${file.name}`, name: file.name })

/**
 * The bytes of the stored draft's one attachment.
 *
 * @category constants
 */
export const FIXTURE_CONTENT = new Uint8Array(16).fill(7)

/**
 * The stored draft's one attachment.
 *
 * @category constants
 */
export const fixtureFile = storedFile({ content: FIXTURE_CONTENT, name: "fixture.pdf" })

/**
 * Everything a test can script about the mailbox and the audit log.
 *
 * @category models
 */
export interface WorldState {
  readonly appendFailsFor: ReadonlyArray<OutboxAuditRecord["_tag"]>
  readonly appendFailsOnce: ReadonlyArray<OutboxAuditRecord["_tag"]>
  readonly createdInternetMessageId: O.Option<string>
  readonly calls: ReadonlyArray<string>
  readonly corruptUploads: boolean
  readonly draft: GraphMessage
  readonly event: GraphEvent
  readonly eventFailure: O.Option<M365Error>
  readonly failDownloads: boolean
  readonly failAttachmentAt: O.Option<number>
  readonly files: ReadonlyArray<StoredFile>
  readonly knownDraftIds: ReadonlyArray<string>
  readonly listFailure: O.Option<M365Error>
  readonly failingMessageIds: ReadonlyArray<string>
  readonly missingMessageIds: ReadonlyArray<string>
  readonly categoryFailure: O.Option<M365Error>
  readonly mailFolderFailure: O.Option<M365Error>
  readonly messages: ReadonlyArray<GraphMessage>
  readonly nextId: number
  readonly pagedConversation: boolean
  readonly pagedListing: boolean
  readonly records: ReadonlyArray<OutboxAuditRecord>
  readonly sendFailure: O.Option<M365Error>
  readonly userIds: ReadonlyArray<O.Option<string>>
}

const initialState: WorldState = {
  appendFailsFor: [],
  appendFailsOnce: [],
  createdInternetMessageId: storedDraft.internetMessageId,
  calls: [],
  corruptUploads: false,
  draft: storedDraft,
  event: GraphEvent.make({ id: EVENT_ID }),
  eventFailure: O.none(),
  failDownloads: false,
  failAttachmentAt: O.none(),
  files: [fixtureFile],
  knownDraftIds: [DRAFT_ID],
  listFailure: O.none(),
  failingMessageIds: [],
  missingMessageIds: [],
  categoryFailure: O.none(),
  mailFolderFailure: O.none(),
  messages: [],
  nextId: 1,
  pagedConversation: false,
  pagedListing: false,
  records: [],
  sendFailure: O.none(),
  userIds: []
}

/**
 * What a test reads from and scripts into the world.
 *
 * @category models
 */
export interface OutboxWorldShape {
  readonly calls: Effect.Effect<ReadonlyArray<string>>
  readonly records: Effect.Effect<ReadonlyArray<OutboxAuditRecord>>
  readonly script: (patch: Partial<WorldState>) => Effect.Effect<void>
  readonly state: Ref.Ref<WorldState>
  readonly userIds: Effect.Effect<ReadonlyArray<O.Option<string>>>
}

/**
 * The scripted world a test reads and scripts.
 *
 * @category services
 */
export class OutboxWorld extends Context.Service<OutboxWorld, OutboxWorldShape>()($I.id("OutboxWorld")) {}

const OutboxWorldLayer = Layer.effect(
  OutboxWorld,
  Effect.gen(function* () {
    const state: OutboxWorldShape["state"] = yield* Ref.make(initialState)
    const calls: OutboxWorldShape["calls"] = Ref.get(state).pipe(Effect.map((current) => current.calls))
    const records: OutboxWorldShape["records"] = Ref.get(state).pipe(Effect.map((current) => current.records))
    const script: OutboxWorldShape["script"] = (patch) => Ref.update(state, (current) => ({ ...current, ...patch }))
    const userIds: OutboxWorldShape["userIds"] = Ref.get(state).pipe(Effect.map((current) => current.userIds))
    return OutboxWorld.of({ calls, records, script, state, userIds })
  })
)

const notScripted = () => Effect.die(NotScripted.make({}))

const corrupted = (content: Uint8Array): Uint8Array => content.map((byte, index) => (index === 0 ? 255 - byte : byte))

const failWith = (failure: O.Option<M365Error>): Effect.Effect<void, M365Error> =>
  O.match(failure, { onNone: () => Effect.void, onSome: Effect.fail })

const StubM365Layer = Layer.effect(
  M365,
  Effect.gen(function* () {
    const { state } = yield* OutboxWorld
    const called = (call: { readonly name: string; readonly userId: O.Option<string> }) =>
      Ref.update(state, (current) => ({
        ...current,
        calls: A.append(current.calls, call.name),
        userIds: A.append(current.userIds, call.userId)
      }))
    const countOf = (name: string) =>
      Ref.get(state).pipe(Effect.map((current) => A.length(A.filter(current.calls, (call) => call === name))))

    const addMessageAttachment: M365Shape["addMessageAttachment"] = Effect.fnUntraced(function* (
      request: M365AddMessageAttachmentRequest
    ): Effect.fn.Return<GraphAttachment, M365Error> {
      const index = yield* countOf("addMessageAttachment")
      yield* called({ name: "addMessageAttachment", userId: request.userId })
      const current = yield* Ref.get(state)
      if (O.contains(current.failAttachmentAt, index)) {
        return yield* M365Error.fromReason("ResponseStatus", { resource: "attachments", status: 413 })
      }
      const file = storedFileWithId({
        content: current.corruptUploads ? corrupted(request.content) : request.content,
        id: `uploaded-${index + 1}`,
        name: request.name
      })
      yield* Ref.update(state, (latest) => ({ ...latest, files: A.append(latest.files, file) }))
      return GraphAttachment.make({
        id: file.id,
        name: O.some(file.name),
        size: O.some(file.content.byteLength + GRAPH_SIZE_OVERHEAD)
      })
    })

    const createDraftMessage: M365Shape["createDraftMessage"] = Effect.fnUntraced(function* (
      request: M365CreateDraftMessageRequest
    ): Effect.fn.Return<GraphMessage, M365Error> {
      yield* called({ name: "createDraftMessage", userId: request.userId })
      yield* Ref.update(state, (current) => ({ ...current, files: [] }))
      const current = yield* Ref.get(state)
      return GraphMessage.make({
        id: DRAFT_ID,
        internetMessageId: current.createdInternetMessageId,
        isDraft: O.some(true),
        webLink: storedDraft.webLink
      })
    })

    const createEvent: M365Shape["createEvent"] = Effect.fnUntraced(function* (
      request: M365CreateEventRequest
    ): Effect.fn.Return<GraphEvent, M365Error> {
      yield* called({ name: "createEvent", userId: request.userId })
      return GraphEvent.make({ id: EVENT_ID, subject: O.some(request.event.subject) })
    })

    const deleteDraftMessage: M365Shape["deleteDraftMessage"] = (request: M365DeleteDraftMessageRequest) =>
      called({ name: "deleteDraftMessage", userId: request.userId })

    const downloadMessageAttachment: M365Shape["downloadMessageAttachment"] = Effect.fnUntraced(function* (
      request: M365DownloadMessageAttachmentRequest
    ): Effect.fn.Return<M365AttachmentContent, M365Error> {
      yield* called({ name: "downloadMessageAttachment", userId: request.userId })
      const current = yield* Ref.get(state)
      return yield* pipe(
        A.findFirst(current.files, (file) => !current.failDownloads && file.id === request.attachmentId),
        O.match({
          onNone: () => Effect.fail(M365Error.fromReason("ResponseStatus", { resource: "attachments", status: 404 })),
          onSome: (file) => Effect.succeed(M365AttachmentContent.make({ bytes: file.content }))
        })
      )
    })

    const getEvent: M365Shape["getEvent"] = Effect.fnUntraced(function* (
      request: M365GetEventRequest
    ): Effect.fn.Return<GraphEvent, M365Error> {
      yield* called({ name: "getEvent", userId: request.userId })
      const current = yield* Ref.get(state)
      yield* failWith(current.eventFailure)
      return current.event
    })

    const getMailFolder: M365Shape["getMailFolder"] = Effect.fnUntraced(function* (
      request: M365GetMailFolderRequest
    ): Effect.fn.Return<GraphMailFolder, M365Error> {
      yield* called({ name: "getMailFolder", userId: request.userId })
      const current = yield* Ref.get(state)
      yield* failWith(current.mailFolderFailure)
      return GraphMailFolder.make({ id: `${request.folder}-folder` })
    })

    const getMessage: M365Shape["getMessage"] = Effect.fnUntraced(function* (
      request: M365GetMessageRequest
    ): Effect.fn.Return<GraphMessage, M365Error> {
      yield* called({ name: "getMessage", userId: request.userId })
      const current = yield* Ref.get(state)
      if (A.contains(current.missingMessageIds, request.messageId)) {
        return yield* M365Error.fromReason("ResponseStatus", { resource: "messages", status: 404 })
      }
      if (A.contains(current.failingMessageIds, request.messageId)) {
        return yield* M365Error.fromReason("Transport", { resource: "messages" })
      }
      return A.headNonEmpty(
        A.append(
          A.filter(current.messages, (message) => message.id === request.messageId),
          current.draft
        )
      )
    })

    const listMessageAttachments: M365Shape["listMessageAttachments"] = Effect.fnUntraced(function* (
      request: M365ListMessageAttachmentsRequest
    ): Effect.fn.Return<M365AttachmentCollection, M365Error> {
      yield* called({ name: "listMessageAttachments", userId: request.userId })
      const current = yield* Ref.get(state)
      return M365AttachmentCollection.make({
        "@odata.nextLink": current.pagedListing ? O.some("https://graph.example.test/v1.0/next-page") : O.none(),
        value: A.map(current.files, (file) =>
          GraphAttachment.make({
            "@odata.type": O.some(file.odataType),
            id: file.id,
            isInline: O.some(file.isInline),
            name: O.some(file.name),
            size: file.reportsSize ? O.some(file.content.byteLength + GRAPH_SIZE_OVERHEAD) : O.none()
          })
        )
      })
    })

    const listMessages: M365Shape["listMessages"] = Effect.fnUntraced(function* (
      request: M365ListMessagesRequest
    ): Effect.fn.Return<M365MessageCollection, M365Error> {
      yield* called({ name: "listMessages", userId: request.userId })
      const current = yield* Ref.get(state)
      yield* failWith(current.listFailure)
      const filterMatches = (property: string) => (id: string) =>
        O.contains(request.filter, `${property} eq '${Str.replaceAll("'", "''")(id)}'`)
      return M365MessageCollection.make({
        "@odata.nextLink": current.pagedConversation ? O.some("https://graph.example.test/v1.0/next-page") : O.none(),
        value: A.filter(
          current.messages,
          (message) =>
            O.exists(message.conversationId, filterMatches("conversationId")) ||
            O.exists(message.internetMessageId, filterMatches("internetMessageId"))
        )
      })
    })

    const sendDraftMessage: M365Shape["sendDraftMessage"] = Effect.fnUntraced(function* (
      request: M365SendDraftMessageRequest
    ): Effect.fn.Return<void, M365Error> {
      yield* called({ name: "sendDraftMessage", userId: request.userId })
      const current = yield* Ref.get(state)
      yield* failWith(current.sendFailure)
    })

    const updateEvent: M365Shape["updateEvent"] = Effect.fnUntraced(function* (
      request: M365UpdateEventRequest
    ): Effect.fn.Return<GraphEvent, M365Error> {
      yield* called({ name: "updateEvent", userId: request.userId })
      return GraphEvent.make({ id: request.eventId })
    })

    const updateMessageCategories: M365Shape["updateMessageCategories"] = Effect.fnUntraced(function* (
      request: M365UpdateMessageCategoriesRequest
    ): Effect.fn.Return<GraphMessage, M365Error> {
      yield* called({ name: "updateMessageCategories", userId: request.userId })
      const current = yield* Ref.get(state)
      const stored = A.findFirst(current.messages, (message) => message.id === request.messageId)
      const matches = O.exists(stored, (message) =>
        O.exists(request.changeKey, (changeKey) => O.contains(message.changeKey, changeKey))
      )
      yield* failWith(current.categoryFailure)
      if (!matches) {
        return yield* M365Error.fromReason("ResponseStatus", { resource: "messages", status: 412 })
      }
      const updated = (message: GraphMessage): GraphMessage =>
        GraphMessage.make(
          Struct.assign(message, {
            categories: O.some(request.categories),
            changeKey: O.map(message.changeKey, (changeKey) => `${changeKey}+`)
          })
        )
      yield* Ref.update(state, (latest) => ({
        ...latest,
        messages: A.map(latest.messages, (message) => (message.id === request.messageId ? updated(message) : message))
      }))
      return yield* Effect.fromOption(stored).pipe(
        Effect.mapBoth({ onFailure: () => M365Error.fromReason("Transport"), onSuccess: updated })
      )
    })

    const createContact: M365Shape["createContact"] = notScripted
    const createContactFolder: M365Shape["createContactFolder"] = notScripted
    const createMasterCategory: M365Shape["createMasterCategory"] = notScripted
    const deleteContact: M365Shape["deleteContact"] = notScripted
    const deleteContactFolder: M365Shape["deleteContactFolder"] = notScripted
    const deleteEvent: M365Shape["deleteEvent"] = notScripted
    const deltaDriveItems: M365Shape["deltaDriveItems"] = notScripted
    const downloadDriveItemContent: M365Shape["downloadDriveItemContent"] = notScripted
    const ensureMasterCategories: M365Shape["ensureMasterCategories"] = notScripted
    const findEventsByIdempotencyKey: M365Shape["findEventsByIdempotencyKey"] = notScripted
    const getListItem: M365Shape["getListItem"] = notScripted
    const getMessageAuthoredText: M365Shape["getMessageAuthoredText"] = notScripted
    const getSite: M365Shape["getSite"] = notScripted
    const listContactFolders: M365Shape["listContactFolders"] = notScripted
    const listContacts: M365Shape["listContacts"] = notScripted
    const listDriveItemVersions: M365Shape["listDriveItemVersions"] = notScripted
    const listDrives: M365Shape["listDrives"] = notScripted
    const listEvents: M365Shape["listEvents"] = notScripted
    const listMasterCategories: M365Shape["listMasterCategories"] = notScripted
    const listSites: M365Shape["listSites"] = notScripted

    return M365.of({
      addMessageAttachment,
      createDraftMessage,
      createEvent,
      deleteDraftMessage,
      downloadMessageAttachment,
      getEvent,
      getMailFolder,
      getMessage,
      listMessageAttachments,
      listMessages,
      sendDraftMessage,
      updateEvent,
      updateMessageCategories,
      createContact,
      createContactFolder,
      createMasterCategory,
      deleteContact,
      deleteContactFolder,
      deleteEvent,
      deltaDriveItems,
      downloadDriveItemContent,
      ensureMasterCategories,
      findEventsByIdempotencyKey,
      getListItem,
      getMessageAuthoredText,
      getSite,
      listContactFolders,
      listContacts,
      listDriveItemVersions,
      listDrives,
      listEvents,
      listMasterCategories,
      listSites
    })
  })
)

const appendFailure = OutboxAuditError.make({ message: "The audit record could not be appended.", reason: "Append" })

const StubAuditLogLayer = Layer.effect(
  OutboxAuditLog,
  Effect.gen(function* () {
    const { state } = yield* OutboxWorld

    const append: OutboxAuditLogShape["append"] = Effect.fnUntraced(function* (
      record: OutboxAuditRecord
    ): Effect.fn.Return<void, OutboxAuditError> {
      const current = yield* Ref.get(state)
      if (OutboxAuditRecord.isAnyOf(current.appendFailsOnce)(record)) {
        yield* Ref.update(state, (latest) => ({
          ...latest,
          appendFailsOnce: A.filter(latest.appendFailsOnce, (tag) => !OutboxAuditRecord.isAnyOf([tag])(record))
        }))
        return yield* appendFailure
      }
      if (OutboxAuditRecord.isAnyOf(current.appendFailsFor)(record)) {
        return yield* appendFailure
      }
      yield* Ref.update(state, (latest) => ({ ...latest, records: A.append(latest.records, record) }))
    })

    const createdDraft: OutboxAuditLogShape["createdDraft"] = (draftId: string) =>
      Ref.get(state).pipe(
        Effect.map((current) =>
          A.findLast(
            A.filter(current.records, OutboxAuditRecord.guards.DraftCreated),
            (record) => record.draftId === draftId
          )
        )
      )

    const hasCreatedDraft: OutboxAuditLogShape["hasCreatedDraft"] = (draftId: string) =>
      Ref.get(state).pipe(
        Effect.map(
          (current) =>
            A.contains(current.knownDraftIds, draftId) ||
            A.some(
              A.filter(current.records, OutboxAuditRecord.guards.DraftCreated),
              (record) => record.draftId === draftId
            )
        )
      )

    const hasCreatedEvent: OutboxAuditLogShape["hasCreatedEvent"] = (eventId: string) =>
      Ref.get(state).pipe(
        Effect.map((current) =>
          A.some(
            A.filter(current.records, OutboxAuditRecord.guards.EventCreated),
            (record) => record.eventId === eventId
          )
        )
      )

    const openDrafts: OutboxAuditLogShape["openDrafts"] = Ref.get(state).pipe(
      Effect.map((current) => openOutboxDrafts(current.records))
    )

    const nextAuditId: OutboxAuditLogShape["nextAuditId"] = Ref.modify(state, (current) => [
      `audit-${current.nextId}`,
      { ...current, nextId: current.nextId + 1 }
    ])

    return OutboxAuditLog.of({ append, createdDraft, hasCreatedDraft, hasCreatedEvent, nextAuditId, openDrafts })
  })
)

/**
 * The bytes the synthetic attachment source yields for the path at `index`.
 *
 * @category constructors
 */
export const sourceContent = (index: number): Uint8Array => new Uint8Array(16).fill(index + 1)

const StubAttachmentSourceLayer = Layer.effect(
  OutboxAttachmentSource,
  Effect.gen(function* () {
    const crypto = yield* Digest.Digest
    const resolve: OutboxAttachmentSourceShape["resolve"] = (paths: ReadonlyArray<string>) =>
      Effect.forEach(
        paths,
        (path, index) =>
          sha256Of(sourceContent(index)).pipe(
            Effect.provideService(Digest.Digest, crypto),
            Effect.map((sha256) =>
              OutboxAttachment.make({
                content: sourceContent(index),
                contentType: "application/pdf",
                name: A.lastNonEmpty(Str.split("/")(path)),
                sha256,
                size: 16
              })
            )
          ),
        { concurrency: 1 }
      )
    return OutboxAttachmentSource.of({ resolve })
  })
)

/**
 * The scripted world: provides `OutboxWorld`, `Digest` and the four services the outbox handlers depend on.
 *
 * @category layers
 */
export const OutboxWorldServices = Layer.mergeAll(
  OutboxBasisReader.layer(MAILBOX).pipe(Layer.provideMerge(StubM365Layer)),
  StubAuditLogLayer,
  StubAttachmentSourceLayer
).pipe(Layer.provideMerge(Layer.mergeAll(OutboxWorldLayer, NodeCrypto.layer)))

const FIXED_AT = DateTime.makeUnsafe("2030-01-15T12:00:00Z")

/**
 * The record `create_event` would have written for the stored event.
 *
 * @category constants
 */
export const eventCreatedRecord = OutboxEventCreatedRecord.make({
  at: FIXED_AT,
  auditId: "audit-0",
  eventId: EVENT_ID,
  subject: "Fixture event"
})

/**
 * The record `create_draft` would have written for the stored draft.
 *
 * @category constructors
 */
export const draftCreatedRecord = (attachments: ReadonlyArray<OutboxAttachmentDigest>): OutboxDraftCreatedRecord =>
  OutboxDraftCreatedRecord.make({
    at: FIXED_AT,
    attachments,
    auditId: "audit-0",
    bcc: [],
    cc: ["copy@example.test"],
    draftId: DRAFT_ID,
    subject: "Fixture subject",
    to: ["first@example.test"]
  })

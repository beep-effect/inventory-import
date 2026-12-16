/**
 * The outbox tool handlers against the scripted world: drafts, sends, events and basis pins.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import type * as AiError from "effect/ai/AiError"
import type * as Tool from "effect/ai/Tool"
import type * as Digest from "effect/crypto/Digest"

import { OutboxAuditRecord } from "@beep/m365-mcp/OutboxAuditLog"
import type { OutboxBasisPinRef } from "@beep/m365-mcp/OutboxBasis"
import { OutboxBasisStatus } from "@beep/m365-mcp/OutboxBasis"
import { makeOutboxToolkitHandlers } from "@beep/m365-mcp/OutboxHandlers"
import {
  OutboxDraftCreated,
  OutboxDraftView,
  OutboxSendResult,
  OutboxToolError,
  OutboxToolkit
} from "@beep/m365-mcp/OutboxTools"
import { M365Error } from "@beep/m365/M365Error"
import {
  GraphDateTimeTimeZone,
  GraphEmailAddress,
  GraphEvent,
  GraphEventAttendee,
  GraphMessage,
  GraphRecipient
} from "@beep/m365/M365Graph"

import {
  DRAFT_ID,
  EVENT_ID,
  FIXTURE_CONTENT,
  MAILBOX,
  OutboxWorld,
  OutboxWorldServices,
  SETTINGS,
  digestOf,
  draftCreatedRecord,
  eventCreatedRecord,
  fixtureFile,
  sha256Of,
  sourceContent,
  storedDraft,
  storedFile
} from "./support/OutboxWorld.ts"

type OutboxTools = typeof OutboxToolkit.tools

type HandlerWorld = OutboxWorld | Digest.Digest | Tool.HandlersFor<OutboxTools>

/** What a tool call in these tests can fail with: the toolkit's own error, or a call that streamed nothing. */
type ToolFailure = AiError.AiError | Cause.NoSuchElementError

type OutputOf<Name extends keyof OutboxTools> = Tool.HandlerResult<OutboxTools[Name]>

const HandlersLayer = makeOutboxToolkitHandlers(SETTINGS).pipe(Layer.provideMerge(OutboxWorldServices))

const head = <A, E, R>(stream: Stream.Stream<A, E, R>): Effect.Effect<A, E | Cause.NoSuchElementError, R> =>
  Stream.runHead(stream).pipe(Effect.flatMap(Effect.fromOption))

/** The result of a tool call as one schema's type, or a failed test when it is something else. */
const resultAs =
  <A>(is: (input: unknown) => input is A) =>
  (output: { readonly result: unknown }): Effect.Effect<A, Cause.NoSuchElementError> =>
    Effect.fromOption(O.liftPredicate(output.result, is))

const failureOf = resultAs(OutboxToolError.is)

const sendParams = Effect.map(sha256Of(FIXTURE_CONTENT), (sha256) => ({
  draftId: DRAFT_ID,
  expect: {
    attachments: [{ name: "fixture.pdf", sha256, size: FIXTURE_CONTENT.length }],
    bcc: [],
    cc: ["COPY@example.test"],
    subject: " Fixture subject ",
    to: ["first@example.test"]
  }
}))

const createDraftParams = {
  attachmentPaths: ["/staging/one.pdf", "/staging/two.pdf"],
  body: "Synthetic body for a fixture.",
  bodyType: "text",
  subject: "Fixture subject",
  to: ["first@example.test"]
} as const

const eventParams = {
  end: { dateTime: "2030-01-16T00:00:00", timeZone: "UTC" },
  isAllDay: true,
  start: { dateTime: "2030-01-15T00:00:00", timeZone: "UTC" },
  subject: "Fixture event"
}

const eventAt = (dateTime: string) =>
  GraphDateTimeTimeZone.makeOption({ dateTime: O.some(dateTime), timeZone: O.some("UTC") })

const pinnedEvent = GraphEvent.make({
  changeKey: O.some("event-key-1"),
  end: eventAt("2030-01-15T10:00:00.0000000"),
  id: EVENT_ID,
  isReminderOn: O.some(true),
  reminderMinutesBeforeStart: O.some(15),
  start: eventAt("2030-01-15T09:00:00.0000000"),
  subject: O.some("Hearing"),
  type: O.some("singleInstance")
})

const sender = (address: string) =>
  GraphRecipient.makeOption({ emailAddress: GraphEmailAddress.makeOption({ address: O.some(address) }) })

const conversationMessage = (fields: {
  readonly from: string
  readonly id: string
  readonly isDraft?: boolean
  readonly received: string
}) =>
  GraphMessage.make({
    changeKey: O.some(`${fields.id}-key`),
    conversationId: O.some("conversation-1"),
    from: sender(fields.from),
    id: fields.id,
    internetMessageId: O.some(`<${fields.id}@example.test>`),
    isDraft: O.some(fields.isDraft === true),
    receivedDateTime: O.some(fields.received)
  })

const requestMessage = conversationMessage({
  from: "counsel@example.test",
  id: "request",
  received: "2030-01-10T09:00:00Z"
})

const eventBasis = [
  {
    id: EVENT_ID,
    kind: "Event",
    view: {
      end: { dateTime: "2030-01-15T10:00:00.0000000", timeZone: "UTC" },
      isAllDay: false,
      isCancelled: false,
      start: { dateTime: "2030-01-15T09:00:00.0000000", timeZone: "UTC" },
      subject: "Hearing"
    }
  }
] satisfies ReadonlyArray<OutboxBasisPinRef.Encoded>
const messageBasis = [
  { id: "request", kind: "Message", view: { internetMessageId: "<request@example.test>" } }
] satisfies ReadonlyArray<OutboxBasisPinRef.Encoded>

const createWithBasis = Effect.fnUntraced(function* (
  basis: S.JsonArray
): Effect.fn.Return<OutputOf<"m365_outbox_create_draft">, ToolFailure, Tool.HandlersFor<OutboxTools>> {
  const toolkit = yield* OutboxToolkit
  const handle = yield* toolkit.handle("m365_outbox_create_draft", {
    basis,
    body: "Synthetic body for a fixture.",
    bodyType: "text",
    subject: "Fixture subject",
    to: ["first@example.test"]
  })
  return yield* head(handle)
})

const verdictAndPins = (report: OutboxDraftView["basis"]) => [
  report.verdict,
  A.map(report.pins, ({ status }) =>
    OutboxBasisStatus.match(status, {
      Changed: (changed): ReadonlyArray<string> | string => changed.fields,
      Current: (current) => current._tag,
      Gone: (gone) => gone._tag,
      Unreadable: (unreadable) => unreadable._tag
    })
  )
]

const basisOfDraft = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<unknown>,
  ToolFailure,
  Tool.HandlersFor<OutboxTools>
> {
  const toolkit = yield* OutboxToolkit
  const handle = yield* toolkit.handle("m365_outbox_get_draft", { draftId: DRAFT_ID })
  const output = yield* head(handle)
  assert.isFalse(output.isFailure)
  const view = yield* resultAs(OutboxDraftView.is)(output)
  return verdictAndPins(view.basis)
})

const tags = A.map((record: OutboxAuditRecord) => record._tag)
const auditIds = A.map((record: OutboxAuditRecord) => record.auditId)
const sends = (calls: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(calls, (call) => call === "sendDraftMessage")

const send = Effect.fnUntraced(function* (): Effect.fn.Return<
  OutputOf<"m365_outbox_send_draft">,
  ToolFailure,
  Tool.HandlersFor<OutboxTools> | Digest.Digest
> {
  const toolkit = yield* OutboxToolkit
  const params = yield* sendParams
  const handle = yield* toolkit.handle("m365_outbox_send_draft", params)
  return yield* head(handle)
})

const refusedWith = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<unknown>,
  ToolFailure,
  Tool.HandlersFor<OutboxTools> | Digest.Digest
> {
  const output = yield* send()
  assert.isFalse(output.isFailure)
  const result = yield* resultAs(OutboxSendResult.is)(output)
  return [result.outcome, result.mismatches]
})

describe("@beep/m365-mcp outbox handlers", () => {
  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft", (it) => {
    it.effect(
      "attaches each file, reads the stored bytes back and returns the local digests",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit

        const handle = yield* toolkit.handle("m365_outbox_create_draft", createDraftParams)
        const output = yield* head(handle)
        const records = yield* world.records

        assert.isFalse(output.isFailure)
        const created = yield* resultAs(OutboxDraftCreated.is)(output)
        assert.strictEqual(created.draftId, DRAFT_ID)
        const firstDigest = yield* sha256Of(sourceContent(0))
        const secondDigest = yield* sha256Of(sourceContent(1))
        const calls = yield* world.calls
        const userIds = yield* world.userIds
        assert.deepStrictEqual(
          A.map(created.attachments, (attachment) => [attachment.name, attachment.size, attachment.sha256]),
          [
            ["one.pdf", 16, firstDigest],
            ["two.pdf", 16, secondDigest]
          ]
        )
        assert.deepStrictEqual(calls, [
          "createDraftMessage",
          "addMessageAttachment",
          "addMessageAttachment",
          "listMessageAttachments",
          "downloadMessageAttachment",
          "downloadMessageAttachment"
        ])
        assert.deepStrictEqual(tags(records), ["DraftCreated"])
        assert.deepStrictEqual(userIds, A.replicate(O.some(MAILBOX), 6))
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft failing on the second attachment", (it) => {
    it.effect(
      "deletes the draft it created and records nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit
        yield* world.script({ failAttachmentAt: O.some(1) })

        const handle = yield* toolkit.handle("m365_outbox_create_draft", createDraftParams)
        const output = yield* head(handle)

        const calls = yield* world.calls
        const records = yield* world.records

        assert.isTrue(output.isFailure)
        assert.deepStrictEqual(calls, [
          "createDraftMessage",
          "addMessageAttachment",
          "addMessageAttachment",
          "deleteDraftMessage"
        ])
        assert.deepStrictEqual(records, [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft whose upload does not round-trip", (it) => {
    it.effect(
      "deletes the draft when the stored bytes differ from the local files",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit
        yield* world.script({ corruptUploads: true })

        const handle = yield* toolkit.handle("m365_outbox_create_draft", createDraftParams)
        const output = yield* head(handle)

        const failure = yield* failureOf(output)
        const calls = yield* world.calls
        const records = yield* world.records

        assert.isTrue(output.isFailure)
        assertSome(failure.reason, "RoundTripMismatch")
        assertSome(A.last(calls), "deleteDraftMessage")
        assert.deepStrictEqual(records, [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft whose audit record cannot be written", (it) => {
    it.effect(
      "deletes the draft",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit
        yield* world.script({ appendFailsFor: ["DraftCreated"] })

        const handle = yield* toolkit.handle("m365_outbox_create_draft", createDraftParams)
        const output = yield* head(handle)

        const calls = yield* world.calls

        assert.isTrue(output.isFailure)
        assertSome(A.last(calls), "deleteDraftMessage")
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("get_draft", (it) => {
    it.effect(
      "returns recipients, subject and the stored attachments by content length and digest, and no body",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit
        const getDraft = toolkit.handle("m365_outbox_get_draft", { draftId: DRAFT_ID }).pipe(Effect.flatMap(head))

        const output = yield* getDraft
        yield* world.script({
          files: [
            fixtureFile,
            {
              ...storedFile({ content: FIXTURE_CONTENT, name: "item.msg" }),
              odataType: "#microsoft.graph.itemAttachment"
            }
          ]
        })
        const unsupported = yield* getDraft

        const view = yield* resultAs(OutboxDraftView.is)(output)
        const fixtureDigest = yield* sha256Of(FIXTURE_CONTENT)
        assert.isTrue(view.isDraft)
        assert.deepStrictEqual(view.to, ["first@example.test"])
        assert.deepStrictEqual(view.cc, ["copy@example.test"])
        assertSome(view.subject, "Fixture subject")
        assert.deepStrictEqual(
          A.map(view.attachments, (attachment) => [attachment.name, attachment.size, attachment.sha256]),
          [["fixture.pdf", 16, fixtureDigest]]
        )
        assert.notProperty(output.encodedResult, "body")
        assert.isTrue(unsupported.isFailure)
        const failure = yield* failureOf(unsupported)
        assertSome(failure.reason, "Unsupported")
        assert.include(failure.message, "1 attachment(s)")
        assert.notInclude(failure.message, "item.msg")
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("send_draft with a matching expectation", (it) => {
    it.effect(
      "hashes the stored bytes and refuses an unversioned send without calling Graph",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld

        const output = yield* send()
        const records = yield* world.records
        const calls = yield* world.calls

        assert.isFalse(output.isFailure)
        const result = yield* resultAs(OutboxSendResult.is)(output)
        assert.strictEqual(result.outcome, "Refused")
        assert.deepStrictEqual(result.mismatches, ["VersionUnbound"])
        assert.isTrue(result.auditRecorded)
        assert.deepStrictEqual(auditIds(records), [result.auditId])
        assert.deepStrictEqual(tags(records), ["SendOutcome"])
        assert.deepStrictEqual(calls, ["getMessage", "listMessageAttachments", "downloadMessageAttachment"])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("send_draft against a draft edited elsewhere", (it) => {
    it.effect(
      "refuses a changed subject, a swapped attachment, an added attachment and an unverifiable attachment",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const swapped = storedFile({ content: new Uint8Array(16).fill(8), name: "fixture.pdf" })
        const added = storedFile({ content: new Uint8Array(4).fill(1), name: "added.pdf" })

        yield* world.script({
          draft: GraphMessage.make(Struct.assign(storedDraft, { subject: O.some("Edited in Outlook") }))
        })
        const subject = yield* refusedWith()
        yield* world.script({ draft: storedDraft, files: [swapped] })
        const digest = yield* refusedWith()
        yield* world.script({ files: [fixtureFile, added] })
        const extra = yield* refusedWith()
        yield* world.script({ files: [] })
        const removed = yield* refusedWith()
        yield* world.script({ files: [{ ...fixtureFile, odataType: "#microsoft.graph.referenceAttachment" }] })
        const reference = yield* refusedWith()
        yield* world.script({ files: [{ ...fixtureFile, isInline: true }] })
        const inline = yield* refusedWith()
        yield* world.script({ files: A.replicate(fixtureFile, 5) })
        const tooMany = yield* refusedWith()
        yield* world.script({ files: [storedFile({ content: new Uint8Array(2048), name: "huge.bin" })] })
        const tooLarge = yield* refusedWith()
        yield* world.script({ files: [{ ...fixtureFile, id: "not/a-path-segment" }] })
        const unsafeId = yield* refusedWith()
        yield* world.script({ files: [{ ...fixtureFile, reportsSize: false }] })
        const unsized = yield* refusedWith()
        yield* world.script({ files: [fixtureFile], pagedListing: true })
        const paged = yield* refusedWith()
        yield* world.script({ failDownloads: true, files: [fixtureFile], pagedListing: false })
        const undownloadable = yield* refusedWith()
        const records = yield* world.records
        const calls = yield* world.calls

        assert.deepStrictEqual(subject, ["Refused", ["Subject"]])
        assert.deepStrictEqual(
          digest,
          ["Refused", ["AttachmentDigest"]],
          "same name and reported size, different bytes"
        )
        assert.deepStrictEqual(extra, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(removed, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(reference, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(inline, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(tooMany, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(tooLarge, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(unsafeId, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(unsized, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(paged, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(undownloadable, ["Refused", ["Attachments"]])
        assert.deepStrictEqual(tags(records), A.replicate("SendOutcome", 12))
        assert.deepStrictEqual(sends(calls), [])
        assert.lengthOf(
          A.filter(calls, (call) => call === "downloadMessageAttachment"),
          5,
          "subject, swap, extra (2 files) and the failing download; nothing downloads past a limit or an unverifiable attachment"
        )
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("send_draft for a draft this server did not create", (it) => {
    it.effect(
      "refuses with NotCreatedHere alone, reads and downloads nothing, and records one refused outcome",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({ knownDraftIds: [] })

        const output = yield* send()
        const records = yield* world.records

        assert.isFalse(output.isFailure)
        const result = yield* resultAs(OutboxSendResult.is)(output)
        assert.strictEqual(result.outcome, "Refused")
        assert.deepStrictEqual(
          result.mismatches,
          ["NotCreatedHere"],
          "the stored draft matches in every field; only the creation record is missing"
        )
        assert.isTrue(result.auditRecorded)
        const callsBeforeOwn = yield* world.calls
        assert.deepStrictEqual(callsBeforeOwn, [])
        assert.deepStrictEqual(
          A.map(records, (record) =>
            OutboxAuditRecord.guards.SendOutcome(record) ? [record.outcome, record.mismatches] : []
          ),
          [["Refused", ["NotCreatedHere"]]],
          "the one record is the send's refused outcome"
        )

        yield* world.script({ records: [draftCreatedRecord([])] })
        const ownOutput = yield* send()
        const own = yield* resultAs(OutboxSendResult.is)(ownOutput)
        const callsAfterOwn = yield* world.calls

        assert.strictEqual(own.outcome, "Refused")
        assert.deepStrictEqual(
          own.mismatches,
          ["VersionUnbound"],
          "a creation record permits checking but cannot authorize an unbound send"
        )
        assert.deepStrictEqual(sends(callsAfterOwn), [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("send_draft when the outcome record cannot be written", (it) => {
    it.effect(
      "reports the refusal without calling Graph, flagged as not recorded",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({ appendFailsFor: ["SendOutcome"] })

        const output = yield* send()
        const calls = yield* world.calls

        assert.isFalse(output.isFailure)
        const result = yield* resultAs(OutboxSendResult.is)(output)
        assert.strictEqual(result.outcome, "Refused")
        assert.deepStrictEqual(result.mismatches, ["VersionUnbound"])
        assert.isFalse(result.auditRecorded)
        assert.deepStrictEqual(sends(calls), [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("delete_draft", (it) => {
    it.effect(
      "refuses a message this server did not create or that is not a draft, and deletes its own draft",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit
        const deleteDraft = toolkit.handle("m365_outbox_delete_draft", { draftId: DRAFT_ID }).pipe(Effect.flatMap(head))

        yield* world.script({ knownDraftIds: [] })
        const unrecorded = yield* deleteDraft
        yield* world.script({
          draft: GraphMessage.make(Struct.assign(storedDraft, { isDraft: O.some(false) })),
          records: [draftCreatedRecord([])]
        })
        const alreadySent = yield* deleteDraft
        const callsBeforeOwn = yield* world.calls
        yield* world.script({ draft: storedDraft })
        const own = yield* deleteDraft
        const unrecordedFailure = yield* failureOf(unrecorded)
        const alreadySentFailure = yield* failureOf(alreadySent)
        const calls = yield* world.calls
        const records = yield* world.records

        assert.notInclude(callsBeforeOwn, "deleteDraftMessage")
        assert.isTrue(unrecorded.isFailure)
        assertSome(unrecordedFailure.reason, "NotCreatedHere")
        assert.isTrue(alreadySent.isFailure)
        assertSome(alreadySentFailure.reason, "NotADraft")
        assert.isFalse(own.isFailure)
        assertSome(A.last(calls), "deleteDraftMessage")
        assertTrue(A.last(records).pipe(O.exists(OutboxAuditRecord.guards.DraftDeleted)))
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("event tools", (it) => {
    it.effect(
      "create and update events in the configured mailbox and audit both",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit

        const created = yield* toolkit.handle("m365_outbox_create_event", eventParams).pipe(Effect.flatMap(head))
        const updated = yield* toolkit
          .handle("m365_outbox_update_event", {
            eventId: EVENT_ID,
            subject: "Fixture event (moved)"
          })
          .pipe(Effect.flatMap(head))
        const calls = yield* world.calls
        const userIds = yield* world.userIds
        const records = yield* world.records

        assert.isFalse(created.isFailure)
        assert.isFalse(updated.isFailure)
        assert.deepStrictEqual(
          calls,
          ["createEvent", "getEvent", "updateEvent"],
          "the update reads the event before it changes it"
        )
        assert.deepStrictEqual(userIds, A.replicate(O.some(MAILBOX), 3))
        assert.deepStrictEqual(tags(records), ["EventCreated", "EventUpdated"])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("update_event outside the send guard", (it) => {
    it.effect(
      "refuses an event this server did not create and an own event that gained an attendee, never patching",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit
        const updateEvent = toolkit
          .handle("m365_outbox_update_event", { eventId: EVENT_ID, subject: "Fixture event (moved)" })
          .pipe(Effect.flatMap(head))
        const meeting = GraphEvent.make({
          attendees: O.some([
            GraphEventAttendee.make({
              emailAddress: GraphEmailAddress.makeOption({ address: O.some("guest@example.test") }),
              type: O.some("required")
            })
          ]),
          id: EVENT_ID
        })

        const uncreatedAttendeelessEvent = yield* updateEvent
        yield* world.script({ event: meeting, records: [eventCreatedRecord] })
        const gainedAttendee = yield* updateEvent
        const refusedCalls = yield* world.calls
        const refusedRecords = yield* world.records
        yield* world.script({ event: GraphEvent.make({ attendees: O.some([]), id: EVENT_ID }) })
        const own = yield* updateEvent
        const uncreatedFailure = yield* failureOf(uncreatedAttendeelessEvent)
        const attendeeFailure = yield* failureOf(gainedAttendee)
        const calls = yield* world.calls
        const records = yield* world.records

        assert.isTrue(uncreatedAttendeelessEvent.isFailure)
        assertSome(uncreatedFailure.reason, "NotCreatedHere")
        assert.isTrue(gainedAttendee.isFailure)
        assertSome(attendeeFailure.reason, "HasAttendees")
        assert.isFalse(attendeeFailure.retryable)
        assert.notInclude(attendeeFailure.message, "guest@example.test")
        assert.deepStrictEqual(refusedCalls, ["getEvent", "getEvent"])
        assert.deepStrictEqual(tags(refusedRecords), ["EventCreated"])
        assert.isFalse(own.isFailure)
        assert.deepStrictEqual(calls, ["getEvent", "getEvent", "getEvent", "updateEvent"])
        assert.deepStrictEqual(tags(records), ["EventCreated", "EventUpdated"])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("the send verb", (it) => {
    it.effect(
      "is not reached by any tool while unbound sending is disabled",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({ records: [draftCreatedRecord([])] })
        const toolkit = yield* OutboxToolkit
        const sendCalls = world.calls.pipe(Effect.map((calls) => A.length(sends(calls))))
        const failed = <A extends { readonly isFailure: boolean }, E, R>(
          invocation: Effect.Effect<Stream.Stream<A, E, R>, E, R>
        ): Effect.Effect<boolean, E | Cause.NoSuchElementError, R> =>
          invocation.pipe(
            Effect.flatMap(head),
            Effect.map((output) => output.isFailure)
          )
        const params = yield* sendParams
        const invocationsDeleteLast: ReadonlyArray<readonly [string, Effect.Effect<boolean, ToolFailure>]> = [
          ["m365_outbox_get_draft", failed(toolkit.handle("m365_outbox_get_draft", { draftId: DRAFT_ID }))],
          ["m365_outbox_send_draft", failed(toolkit.handle("m365_outbox_send_draft", params))],
          ["m365_outbox_create_event", failed(toolkit.handle("m365_outbox_create_event", eventParams))],
          ["m365_outbox_update_event", failed(toolkit.handle("m365_outbox_update_event", { eventId: EVENT_ID }))],
          ["m365_outbox_create_draft", failed(toolkit.handle("m365_outbox_create_draft", createDraftParams))],
          ["m365_outbox_check_drafts", failed(toolkit.handle("m365_outbox_check_drafts", {}))],
          ["m365_outbox_delete_draft", failed(toolkit.handle("m365_outbox_delete_draft", { draftId: DRAFT_ID }))]
        ]
        const observe = Effect.fnUntraced(function* ([name, invocation]: readonly [
          string,
          Effect.Effect<boolean, ToolFailure>
        ]): Effect.fn.Return<readonly [string, number], ToolFailure> {
          const before = yield* sendCalls
          const invocationFailed = yield* invocation
          const after = yield* sendCalls
          assert.isFalse(invocationFailed, name)
          return [name, after - before]
        })

        const observed = yield* Effect.forEach(invocationsDeleteLast, observe, { concurrency: 1 })

        assert.deepStrictEqual(
          pipe(
            A.map(observed, ([name]) => name),
            A.sort(Order.String)
          ),
          pipe(R.keys(OutboxToolkit.tools), A.sort(Order.String))
        )
        assert.deepStrictEqual(
          A.filter(observed, ([, sent]) => sent > 0),
          []
        )
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft with an event pin", (it) => {
    it.effect(
      "records the observed event and reports stale only when a named field changed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({ event: pinnedEvent })

        const output = yield* createWithBasis(eventBasis)
        const records = yield* world.records
        const calls = yield* world.calls

        assert.isFalse(output.isFailure)
        const created = yield* resultAs(OutboxDraftCreated.is)(output)
        assert.deepStrictEqual(
          A.map(created.basis, (pin) => pin.kind),
          ["Event"]
        )
        assert.deepStrictEqual(
          A.take(calls, 2),
          ["getEvent", "createDraftMessage"],
          "the pin is read before Graph is asked to create anything"
        )
        assertSome(
          O.map(A.findFirst(records, OutboxAuditRecord.guards.DraftCreated), ({ basis }) =>
            A.map(basis, (pin) =>
              pin.kind === "Event"
                ? [pin.id, pin.view.subject, pin.view.start.dateTime, pin.view.start.timeZone, pin.changeKey]
                : []
            )
          ),
          [[EVENT_ID, "Hearing", "2030-01-15T09:00:00.0000000", "UTC", O.some("event-key-1")]]
        )

        const unchanged = yield* basisOfDraft()
        yield* world.script({
          event: GraphEvent.make(
            Struct.assign(pinnedEvent, {
              changeKey: O.some("event-key-2"),
              reminderMinutesBeforeStart: O.some(60)
            })
          )
        })
        const reminderAndChangeKeyEdited = yield* basisOfDraft()
        yield* world.script({
          event: GraphEvent.make(Struct.assign(pinnedEvent, { start: eventAt("2030-01-15T08:00:00.0000000") }))
        })
        const moved = yield* basisOfDraft()
        yield* world.script({ eventFailure: O.some(M365Error.fromReason("Throttled", { status: 429 })) })
        const failed = yield* basisOfDraft()
        yield* world.script({
          eventFailure: O.some(M365Error.fromReason("ResponseStatus", { resource: "events", status: 404 }))
        })
        const deleted = yield* basisOfDraft()

        assert.deepStrictEqual(unchanged, ["PinnedCurrent", ["Current"]])
        assert.deepStrictEqual(reminderAndChangeKeyEdited, ["PinnedCurrent", ["Current"]])
        assert.deepStrictEqual(moved, ["PinnedStale", [["Start"]]])
        assert.deepStrictEqual(failed, ["PinnedUnverified", ["Unreadable"]])
        assert.deepStrictEqual(deleted, ["PinnedStale", ["Gone"]])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft with a pin it cannot take", (it) => {
    it.effect(
      "refuses an unreadable pin and a series master with a typed reason and creates nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({ eventFailure: O.some(M365Error.fromReason("Transport")) })
        const unreadable = yield* createWithBasis(eventBasis)
        yield* world.script({
          event: GraphEvent.make(Struct.assign(pinnedEvent, { type: O.some("seriesMaster") })),
          eventFailure: O.none()
        })
        const seriesMaster = yield* createWithBasis(eventBasis)

        const unreadableFailure = yield* failureOf(unreadable)
        const seriesMasterFailure = yield* failureOf(seriesMaster)
        const calls = yield* world.calls
        const records = yield* world.records

        assert.isTrue(unreadable.isFailure)
        assert.isTrue(seriesMaster.isFailure)
        assertSome(unreadableFailure.reason, "BasisUnreadable")
        assertSome(seriesMasterFailure.reason, "BasisSeriesMaster")
        assert.deepStrictEqual(calls, ["getEvent", "getEvent"])
        assert.deepStrictEqual(records, [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft against an item changed since it was read", (it) => {
    it.effect(
      "refuses a moved start or a new reply with BasisChanged and accepts an edit outside the view",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld

        yield* world.script({
          event: GraphEvent.make(Struct.assign(pinnedEvent, { start: eventAt("2030-01-15T08:00:00.0000000") }))
        })
        const moved = yield* createWithBasis(eventBasis)
        const callsAfterMoved = yield* world.calls
        const recordsAfterMoved = yield* world.records
        yield* world.script({
          calls: [],
          messages: [
            requestMessage,
            conversationMessage({ from: "counsel@example.test", id: "reply", received: "2030-01-11T09:00:00Z" })
          ]
        })
        const replied = yield* createWithBasis(messageBasis)
        const callsAfterReplied = yield* world.calls
        yield* world.script({
          calls: [],
          event: GraphEvent.make(
            Struct.assign(pinnedEvent, {
              categories: O.some(["Docket"]),
              changeKey: O.some("event-key-2"),
              reminderMinutesBeforeStart: O.some(60)
            })
          )
        })
        const outside = yield* createWithBasis(eventBasis)
        const records = yield* world.records

        assert.isTrue(moved.isFailure)
        const movedFailure = yield* failureOf(moved)
        assertSome(movedFailure.reason, "BasisChanged")
        assert.include(movedFailure.message, "Start")
        assert.deepStrictEqual(callsAfterMoved, ["getEvent"])
        assert.deepStrictEqual(recordsAfterMoved, [])
        assert.isTrue(replied.isFailure)
        const repliedFailure = yield* failureOf(replied)
        assertSome(repliedFailure.reason, "BasisChanged")
        assert.include(repliedFailure.message, "NewestOtherReply")
        assert.notInclude(callsAfterReplied, "createDraftMessage")
        assert.isFalse(outside.isFailure)
        assert.deepStrictEqual(tags(records), ["DraftCreated"])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft with a message pin", (it) => {
    it.effect(
      "follows a moved message by its message id and reports a later reply from another sender",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({ messages: [requestMessage] })

        const output = yield* createWithBasis(messageBasis)
        assert.isFalse(output.isFailure)

        yield* world.script({
          calls: [],
          messages: [GraphMessage.make(Struct.assign(requestMessage, { id: "request-moved" }))]
        })
        const moved = yield* basisOfDraft()
        const recheckCalls = yield* world.calls

        const later = (fields: { readonly from: string; readonly isDraft: boolean }) =>
          world.script({
            messages: [
              requestMessage,
              conversationMessage({
                from: fields.from,
                id: "later",
                isDraft: fields.isDraft,
                received: "2030-01-11T09:00:00Z"
              })
            ]
          })
        yield* later({ from: "MAILBOX@example.test", isDraft: false })
        const ownReply = yield* basisOfDraft()
        yield* later({ from: "counsel@example.test", isDraft: true })
        const laterDraft = yield* basisOfDraft()
        yield* later({ from: "counsel@example.test", isDraft: false })
        const otherReply = yield* basisOfDraft()

        assert.deepStrictEqual(moved, ["PinnedCurrent", ["Current"]])
        assert.deepStrictEqual(
          recheckCalls,
          ["getMessage", "listMessageAttachments", "listMessages"],
          "the one getMessage is the draft's own read; the pin costs one list call and no get by id"
        )
        assert.deepStrictEqual(ownReply, ["PinnedCurrent", ["Current"]])
        assert.deepStrictEqual(laterDraft, ["PinnedCurrent", ["Current"]])
        assert.deepStrictEqual(otherReply, ["PinnedStale", [["NewestOtherReply"]]])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("get_draft of a draft without pins", (it) => {
    it.effect(
      "reports Unpinned for a draft created with no basis and for one with no record",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const recordless = yield* basisOfDraft()
        const output = yield* createWithBasis([])
        const created = yield* basisOfDraft()

        assert.isFalse(output.isFailure)
        assert.deepStrictEqual(recordless, ["Unpinned", []])
        assert.deepStrictEqual(created, ["Unpinned", []])
      })
    )
  })

  it("gives no tool a mailbox, user or attendee parameter", () => {
    const forbidden = ["attendees", "mailbox", "userId", "from", "sender"]
    const parameterKeys = (schema: unknown): ReadonlyArray<string> =>
      P.hasProperty(schema, "fields") && P.isObject(schema.fields) ? R.keys(schema.fields) : []
    const keysByTool = A.map(
      R.values(OutboxToolkit.tools),
      (tool) => [tool.name, parameterKeys(tool.parametersSchema)] as const
    )

    assert.deepStrictEqual(
      A.map(
        A.filter(keysByTool, ([, keys]) => A.isReadonlyArrayEmpty(keys)),
        ([name]) => name
      ),
      ["m365_outbox_check_drafts"],
      "only check_drafts takes no parameter"
    )
    assert.deepStrictEqual(
      A.flatMap(keysByTool, ([name, keys]) => A.map(A.intersection(keys, forbidden), (key) => `${name}.${key}`)),
      []
    )
  })

  it("requires a digest on every expected attachment", () => {
    const decode = S.decodeUnknownOption(OutboxToolkit.tools.m365_outbox_send_draft.parametersSchema)
    const expectWith = (attachment: R.ReadonlyRecord<string, unknown>) => ({
      draftId: DRAFT_ID,
      expect: { attachments: [attachment], bcc: [], cc: [], subject: "Fixture subject", to: [] }
    })

    const withDigest = expectWith({ name: "fixture.pdf", sha256: digestOf(1), size: 16 })
    assertSome(decode(withDigest).pipe(O.map((params) => params.draftId)), DRAFT_ID)
    assertNone(decode(expectWith({ name: "fixture.pdf", size: 16 })))
  })
})

/**
 * The check_drafts tool against the scripted world: stale-basis marks, closed and unreadable drafts, moved drafts
 * and an audit log that fails.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import type * as AiError from "effect/ai/AiError"
import type * as Tool from "effect/ai/Tool"

import {
  OutboxAuditRecord,
  OutboxDraftBasisMarkedRecord,
  OutboxDraftCreatedRecord,
  OutboxDraftDeletedRecord,
  OutboxSendOutcomeRecord
} from "@beep/m365-mcp/OutboxAuditLog"
import { OutboxBasisPin, OutboxEventInstant, OutboxEventView } from "@beep/m365-mcp/OutboxBasis"
import { makeOutboxToolkitHandlers } from "@beep/m365-mcp/OutboxHandlers"
import {
  OUTBOX_BASIS_STALE_CATEGORY,
  OutboxDraftsChecked,
  OutboxToolkit,
  OutboxVerdictCounts
} from "@beep/m365-mcp/OutboxTools"
import { M365Error } from "@beep/m365/M365Error"
import { GraphDateTimeTimeZone, GraphEvent, GraphMessage } from "@beep/m365/M365Graph"

import { DELETED_ITEMS_FOLDER_ID, EVENT_ID, OutboxWorld, OutboxWorldServices, SETTINGS } from "./support/OutboxWorld.ts"

type HandlerWorld = OutboxWorld | Tool.HandlersFor<typeof OutboxToolkit.tools>

const HandlersLayer = makeOutboxToolkitHandlers(SETTINGS).pipe(Layer.provideMerge(OutboxWorldServices))

const AT = DateTime.makeUnsafe("2030-01-15T12:00:00Z")
const NINE = "2030-01-15T09:00:00.0000000"
const TEN = "2030-01-15T10:00:00.0000000"

const graphAt = (dateTime: string) =>
  GraphDateTimeTimeZone.makeOption({ dateTime: O.some(dateTime), timeZone: O.some("UTC") })

const pinnedEvent = GraphEvent.make({
  end: graphAt(TEN),
  id: EVENT_ID,
  start: graphAt(NINE),
  subject: O.some("Hearing")
})
const movedEvent = GraphEvent.make(Struct.assign(pinnedEvent, { start: graphAt("2030-01-15T08:00:00.0000000") }))

const eventPin = OutboxBasisPin.cases.Event.make({
  changeKey: O.none(),
  id: EVENT_ID,
  observedAt: AT,
  view: OutboxEventView.make({
    end: OutboxEventInstant.make({ dateTime: TEN, timeZone: "UTC" }),
    isAllDay: false,
    isCancelled: false,
    start: OutboxEventInstant.make({ dateTime: NINE, timeZone: "UTC" }),
    subject: "Hearing"
  })
})

const created = (fields: { readonly draftId: string; readonly internetMessageId?: string; readonly unpinned?: true }) =>
  OutboxDraftCreatedRecord.make({
    at: AT,
    attachments: [],
    auditId: `created-${fields.draftId}`,
    basis: fields.unpinned === true ? [] : [eventPin],
    bcc: [],
    cc: [],
    draftId: fields.draftId,
    internetMessageId: O.fromUndefinedOr(fields.internetMessageId),
    subject: `Subject of ${fields.draftId}`,
    to: []
  })

const draft = (fields: {
  readonly categories: ReadonlyArray<string>
  readonly id: string
  readonly internetMessageId?: string
  readonly isDraft?: false
  readonly parentFolderId?: string
}) =>
  GraphMessage.make({
    categories: O.some(fields.categories),
    changeKey: O.some(`${fields.id}-key`),
    id: fields.id,
    internetMessageId: O.fromUndefinedOr(fields.internetMessageId),
    isDraft: O.some(fields.isDraft !== false),
    parentFolderId: O.fromUndefinedOr(fields.parentFolderId)
  })

const markRecord = (draftId: string) =>
  OutboxDraftBasisMarkedRecord.make({ at: AT, auditId: `mark-${draftId}`, draftId, fields: ["Start"] })

const countOf = (verb: string) => (calls: ReadonlyArray<string>) => A.length(A.filter(calls, (call) => call === verb))

const check = Effect.fnUntraced(function* (): Effect.fn.Return<
  OutboxDraftsChecked,
  AiError.AiError | Cause.NoSuchElementError,
  Tool.HandlersFor<typeof OutboxToolkit.tools>
> {
  const toolkit = yield* OutboxToolkit
  const handle = yield* toolkit.handle("m365_outbox_check_drafts", {})
  const output = yield* Stream.runHead(handle).pipe(Effect.flatMap(Effect.fromOption))
  assert.isFalse(output.isFailure)
  return yield* Effect.fromOption(O.liftPredicate(output.result, OutboxDraftsChecked.is))
})

const marks = (result: OutboxDraftsChecked) =>
  A.map(result.drafts, (entry) => [entry.draftId, entry.verdict, entry.mark])

const categoriesOf = Effect.fnUntraced(function* (
  id: string
): Effect.fn.Return<O.Option<ReadonlyArray<string>>, never, OutboxWorld> {
  const world = yield* OutboxWorld
  const { messages } = yield* Ref.get(world.state)
  return pipe(
    A.findFirst(messages, (message) => message.id === id),
    O.flatMap((message) => message.categories)
  )
})

const tagsOf = A.map((record: OutboxAuditRecord) => record._tag)

const counts = (fields: {
  readonly PinnedCurrent: number
  readonly PinnedStale: number
  readonly PinnedUnverified: number
  readonly Unpinned: number
}) => OutboxVerdictCounts.make(fields)

const WRITE_VERBS = [
  "addMessageAttachment",
  "createDraftMessage",
  "createEvent",
  "deleteDraftMessage",
  "sendDraftMessage",
  "updateEvent",
  "updateMessageCategories"
]
const writes = (calls: ReadonlyArray<string>) => A.filter(calls, (call) => A.contains(WRITE_VERBS, call))

describe("@beep/m365-mcp outbox check_drafts", () => {
  it.layer(HandlersLayer, { timeout: "10 seconds" })("a draft whose basis changes and comes back", (it) => {
    it.effect(
      "sets the category once, keeps the others in order, and clears it when the basis is current again",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          event: movedEvent,
          messages: [draft({ categories: ["Client", "Billing"], id: "stale" })],
          records: [created({ draftId: "stale" })]
        })

        const first = yield* check()
        const marked = yield* categoriesOf("stale")
        const second = yield* check()
        yield* world.script({ event: pinnedEvent })
        const third = yield* check()
        const cleared = yield* categoriesOf("stale")
        const records = yield* world.records
        const calls = yield* world.calls

        assert.deepStrictEqual(marks(first), [["stale", "PinnedStale", "Set"]])
        assertSome(
          O.map(A.head(first.drafts), (entry) => entry.subject),
          "Subject of stale"
        )
        assert.deepStrictEqual(
          first.counts,
          counts({ PinnedCurrent: 0, PinnedStale: 1, PinnedUnverified: 0, Unpinned: 0 })
        )
        assertSome(marked, ["Client", "Billing", OUTBOX_BASIS_STALE_CATEGORY])
        assert.deepStrictEqual(marks(second), [["stale", "PinnedStale", "AlreadySet"]])
        assert.deepStrictEqual(marks(third), [["stale", "PinnedCurrent", "Cleared"]])
        assertSome(cleared, ["Client", "Billing"])
        assert.deepStrictEqual(tagsOf(records), ["DraftCreated", "DraftBasisMarked", "DraftBasisCleared"])
        assertSome(
          pipe(
            A.get(records, 1),
            O.filter(OutboxAuditRecord.guards.DraftBasisMarked),
            O.map((record) => record.fields)
          ),
          ["Start"]
        )
        assert.strictEqual(countOf("getMailFolder")(calls), 0, "no moved draft, so Deleted Items is never asked for")
        assert.deepStrictEqual(
          writes(calls),
          ["updateMessageCategories", "updateMessageCategories"],
          "two category writes in three calls, and no other write verb"
        )
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("categories this server did not set", (it) => {
    it.effect(
      "leaves a person's category on a current draft and never touches an unpinned or unverified one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          event: pinnedEvent,
          messages: [
            draft({ categories: [OUTBOX_BASIS_STALE_CATEGORY], id: "by-hand" }),
            draft({ categories: [OUTBOX_BASIS_STALE_CATEGORY], id: "unpinned" }),
            draft({ categories: [OUTBOX_BASIS_STALE_CATEGORY], id: "unverified-marked" }),
            draft({ categories: ["Client"], id: "unverified-clean" })
          ],
          records: [
            created({ draftId: "by-hand" }),
            created({ draftId: "unpinned", unpinned: true }),
            created({ draftId: "unverified-marked" }),
            created({ draftId: "unverified-clean" })
          ]
        })

        const current = yield* check()
        yield* world.script({ eventFailure: O.some(M365Error.fromReason("Throttled", { status: 429 })) })
        const unverified = yield* check()
        const calls = yield* world.calls

        assert.deepStrictEqual(marks(current), [
          ["by-hand", "PinnedCurrent", "None"],
          ["unpinned", "Unpinned", "None"],
          ["unverified-marked", "PinnedCurrent", "None"],
          ["unverified-clean", "PinnedCurrent", "None"]
        ])
        assert.deepStrictEqual(marks(unverified), [
          ["by-hand", "PinnedUnverified", "None"],
          ["unpinned", "Unpinned", "None"],
          ["unverified-marked", "PinnedUnverified", "None"],
          ["unverified-clean", "PinnedUnverified", "None"]
        ])
        assert.deepStrictEqual(
          unverified.counts,
          counts({ PinnedCurrent: 0, PinnedStale: 0, PinnedUnverified: 3, Unpinned: 1 })
        )
        assert.deepStrictEqual(writes(calls), [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("drafts that left Drafts", (it) => {
    it.effect(
      "retires a missing and a sent draft once, keeps an unreadable one open, and skips deleted or sent ones",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          event: movedEvent,
          failingMessageIds: ["flaky"],
          messages: [draft({ categories: [], id: "sent", isDraft: false }), draft({ categories: [], id: "flaky" })],
          missingMessageIds: ["missing"],
          records: [
            created({ draftId: "missing" }),
            created({ draftId: "sent" }),
            created({ draftId: "flaky" }),
            created({ draftId: "deleted" }),
            OutboxDraftDeletedRecord.make({ at: AT, auditId: "d", draftId: "deleted" }),
            created({ draftId: "sent-here" }),
            OutboxSendOutcomeRecord.make({ at: AT, auditId: "s", draftId: "sent-here", outcome: "Sent" })
          ]
        })

        const first = yield* check()
        const firstCalls = yield* world.calls
        yield* world.script({ calls: [] })
        const second = yield* check()
        const secondCalls = yield* world.calls
        const records = yield* world.records

        assert.deepStrictEqual(
          A.map(first.closed, (closed) => [closed.draftId, closed.reason, closed.recorded]),
          [
            ["missing", "Missing", true],
            ["sent", "Sent", true]
          ]
        )
        assert.deepStrictEqual(
          A.map(first.unreadable, (entry) => [entry.draftId, entry.reason]),
          [["flaky", "Transport"]]
        )
        assert.deepStrictEqual(first.drafts, [])
        assert.deepStrictEqual(
          A.filter(firstCalls, (call) => call === "getMessage"),
          ["getMessage", "getMessage", "getMessage"],
          "deleted and sent-here drafts are never read; only the three open drafts are"
        )
        assert.deepStrictEqual(second.closed, [])
        assert.deepStrictEqual(
          A.map(second.unreadable, (entry) => entry.draftId),
          ["flaky"]
        )
        assert.deepStrictEqual(secondCalls, ["getMessage"])
        assert.deepStrictEqual(
          A.map(A.filter(records, OutboxAuditRecord.guards.DraftClosed), (record) => [record.draftId, record.reason]),
          [
            ["missing", "Missing"],
            ["sent", "Sent"]
          ]
        )
        assert.deepStrictEqual(writes(firstCalls), [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("a category write that fails", (it) => {
    it.effect(
      "records the mark first, reports a 412, a transport failure or a missing change key as failed, and marks on a later call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          categoryFailure: O.some(M365Error.fromReason("ResponseStatus", { resource: "messages", status: 412 })),
          event: movedEvent,
          messages: [
            draft({ categories: [], id: "conflict" }),
            GraphMessage.make(Struct.assign(draft({ categories: [], id: "keyless" }), { changeKey: O.none() }))
          ],
          records: [created({ draftId: "conflict" }), created({ draftId: "keyless" }), created({ draftId: "bad/id" })]
        })

        const refused = yield* check()
        const recordsAfterRefused = yield* world.records
        yield* world.script({ categoryFailure: O.some(M365Error.fromReason("Transport")) })
        const transport = yield* check()
        yield* world.script({ categoryFailure: O.none() })
        const retried = yield* check()

        assert.deepStrictEqual(
          A.map(refused.drafts, (entry) => [entry.draftId, entry.mark, entry.markFailure]),
          [
            ["conflict", "Failed", O.some("ChangedSinceRead")],
            ["keyless", "Failed", O.some("NoChangeKey")]
          ]
        )
        assert.deepStrictEqual(
          A.map(refused.unreadable, (entry) => [entry.draftId, entry.reason]),
          [["bad/id", "InvalidId"]]
        )
        assert.deepStrictEqual(
          tagsOf(recordsAfterRefused),
          ["DraftCreated", "DraftCreated", "DraftCreated", "DraftBasisMarked"],
          "the mark is recorded before the write; a draft without a change key is not attempted"
        )
        assert.deepStrictEqual(
          A.map(transport.drafts, (entry) => entry.markFailure),
          [O.some("Transport"), O.some("NoChangeKey")]
        )
        assert.deepStrictEqual(marks(retried), [
          ["conflict", "PinnedStale", "Set"],
          ["keyless", "PinnedStale", "Failed"]
        ])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("a mark recorded but never written", (it) => {
    it.effect(
      "reconciles the journal without a Graph write once the basis is current, then leaves a person's category alone",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          categoryFailure: O.some(M365Error.fromReason("Transport")),
          event: movedEvent,
          messages: [draft({ categories: [], id: "stranded" })],
          records: [created({ draftId: "stranded" })]
        })
        const failed = yield* check()
        yield* world.script({ calls: [], categoryFailure: O.none(), event: pinnedEvent })
        const reconciled = yield* check()
        const reconcileCalls = yield* world.calls
        const records = yield* world.records
        yield* world.script({
          messages: [draft({ categories: ["Client", OUTBOX_BASIS_STALE_CATEGORY], id: "stranded" })]
        })
        const byHand = yield* check()
        const kept = yield* categoriesOf("stranded")

        assert.deepStrictEqual(marks(failed), [["stranded", "PinnedStale", "Failed"]])
        assert.deepStrictEqual(marks(reconciled), [["stranded", "PinnedCurrent", "None"]])
        assert.deepStrictEqual(tagsOf(records), ["DraftCreated", "DraftBasisMarked", "DraftBasisCleared"])
        assert.deepStrictEqual(writes(reconcileCalls), [])
        assert.deepStrictEqual(marks(byHand), [["stranded", "PinnedCurrent", "None"]])
        assertSome(kept, ["Client", OUTBOX_BASIS_STALE_CATEGORY])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("an audit log that refuses a mark", (it) => {
    it.effect(
      "writes no category when the mark cannot be recorded, sets it once the log works, and reports an unrecorded closing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          appendFailsFor: ["DraftBasisMarked", "DraftClosed"],
          event: movedEvent,
          messages: [draft({ categories: [], id: "stale" })],
          missingMessageIds: ["missing"],
          records: [created({ draftId: "stale" }), created({ draftId: "missing" })]
        })

        const refused = yield* check()
        const untouched = yield* categoriesOf("stale")
        const callsAfterRefused = yield* world.calls
        yield* world.script({ appendFailsFor: [] })
        const retried = yield* check()
        const marked = yield* categoriesOf("stale")
        const records = yield* world.records

        assert.deepStrictEqual(
          A.map(refused.drafts, (entry) => [entry.draftId, entry.mark, entry.markFailure]),
          [["stale", "Failed", O.some("Audit")]]
        )
        assertSome(untouched, [])
        assert.deepStrictEqual(writes(callsAfterRefused), [])
        assert.deepStrictEqual(
          A.map(refused.closed, (closed) => [closed.draftId, closed.recorded]),
          [["missing", false]]
        )
        assert.deepStrictEqual(marks(retried), [["stale", "PinnedStale", "Set"]])
        assertSome(marked, [OUTBOX_BASIS_STALE_CATEGORY])
        assert.deepStrictEqual(tagsOf(records), ["DraftCreated", "DraftCreated", "DraftBasisMarked", "DraftClosed"])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("an audit log that refuses a clear", (it) => {
    it.effect(
      "retries the record once, reports ClearedUnrecorded when it still fails, and records it on the next call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          appendFailsFor: ["DraftBasisCleared"],
          event: pinnedEvent,
          messages: [
            draft({ categories: [OUTBOX_BASIS_STALE_CATEGORY], id: "marked" }),
            draft({ categories: [OUTBOX_BASIS_STALE_CATEGORY], id: "flaky-log" })
          ],
          records: [created({ draftId: "marked" }), markRecord("marked")]
        })

        const unrecorded = yield* check()
        const cleared = yield* categoriesOf("marked")
        yield* world.script({ appendFailsFor: [] })
        const reconciled = yield* check()
        const recordsAfterReconcile = yield* world.records
        yield* world.script({
          appendFailsOnce: ["DraftBasisCleared"],
          messages: [
            draft({ categories: ["Client", OUTBOX_BASIS_STALE_CATEGORY], id: "marked" }),
            draft({ categories: [OUTBOX_BASIS_STALE_CATEGORY], id: "flaky-log" })
          ],
          records: A.appendAll(recordsAfterReconcile, [created({ draftId: "flaky-log" }), markRecord("flaky-log")])
        })
        const retried = yield* check()
        const kept = yield* categoriesOf("marked")
        const flakyCleared = yield* categoriesOf("flaky-log")
        const records = yield* world.records

        assert.deepStrictEqual(marks(unrecorded), [["marked", "PinnedCurrent", "ClearedUnrecorded"]])
        assertSome(cleared, [])
        assert.deepStrictEqual(marks(reconciled), [["marked", "PinnedCurrent", "None"]])
        assert.deepStrictEqual(tagsOf(recordsAfterReconcile), ["DraftCreated", "DraftBasisMarked", "DraftBasisCleared"])
        assert.deepStrictEqual(marks(retried), [
          ["marked", "PinnedCurrent", "None"],
          ["flaky-log", "PinnedCurrent", "Cleared"]
        ])
        assertSome(kept, ["Client", OUTBOX_BASIS_STALE_CATEGORY])
        assertSome(flakyCleared, [])
        assert.strictEqual(A.length(A.filter(records, OutboxAuditRecord.guards.DraftBasisCleared)), 2)
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("a draft moved out of Drafts", (it) => {
    it.effect(
      "finds a moved draft by its message id with one list call after a 404, and closes only what is really gone",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          event: movedEvent,
          messages: [
            draft({ categories: [], id: "here", internetMessageId: "<here@example.test>" }),
            draft({ categories: ["Client"], id: "moved-now", internetMessageId: "<moved@example.test>" }),
            draft({ categories: [], id: "sent-copy", internetMessageId: "<sent@example.test>", isDraft: false }),
            GraphMessage.make({ id: "bare" })
          ],
          missingMessageIds: ["moved", "sent", "gone", "no-message-id"],
          records: [
            created({ draftId: "here", internetMessageId: "<here@example.test>" }),
            created({ draftId: "moved", internetMessageId: "<moved@example.test>" }),
            created({ draftId: "sent", internetMessageId: "<sent@example.test>" }),
            created({ draftId: "gone", internetMessageId: "<gone@example.test>" }),
            created({ draftId: "no-message-id" }),
            created({ draftId: "bare" })
          ]
        })

        const first = yield* check()
        const firstCalls = yield* world.calls
        const movedCategories = yield* categoriesOf("moved-now")
        yield* world.script({ calls: [] })
        const second = yield* check()
        const secondCalls = yield* world.calls
        const records = yield* world.records

        assert.deepStrictEqual(marks(first), [
          ["here", "PinnedStale", "Set"],
          ["moved", "PinnedStale", "Set"]
        ])
        assert.deepStrictEqual(
          A.map(first.closed, (closed) => [closed.draftId, closed.reason]),
          [
            ["sent", "Sent"],
            ["gone", "Missing"],
            ["no-message-id", "Missing"]
          ]
        )
        assert.deepStrictEqual(
          A.map(first.unreadable, (entry) => [entry.draftId, entry.reason]),
          [["bare", "IncompleteDraft"]],
          "only an explicit isDraft false means sent; a message with only an id stays open"
        )
        assertSome(movedCategories, ["Client", OUTBOX_BASIS_STALE_CATEGORY])
        assert.strictEqual(
          countOf("listMessages")(firstCalls),
          3,
          "one list call per 404 with a recorded message id, none for a draft found by its id"
        )
        assert.strictEqual(
          countOf("getMailFolder")(firstCalls),
          0,
          "no hit names a folder, so Deleted Items is never asked for"
        )
        assert.deepStrictEqual(
          A.map(A.filter(records, OutboxAuditRecord.guards.DraftBasisMarked), (record) => record.draftId),
          ["here", "moved"],
          "records keep the recorded id as the draft's identity"
        )
        assert.deepStrictEqual(marks(second), [
          ["here", "PinnedStale", "AlreadySet"],
          ["moved", "PinnedStale", "AlreadySet"]
        ])
        assert.deepStrictEqual(
          A.map(second.unreadable, (entry) => entry.draftId),
          ["bare"]
        )
        assert.strictEqual(countOf("listMessages")(secondCalls), 1)
        assert.deepStrictEqual(writes(secondCalls), [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("a failing lookup by message id", (it) => {
    it.effect(
      "keeps a draft open as unreadable when the lookup by message id fails",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          calls: [],
          listFailure: O.some(M365Error.fromReason("Throttled", { status: 429 })),
          messages: [],
          missingMessageIds: ["lost"],
          records: [created({ draftId: "lost", internetMessageId: "<lost@example.test>" })]
        })

        const failed = yield* check()
        const again = yield* check()

        assert.deepStrictEqual(
          A.map(A.appendAll(failed.unreadable, again.unreadable), (entry) => [entry.draftId, entry.reason]),
          [
            ["lost", "Throttled"],
            ["lost", "Throttled"]
          ]
        )
        assert.deepStrictEqual(failed.closed, [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("a clear that cannot be written", (it) => {
    it.effect(
      "keeps the mark record and the category when the write fails, and reports a moved copy with an unusable id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          categoryFailure: O.some(M365Error.fromReason("Transport")),
          event: pinnedEvent,
          messages: [
            draft({ categories: [OUTBOX_BASIS_STALE_CATEGORY], id: "marked" }),
            draft({ categories: [], id: "odd/id", internetMessageId: "<odd@example.test>" })
          ],
          missingMessageIds: ["odd"],
          records: [
            created({ draftId: "marked" }),
            markRecord("marked"),
            created({ draftId: "odd", internetMessageId: "<odd@example.test>" })
          ]
        })

        const result = yield* check()
        const kept = yield* categoriesOf("marked")
        const records = yield* world.records

        assert.deepStrictEqual(
          A.map(result.drafts, (entry) => [entry.draftId, entry.mark, entry.markFailure]),
          [["marked", "Failed", O.some("Transport")]]
        )
        assertSome(kept, [OUTBOX_BASIS_STALE_CATEGORY])
        assert.deepStrictEqual(tagsOf(records), ["DraftCreated", "DraftBasisMarked", "DraftCreated"])
        assert.deepStrictEqual(
          A.map(result.unreadable, (entry) => [entry.draftId, entry.reason]),
          [["odd", "InvalidId"]]
        )
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("a draft deleted in Outlook", (it) => {
    it.effect(
      "retires a draft whose only copy is in Deleted Items, prefers a live copy, and asks for the folder once per call",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          event: movedEvent,
          messages: [
            draft({
              categories: [],
              id: "trashed",
              internetMessageId: "<trashed@example.test>",
              parentFolderId: DELETED_ITEMS_FOLDER_ID
            }),
            draft({
              categories: [],
              id: "live-copy",
              internetMessageId: "<live@example.test>",
              parentFolderId: "archive-folder"
            }),
            draft({
              categories: [],
              id: "live-trash",
              internetMessageId: "<live@example.test>",
              parentFolderId: DELETED_ITEMS_FOLDER_ID
            }),
            draft({
              categories: [],
              id: "sent-trash",
              internetMessageId: "<sent@example.test>",
              parentFolderId: DELETED_ITEMS_FOLDER_ID
            }),
            draft({ categories: [], id: "sent-copy", internetMessageId: "<sent@example.test>", isDraft: false })
          ],
          missingMessageIds: ["deleted", "moved", "sent"],
          records: [
            created({ draftId: "deleted", internetMessageId: "<trashed@example.test>" }),
            created({ draftId: "moved", internetMessageId: "<live@example.test>" }),
            created({ draftId: "sent", internetMessageId: "<sent@example.test>" })
          ]
        })

        const first = yield* check()
        const firstCalls = yield* world.calls
        const live = yield* categoriesOf("live-copy")
        const trashed = yield* categoriesOf("trashed")
        const liveTrash = yield* categoriesOf("live-trash")
        yield* world.script({ calls: [] })
        const second = yield* check()
        const secondCalls = yield* world.calls

        assert.deepStrictEqual(
          A.map(first.closed, (closed) => [closed.draftId, closed.reason]),
          [
            ["deleted", "Missing"],
            ["sent", "Sent"]
          ],
          "a sent copy beside a deleted one means the draft was sent"
        )
        assert.deepStrictEqual(marks(first), [["moved", "PinnedStale", "Set"]])
        assertSome(live, [OUTBOX_BASIS_STALE_CATEGORY])
        assertSome(trashed, [])
        assertSome(liveTrash, [])
        assert.strictEqual(
          countOf("getEvent")(firstCalls),
          1,
          "the deleted draft is never rechecked: one event read for the one live draft"
        )
        assert.strictEqual(countOf("getMailFolder")(firstCalls), 1)
        assert.deepStrictEqual(writes(firstCalls), ["updateMessageCategories"])
        assert.deepStrictEqual(second.closed, [])
        assert.deepStrictEqual(marks(second), [["moved", "PinnedStale", "AlreadySet"]])
        assert.strictEqual(countOf("getMessage")(secondCalls), 1)
        assert.strictEqual(countOf("getMailFolder")(secondCalls), 1)
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("Deleted Items that cannot be read", (it) => {
    it.effect(
      "keeps a moved draft open as unreadable when the folder cannot be resolved",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          event: movedEvent,
          mailFolderFailure: O.some(M365Error.fromReason("Throttled", { status: 429 })),
          messages: [
            draft({
              categories: [],
              id: "copy",
              internetMessageId: "<copy@example.test>",
              parentFolderId: "archive-folder"
            })
          ],
          missingMessageIds: ["moved"],
          records: [created({ draftId: "moved", internetMessageId: "<copy@example.test>" })]
        })

        const failed = yield* check()
        const again = yield* check()
        const calls = yield* world.calls

        assert.deepStrictEqual(
          A.map(A.appendAll(failed.unreadable, again.unreadable), (entry) => [entry.draftId, entry.reason]),
          [
            ["moved", "Throttled"],
            ["moved", "Throttled"]
          ]
        )
        assert.deepStrictEqual(A.appendAll(failed.closed, again.closed), [])
        assert.deepStrictEqual(writes(calls), [])
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("a draft recorded without a message id", (it) => {
    it.effect(
      "learns the message id once, retries a failed record, and then finds the draft after it moves",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        yield* world.script({
          appendFailsOnce: ["DraftIdentified"],
          event: pinnedEvent,
          messages: [
            draft({ categories: [], id: "old", internetMessageId: "<old@example.test>" }),
            draft({ categories: [], id: "anonymous" })
          ],
          records: [created({ draftId: "old" }), created({ draftId: "anonymous" })]
        })
        const identified = Effect.map(world.records, (records) =>
          A.map(A.filter(records, OutboxAuditRecord.guards.DraftIdentified), (record) => [
            record.draftId,
            record.internetMessageId
          ])
        )

        const failedBackfill = yield* check()
        const afterFailed = yield* identified
        yield* check()
        const afterRetry = yield* identified
        yield* world.script({ calls: [] })
        yield* check()
        const afterThird = yield* identified
        const thirdCalls = yield* world.calls
        yield* world.script({
          calls: [],
          messages: [draft({ categories: [], id: "old-moved", internetMessageId: "<old@example.test>" })],
          missingMessageIds: ["old", "anonymous"]
        })
        const moved = yield* check()
        const movedCalls = yield* world.calls

        assert.deepStrictEqual(marks(failedBackfill), [
          ["old", "PinnedCurrent", "None"],
          ["anonymous", "PinnedCurrent", "None"]
        ])
        assert.deepStrictEqual(afterFailed, [])
        assert.deepStrictEqual(afterRetry, [["old", "<old@example.test>"]])
        assert.deepStrictEqual(afterThird, [["old", "<old@example.test>"]])
        assert.deepStrictEqual(
          thirdCalls,
          ["getMessage", "getEvent", "getMessage", "getEvent"],
          "the message id backfill costs no Graph call of its own"
        )
        assert.deepStrictEqual(
          marks(moved),
          [["old", "PinnedCurrent", "None"]],
          "the draft that learned its id is found after the move"
        )
        assert.deepStrictEqual(
          A.map(moved.closed, (closed) => [closed.draftId, closed.reason]),
          [["anonymous", "Missing"]]
        )
        assert.strictEqual(countOf("listMessages")(movedCalls), 1)
      })
    )
  })

  it.layer(HandlersLayer, { timeout: "10 seconds" })("create_draft and the message id", (it) => {
    it.effect(
      "records the message id from the create response, or from one narrow read, or not at all",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, HandlerWorld> {
        const world = yield* OutboxWorld
        const toolkit = yield* OutboxToolkit
        const create = toolkit
          .handle("m365_outbox_create_draft", {
            body: "Synthetic body for a fixture.",
            bodyType: "text",
            subject: "Fixture subject",
            to: ["first@example.test"]
          })
          .pipe(Effect.flatMap((handle) => Stream.runHead(handle)))
        const recordedIds = Effect.map(world.records, (records) =>
          A.map(A.filter(records, OutboxAuditRecord.guards.DraftCreated), (record) => record.internetMessageId)
        )

        yield* create
        const fromCreate = yield* world.calls
        yield* world.script({ calls: [], createdInternetMessageId: O.none() })
        yield* create
        const fromRead = yield* world.calls
        yield* world.script({ calls: [], failingMessageIds: ["draft-1"] })
        yield* create
        const ids = yield* recordedIds

        assert.strictEqual(countOf("getMessage")(fromCreate), 0)
        assert.strictEqual(countOf("getMessage")(fromRead), 1)
        assert.deepStrictEqual(ids, [O.some("<fixture@example.test>"), O.some("<fixture@example.test>"), O.none()])
      })
    )
  })
})

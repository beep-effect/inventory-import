import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import {
  OutboxBasisPin,
  OutboxBasisPinRef,
  OutboxBasisStatus,
  OutboxEventInstant,
  OutboxEventView,
  OutboxMessageView
} from "@beep/m365-mcp/OutboxBasis"
import { OutboxBasisReader } from "@beep/m365-mcp/OutboxBasisReader"
import { M365Error } from "@beep/m365/M365Error"
import { GraphDateTimeTimeZone, GraphEvent, GraphMessage } from "@beep/m365/M365Graph"

import { EVENT_ID, MAILBOX, OutboxWorld, OutboxWorldServices } from "./support/OutboxWorld.ts"

const at = (dateTime: string): O.Option<GraphDateTimeTimeZone> =>
  O.some(GraphDateTimeTimeZone.make({ dateTime: O.some(dateTime), timeZone: O.some("UTC") }))

const pinnedMessage = GraphMessage.make({
  changeKey: O.some("message-key-1"),
  conversationId: O.some("conversation-o'brien"),
  id: "message-1",
  internetMessageId: O.some("<request@example.test>"),
  receivedDateTime: O.some("2030-01-10T09:00:00Z")
})

const callerViewWithoutSubject = OutboxEventView.make({
  end: OutboxEventInstant.make({ dateTime: "2030-01-15T10:00:00.0000000", timeZone: "UTC" }),
  isAllDay: false,
  isCancelled: false,
  start: OutboxEventInstant.make({ dateTime: "2030-01-15T09:00:00.0000000", timeZone: "UTC" }),
  subject: ""
})

const eventRef = OutboxBasisPinRef.cases.Event.make({ id: EVENT_ID, view: callerViewWithoutSubject })

const messageRef = OutboxBasisPinRef.cases.Message.make({
  id: "message-1",
  view: OutboxMessageView.make({ internetMessageId: "<request@example.test>", newestOtherReply: O.none() })
})

const eventPin = (id: string): OutboxBasisPin =>
  OutboxBasisPin.cases.Event.make({
    changeKey: O.none(),
    id,
    observedAt: DateTime.makeUnsafe("2030-01-10T12:00:00Z"),
    view: callerViewWithoutSubject
  })

const reasonOf = (status: OutboxBasisStatus): string =>
  OutboxBasisStatus.match(status, {
    Changed: (changed) => changed._tag,
    Current: (current) => current._tag,
    Gone: (gone) => gone._tag,
    Unreadable: (unreadable) => unreadable.reason
  })

const conversationOf = (pin: OutboxBasisPin): string =>
  OutboxBasisPin.match(pin, { Event: () => "", Message: (message) => message.conversationId })

describe("@beep/m365-mcp outbox basis reader", () => {
  it.layer(OutboxWorldServices, { timeout: "10 seconds" })("events", (it) => {
    it.effect(
      "pins an event with its change key, and refuses one without a start or end",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, OutboxBasisPin, OutboxWorld | OutboxBasisReader> {
        const world = yield* OutboxWorld
        const reader = yield* OutboxBasisReader
        yield* world.script({
          event: GraphEvent.make({
            changeKey: O.some("event-key-1"),
            end: at("2030-01-15T10:00:00.0000000"),
            id: EVENT_ID,
            start: at("2030-01-15T09:00:00.0000000")
          })
        })

        const pin = yield* reader.observe(eventRef).pipe(Effect.orDie)
        yield* world.script({ event: GraphEvent.make({ id: EVENT_ID, start: at("2030-01-15T09:00:00.0000000") }) })
        const incomplete = yield* reader.observe(eventRef).pipe(Effect.flip)
        const recheck = yield* reader.recheck(pin)

        assert.strictEqual(pin.kind, "Event")
        assert.deepStrictEqual(pin.changeKey, O.some("event-key-1"))
        assert.strictEqual(incomplete.reason, "BasisUnreadable")
        assert.strictEqual(reasonOf(recheck), "incomplete-event")
        const escaped = yield* reader.recheck(eventPin("../escape"))
        const userIds = yield* world.userIds
        assert.strictEqual(reasonOf(escaped), "invalid-id")
        assert.deepStrictEqual(
          userIds,
          [O.some(MAILBOX), O.some(MAILBOX), O.some(MAILBOX)],
          "an id that is not a Graph path segment never reaches Graph"
        )
      })
    )
  })

  it.layer(OutboxWorldServices, { timeout: "10 seconds" })("the caller's view", (it) => {
    it.effect(
      "refuses a view that differs from the read with BasisChanged, naming the fields and no values",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, OutboxBasisPin, OutboxWorld | OutboxBasisReader> {
        const world = yield* OutboxWorld
        const reader = yield* OutboxBasisReader
        yield* world.script({
          event: GraphEvent.make({
            end: at("2030-01-15T10:00:00.0000000"),
            id: EVENT_ID,
            start: at("2030-01-15T08:00:00.0000000"),
            subject: O.some("Hearing moved")
          })
        })

        const refused = yield* reader.observe(eventRef).pipe(Effect.flip)

        assert.strictEqual(refused.reason, "BasisChanged")
        assert.deepStrictEqual(refused.fields, ["Subject", "Start"])
        assert.include(refused.message, "(Subject, Start)")
        assert.notInclude(refused.message, "Hearing")
        assert.notInclude(refused.message, "08:00")
      })
    )
  })

  it.layer(OutboxWorldServices, { timeout: "10 seconds" })("messages", (it) => {
    it.effect(
      "lists the conversation by its id with the quote doubled, and refuses what it cannot read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, OutboxBasisPin, OutboxWorld | OutboxBasisReader> {
        const world = yield* OutboxWorld
        const reader = yield* OutboxBasisReader
        const observe = reader.observe(messageRef)
        yield* world.script({ messages: [pinnedMessage] })

        const quoted = yield* observe.pipe(Effect.orDie)
        yield* world.script({
          messages: [GraphMessage.make(Struct.assign(pinnedMessage, { conversationId: O.none() }))]
        })
        const noConversation = yield* observe.pipe(Effect.flip)
        yield* world.script({
          listFailure: O.some(M365Error.fromReason("Transport")),
          messages: [GraphMessage.make(Struct.assign(pinnedMessage, { conversationId: O.some("conversation-1") }))]
        })
        const listFailed = yield* observe.pipe(Effect.flip)
        yield* world.script({ listFailure: O.none(), pagedConversation: true })
        const paged = yield* observe.pipe(Effect.flip)
        yield* world.script({ pagedConversation: false })
        const pin = yield* observe.pipe(Effect.orDie)

        assert.deepStrictEqual(
          [noConversation.reason, listFailed.reason, paged.reason],
          ["BasisUnreadable", "BasisUnreadable", "BasisUnreadable"]
        )
        assert.strictEqual(
          conversationOf(quoted),
          "conversation-o'brien",
          "the stub matches only an OData filter with the quote doubled"
        )
        assert.strictEqual(pin.kind, "Message")
        assert.strictEqual(conversationOf(pin), "conversation-1")
        assert.deepStrictEqual(pin.changeKey, O.some("message-key-1"))

        yield* world.script({ pagedConversation: true })
        const pagedRecheck = yield* reader.recheck(pin)
        yield* world.script({ listFailure: O.some(M365Error.fromReason("Throttled")), pagedConversation: false })
        const failedRecheck = yield* reader.recheck(pin)
        yield* world.script({ listFailure: O.none(), messages: [] })
        const goneRecheck = yield* reader.recheck(pin)

        assert.deepStrictEqual(
          [reasonOf(pagedRecheck), reasonOf(failedRecheck), reasonOf(goneRecheck)],
          ["conversation-too-long", "Throttled", "Gone"]
        )
      })
    )
  })
})

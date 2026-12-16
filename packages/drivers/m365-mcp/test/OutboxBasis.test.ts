import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import {
  OutboxBasisChangedField,
  OutboxBasisObservation,
  OutboxBasisPin,
  OutboxBasisStatus,
  OutboxEventInstant,
  OutboxEventView,
  OutboxMessageView,
  basisVerdict,
  compareBasisPin,
  eventViewOf,
  makeBasisReport,
  messageViewOf
} from "@beep/m365-mcp/OutboxBasis"
import {
  GraphDateTimeTimeZone,
  GraphEmailAddress,
  GraphEvent,
  GraphMessage,
  GraphRecipient
} from "@beep/m365/M365Graph"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const MAILBOX = "mailbox@example.test"
const SHOUTED_MAILBOX = "MAILBOX@EXAMPLE.TEST"
const OBSERVED_AT = DateTime.makeUnsafe("2030-01-10T12:00:00Z")

const graphInstant = (instant: OutboxEventView["start"]): O.Option<GraphDateTimeTimeZone> =>
  O.some(GraphDateTimeTimeZone.make({ dateTime: O.some(instant.dateTime), timeZone: O.some(instant.timeZone) }))

class BasisStoredOutsideView extends S.Opaque<BasisStoredOutsideView, { readonly brand: unique symbol }>()(
  S.Struct({
    categories: S.Array(S.Literals(["Docket", "Client", "Billing"])).check(S.isMaxLength(3)),
    changeKey: S.NonEmptyString,
    isReminderOn: S.Boolean,
    reminderMinutesBeforeStart: S.Int.check(S.isBetween({ minimum: 0, maximum: 10080 }))
  }).pipe(
    $I.annotate("BasisStoredOutsideView", { description: "The fields of a stored event outside the named view." })
  )
) {}

class BasisLaterNonReply extends S.Opaque<BasisLaterNonReply, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: S.Boolean,
    minutesLater: S.Int.check(S.isBetween({ minimum: 1, maximum: 100000 })),
    shouting: S.Boolean
  }).pipe(
    $I.annotate("BasisLaterNonReply", { description: "A later message of the conversation that is not a reply." })
  )
) {}

const EventField = OutboxBasisChangedField.pick(["Subject", "Start", "End", "IsAllDay", "IsCancelled"])
const MessageField = OutboxBasisChangedField.pick(["InternetMessageId", "NewestOtherReply"])

const graphEventOf =
  (outside: BasisStoredOutsideView) =>
  (view: OutboxEventView): GraphEvent =>
    GraphEvent.make({
      categories: O.some(outside.categories),
      changeKey: O.some(outside.changeKey),
      end: graphInstant(view.end),
      id: "event-1",
      isAllDay: O.some(view.isAllDay),
      isCancelled: O.some(view.isCancelled),
      isReminderOn: O.some(outside.isReminderOn),
      reminderMinutesBeforeStart: O.some(outside.reminderMinutesBeforeStart),
      start: graphInstant(view.start),
      subject: O.some(view.subject),
      type: O.some("singleInstance")
    })

const viewOf = (event: GraphEvent): OutboxEventView => O.getOrThrow(eventViewOf(event))

const eventPin = (view: OutboxEventView): OutboxBasisPin =>
  OutboxBasisPin.cases.Event.make({ changeKey: O.none(), id: "event-1", observedAt: OBSERVED_AT, view })

const messagePin = (view: OutboxMessageView): OutboxBasisPin =>
  OutboxBasisPin.cases.Message.make({
    changeKey: O.none(),
    conversationId: "conversation-1",
    id: "message-1",
    observedAt: OBSERVED_AT,
    view
  })

const eventNow = (view: OutboxEventView): OutboxBasisObservation => OutboxBasisObservation.cases.Event.make({ view })
const messageNow = (view: OutboxMessageView): OutboxBasisObservation =>
  OutboxBasisObservation.cases.Message.make({ view })

const changedFields = (status: OutboxBasisStatus): ReadonlyArray<OutboxBasisChangedField> =>
  OutboxBasisStatus.match(status, {
    Changed: (changed): ReadonlyArray<OutboxBasisChangedField> => changed.fields,
    Current: () => [],
    Gone: () => [],
    Unreadable: () => []
  })

const later = (instant: OutboxEventView["start"]): OutboxEventInstant =>
  OutboxEventInstant.make({ dateTime: `${instant.dateTime}1`, timeZone: instant.timeZone })

// The fields of an event view a test changes.
type EventPatch = Partial<{
  readonly end: OutboxEventInstant
  readonly isAllDay: boolean
  readonly isCancelled: boolean
  readonly start: OutboxEventInstant
  readonly subject: string
}>

const viewWith =
  (view: OutboxEventView) =>
  (patch: EventPatch): OutboxEventView =>
    OutboxEventView.make({
      end: view.end,
      isAllDay: view.isAllDay,
      isCancelled: view.isCancelled,
      start: view.start,
      subject: view.subject,
      ...patch
    })

const sender = (address: string): O.Option<GraphRecipient> =>
  O.some(GraphRecipient.make({ emailAddress: O.some(GraphEmailAddress.make({ address: O.some(address) })) }))

const message = (fields: {
  readonly from?: string
  readonly id: string
  readonly isDraft?: boolean
  readonly received?: string
}): GraphMessage =>
  GraphMessage.make({
    from: O.flatMap(O.fromUndefinedOr(fields.from), sender),
    id: fields.id,
    internetMessageId: O.some(`<${fields.id}@example.test>`),
    isDraft: O.some(O.fromUndefinedOr(fields.isDraft).pipe(O.contains(true))),
    receivedDateTime: O.fromUndefinedOr(fields.received)
  })

const counsel = (sent: { readonly id: string; readonly received: string }): GraphMessage =>
  message({ from: "counsel@example.test", id: sent.id, received: sent.received })

const PINNED = message({ from: "counsel@example.test", id: "request", received: "2030-01-10T09:00:00Z" })
const pinnedTarget = { internetMessageId: "<request@example.test>", mailbox: MAILBOX }

const replyIn = (page: ReadonlyArray<GraphMessage>): O.Option<string> =>
  pipe(
    messageViewOf(page, pinnedTarget),
    O.flatMap((view) => view.newestOtherReply)
  )

const noiseOf = (noise: ReadonlyArray<BasisLaterNonReply>): ReadonlyArray<GraphMessage> =>
  A.map(noise, (entry, index) =>
    message({
      from: entry.draft ? "counsel@example.test" : entry.shouting ? SHOUTED_MAILBOX : MAILBOX,
      id: `noise-${index}`,
      isDraft: entry.draft,
      received: DateTime.makeUnsafe("2030-01-10T09:00:00Z").pipe(
        DateTime.add({ minutes: entry.minutesLater }),
        DateTime.formatIso
      )
    })
  )

describe("@beep/m365-mcp outbox basis", () => {
  it.prop(
    "an event edit outside the named view (categories, reminder, change key) is Current",
    [
      Arbitrary.schema(OutboxEventView),
      Arbitrary.schema(BasisStoredOutsideView),
      Arbitrary.schema(BasisStoredOutsideView)
    ],
    ([view, before, after]) => {
      const pinned = viewOf(graphEventOf(before)(view))
      const status = compareBasisPin(eventPin(pinned), eventNow(viewOf(graphEventOf(after)(view))))

      assert.isTrue(OutboxBasisStatus.guards.Current(status))
    },
    { arbitrary: fcRuns(50) }
  )

  it.prop(
    "an edit to any named event field is Changed naming exactly that field",
    [Arbitrary.schema(OutboxEventView), Arbitrary.schema(BasisStoredOutsideView), Arbitrary.schema(EventField)],
    ([view, outside, field]) => {
      const edited = viewWith(view)(
        EventField.match(field, {
          End: (): EventPatch => ({ end: later(view.end) }),
          IsAllDay: (): EventPatch => ({ isAllDay: !view.isAllDay }),
          IsCancelled: (): EventPatch => ({ isCancelled: !view.isCancelled }),
          Start: (): EventPatch => ({ start: later(view.start) }),
          Subject: (): EventPatch => ({ subject: `${view.subject} (moved)` })
        })
      )
      const now = viewOf(graphEventOf(outside)(edited))
      const status = compareBasisPin(eventPin(viewOf(graphEventOf(outside)(view))), eventNow(now))

      assert.deepStrictEqual(changedFields(status), [field])
      assert.isTrue(
        OutboxBasisStatus.match(status, {
          Changed: (changed) => S.toEquivalence(OutboxBasisObservation)(changed.now, eventNow(now)),
          Current: () => false,
          Gone: () => false,
          Unreadable: () => false
        })
      )
    },
    { arbitrary: fcRuns(50) }
  )

  it.prop(
    "a later draft or a later message from the mailbox leaves a message pin Current",
    [Arbitrary.schema(S.Array(BasisLaterNonReply).check(S.isMaxLength(6)))],
    ([noise]) => {
      const pinned = O.getOrThrow(messageViewOf([PINNED], pinnedTarget))
      const now = O.getOrThrow(messageViewOf(A.appendAll([PINNED], noiseOf(noise)), pinnedTarget))

      assert.isTrue(OutboxBasisStatus.guards.Current(compareBasisPin(messagePin(pinned), messageNow(now))))
    },
    { arbitrary: fcRuns(50) }
  )

  it.prop(
    "an edit to any named message field is Changed naming exactly that field",
    [Arbitrary.schema(OutboxMessageView), Arbitrary.schema(MessageField)],
    ([view, field]) => {
      const now = MessageField.match(field, {
        InternetMessageId: () =>
          OutboxMessageView.make({
            internetMessageId: `${view.internetMessageId}1`,
            newestOtherReply: view.newestOtherReply
          }),
        NewestOtherReply: () =>
          OutboxMessageView.make({
            internetMessageId: view.internetMessageId,
            newestOtherReply: O.match(view.newestOtherReply, {
              onNone: () => O.some("<reply@example.test>"),
              onSome: () => O.none()
            })
          })
      })

      assert.deepStrictEqual(changedFields(compareBasisPin(messagePin(view), messageNow(now))), [field])
    },
    { arbitrary: fcRuns(50) }
  )

  it("keeps start and end exactly as Graph returned them, all-day events included", () => {
    const allDay = GraphEvent.make({
      end: O.some(
        GraphDateTimeTimeZone.make({ dateTime: O.some("2030-01-16T00:00:00.0000000"), timeZone: O.some("UTC") })
      ),
      id: "event-1",
      isAllDay: O.some(true),
      start: O.some(
        GraphDateTimeTimeZone.make({ dateTime: O.some("2030-01-15T00:00:00.0000000"), timeZone: O.some("UTC") })
      )
    })
    const view = viewOf(allDay)

    assert.deepStrictEqual(
      [view.start.dateTime, view.start.timeZone, view.end.dateTime, view.end.timeZone, view.isAllDay],
      ["2030-01-15T00:00:00.0000000", "UTC", "2030-01-16T00:00:00.0000000", "UTC", true]
    )
    assert.isTrue(OutboxBasisStatus.guards.Current(compareBasisPin(eventPin(view), eventNow(viewOf(allDay)))))

    const otherZone = viewWith(view)({
      start: OutboxEventInstant.make({ dateTime: view.start.dateTime, timeZone: "Pacific Standard Time" })
    })
    assert.deepStrictEqual(
      changedFields(compareBasisPin(eventPin(view), eventNow(otherZone))),
      ["Start"],
      "the same wall-clock time in another zone is another instant"
    )
  })

  it("reads an event without a start or end as no view, and defaults the missing fields", () => {
    const start = O.some(
      GraphDateTimeTimeZone.make({ dateTime: O.some("2030-01-15T09:00:00"), timeZone: O.some("UTC") })
    )

    assertNone(eventViewOf(GraphEvent.make({ id: "event-1", start })))
    assertNone(
      eventViewOf(
        GraphEvent.make({
          end: O.some(GraphDateTimeTimeZone.make({ dateTime: O.some("2030-01-15T10:00:00") })),
          id: "e",
          start
        })
      )
    )
    assertSome(
      O.map(eventViewOf(GraphEvent.make({ end: start, id: "event-1", start })), (view) => [
        view.subject,
        view.isAllDay,
        view.isCancelled
      ]),
      ["", false, false]
    )
  })

  it("finds the newest later reply from another sender in a conversation page", () => {
    assertNone(messageViewOf([counsel({ id: "other", received: "2030-01-11T09:00:00Z" })], pinnedTarget))
    assertNone(messageViewOf([PINNED], { internetMessageId: "", mailbox: MAILBOX }))
    assertNone(replyIn([PINNED, counsel({ id: "earlier", received: "2030-01-09T09:00:00Z" })]))
    assertSome(
      replyIn([
        PINNED,
        counsel({ id: "first", received: "2030-01-11T09:00:00Z" }),
        counsel({ id: "newest", received: "2030-01-12T09:00:00Z" })
      ]),
      "<newest@example.test>"
    )
    const laterOffsetSortsLowerAsText = replyIn([
      PINNED,
      counsel({ id: "utc", received: "2030-01-11T09:00:00Z" }),
      counsel({ id: "offset", received: "2030-01-11T05:30:00-05:00" })
    ])
    assertSome(laterOffsetSortsLowerAsText, "<offset@example.test>")
    const senderlessIsAnotherSender = replyIn([PINNED, message({ id: "anonymous", received: "2030-01-11T09:00:00Z" })])
    assertSome(senderlessIsAnotherSender, "<anonymous@example.test>")
    const undatedIsNoReply = replyIn([
      PINNED,
      counsel({ id: "undated", received: "not a date" }),
      message({ from: "x@example.test", id: "none" })
    ])
    assertNone(undatedIsNoReply)
    const undatedPinSortsFirst = pipe(
      messageViewOf(
        [
          message({ from: "counsel@example.test", id: "request" }),
          counsel({ id: "any", received: "2020-01-01T00:00:00Z" })
        ],
        pinnedTarget
      ),
      O.flatMap((view) => view.newestOtherReply)
    )
    assertSome(undatedPinSortsFirst, "<any@example.test>")
  })

  it("names every field of the pinned kind when the observation is of the other kind", () => {
    const event = OutboxEventView.make({
      end: OutboxEventInstant.make({ dateTime: "2030-01-15T10:00:00", timeZone: "UTC" }),
      isAllDay: false,
      isCancelled: false,
      start: OutboxEventInstant.make({ dateTime: "2030-01-15T09:00:00", timeZone: "UTC" }),
      subject: "Hearing"
    })
    const mail = OutboxMessageView.make({ internetMessageId: "<request@example.test>", newestOtherReply: O.none() })

    assert.deepStrictEqual(changedFields(compareBasisPin(eventPin(event), messageNow(mail))), [
      "Subject",
      "Start",
      "End",
      "IsAllDay",
      "IsCancelled"
    ])
    assert.deepStrictEqual(changedFields(compareBasisPin(messagePin(mail), eventNow(event))), [
      "InternetMessageId",
      "NewestOtherReply"
    ])
  })

  it("folds pin statuses into one verdict", () => {
    const current = OutboxBasisStatus.cases.Current.make({})
    const gone = OutboxBasisStatus.cases.Gone.make({})
    const unreadable = OutboxBasisStatus.cases.Unreadable.make({ reason: "Throttled" })
    const changed = OutboxBasisStatus.cases.Changed.make({
      fields: ["Start"],
      now: messageNow(
        OutboxMessageView.make({ internetMessageId: "<request@example.test>", newestOtherReply: O.none() })
      )
    })
    const statusLists: ReadonlyArray<ReadonlyArray<OutboxBasisStatus>> = [
      [],
      [current],
      [current, current],
      [current, unreadable],
      [unreadable, gone],
      [changed, unreadable],
      [gone]
    ]

    assert.deepStrictEqual(A.map(statusLists, basisVerdict), [
      "Unpinned",
      "PinnedCurrent",
      "PinnedCurrent",
      "PinnedUnverified",
      "PinnedStale",
      "PinnedStale",
      "PinnedStale"
    ])
  })

  it("pairs each pin with its status in order", () => {
    const pin = messagePin(
      OutboxMessageView.make({ internetMessageId: "<request@example.test>", newestOtherReply: O.none() })
    )
    const report = makeBasisReport([pin], [OutboxBasisStatus.cases.Gone.make({})])

    assert.strictEqual(report.verdict, "PinnedStale")
    assert.deepStrictEqual(
      A.map(report.pins, (entry) => [entry.pin.id, entry.status._tag]),
      [["message-1", "Gone"]]
    )
    assert.strictEqual(makeBasisReport([])([]).verdict, "Unpinned")
  })
})

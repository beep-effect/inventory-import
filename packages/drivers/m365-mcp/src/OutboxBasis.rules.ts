/**
 * The basis of an outbox draft: the Microsoft Graph items it rested on.
 *
 * **Details**
 *
 * A pin names one Graph item by kind and id and keeps the named view of it observed when the draft was created: for
 * an event its subject, start, end, all-day flag and cancelled flag; for a message its RFC 5322 message id and the
 * newest later reply from another sender in its conversation. {@link compareBasisPin} compares a pin with a fresh
 * observation field by field, and {@link basisVerdict} folds the statuses of a draft's pins into one verdict.
 * Everything here is pure: it reads nothing.
 *
 * The item's `changeKey` is recorded for audit and never compared, because it changes on every edit, a category or a
 * reminder included.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import { dual, flow, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GraphPathSegment } from "@beep/m365/M365"
import type { GraphDateTimeTimeZone, GraphEvent, GraphMessage } from "@beep/m365/M365Graph"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"
import { addressKey, emptyByDefault, textOrEmpty } from "./internal/outboxFields.ts"

/**
 * One end of an event, as Graph returned it.
 *
 * **Details**
 *
 * The basis read never asks Graph for a time zone, so Graph returns both ends in UTC at creation and at recheck. The
 * pair is stored and compared as returned; nothing converts it.
 *
 * **Example** (Recording the start of an event)
 *
 * ```ts
 * import { OutboxEventInstant } from "@beep/m365-mcp/OutboxBasis"
 *
 * OutboxEventInstant.make({ dateTime: "2026-03-02T09:00:00.0000000", timeZone: "UTC" }).timeZone
 * // => "UTC"
 * ```
 *
 * @see {@link OutboxEventInstant.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventInstant extends S.Opaque<OutboxEventInstant, { readonly brand: unique symbol }>()(
  S.Struct({
    dateTime: S.NonEmptyString.pipe(S.annotateKey({ description: "Local date-time, as Graph returned it." })),
    timeZone: S.NonEmptyString.pipe(S.annotateKey({ description: "Time zone of the date-time, as Graph returned it." }))
  }).pipe($I.annotate("OutboxEventInstant", { description: "One end of an event, as Graph returned it." }))
) {}

export declare namespace OutboxEventInstant {
  /**
   * Encoded representation of {@link OutboxEventInstant}.
   *
   * @see {@link OutboxEventInstant} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dateTime: string
    readonly timeZone: string
  }
}

/**
 * The fields of an event a draft can rest on.
 *
 * @see {@link OutboxEventView.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventView extends S.Opaque<OutboxEventView, { readonly brand: unique symbol }>()(
  S.Struct({
    end: OutboxEventInstant.pipe(S.annotateKey({ description: "End of the event." })),
    isAllDay: S.Boolean.pipe(S.annotateKey({ description: "Whether the event spans whole days." })),
    isCancelled: S.Boolean.pipe(S.annotateKey({ description: "Whether the event is cancelled." })),
    start: OutboxEventInstant.pipe(S.annotateKey({ description: "Start of the event." })),
    subject: S.String.pipe(S.annotateKey({ description: "Event subject; empty when Graph returned none." }))
  }).pipe($I.annotate("OutboxEventView", { description: "The fields of an event a draft can rest on." }))
) {}

export declare namespace OutboxEventView {
  /**
   * Encoded representation of {@link OutboxEventView}.
   *
   * @see {@link OutboxEventView} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly end: OutboxEventInstant.Encoded
    readonly isAllDay: boolean
    readonly isCancelled: boolean
    readonly start: OutboxEventInstant.Encoded
    readonly subject: string
  }
}

/**
 * The fields of a message a draft can rest on.
 *
 * **Details**
 *
 * `newestOtherReply` is the RFC 5322 message id of the newest message in the same conversation that is not a draft,
 * arrived after the pinned message and was not sent from the outbox mailbox. It is absent when there is none.
 *
 * **Example** (Recording a message with no later reply)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { OutboxMessageView } from "@beep/m365-mcp/OutboxBasis"
 *
 * O.isNone(OutboxMessageView.make({ internetMessageId: "<a@example.test>", newestOtherReply: O.none() }).newestOtherReply)
 * // => true
 * ```
 *
 * @see {@link OutboxMessageView.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxMessageView extends S.Opaque<OutboxMessageView, { readonly brand: unique symbol }>()(
  S.Struct({
    internetMessageId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "RFC 5322 message id of the pinned message." })
    ),
    newestOtherReply: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "RFC 5322 message id of the newest later message from another sender; absent when there is none."
      }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("OutboxMessageView", { description: "The fields of a message a draft can rest on." }))
) {}

export declare namespace OutboxMessageView {
  /**
   * Encoded representation of {@link OutboxMessageView}.
   *
   * @see {@link OutboxMessageView} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly internetMessageId: string
    readonly newestOtherReply?: string
  }
}

/**
 * The kind of Graph item a draft rests on.
 *
 * **Example** (Guarding a basis kind)
 *
 * ```ts
 * import { OutboxBasisKind } from "@beep/m365-mcp/OutboxBasis"
 *
 * OutboxBasisKind.is.Event("Event")
 * // => true
 * ```
 *
 * @see {@link OutboxBasisKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxBasisKind = LiteralKit(["Event", "Message"]).pipe(
  $I.annotate("OutboxBasisKind", { description: "The kind of Graph item a draft rests on." })
)

export type OutboxBasisKind = typeof OutboxBasisKind.Type

export declare namespace OutboxBasisKind {
  /**
   * Encoded representation of {@link OutboxBasisKind}.
   *
   * @see {@link OutboxBasisKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Event" | "Message"
}

const refId = GraphPathSegment.pipe(
  S.annotateKey({ description: "Graph id of the event or message, as a Microsoft 365 read tool returned it." })
)

/**
 * A Graph item a draft rests on, named by kind and id, with the view the caller composed from.
 *
 * **Details**
 *
 * The server reads the item itself and stores its own read, never the caller's view. It compares the caller's view
 * with that read field by field and refuses creation with `BasisChanged` when they differ, so a draft written from an
 * earlier state of the item is never pinned to a later one.
 *
 * @see {@link OutboxBasisPinRef.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxBasisPinRef = OutboxBasisKind.toTaggedUnion("kind")({
  Event: {
    id: refId,
    view: OutboxEventView.pipe(
      S.annotateKey({
        description: "The event as the caller read it: subject, start, end, all-day and cancelled flags."
      })
    )
  },
  Message: {
    id: refId,
    view: OutboxMessageView.pipe(
      S.annotateKey({
        description: "The message as the caller read it: its message id and the newest later reply it saw."
      })
    )
  }
}).pipe(
  $I.annotate("OutboxBasisPinRef", {
    description: "A Graph item a draft rests on, named by kind and id, with the view the caller composed from."
  })
)

export type OutboxBasisPinRef = typeof OutboxBasisPinRef.Type

export declare namespace OutboxBasisPinRef {
  /**
   * Encoded representation of {@link OutboxBasisPinRef}.
   *
   * @see {@link OutboxBasisPinRef} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Event"; readonly id: string; readonly view: OutboxEventView.Encoded }
    | { readonly kind: "Message"; readonly id: string; readonly view: OutboxMessageView.Encoded }
}

const pinStamp = {
  changeKey: S.NonEmptyString.pipe(
    S.annotateKey({ description: "Graph change key observed with the view; recorded for audit, never compared." }),
    S.OptionFromOptionalKey
  ),
  id: S.NonEmptyString.pipe(S.annotateKey({ description: "Graph id of the item when it was pinned." })),
  observedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the view was read (UTC, ISO-8601)." }))
}

/**
 * The named view of one Graph item, by kind.
 *
 * **Details**
 *
 * What a fresh read observes of one Graph item.
 *
 * @see {@link OutboxBasisObservation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxBasisObservation = OutboxBasisKind.toTaggedUnion("kind")({
  Event: { view: OutboxEventView },
  Message: { view: OutboxMessageView }
}).pipe($I.annotate("OutboxBasisObservation", { description: "The named view of one Graph item, by kind." }))

export type OutboxBasisObservation = typeof OutboxBasisObservation.Type

export declare namespace OutboxBasisObservation {
  /**
   * Encoded representation of {@link OutboxBasisObservation}.
   *
   * @see {@link OutboxBasisObservation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Event"; readonly view: OutboxEventView.Encoded }
    | { readonly kind: "Message"; readonly view: OutboxMessageView.Encoded }
}

/**
 * One Graph item a draft rested on, with the view observed then.
 *
 * **Details**
 *
 * A message pin also stores the message's `conversationId`. Like the id, it is a lookup key and never compared: the
 * recheck lists the conversation and finds the pinned message by its RFC 5322 message id, so a message moved to
 * another folder, which gets a new Graph id, is still found.
 *
 * @see {@link OutboxBasisPin.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxBasisPin = OutboxBasisKind.toTaggedUnion("kind")({
  Event: { ...pinStamp, view: OutboxEventView },
  Message: {
    ...pinStamp,
    conversationId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Graph id of the message's conversation; a lookup key, never compared." })
    ),
    view: OutboxMessageView
  }
}).pipe(
  $I.annotate("OutboxBasisPin", { description: "One Graph item a draft rested on, with the view observed then." })
)

export type OutboxBasisPin = typeof OutboxBasisPin.Type

export declare namespace OutboxBasisPin {
  /**
   * Encoded representation of {@link OutboxBasisPin}.
   *
   * @see {@link OutboxBasisPin} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Event"
        readonly changeKey?: string
        readonly id: string
        readonly observedAt: string
        readonly view: OutboxEventView.Encoded
      }
    | {
        readonly kind: "Message"
        readonly changeKey?: string
        readonly conversationId: string
        readonly id: string
        readonly observedAt: string
        readonly view: OutboxMessageView.Encoded
      }
}

/**
 * A named view field that differs now.
 *
 * **Example** (Guarding a changed field)
 *
 * ```ts
 * import { OutboxBasisChangedField } from "@beep/m365-mcp/OutboxBasis"
 *
 * OutboxBasisChangedField.is.NewestOtherReply("NewestOtherReply")
 * // => true
 * ```
 *
 * @see {@link OutboxBasisChangedField.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxBasisChangedField = LiteralKit([
  "Subject",
  "Start",
  "End",
  "IsAllDay",
  "IsCancelled",
  "InternetMessageId",
  "NewestOtherReply"
]).pipe($I.annotate("OutboxBasisChangedField", { description: "A named view field that differs now." }))

export type OutboxBasisChangedField = typeof OutboxBasisChangedField.Type

export declare namespace OutboxBasisChangedField {
  /**
   * Encoded representation of {@link OutboxBasisChangedField}.
   *
   * @see {@link OutboxBasisChangedField} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Subject"
    | "Start"
    | "End"
    | "IsAllDay"
    | "IsCancelled"
    | "InternetMessageId"
    | "NewestOtherReply"
}

/**
 * What a fresh read says about one pin.
 *
 * **Details**
 *
 * `Current`: every named field is as pinned. `Changed`: the named fields that differ, and the fresh observation.
 * `Gone`: the item no longer exists. `Unreadable`: Graph could not be asked, with a redacted reason.
 *
 * **Example** (Reporting an item that is gone)
 *
 * ```ts
 * import { OutboxBasisStatus } from "@beep/m365-mcp/OutboxBasis"
 *
 * OutboxBasisStatus.cases.Gone.make({})._tag
 * // => "Gone"
 * ```
 *
 * @see {@link OutboxBasisStatus.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxBasisStatus = S.TaggedUnion({
  Changed: {
    fields: S.NonEmptyArray(OutboxBasisChangedField).pipe(
      S.annotateKey({ description: "The named fields that differ, in a fixed order, each at most once." })
    ),
    now: OutboxBasisObservation.pipe(S.annotateKey({ description: "The view as read now." }))
  },
  Current: {},
  Gone: {},
  Unreadable: {
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Redacted reason the item could not be read." }))
  }
}).pipe($I.annotate("OutboxBasisStatus", { description: "What a fresh read says about one pin." }))

export type OutboxBasisStatus = typeof OutboxBasisStatus.Type

export declare namespace OutboxBasisStatus {
  /**
   * Encoded representation of {@link OutboxBasisStatus}.
   *
   * @see {@link OutboxBasisStatus} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Changed"
        readonly fields: readonly [OutboxBasisChangedField.Encoded, ...ReadonlyArray<OutboxBasisChangedField.Encoded>]
        readonly now: OutboxBasisObservation.Encoded
      }
    | { readonly _tag: "Current" }
    | { readonly _tag: "Gone" }
    | { readonly _tag: "Unreadable"; readonly reason: string }
}

/**
 * Overall basis verdict of one draft.
 *
 * **Details**
 *
 * `Unpinned`: the draft has no pin. `PinnedStale`: a pin changed or is gone. `PinnedUnverified`: no pin is stale, but
 * one could not be read. `PinnedCurrent`: every pin is as it was.
 *
 * **Example** (Guarding a verdict)
 *
 * ```ts
 * import { OutboxBasisVerdict } from "@beep/m365-mcp/OutboxBasis"
 *
 * OutboxBasisVerdict.is.PinnedStale("PinnedStale")
 * // => true
 * ```
 *
 * @see {@link OutboxBasisVerdict.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxBasisVerdict = LiteralKit(["Unpinned", "PinnedCurrent", "PinnedStale", "PinnedUnverified"]).pipe(
  $I.annotate("OutboxBasisVerdict", { description: "Overall basis verdict of one draft." })
)

export type OutboxBasisVerdict = typeof OutboxBasisVerdict.Type

export declare namespace OutboxBasisVerdict {
  /**
   * Encoded representation of {@link OutboxBasisVerdict}.
   *
   * @see {@link OutboxBasisVerdict} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Unpinned" | "PinnedCurrent" | "PinnedStale" | "PinnedUnverified"
}

/**
 * Basis report of one draft.
 *
 * **Details**
 *
 * Each pin with its status, and the verdict over them.
 *
 * @see {@link OutboxBasisReport.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxBasisReport extends S.Opaque<OutboxBasisReport, { readonly brand: unique symbol }>()(
  S.Struct({
    pins: S.Array(
      S.Struct({
        pin: OutboxBasisPin.pipe(S.annotateKey({ description: "The pin as recorded when the draft was created." })),
        status: OutboxBasisStatus.pipe(S.annotateKey({ description: "What a fresh read says about it." }))
      })
    ).pipe(S.annotateKey({ description: "Each pin of the draft with its status, in recorded order." })),
    verdict: OutboxBasisVerdict.pipe(S.annotateKey({ description: "Overall verdict over the pins." }))
  }).pipe($I.annotate("OutboxBasisReport", { description: "Basis report of one draft." }))
) {}

export declare namespace OutboxBasisReport {
  /**
   * Encoded representation of {@link OutboxBasisReport}.
   *
   * @see {@link OutboxBasisReport} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly pins: ReadonlyArray<{
      readonly pin: OutboxBasisPin.Encoded
      readonly status: OutboxBasisStatus.Encoded
    }>
    readonly verdict: OutboxBasisVerdict.Encoded
  }
}

/**
 * The `basis` field of the `DraftCreated` audit record.
 *
 * **Details**
 *
 * A record written without pins has no such key and decodes to an empty basis, so every such record stays readable.
 *
 * @category constructors
 */
export const basisField = emptyByDefault(OutboxBasisPin, "Graph items the draft rested on; empty when unpinned.")

/**
 * Why a pin could not be observed.
 *
 * **Details**
 *
 * `BasisUnreadable`: the item could not be read, or lacks a field the view needs. `BasisSeriesMaster`: the item is a
 * recurring series master, which cannot be pinned. `BasisChanged`: the item no longer matches the view the caller
 * composed the draft from.
 *
 * **Example** (Guarding a basis failure reason)
 *
 * ```ts
 * import { OutboxBasisErrorReason } from "@beep/m365-mcp/OutboxBasis"
 *
 * OutboxBasisErrorReason.is.BasisChanged("BasisChanged")
 * // => true
 * ```
 *
 * @see {@link OutboxBasisErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export const OutboxBasisErrorReason = LiteralKit(["BasisUnreadable", "BasisSeriesMaster", "BasisChanged"]).pipe(
  $I.annotate("OutboxBasisErrorReason", { description: "Why a pin could not be observed." })
)

export type OutboxBasisErrorReason = typeof OutboxBasisErrorReason.Type

export declare namespace OutboxBasisErrorReason {
  /**
   * Encoded representation of {@link OutboxBasisErrorReason}.
   *
   * @see {@link OutboxBasisErrorReason} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export type Encoded = "BasisUnreadable" | "BasisSeriesMaster" | "BasisChanged"
}

/**
 * Typed failure of observing a Graph item a draft rests on.
 *
 * **Details**
 *
 * `fields` names the view fields that differ when the reason is `BasisChanged`, and is empty otherwise.
 *
 * **Example** (Constructing an unreadable-basis failure)
 *
 * ```ts
 * import { OutboxBasisError } from "@beep/m365-mcp/OutboxBasis"
 *
 * OutboxBasisError.make({ message: "The pinned event could not be read.", reason: "BasisUnreadable" }).fields
 * // => []
 * ```
 *
 * @see {@link OutboxBasisError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OutboxBasisError extends S.TaggedError<OutboxBasisError, { readonly brand: unique symbol }>(
  $I.id("OutboxBasisError")
)(
  "OutboxBasisError",
  {
    fields: emptyByDefault(
      OutboxBasisChangedField,
      "The view fields that differ from the caller's view; empty unless the reason is BasisChanged."
    ),
    message: S.String.pipe(S.annotateKey({ description: "Human-readable failure; never item content." })),
    reason: OutboxBasisErrorReason.pipe(S.annotateKey({ description: "Which step failed." }))
  },
  { description: "Typed failure of observing a Graph item a draft rests on." }
) {}

export declare namespace OutboxBasisError {
  /**
   * Encoded representation of {@link OutboxBasisError}.
   *
   * @see {@link OutboxBasisError} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export interface Encoded {
    readonly _tag: "OutboxBasisError"
    readonly fields?: ReadonlyArray<OutboxBasisChangedField.Encoded>
    readonly message: string
    readonly reason: OutboxBasisErrorReason.Encoded
  }
}

const nonEmpty = O.filter(Str.isNonEmpty)

const instantOf: (value: O.Option<GraphDateTimeTimeZone>) => O.Option<OutboxEventInstant> = flow(
  O.flatMap((pair) => O.all({ dateTime: nonEmpty(pair.dateTime), timeZone: nonEmpty(pair.timeZone) })),
  O.map(OutboxEventInstant.make)
)

/**
 * The named view of an event as Graph returned it.
 *
 * **Details**
 *
 * `Option.none` when the event lacks a start or an end. A missing subject is `""`, and a missing all-day or cancelled
 * flag is `false`. Start and end are kept exactly as returned, with no zone conversion.
 *
 * **Example** (Viewing an event without an end)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { GraphEvent } from "@beep/m365/M365Graph"
 * import { eventViewOf } from "@beep/m365-mcp/OutboxBasis"
 *
 * O.isNone(eventViewOf(GraphEvent.make({ id: "event-id" })))
 * // => true
 * ```
 *
 * @category getters
 */
export const eventViewOf = (event: GraphEvent): O.Option<OutboxEventView> =>
  pipe(
    O.all({ end: instantOf(event.end), start: instantOf(event.start) }),
    O.map(({ end, start }) =>
      OutboxEventView.make({
        end,
        isAllDay: O.contains(event.isAllDay, true),
        isCancelled: O.contains(event.isCancelled, true),
        start,
        subject: textOrEmpty(event.subject)
      })
    )
  )

const fromAddress = (message: GraphMessage): O.Option<string> =>
  pipe(
    message.from,
    O.flatMap((from) => from.emailAddress),
    O.flatMap((emailAddress) => emailAddress.address)
  )

const receivedAt = (message: GraphMessage): O.Option<DateTime.Utc> =>
  O.flatMap(message.receivedDateTime, (received) => DateTime.make(received))

const byReceipt = Order.mapInput(DateTime.Order, ([at]: readonly [DateTime.Utc, string]) => at)

const newestOtherReplyIn = (search: {
  readonly page: ReadonlyArray<GraphMessage>
  readonly pinned: GraphMessage
  readonly mailbox: string
}): O.Option<string> => {
  const self = addressKey(search.mailbox)
  const isLaterOrPinUndated = (at: DateTime.Utc): boolean =>
    O.match(receivedAt(search.pinned), {
      onNone: () => true,
      onSome: (pinnedAt) => DateTime.isGreaterThan(at, pinnedAt)
    })
  const isOtherSender = (message: GraphMessage): boolean =>
    !O.exists(fromAddress(message), (address) => addressKey(address) === self)
  const candidates = pipe(
    A.filter(search.page, (message) => !O.contains(message.isDraft, true) && isOtherSender(message)),
    A.map((message) => O.all([receivedAt(message), nonEmpty(message.internetMessageId)])),
    A.getSomes,
    A.filter(([at]) => isLaterOrPinUndated(at))
  )

  return A.match(candidates, {
    onEmpty: O.none,
    onNonEmpty: (found) => O.some(A.max(found, byReceipt)[1])
  })
}

/**
 * The named view of a pinned message, from one page of its conversation.
 *
 * **Details**
 *
 * The pinned message is found in the page by its RFC 5322 message id; `Option.none` when it is not there.
 * `newestOtherReply` is the message id of the newest message in the page that is not a draft, was received after the
 * pinned message and whose sender is not the mailbox, compared ignoring case. A message without a sender counts as
 * another sender, and a message without a readable receipt time is never a reply. Receipt times are compared as
 * instants.
 *
 * @category getters
 */
export const messageViewOf: {
  /**
   * Data-last: the pinned message id and the mailbox first, for a pipe.
   *
   * **Example** (Viewing a conversation page in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { GraphMessage } from "@beep/m365/M365Graph"
   * import { messageViewOf } from "@beep/m365-mcp/OutboxBasis"
   *
   * const page = [GraphMessage.make({ id: "message-id", internetMessageId: O.some("<a@example.test>") })]
   * O.isSome(pipe(page, messageViewOf({ internetMessageId: "<a@example.test>", mailbox: "outbox@example.test" })))
   * // => true
   * ```
   */
  (pinned: {
    readonly internetMessageId: string
    readonly mailbox: string
  }): (page: ReadonlyArray<GraphMessage>) => O.Option<OutboxMessageView>
  /**
   * Data-first: the conversation page and the pinned message id with the mailbox.
   *
   * **Example** (Missing the pinned message)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { messageViewOf } from "@beep/m365-mcp/OutboxBasis"
   *
   * O.isNone(messageViewOf([], { internetMessageId: "<a@example.test>", mailbox: "outbox@example.test" }))
   * // => true
   * ```
   */
  (
    page: ReadonlyArray<GraphMessage>,
    pinned: { readonly internetMessageId: string; readonly mailbox: string }
  ): O.Option<OutboxMessageView>
} = dual(
  2,
  (
    page: ReadonlyArray<GraphMessage>,
    pinned: { readonly internetMessageId: string; readonly mailbox: string }
  ): O.Option<OutboxMessageView> =>
    pipe(
      O.liftPredicate(pinned.internetMessageId, Str.isNonEmpty),
      O.flatMap((internetMessageId) =>
        A.findFirst(page, (message) => O.contains(message.internetMessageId, internetMessageId))
      ),
      O.map((message) =>
        OutboxMessageView.make({
          internetMessageId: pinned.internetMessageId,
          newestOtherReply: newestOtherReplyIn({ mailbox: pinned.mailbox, page, pinned: message })
        })
      )
    )
)

// One named field and whether the pinned and the fresh view agree on it.
type FieldTest<View> = readonly [
  OutboxBasisChangedField,
  (views: { readonly pinned: View; readonly now: View }) => boolean
]

const sameInstant = S.toEquivalence(OutboxEventInstant)

const EVENT_FIELDS: ReadonlyArray<FieldTest<OutboxEventView>> = [
  [OutboxBasisChangedField.Enum.Subject, ({ now, pinned }) => pinned.subject === now.subject],
  [OutboxBasisChangedField.Enum.Start, ({ now, pinned }) => sameInstant(pinned.start, now.start)],
  [OutboxBasisChangedField.Enum.End, ({ now, pinned }) => sameInstant(pinned.end, now.end)],
  [OutboxBasisChangedField.Enum.IsAllDay, ({ now, pinned }) => pinned.isAllDay === now.isAllDay],
  [OutboxBasisChangedField.Enum.IsCancelled, ({ now, pinned }) => pinned.isCancelled === now.isCancelled]
]

const MESSAGE_FIELDS: ReadonlyArray<FieldTest<OutboxMessageView>> = [
  [
    OutboxBasisChangedField.Enum.InternetMessageId,
    ({ now, pinned }) => pinned.internetMessageId === now.internetMessageId
  ],
  [
    OutboxBasisChangedField.Enum.NewestOtherReply,
    ({ now, pinned }) => Eq.equals(pinned.newestOtherReply, now.newestOtherReply)
  ]
]

const differing = <View>(comparison: {
  readonly tests: ReadonlyArray<FieldTest<View>>
  readonly pinned: View
  readonly now: View
}): ReadonlyArray<OutboxBasisChangedField> =>
  pipe(
    A.filter(comparison.tests, ([, same]) => !same({ now: comparison.now, pinned: comparison.pinned })),
    A.map(([field]) => field)
  )

const fieldNames = <View>(tests: ReadonlyArray<FieldTest<View>>): ReadonlyArray<OutboxBasisChangedField> =>
  A.map(tests, ([field]) => field)

const changedFields = (comparison: {
  readonly pin: OutboxBasisPin
  readonly now: OutboxBasisObservation
}): ReadonlyArray<OutboxBasisChangedField> =>
  OutboxBasisPin.match(comparison.pin, {
    Event: (pinned) =>
      OutboxBasisObservation.match(comparison.now, {
        Event: (observed) => differing({ now: observed.view, pinned: pinned.view, tests: EVENT_FIELDS }),
        Message: () => fieldNames(EVENT_FIELDS)
      }),
    Message: (pinned) =>
      OutboxBasisObservation.match(comparison.now, {
        Event: () => fieldNames(MESSAGE_FIELDS),
        Message: (observed) => differing({ now: observed.view, pinned: pinned.view, tests: MESSAGE_FIELDS })
      })
  })

/**
 * Compare a pin with a fresh observation of the same item.
 *
 * **Details**
 *
 * One predicate per named field; start and end compare with the equivalence of {@link OutboxEventInstant}. A field
 * outside the view (a category, a reminder, the change key) cannot produce `Changed`. The result is `Current` when
 * every named field is equal, and otherwise `Changed` with the differing fields and the observation.
 *
 * @category predicates
 */
export const compareBasisPin: {
  /**
   * Data-last: the fresh observation first, for a pipe.
   *
   * **Example** (Comparing a pin in a pipe)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { compareBasisPin, OutboxBasisObservation, OutboxBasisPin, OutboxMessageView } from "@beep/m365-mcp/OutboxBasis"
   *
   * const view = OutboxMessageView.make({ internetMessageId: "<a@example.test>", newestOtherReply: O.none() })
   * const pin = OutboxBasisPin.cases.Message.make({
   *   changeKey: O.none(),
   *   conversationId: "conversation-id",
   *   id: "message-id",
   *   observedAt: DateTime.makeUnsafe("2026-03-02T09:00:00Z"),
   *   view
   * })
   * pipe(pin, compareBasisPin(OutboxBasisObservation.cases.Message.make({ view })))._tag
   * // => "Current"
   * ```
   */
  (now: OutboxBasisObservation): (pin: OutboxBasisPin) => OutboxBasisStatus
  /**
   * Data-first: the pin and the fresh observation.
   *
   * **Example** (Finding a later reply)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * import { compareBasisPin, OutboxBasisObservation, OutboxBasisPin, OutboxMessageView } from "@beep/m365-mcp/OutboxBasis"
   *
   * const pin = OutboxBasisPin.cases.Message.make({
   *   changeKey: O.none(),
   *   conversationId: "conversation-id",
   *   id: "message-id",
   *   observedAt: DateTime.makeUnsafe("2026-03-02T09:00:00Z"),
   *   view: OutboxMessageView.make({ internetMessageId: "<a@example.test>", newestOtherReply: O.none() })
   * })
   * const now = OutboxBasisObservation.cases.Message.make({
   *   view: OutboxMessageView.make({ internetMessageId: "<a@example.test>", newestOtherReply: O.some("<b@example.test>") })
   * })
   * compareBasisPin(pin, now)._tag
   * // => "Changed"
   * ```
   */
  (pin: OutboxBasisPin, now: OutboxBasisObservation): OutboxBasisStatus
} = dual(2, (pin: OutboxBasisPin, now: OutboxBasisObservation): OutboxBasisStatus =>
  pipe(
    changedFields({ now, pin }),
    A.match({
      onEmpty: (): OutboxBasisStatus => OutboxBasisStatus.cases.Current.make({}),
      onNonEmpty: (fields): OutboxBasisStatus => OutboxBasisStatus.cases.Changed.make({ fields, now })
    })
  )
)

const isStale = OutboxBasisStatus.isAnyOf(["Changed", "Gone"])

const anyStale = (statuses: ReadonlyArray<OutboxBasisStatus>): boolean => A.some(statuses, isStale)

const anyUnreadable = (statuses: ReadonlyArray<OutboxBasisStatus>): boolean =>
  A.some(statuses, OutboxBasisStatus.guards.Unreadable)

/**
 * The verdict over the statuses of a draft's pins.
 *
 * **Details**
 *
 * No pins: `Unpinned`. Any `Changed` or `Gone`: `PinnedStale`. Otherwise any `Unreadable`: `PinnedUnverified`.
 * Otherwise `PinnedCurrent`.
 *
 * **Example** (Folding an unreadable pin)
 *
 * ```ts
 * import { basisVerdict, OutboxBasisStatus } from "@beep/m365-mcp/OutboxBasis"
 *
 * basisVerdict([OutboxBasisStatus.cases.Current.make({}), OutboxBasisStatus.cases.Unreadable.make({ reason: "Throttled" })])
 * // => "PinnedUnverified"
 * ```
 *
 * @category getters
 */
export const basisVerdict = (statuses: ReadonlyArray<OutboxBasisStatus>): OutboxBasisVerdict =>
  Match.value(statuses).pipe(
    Match.when(A.isReadonlyArrayEmpty, (): OutboxBasisVerdict => OutboxBasisVerdict.Enum.Unpinned),
    Match.when(anyStale, (): OutboxBasisVerdict => OutboxBasisVerdict.Enum.PinnedStale),
    Match.when(anyUnreadable, (): OutboxBasisVerdict => OutboxBasisVerdict.Enum.PinnedUnverified),
    Match.orElse((): OutboxBasisVerdict => OutboxBasisVerdict.Enum.PinnedCurrent)
  )

/**
 * The basis report of a draft: its pins paired with their statuses, in order, and the verdict over them.
 *
 * @category constructors
 */
export const makeBasisReport: {
  /**
   * Data-last: the statuses first, for a pipe.
   *
   * **Example** (Reporting an unpinned draft in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { makeBasisReport } from "@beep/m365-mcp/OutboxBasis"
   *
   * pipe([], makeBasisReport([])).verdict
   * // => "Unpinned"
   * ```
   */
  (statuses: ReadonlyArray<OutboxBasisStatus>): (pins: ReadonlyArray<OutboxBasisPin>) => OutboxBasisReport
  /**
   * Data-first: the pins and their statuses.
   *
   * **Example** (Reporting an unpinned draft)
   *
   * ```ts
   * import { makeBasisReport } from "@beep/m365-mcp/OutboxBasis"
   *
   * makeBasisReport([], []).pins
   * // => []
   * ```
   */
  (pins: ReadonlyArray<OutboxBasisPin>, statuses: ReadonlyArray<OutboxBasisStatus>): OutboxBasisReport
} = dual(2, (pins: ReadonlyArray<OutboxBasisPin>, statuses: ReadonlyArray<OutboxBasisStatus>): OutboxBasisReport =>
  OutboxBasisReport.make({
    pins: A.zipWith(pins, statuses, (pin, status) => ({ pin, status })),
    verdict: basisVerdict(statuses)
  })
)

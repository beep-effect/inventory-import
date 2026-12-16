/**
 * The reader that observes and rechecks the Graph items a draft rests on.
 *
 * **Details**
 *
 * An event is read with one `getEvent`, with no time-zone preference, so Graph returns start and end in UTC every
 * time. A message is read once by its Graph id when it is pinned; after that it is found by its RFC 5322 message id
 * in one `listMessages` page of its conversation, because its Graph id changes when it is moved to another folder. No
 * body is selected or kept. Spans carry the pin kind and the outcome only: never an id, a subject or an address.
 *
 * Before a pin is kept, the caller's view of the item is compared with the server's read using the pin comparison. A
 * difference refuses the pin with `BasisChanged`: the draft was written from a state the item is no longer in. The
 * pin always stores the server's read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import {
  GraphPathSegment,
  M365,
  M365GetEventRequest,
  M365GetMessageRequest,
  M365ListMessagesRequest
} from "@beep/m365/M365"
import type { M365Error } from "@beep/m365/M365Error"
import { M365ErrorReason } from "@beep/m365/M365Error"
import type { GraphEvent, GraphMessage } from "@beep/m365/M365Graph"

import type { OutboxBasisChangedField, OutboxBasisErrorReason } from "./OutboxBasis.rules.ts"
import {
  OutboxBasisError,
  OutboxBasisKind,
  OutboxBasisObservation,
  OutboxBasisPin,
  OutboxBasisPinRef,
  OutboxBasisStatus,
  compareBasisPin,
  eventViewOf,
  messageViewOf
} from "./OutboxBasis.rules.ts"
import { $I } from "./internal/identity.ts"
import { odataEquals } from "./internal/oDataFilter.ts"

const NOT_FOUND_STATUS = 404
const CONVERSATION_PAGE_SIZE = 500
// literal-case: Graph's own word for the master of a recurring series, compared as Graph sends it.
const SERIES_MASTER = "seriesMaster"
const CONVERSATION_SELECT = "id,internetMessageId,from,receivedDateTime,isDraft"
const PINNED_MESSAGE_SELECT = "id,internetMessageId,conversationId,changeKey"

/**
 * The {@link OutboxBasisReader} service shape.
 *
 * **Details**
 *
 * `observe` reads an item and builds its pin from that read; it fails when the item cannot be read, is a recurring
 * series master, or no longer matches the view the caller supplied (`BasisChanged`, with `fields`). `recheck` never
 * fails: a failed read is the status `Unreadable`.
 *
 * @category services
 */
export interface OutboxBasisReaderShape {
  /**
   * Read the named item and pin the server's read of it, refusing a view the item no longer matches.
   */
  readonly observe: (ref: OutboxBasisPinRef) => Effect.Effect<OutboxBasisPin, OutboxBasisError>
  /**
   * Read the pinned item again and say whether it is as pinned.
   */
  readonly recheck: (pin: OutboxBasisPin) => Effect.Effect<OutboxBasisStatus>
}

const refusal =
  (refused: { readonly reason: OutboxBasisErrorReason; readonly message: string }) => (): OutboxBasisError =>
    OutboxBasisError.make(refused)

const unreadable = (what: string): (() => OutboxBasisError) =>
  refusal({ message: `A pinned ${what} could not be read, so no draft was created.`, reason: "BasisUnreadable" })

const nonEmpty = O.filter(Str.isNonEmpty)

const callerObservation = (ref: OutboxBasisPinRef): OutboxBasisObservation =>
  OutboxBasisPinRef.match(ref, {
    Event: ({ view }) => OutboxBasisObservation.cases.Event.make({ view }),
    Message: ({ view }) => OutboxBasisObservation.cases.Message.make({ view })
  })

const kindWord = (kind: OutboxBasisKind): string =>
  OutboxBasisKind.match(kind, { Event: () => "event", Message: () => "message" })

const changedSinceRead = (change: {
  readonly kind: OutboxBasisKind
  readonly fields: ReadonlyArray<OutboxBasisChangedField>
}): string =>
  `The pinned ${kindWord(change.kind)} changed since it was read (${A.join(change.fields, ", ")}). Read it again and redo the draft; no draft was created.`

const unreadableStatus = (reason: string): OutboxBasisStatus => OutboxBasisStatus.cases.Unreadable.make({ reason })

const isNotFound = (error: M365Error): boolean =>
  M365ErrorReason.is.ResponseStatus(error.reason) && O.exists(error.status, (status) => status === NOT_FOUND_STATUS)

const makeReader = Effect.fnUntraced(function* (
  mailbox: GraphPathSegment
): Effect.fn.Return<OutboxBasisReaderShape, never, M365> {
  const m365 = yield* M365
  const userId = O.some(mailbox)

  const readEvent = (eventId: GraphPathSegment): Effect.Effect<GraphEvent, M365Error> =>
    m365.getEvent(M365GetEventRequest.make({ eventId, userId }))

  // The conversation's messages when they fit one page; none when Graph has more pages.
  const readSinglePageConversation = (
    conversationId: string
  ): Effect.Effect<O.Option<ReadonlyArray<GraphMessage>>, M365Error> =>
    m365
      .listMessages(
        M365ListMessagesRequest.make({
          filter: O.some(odataEquals("conversationId", conversationId)),
          select: O.some(CONVERSATION_SELECT),
          top: O.some(CONVERSATION_PAGE_SIZE),
          userId
        })
      )
      .pipe(
        Effect.map((page) =>
          O.match(page["@odata.nextLink"], {
            onNone: () => O.some(page.value),
            onSome: () => O.none()
          })
        )
      )

  const observeEvent = Effect.fnUntraced(function* (
    id: GraphPathSegment
  ): Effect.fn.Return<OutboxBasisPin, OutboxBasisError> {
    const event = yield* readEvent(id).pipe(Effect.mapError(unreadable("event")))
    if (O.contains(event.type, SERIES_MASTER)) {
      return yield* refusal({
        message: "A pinned event is a recurring series master, which cannot be pinned; pin one occurrence instead.",
        reason: "BasisSeriesMaster"
      })()
    }
    const view = yield* Effect.fromOption(eventViewOf(event), unreadable("event"))
    return OutboxBasisPin.cases.Event.make({
      changeKey: nonEmpty(event.changeKey),
      id,
      observedAt: yield* DateTime.now,
      view
    })
  })

  const observeMessage = Effect.fnUntraced(function* (
    id: GraphPathSegment
  ): Effect.fn.Return<OutboxBasisPin, OutboxBasisError> {
    const message = yield* m365
      .getMessage(M365GetMessageRequest.make({ messageId: id, select: O.some(PINNED_MESSAGE_SELECT), userId }))
      .pipe(Effect.mapError(unreadable("message")))
    const { conversationId, internetMessageId } = yield* Effect.fromOption(
      O.all({
        conversationId: nonEmpty(message.conversationId),
        internetMessageId: nonEmpty(message.internetMessageId)
      }),
      unreadable("message")
    )
    const page = yield* readSinglePageConversation(conversationId).pipe(Effect.mapError(unreadable("message")))
    const view = yield* Effect.fromOption(
      O.flatMap(page, messageViewOf({ internetMessageId, mailbox })),
      unreadable("message")
    )
    return OutboxBasisPin.cases.Message.make({
      changeKey: nonEmpty(message.changeKey),
      conversationId,
      id,
      observedAt: yield* DateTime.now,
      view
    })
  })

  const recheckEvent = (pin: Extract<OutboxBasisPin, { readonly kind: "Event" }>): Effect.Effect<OutboxBasisStatus> =>
    GraphPathSegment.decodeUnknownEffect(pin.id).pipe(
      Effect.mapError(() => unreadableStatus("invalid-id")),
      Effect.flatMap((eventId) =>
        readEvent(eventId).pipe(
          Effect.mapError((error) =>
            isNotFound(error) ? OutboxBasisStatus.cases.Gone.make({}) : unreadableStatus(error.reason)
          )
        )
      ),
      Effect.flatMap((event) =>
        O.match(eventViewOf(event), {
          onNone: () => Effect.fail(unreadableStatus("incomplete-event")),
          onSome: (view) => Effect.succeed(compareBasisPin(pin, OutboxBasisObservation.cases.Event.make({ view })))
        })
      ),
      Effect.catch(Effect.succeed)
    )

  const recheckByMessageIdInThread = (
    pin: Extract<OutboxBasisPin, { readonly kind: "Message" }>
  ): Effect.Effect<OutboxBasisStatus> =>
    readSinglePageConversation(pin.conversationId).pipe(
      Effect.mapError((error) => unreadableStatus(error.reason)),
      Effect.flatMap((conversation) =>
        Effect.fromOption(conversation, () => unreadableStatus("conversation-too-long"))
      ),
      Effect.map((page) =>
        O.match(messageViewOf(page, { internetMessageId: pin.view.internetMessageId, mailbox }), {
          onNone: (): OutboxBasisStatus => OutboxBasisStatus.cases.Gone.make({}),
          onSome: (view) => compareBasisPin(pin, OutboxBasisObservation.cases.Message.make({ view }))
        })
      ),
      Effect.catch(Effect.succeed)
    )

  const observe: OutboxBasisReaderShape["observe"] = Effect.fn("OutboxBasisReader.observe")(function* (
    ref: OutboxBasisPinRef
  ): Effect.fn.Return<OutboxBasisPin, OutboxBasisError> {
    const pin = yield* OutboxBasisPinRef.match(ref, {
      Event: ({ id }) => observeEvent(id),
      Message: ({ id }) => observeMessage(id)
    })
    const status = compareBasisPin(pin, callerObservation(ref))
    if (OutboxBasisStatus.guards.Changed(status)) {
      return yield* OutboxBasisError.make({
        fields: status.fields,
        message: changedSinceRead({ fields: status.fields, kind: ref.kind }),
        reason: "BasisChanged"
      })
    }
    return pin
  })

  const recheck: OutboxBasisReaderShape["recheck"] = Effect.fn("OutboxBasisReader.recheck")(function* (
    pin: OutboxBasisPin
  ): Effect.fn.Return<OutboxBasisStatus> {
    return yield* OutboxBasisPin.match(pin, { Event: recheckEvent, Message: recheckByMessageIdInThread })
  })

  return OutboxBasisReader.of({ observe, recheck })
})

/**
 * Observes and rechecks the Graph items outbox drafts rest on, in one mailbox.
 *
 * @category services
 */
export class OutboxBasisReader extends Context.Service<OutboxBasisReader, OutboxBasisReaderShape>()(
  $I.id("OutboxBasisReader")
) {
  /**
   * The reader over the Microsoft 365 driver, bound to one mailbox.
   *
   * **Details**
   *
   * The mailbox is also what "another sender" is compared with: a message whose sender address equals it, ignoring
   * case, is not a reply. A mailbox configured as a directory object id matches no sender.
   *
   * **Example** (Building the reader layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { OutboxBasisReader } from "@beep/m365-mcp/OutboxBasisReader"
   *
   * Layer.isLayer(OutboxBasisReader.layer("mailbox@example.test"))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layer = (mailbox: GraphPathSegment): Layer.Layer<OutboxBasisReader, never, M365> =>
    Layer.effect(OutboxBasisReader, makeReader(mailbox))
}

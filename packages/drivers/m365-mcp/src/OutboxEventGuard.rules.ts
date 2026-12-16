/**
 * The event update guard of the Microsoft 365 outbox server.
 *
 * **Details**
 *
 * Graph mails every attendee of a meeting when its subject, body or time changes. That is a send outside the send
 * guard and the audit pairing, so an update is allowed only for an event this server recorded creating and that has
 * no attendee. {@link checkEventUpdate} decides that from the audit answer and the event as Graph stores it. It is a
 * pure function: it reads nothing and writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { GraphEvent } from "@beep/m365/M365Graph"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Why the outbox refuses to update an event.
 *
 * **Details**
 *
 * `NotCreatedHere`: this server has no record of creating the event. `HasAttendees`: the event has at least one
 * attendee, so Graph would mail them about the change.
 *
 * **Example** (Guarding a refusal reason)
 *
 * ```ts
 * import { OutboxEventUpdateRefusalReason } from "@beep/m365-mcp/OutboxEventGuard"
 *
 * OutboxEventUpdateRefusalReason.is.HasAttendees("HasAttendees")
 * // => true
 * ```
 *
 * @see {@link OutboxEventUpdateRefusalReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OutboxEventUpdateRefusalReason = LiteralKit(["NotCreatedHere", "HasAttendees"]).pipe(
  $I.annotate("OutboxEventUpdateRefusalReason", { description: "Why the outbox refuses to update an event." })
)

export type OutboxEventUpdateRefusalReason = typeof OutboxEventUpdateRefusalReason.Type

export declare namespace OutboxEventUpdateRefusalReason {
  /**
   * Encoded representation of {@link OutboxEventUpdateRefusalReason}.
   *
   * @see {@link OutboxEventUpdateRefusalReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "NotCreatedHere" | "HasAttendees"
}

/**
 * Refusal of the event update guard, naming the rule the update breaks.
 *
 * **Example** (Constructing a refusal)
 *
 * ```ts
 * import { OutboxEventUpdateRefusal } from "@beep/m365-mcp/OutboxEventGuard"
 *
 * OutboxEventUpdateRefusal.make({ attendeeCount: 2, reason: "HasAttendees" }).reason
 * // => "HasAttendees"
 * ```
 *
 * @see {@link OutboxEventUpdateRefusal.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventUpdateRefusal extends S.Opaque<OutboxEventUpdateRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    attendeeCount: S.Natural.pipe(S.annotateKey({ description: "How many attendees the stored event has." })),
    reason: OutboxEventUpdateRefusalReason.pipe(S.annotateKey({ description: "The first rule the update breaks." }))
  }).pipe(
    $I.annotate("OutboxEventUpdateRefusal", {
      description: "Refusal of the event update guard, naming the rule the update breaks."
    })
  )
) {}

export declare namespace OutboxEventUpdateRefusal {
  /**
   * Encoded representation of {@link OutboxEventUpdateRefusal}.
   *
   * @see {@link OutboxEventUpdateRefusal} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly attendeeCount: number
    readonly reason: OutboxEventUpdateRefusalReason.Encoded
  }
}

/**
 * Input of the event update guard.
 *
 * **Details**
 *
 * Everything the guard reads: whether the audit log holds an `EventCreated` record for the event, and the event as
 * Graph stores it.
 *
 * **Example** (Assembling a guard input)
 *
 * ```ts
 * import { GraphEvent } from "@beep/m365/M365Graph"
 * import { OutboxEventUpdateCheck } from "@beep/m365-mcp/OutboxEventGuard"
 *
 * OutboxEventUpdateCheck.make({ createdHere: true, event: GraphEvent.make({ id: "event-id" }) }).createdHere
 * // => true
 * ```
 *
 * @see {@link OutboxEventUpdateCheck.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OutboxEventUpdateCheck extends S.Opaque<OutboxEventUpdateCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    createdHere: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the audit log holds an EventCreated record for this event id." })
    ),
    event: GraphEvent.pipe(S.annotateKey({ description: "The event as Graph stores it, read before the update." }))
  }).pipe($I.annotate("OutboxEventUpdateCheck", { description: "Input of the event update guard." }))
) {}

export declare namespace OutboxEventUpdateCheck {
  /**
   * Encoded representation of {@link OutboxEventUpdateCheck}.
   *
   * @see {@link OutboxEventUpdateCheck} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly createdHere: boolean
    readonly event: GraphEvent.Encoded
  }
}

/**
 * How many attendees a stored event has. An absent list is empty.
 *
 * **Example** (Counting attendees)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { GraphEvent, GraphEventAttendee } from "@beep/m365/M365Graph"
 * import { storedAttendeeCount } from "@beep/m365-mcp/OutboxEventGuard"
 *
 * storedAttendeeCount(GraphEvent.make({ id: "event-id" }))
 * // => 0
 * storedAttendeeCount(GraphEvent.make({ attendees: O.some([GraphEventAttendee.make({})]), id: "event-id" }))
 * // => 1
 * ```
 *
 * @category getters
 */
export const storedAttendeeCount = (event: Pick<GraphEvent, "attendees">): number =>
  event.attendees.pipe(O.toArray, A.flatten, A.length)

/**
 * Decide whether an event may be updated.
 *
 * **Details**
 *
 * The result is `Option.none` when the update may go ahead, and otherwise the first rule it breaks, in this order:
 *
 * - `NotCreatedHere`: the server has no record of creating the event;
 * - `HasAttendees`: the stored event has at least one attendee, whatever the attendee's type and whether or not it
 *   carries an address.
 *
 * **Example** (Refusing an event that gained an attendee)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { GraphEvent, GraphEventAttendee } from "@beep/m365/M365Graph"
 * import { checkEventUpdate, OutboxEventUpdateCheck } from "@beep/m365-mcp/OutboxEventGuard"
 *
 * const refusal = checkEventUpdate(
 *   OutboxEventUpdateCheck.make({
 *     createdHere: true,
 *     event: GraphEvent.make({ attendees: O.some([GraphEventAttendee.make({})]), id: "event-id" })
 *   })
 * )
 * O.map(refusal, (found) => found.reason)
 * // => O.some("HasAttendees")
 * ```
 *
 * @category predicates
 */
export const checkEventUpdate = (check: OutboxEventUpdateCheck): O.Option<OutboxEventUpdateRefusal> => {
  const attendeeCount = storedAttendeeCount(check.event)
  const broken: ReadonlyArray<readonly [OutboxEventUpdateRefusalReason, boolean]> = [
    [OutboxEventUpdateRefusalReason.Enum.NotCreatedHere, !check.createdHere],
    [OutboxEventUpdateRefusalReason.Enum.HasAttendees, attendeeCount > 0]
  ]

  return pipe(
    A.findFirst(broken, ([, isBroken]) => isBroken),
    O.map(([reason]) => OutboxEventUpdateRefusal.make({ attendeeCount, reason }))
  )
}

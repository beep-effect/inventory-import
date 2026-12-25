/**
 * The ids the whole app passes around. Each is branded, so one cannot stand in for another, and bounded, so a
 * request cannot send an id no row could have.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The text of a stored id: 1 to 64 letters, digits, `_` or `-`. It holds the seeded ids (`org_prairie`, `mem_dana`)
 * and the ids Better Auth generates.
 */
const IdText = S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/)).pipe(
  $I.annotate("IdText", { description: "1 to 64 ASCII letters, digits, underscores or hyphens." })
)

/**
 * The organization (tenant) a row belongs to. It always comes from the actor, never from a request.
 *
 * **Details**
 *
 * The decoded identifier is branded, so a member id cannot be used as an organization id.
 *
 * **Example** (A seeded organization)
 *
 * ```ts
 * import { OrganizationId } from "@inventory/kernel/Ids"
 *
 * OrganizationId.make("org_prairie")
 * ```
 *
 * @see {@link OrganizationId.Encoded} for the organization id supplied as a string
 * @category models
 */
export const OrganizationId = IdText.pipe(
  S.brand("OrganizationId"),
  $I.annotate("OrganizationId", {
    description: "The organization (tenant) a row belongs to. It always comes from the actor, never from a request."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    is: S.is(schema)
  }))
)

export type OrganizationId = typeof OrganizationId.Type

export declare namespace OrganizationId {
  /**
   * The organization identifier as plain text. Decode it before using it as a tenant key.
   *
   * @see {@link OrganizationId} for the schema that checks the organization id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A person within one organization. People are told apart by this id, never by name.
 *
 * **Details**
 *
 * The decoded identifier is branded and survives a change to the person's name.
 *
 * @see {@link MemberId.Encoded} for the member id supplied as a string
 * @category models
 */
export const MemberId = IdText.pipe(
  S.brand("MemberId"),
  $I.annotate("MemberId", {
    description: "A person within one organization. People are told apart by this id, never by name."
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    is: S.is(schema)
  }))
)

export type MemberId = typeof MemberId.Type

export declare namespace MemberId {
  /**
   * The membership identifier as plain text. The same value identifies a member when their name changes.
   *
   * @see {@link MemberId} for the schema that checks the member id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A sign-in account: who signed in, before an organization is chosen
 *
 * **Details**
 *
 * A sign-in account: who signed in, before an organization is chosen. One account is a member of several
 * organizations.
 *
 * @see {@link UserId.Encoded} for the user id supplied as a string
 * @category models
 */
export const UserId = IdText.pipe(
  S.brand("UserId"),
  $I.annotate("UserId", { description: "A sign-in account: who signed in, before an organization is chosen" }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

export type UserId = typeof UserId.Type

export declare namespace UserId {
  /**
   * The sign-in account identifier as plain text, before an organization is selected.
   *
   * @see {@link UserId} for the schema that checks the user id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The id of one audit-trail row
 *
 * **Details**
 *
 * The id of one audit-trail row: a UUID made on insert, never supplied by a request.
 *
 * @see {@link ActivityId.Encoded} for the activity id supplied as a string
 * @category models
 */
export const ActivityId = S.String.check(S.isUUID()).pipe(
  S.brand("ActivityId"),
  $I.annotate("ActivityId", { description: "The id of one audit-trail row" })
)

export type ActivityId = typeof ActivityId.Type

export declare namespace ActivityId {
  /**
   * The stored audit line's UUID as text.
   *
   * @see {@link ActivityId} for the schema that checks the activity id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A UUID the browser makes once per action a person takes. A request repeated with the same id writes nothing new.
 *
 * **Details**
 *
 * The decoded identifier is branded, so a row id cannot stand in for it.
 *
 * The key the browser makes once for each thing a person does (one click of a write button, one Confirm). Sent again
 * on a retry or a double submit, it names the same write, so the server answers with what is stored instead of
 * writing a second copy.
 *
 * @see {@link RequestId.Encoded} for the request id supplied as a string
 * @category models
 */
export const RequestId = S.String.check(S.isUUID()).pipe(
  S.brand("RequestId"),
  $I.annotate("RequestId", {
    description:
      "A UUID the browser makes once per action a person takes. A request repeated with the same id writes nothing new."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type RequestId = typeof RequestId.Type

export declare namespace RequestId {
  /**
   * The browser-generated action UUID as text. A retry carries the same value.
   *
   * @see {@link RequestId} for the schema that checks the request id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The trace id of a request, the reference a person quotes for a failure on our side
 *
 * **Details**
 *
 * The trace id of a request: 32 lowercase hex digits, as Effect makes one for every request (`Tracer.ts`, a native
 * span's `traceId` is `Hex.random(32)`) and as a W3C `traceparent` carries one. It is the reference a person quotes
 * for a failure on our side: every log line of the request carries it, and with telemetry on it opens the trace.
 *
 * @see {@link TraceId.Encoded} for the trace id supplied as a string
 * @category models
 */
export const TraceId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe(
  S.brand("TraceId"),
  $I.annotate("TraceId", {
    description: "The trace id of a request, the reference a person quotes for a failure on our side"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type TraceId = typeof TraceId.Type

export declare namespace TraceId {
  /**
   * The trace reference as text for a person to quote.
   *
   * @see {@link TraceId} for the schema that checks the trace id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The trace id of the request this fiber serves, the reference of a failure on our side.
 *
 * **Details**
 *
 * It is read from the span this runs in: Effect makes one for every request, exported or not. None where there is no
 * span, or its id is not a trace id: none is made up.
 *
 * **Example** (No reference outside a request)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { currentReference } from "@inventory/kernel/Ids"
 *
 * currentReference.pipe(Effect.runSync, O.isNone) // => true
 * ```
 *
 * @category programs
 */
export const currentReference: Effect.Effect<O.Option<TraceId>> = Effect.currentParentSpan.pipe(
  Effect.map((span) => TraceId.decodeOption(span.traceId)),
  Effect.orElseSucceed(O.none)
)

/**
 * The response header a 5xx answer carries its request's `TraceId` in, for the page to show as the reference of
 * "Something went wrong on our side": a handler that dies answers with no body, so a header is the one place it fits.
 *
 * @category constants
 */
export const referenceHeader = "x-reference"

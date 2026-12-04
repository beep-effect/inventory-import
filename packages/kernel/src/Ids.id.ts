/**
 * The ids the whole app passes around. Each is branded, so one cannot stand in for another, and bounded, so a
 * request cannot send an id no row could have.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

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
 * **Example** (A seeded organization)
 *
 * ```ts
 * import { OrganizationId } from "@inventory/kernel/Ids"
 *
 * OrganizationId.make("org_prairie")
 * ```
 *
 * @category models
 */
export const OrganizationId = IdText.pipe(
  S.brand("OrganizationId"),
  $I.annotate("OrganizationId", {
    description: "The organization (tenant) a row belongs to. It always comes from the actor, never from a request."
  })
)

/**
 * An `OrganizationId` as code holds it: branded, so a member id cannot be passed where a tenant is expected.
 *
 * @category ids
 */
export type OrganizationId = typeof OrganizationId.Type

/**
 * `OrganizationId` on the wire: its text, without the brand.
 *
 * @category models
 */
export declare namespace OrganizationId {
  export type Encoded = string
}

/**
 * A person within one organization. People are told apart by this id, never by name.
 *
 * @category models
 */
export const MemberId = IdText.pipe(
  S.brand("MemberId"),
  $I.annotate("MemberId", {
    description: "A person within one organization. People are told apart by this id, never by name."
  })
)

/**
 * A `MemberId` as code holds it. Compare people with it, never with their names.
 *
 * @category ids
 */
export type MemberId = typeof MemberId.Type

/**
 * `MemberId` on the wire: its text, without the brand.
 *
 * @category models
 */
export declare namespace MemberId {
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
 * @category models
 */
export const UserId = IdText.pipe(
  S.brand("UserId"),
  $I.annotate("UserId", { description: "A sign-in account: who signed in, before an organization is chosen" })
)

/**
 * A `UserId` as code holds it.
 *
 * @category ids
 */
export type UserId = typeof UserId.Type

/**
 * `UserId` on the wire: its text, without the brand.
 *
 * @category models
 */
export declare namespace UserId {
  export type Encoded = string
}

/**
 * The id of one audit-trail row
 *
 * **Details**
 *
 * The id of one audit-trail row: a UUID made on insert, never supplied by a request.
 *
 * @category models
 */
export const ActivityId = S.String.check(S.isUUID()).pipe(
  S.brand("ActivityId"),
  $I.annotate("ActivityId", { description: "The id of one audit-trail row" })
)

/**
 * The decoded value of `ActivityId`.
 *
 * @category ids
 */
export type ActivityId = typeof ActivityId.Type

/**
 * `ActivityId` on the wire: its text, without the brand.
 *
 * @category models
 */
export declare namespace ActivityId {
  export type Encoded = string
}

/**
 * A UUID the browser makes once per action a person takes. A request repeated with the same id writes nothing new.
 *
 * **Details**
 *
 * The key the browser makes once for each thing a person does (one click of a write button, one Confirm). Sent again
 * on a retry or a double submit, it names the same write, so the server answers with what is stored instead of
 * writing a second copy.
 *
 * @category models
 */
export const RequestId = S.String.check(S.isUUID()).pipe(
  S.brand("RequestId"),
  $I.annotate("RequestId", {
    description:
      "A UUID the browser makes once per action a person takes. A request repeated with the same id writes nothing new."
  })
)

/**
 * A `RequestId` as code holds it: branded, so a row id cannot stand in for it.
 *
 * @category ids
 */
export type RequestId = typeof RequestId.Type

/**
 * `RequestId` on the wire: its text, without the brand.
 *
 * @category models
 */
export declare namespace RequestId {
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
 * @category models
 */
export const TraceId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe(
  S.brand("TraceId"),
  $I.annotate("TraceId", {
    description: "The trace id of a request, the reference a person quotes for a failure on our side"
  })
)

/**
 * A `TraceId` as code holds it.
 *
 * @category ids
 */
export type TraceId = typeof TraceId.Type

/**
 * `TraceId` on the wire: its text, without the brand.
 *
 * @category models
 */
export declare namespace TraceId {
  export type Encoded = string
}

/**
 * The response header a 5xx answer carries its request's `TraceId` in, for the page to show as the reference of
 * "Something went wrong on our side": a handler that dies answers with no body, so a header is the one place it fits.
 *
 * @category ids
 */
export const referenceHeader = "x-reference"

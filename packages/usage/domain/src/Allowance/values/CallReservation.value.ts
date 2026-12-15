/**
 * The data a store needs to reserve one model call and check its allowance in the same write.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ModelCallPurpose } from "@outside-grade/usage-contract/Allowance/values/ModelCallPurpose.value"

import { $I } from "../../internal/identity.ts"

/** A reservation scoped to one organization and its current rolling window. */
export class CallReservation extends S.Opaque<CallReservation, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.pipe(
      S.annotateKey({ description: "The organization whose allowance pays for the call." })
    ),
    memberId: S.String.pipe(S.annotateKey({ description: "The member who requested the call." })),
    purpose: ModelCallPurpose.pipe(S.annotateKey({ description: "The feature that requested the call." })),
    at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the reservation was requested." })),
    since: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "The oldest reservation still counted." })),
    limit: S.Int.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "The maximum calls in the window." }))
  }).annotate({
    identifier: $I.id("CallReservation"),
    description: "The member, purpose and rolling window for a model call."
  })
) {}

export declare namespace CallReservation {
  /** The reservation with instants encoded as UTC ISO strings. */
  export interface Encoded {
    readonly organizationId: string
    readonly memberId: string
    readonly purpose: ModelCallPurpose.Encoded
    readonly at: string
    readonly since: string
    readonly limit: number
  }
}

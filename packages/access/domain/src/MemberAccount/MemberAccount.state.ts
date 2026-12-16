/**
 * What one account's claim in one organization holds in the access model. Read as a namespace named
 * `MemberAccountState`: {@link State}, {@link Held}, `MemberAccountState.guards.Held`. The one thing not to break:
 * a claim holds a member id only, never an email or a name.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { MemberId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"

const Status = LiteralKit(["Free", "Held"]).annotate({
  description: "Whether a member of the organization holds the account"
})

/**
 * An account no member of this organization holds
 *
 * @see {@link Free.Encoded} for the status that marks an unclaimed account
 * @category models
 */
export class Free extends S.Opaque<Free, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag(Status.Enum.Free) }).pipe(
    $I.annotate("Free", { description: "An account no member of this organization holds" })
  )
) {}
export declare namespace Free {
  /**
   * The `Free` shape as it is encoded.
   *
   * @see {@link Free} for the schema for an account without a claim in this organization
   * @category models
   */
  export interface Encoded {
    readonly status: "Free"
  }
}

/**
 * An account held by one member of this organization
 *
 * @see {@link Held.Encoded} for the fields that identify the member holding the claim
 * @category models
 */
export class Held extends S.Opaque<Held, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.Held),
    memberId: MemberId.pipe(S.annotateKey({ description: "The member who holds the account here" }))
  }).pipe($I.annotate("Held", { description: "An account held by one member of this organization" }))
) {}
export declare namespace Held {
  /**
   * The `Held` shape as it is encoded.
   *
   * @see {@link Held} for the schema that checks who holds the account
   * @category models
   */
  export interface Encoded {
    readonly status: "Held"
    readonly memberId: MemberId.Encoded
  }
}

/**
 * What one account's claim in one organization holds: free, or held by one member
 *
 * @see {@link State.Encoded} for the fields that distinguish free and held claims
 * @category models
 */
export const State = Status.mapMembers(() => Tuple.make(Free, Held)).pipe(
  $I.annotate("MemberAccountState", {
    description: "What one account's claim in one organization holds: free, or held by one member"
  }),
  S.toTaggedUnion("status")
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The free or held claim, told apart by its status.
   *
   * @see {@link State} for the schema that checks an account claim within one organization
   * @category models
   */
  export type Encoded = Free.Encoded | Held.Encoded
}

/**
 * The guards of {@link State}, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards

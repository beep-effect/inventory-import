/**
 * What one organization holds in the access model. Read as a namespace named `OrganizationState`:
 * `OrganizationState.State`, `OrganizationState.Founded`, `OrganizationState.guards.Founded`. The one thing not to
 * break: a founded organization counts its admins, and the count never falls below one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const Status = LiteralKit(["Unfounded", "Founded"]).annotate({
  description: "Whether the organization was founded"
})

/**
 * An organization no founding was recorded for
 *
 * @category models
 */
export class Unfounded extends S.Opaque<Unfounded, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag(Status.Enum.Unfounded) }).pipe(
    $I.annotate("OrganizationStateUnfounded", { description: "An organization no founding was recorded for" })
  )
) {}
export declare namespace Unfounded {
  /**
   * The `Unfounded` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "Unfounded"
  }
}

/**
 * A founded organization and how many of its members are admins
 *
 * **Details**
 *
 * `admins` moves only with a member's role: up when a member becomes an admin, down when an admin is demoted or
 * removed. Its name is not kept here: the name people see stays Better Auth's.
 *
 * @category models
 */
export class Founded extends S.Opaque<Founded, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.Founded),
    admins: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many of its members are admins" })
    )
  }).pipe(
    $I.annotate("OrganizationStateFounded", {
      description: "A founded organization and how many of its members are admins"
    })
  )
) {}
export declare namespace Founded {
  /**
   * The `Founded` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "Founded"
    readonly admins: number
  }
}

/**
 * What one organization holds: not founded yet, or founded with its count of admins
 *
 * @category models
 */
export const State = Status.mapMembers(() => Tuple.make(Unfounded, Founded)).pipe(
  $I.annotate("OrganizationState", {
    description: "What one organization holds: not founded yet, or founded with its count of admins"
  }),
  S.toTaggedUnion("status")
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The unfounded or founded organization, told apart by its status.
   *
   * @category models
   */
  export type Encoded = Unfounded.Encoded | Founded.Encoded
}

/**
 * The guards of `State`, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards

/**
 * A founded organization keeps an admin: its count of admins is at least one.
 *
 * @category properties
 */
export const AnOrganizationKeepsAnAdmin = (s: State): boolean => State.guards.Unfounded(s) || s.admins >= 1

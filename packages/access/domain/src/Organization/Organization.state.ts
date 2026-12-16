/**
 * What one organization holds in the access model. Read as a namespace named `OrganizationState`:
 * `OrganizationState.State`, `OrganizationState.Founded`, `OrganizationState.guards.Founded`.
 * {@link AnOrganizationKeepsAnAdmin} checks that every founded organization has at least one admin.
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
 * @see {@link Unfounded.Encoded} for the status used before an organization is founded
 * @category models
 */
export class Unfounded extends S.Opaque<Unfounded, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag(Status.Enum.Unfounded) }).pipe(
    $I.annotate("Unfounded", { description: "An organization no founding was recorded for" })
  )
) {}
export declare namespace Unfounded {
  /**
   * The `Unfounded` shape as it is encoded.
   *
   * @see {@link Unfounded} for the schema for an organization without a founding event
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
 * @see {@link Founded.Encoded} for the stored administrator count after founding
 * @see {@link AnOrganizationKeepsAnAdmin} for why a count of zero passes schema validation but violates the rule
 * @category models
 */
export class Founded extends S.Opaque<Founded, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.Founded),
    admins: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many of its members are admins" })
    )
  }).pipe(
    $I.annotate("Founded", {
      description: "A founded organization and how many of its members are admins"
    })
  )
) {}
export declare namespace Founded {
  /**
   * The `Founded` shape as it is encoded.
   *
   * @see {@link Founded} for the schema that checks the state of a founded organization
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
 * @see {@link State.Encoded} for the status and fields before and after founding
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
   * @see {@link State} for the schema that distinguishes an unfounded organization from a founded one
   * @category models
   */
  export type Encoded = Unfounded.Encoded | Founded.Encoded
}

/**
 * The guards of {@link State}, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards

/**
 * A founded organization keeps an admin: its count of admins is at least one.
 *
 * @see {@link Founded} for the administrator count checked by this rule
 * @category properties
 */
export const AnOrganizationKeepsAnAdmin = (s: State): boolean => State.guards.Unfounded(s) || s.admins >= 1

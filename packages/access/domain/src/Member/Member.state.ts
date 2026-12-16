/**
 * What one member of an organization holds in the access model. Read as a namespace named `MemberState`:
 * `MemberState.State`, `MemberState.In`, `MemberState.guards.In`. The one thing not to break: a member holds only
 * ids and a role, never a name or an email.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

const Status = LiteralKit(["Absent", "In", "Removed"]).annotate({
  description: "Whether the member joined, and whether they were removed"
})

/**
 * The role the record holds for a member, or none when it holds them as no member
 *
 * **Details**
 *
 * A refusal reports the role that {@link roleHeld} reads from the membership record. It returns the current
 * member's role or `"none"` if the member never joined or was removed.
 *
 * @see {@link HeldRole.Encoded} for the stored words for a role or its absence
 * @category models
 */
// literal-case: Better Auth organization role names, which a held role mirrors, and none for no membership
export const HeldRole = LiteralKit(["none", "viewer", "editor", "admin"]).pipe(
  $I.annotate("HeldRole", {
    description: "The role the record holds for a member, or none when it holds them as no member"
  })
)
export type HeldRole = typeof HeldRole.Type
export declare namespace HeldRole {
  /**
   * The held role as its word on the wire.
   *
   * @see {@link HeldRole} for the schema that distinguishes a held role from no role
   * @category models
   */
  export type Encoded = "none" | "viewer" | "editor" | "admin"
}

/**
 * A member no joining was recorded for
 *
 * @see {@link Absent.Encoded} for the status recorded before a member joins
 * @category models
 */
export class Absent extends S.Opaque<Absent, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag(Status.Enum.Absent) }).pipe(
    $I.annotate("Absent", { description: "A member no joining was recorded for" })
  )
) {}
export declare namespace Absent {
  /**
   * The `Absent` shape as it is encoded.
   *
   * @see {@link Absent} for the schema for a member with no recorded joining
   * @category models
   */
  export interface Encoded {
    readonly status: "Absent"
  }
}

/**
 * A member who is in their organization, with their account and their role
 *
 * @see {@link In.Encoded} for the account and role recorded for a current member
 * @category models
 */
export class In extends S.Opaque<In, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.In),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization they are in" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "Who they are there" })),
    userId: UserId.pipe(S.annotateKey({ description: "The account they sign in with" })),
    role: Role.pipe(S.annotateKey({ description: "What they may do there" }))
  }).pipe(
    $I.annotate("In", {
      description: "A member who is in their organization, with their account and their role"
    })
  )
) {}
export declare namespace In {
  /**
   * The `In` shape as it is encoded.
   *
   * @see {@link In} for the schema that checks a current membership
   * @category models
   */
  export interface Encoded {
    readonly status: "In"
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
    readonly userId: UserId.Encoded
    readonly role: Role.Encoded
  }
}

/**
 * A member removed from their organization, with the ids they were in under
 *
 * **Details**
 *
 * Removal marks the member and keeps their events; the ids stay so the record says who was removed.
 *
 * @see {@link Removed.Encoded} for the identifiers retained after removal
 * @category models
 */
export class Removed extends S.Opaque<Removed, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.Removed),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization they were in" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "Who they were there" })),
    userId: UserId.pipe(S.annotateKey({ description: "The account they signed in with" }))
  }).pipe(
    $I.annotate("Removed", {
      description: "A member removed from their organization, with the ids they were in under"
    })
  )
) {}
export declare namespace Removed {
  /**
   * The `Removed` shape as it is encoded.
   *
   * @see {@link Removed} for the schema that checks a former membership
   * @category models
   */
  export interface Encoded {
    readonly status: "Removed"
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
    readonly userId: UserId.Encoded
  }
}

/**
 * What one member holds: never joined, in with a role, or removed
 *
 * @see {@link State.Encoded} for the status and fields of each membership state
 * @category models
 */
export const State = Status.mapMembers(() => Tuple.make(Absent, In, Removed)).pipe(
  $I.annotate("MemberState", { description: "What one member holds: never joined, in with a role, or removed" }),
  S.toTaggedUnion("status")
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The absent, joined or removed member, told apart by its status.
   *
   * @see {@link State} for the schema that distinguishes current and former members from those who never joined
   * @category models
   */
  export type Encoded = Absent.Encoded | In.Encoded | Removed.Encoded
}

/**
 * The guards of {@link State}, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards

/**
 * Whether the member is in the {@link In} state with the `"admin"` role.
 *
 * @category predicates
 */
export const isAdminIn = (state: State): boolean => State.guards.In(state) && state.role === "admin"

/**
 * Returns the member’s role for the {@link In} state and `"none"` for the other cases of {@link State}.
 *
 * @category getters
 */
export const roleHeld = (state: State): HeldRole => (State.guards.In(state) ? state.role : "none")

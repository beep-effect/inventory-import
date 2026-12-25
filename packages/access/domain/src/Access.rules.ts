/**
 * The rules of the access model across its instances: the one relation of an organization and its members, the two
 * invariants over every instance at once, and one `sometimes` rule for each kind of act. Each is written with its type
 * on its name: the lock keeps a rule's text, and this is that text.
 *
 * **Details**
 *
 * The prover checks {@link AMemberWhoIsInIsCounted}. The invariants and the `sometimes` rules are searched, never
 * proved: Verify runs them as they are written over the instances a short sequence of commands reaches. The count
 * of members who are not admins is not kept: nothing reads it, and an organization counts its admins only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type * as Aggregate from "@alchemy.run/domain/Aggregate"

import * as MemberState from "./Member/Member.state.ts"
import { MemberEvent } from "./Member/events/MemberEvent.union.ts"
import * as MemberAccountState from "./MemberAccount/MemberAccount.state.ts"
import type * as AccountClaimed from "./MemberAccount/events/AccountClaimed.event.ts"
import type * as AccountReleased from "./MemberAccount/events/AccountReleased.event.ts"
import type { Organization } from "./Organization/Organization.aggregate.ts"
import * as OrganizationState from "./Organization/Organization.state.ts"
import { OrganizationEvent } from "./Organization/events/OrganizationEvent.union.ts"

/** One instance as a relation or an invariant sees it: its id and what it holds. */
type Held<State> = { readonly id: string; readonly state: State }

/** A relation of an organization and one member. */
type OrganizationAndMember = {
  readonly organization: Held<OrganizationState.State>
  readonly member: Held<MemberState.State>
}

/** The organizations and the members, as an invariant over both sees them. */
type OrganizationsAndMembers = {
  readonly Organization: ReadonlyArray<Held<OrganizationState.State>>
  readonly Member: ReadonlyArray<Held<MemberState.State>>
}

/** The members and the claims of their accounts, as an invariant over both sees them. */
type MembersAndClaims = {
  readonly Member: ReadonlyArray<Held<MemberState.State>>
  readonly MemberAccount: ReadonlyArray<Held<MemberAccountState.State>>
}

/** A model invariant over the instances of `Over`. */
type Invariant<Over> = (all: Over) => boolean

/** What every instance of each aggregate recorded, as a `sometimes` rule sees it. */
type Sometimes = (all: {
  readonly Organization: ReadonlyArray<{
    readonly events: ReadonlyArray<Aggregate.EventOf<typeof Organization>>
  }>
  readonly Member: ReadonlyArray<{
    readonly events: ReadonlyArray<MemberEvent>
  }>
  readonly MemberAccount: ReadonlyArray<{
    readonly events: ReadonlyArray<AccountClaimed.Event | AccountReleased.Event>
  }>
}) => boolean

// The relation: proved, so it calls nothing the prover cannot read.

/**
 * A member who is in is counted by their organization: the organization is founded, and when the member is an admin
 * it counts at least one admin.
 *
 * @see {@link TheCountsAreTheMembers} for the count across all members
 * @category properties
 */
export const AMemberWhoIsInIsCounted: (on: OrganizationAndMember) => boolean = ({ organization, member }) =>
  !MemberState.guards.In(member.state)
  || member.state.organizationId !== organization.id
  || (OrganizationState.guards.Founded(organization.state)
    && (member.state.role !== "admin" || organization.state.admins >= 1))

// Invariants: searched over short sequences, never proved.

/**
 * Every founded organization's count of admins is the number of its members who are in as admins.
 *
 * @see {@link AMemberWhoIsInIsCounted} for the relation proved for one member
 * @category properties
 */
export const TheCountsAreTheMembers: Invariant<OrganizationsAndMembers> = (all) =>
  A.every(
    all.Organization,
    (organization) =>
      !OrganizationState.guards.Founded(organization.state)
      || organization.state.admins
        === A.length(
          A.filter(
            all.Member,
            (member) =>
              MemberState.guards.In(member.state)
              && member.state.organizationId === organization.id
              && member.state.role === "admin"
          )
        )
  )

/**
 * Every member who is in holds their account's claim in their organization, keyed `<organizationId>/<userId>`, and
 * every claim held is a member's who is in, under that account.
 *
 * @see {@link MemberAccountState.Held} for the member ID stored in each account claim
 * @category properties
 */
export const TheClaimsAreTheMembers: Invariant<MembersAndClaims> = (all) =>
  A.every(all.Member, (member) => {
    const state = member.state
    return (
      !MemberState.guards.In(state)
      || A.some(
        all.MemberAccount,
        (claim) =>
          claim.id === `${state.organizationId}/${state.userId}`
          && MemberAccountState.guards.Held(claim.state)
          && claim.state.memberId === state.memberId
      )
    )
  })
  && A.every(all.MemberAccount, (claim) => {
    const held = claim.state
    return (
      !MemberAccountState.guards.Held(held)
      || A.some(
        all.Member,
        (member) =>
          MemberState.guards.In(member.state)
          && member.state.memberId === held.memberId
          && `${member.state.organizationId}/${member.state.userId}` === claim.id
      )
    )
  })

// What can happen: each is reached by one sequence of commands, and nothing more is said of it.

/**
 * An organization can be founded.
 *
 * @see {@link OrganizationEvent} for the founding event this rule looks for
 * @category properties
 */
export const AnOrganizationCanBeFounded: Sometimes = (all) =>
  A.some(all.Organization, (one) => A.some(one.events, OrganizationEvent.guards.OrganizationFounded))

/**
 * A person can be added to an organization founded already.
 *
 * @see {@link OrganizationEvent} for the addition recorded by the organization
 * @category properties
 */
export const APersonCanBeAdded: Sometimes = (all) =>
  A.some(all.Organization, (one) => A.some(one.events, OrganizationEvent.guards.JoinCounted))

/**
 * A member's role can be changed.
 *
 * @see {@link MemberEvent} for the role change recorded on the member
 * @category properties
 */
export const ARoleCanBeChanged: Sometimes = (all) =>
  A.some(all.Member, (one) => A.some(one.events, MemberEvent.guards.RoleChanged))

/**
 * A member can be removed.
 *
 * @see {@link MemberEvent} for the removal recorded on the member
 * @category properties
 */
export const AMemberCanBeRemoved: Sometimes = (all) =>
  A.some(all.Member, (one) => A.some(one.events, MemberEvent.guards.MemberRemoved))

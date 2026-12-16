/**
 * The rules of every step `AddingMember` takes. Each is written with its type on its name: the lock keeps a rule's
 * text, and this is that text. The rules every member decision keeps are written once, in `Acting.transition.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Effect from "effect/Effect"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import * as MemberState from "../Member/Member.state.ts"
import type * as MemberJoined from "../Member/events/MemberJoined.event.ts"
import * as MemberAccountState from "../MemberAccount/MemberAccount.state.ts"
import type * as AccountClaimed from "../MemberAccount/events/AccountClaimed.event.ts"
import * as OrganizationState from "../Organization/Organization.state.ts"
import type * as JoinCounted from "../Organization/events/JoinCounted.event.ts"
import { OrganizationEvent } from "../Organization/events/OrganizationEvent.union.ts"
import type { ClaimTransition } from "./Acting.transition.ts"
import {
  noAgentActs,
  noOperatorActs,
  onlyAnAdminInTheRecord,
  theAdminCountFollowsTheMember
} from "./Acting.transition.ts"
import type * as AddMember from "./commands/AddMember.command.ts"

/**
 * One step `AddingMember` takes: the states it read with the account's claim, the command, the events it recorded, and
 * the states after.
 */
type Transition = ClaimTransition<AddMember.Command> & {
  readonly events: ReadonlyArray<MemberJoined.Event | JoinCounted.Event | AccountClaimed.Event>
}
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * No operator adds a member, whether acting as a member or under their own membership.
 *
 * @see {@link noOperatorActs} for the shared restriction on operator sessions
 * @category properties
 */
export const NoOperatorAddsAMember: Asked = noOperatorActs("AddingMember.NoOperatorAddsAMember")

/**
 * No agent adds a member.
 *
 * @see {@link noAgentActs} for the shared restriction on agent runs
 * @category properties
 */
export const NoAgentAddsAMember: Asked = noAgentActs("AddingMember.NoAgentAddsAMember")

/**
 * Only an admin adds a member: an admin's session, sent as themselves, in the command's organization, and held by the
 * record as an admin who is in.
 *
 * @see {@link onlyAnAdminInTheRecord} for the joint check on session and recorded role
 * @category properties
 */
export const OnlyAnAdminInTheRecordAddsAMember: Asked = onlyAnAdminInTheRecord(
  "AddingMember.OnlyAnAdminInTheRecordAddsAMember"
)

/**
 * A member is added only to a founded organization.
 *
 * @see {@link OrganizationState.Founded} for the organization state required for joining
 * @category properties
 */
export const OnlyAFoundedOrganizationIsAddedTo: Rule = ({ before }) =>
  OrganizationState.guards.Founded(before.organization)

/**
 * Only a member id no one joined under joins: an add records nothing on a member who is in or was removed.
 *
 * **Details**
 *
 * `Prove` checks a decision's rules only on a step that records, so it reads the empty case as never taken; the
 * empty case is there for `Verify`, whose search walks every step.
 *
 * @see {@link MemberState.Absent} for the only state from which a member can join
 * @category properties
 */
export const OnlyAMemberWhoNeverJoinedJoins: Rule = ({ before, events }) =>
  A.isReadonlyArrayEmpty(events) || MemberState.guards.Absent(before.member)

/**
 * An account joins an organization once: an add records nothing on an account another member of the organization
 * holds.
 *
 * **Details**
 *
 * `Prove` checks a decision's rules only on a step that records, so it reads the empty case as never taken; the
 * empty case is there for `Verify`, whose search walks every step.
 *
 * @see {@link MemberAccountState.Held} for the claim that prevents another join
 * @category properties
 */
export const AnAccountJoinsAnOrganizationOnce: Rule = ({ before, events }) =>
  A.isReadonlyArrayEmpty(events) || MemberAccountState.guards.Free(before.claim)

/**
 * A person who joins holds their account's claim in the organization, under the member id asked.
 *
 * **Details**
 *
 * `Prove` checks a decision's rules only on a step that records, so it reads the empty case as never taken; the
 * empty case is there for `Verify`, whose search walks every step.
 *
 * @see {@link MemberAccountState.Held} for the member ID recorded by the claim
 * @category properties
 */
export const AJoinedMemberHoldsTheAccountsClaim: Rule = ({ after, command, events }) =>
  A.isReadonlyArrayEmpty(events)
  || (MemberAccountState.guards.Held(after.claim) && after.claim.memberId === command.memberId)

/**
 * After an add that records, the member is in with the account and the role asked.
 *
 * **Details**
 *
 * `Prove` checks a decision's rules only on a step that records, so an add that records nothing (the same add again,
 * or a refusal) is held by its stories, not by this rule.
 *
 * @see {@link MemberState.In} for the account and role stored after joining
 * @category properties
 */
export const TheMemberIsInAsTheAccountAndRoleAsked: Rule = ({ after, command }) =>
  MemberState.guards.In(after.member) && after.member.userId === command.userId && after.member.role === command.role

/**
 * A person who joins joins the organization asked, under the member id asked.
 *
 * **Details**
 *
 * `Prove` checks a decision's rules only on a step that records, so it reads the empty case as never taken; the
 * empty case is there for `Verify`, whose search walks every step.
 *
 * @see {@link MemberState.In} for the identifiers checked against the request
 * @category properties
 */
export const AJoinedMemberIsInTheOrganizationAndIdAsked: Rule = ({ after, command, events }) =>
  A.isReadonlyArrayEmpty(events)
  || (MemberState.guards.In(after.member)
    && after.member.organizationId === command.organizationId
    && after.member.memberId === command.memberId)

/**
 * The organization's count of admins moves exactly as the member's adminship does: up one for an admin added.
 *
 * @see {@link theAdminCountFollowsTheMember} for how the before and after roles determine the count
 * @category properties
 */
export const TheAdminCountMovesOnlyWithTheMembersRole: Rule = theAdminCountFollowsTheMember

/**
 * The join the organization counts names the account the command asked, so the member's row is written with the
 * account that joined.
 *
 * @see {@link JoinCounted.Event} for the account recorded by the organization
 * @category properties
 */
export const TheCountedJoinNamesTheAccountClaimed: Rule = ({ command, events }) =>
  A.every(events, (e) => !OrganizationEvent.guards.JoinCounted(e) || e.userId === command.userId)

/**
 * The rules of every step `RemovingMember` takes. Each is written with its type on its name: the lock keeps a rule's
 * text, and this is that text. The rules every member decision keeps are written once, in `Acting.transition.ts`.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import * as MemberState from "../Member/Member.state.ts"
import * as MemberAccountState from "../MemberAccount/MemberAccount.state.ts"
import type { ClaimTransition } from "./Acting.transition.ts"
import {
  noAgentActs,
  noOperatorActs,
  onlyAnAdminInTheRecord,
  theAdminCountFollowsTheMember,
  wasInAFoundedOrganization
} from "./Acting.transition.ts"
import type * as RemoveMember from "./commands/RemoveMember.command.ts"

/** One step `RemovingMember` takes: the states it read with the account's claim, the command, and the states after. */
type Transition = ClaimTransition<RemoveMember.Command>
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * No operator removes a member, whether acting as a member or under their own membership.
 *
 * @see {@link noOperatorActs} for the shared restriction on operator sessions
 * @category properties
 */
export const NoOperatorChangesAMember: Asked = noOperatorActs("RemovingMember.NoOperatorChangesAMember")

/**
 * No agent removes a member.
 *
 * @see {@link noAgentActs} for the shared restriction on agent runs
 * @category properties
 */
export const NoAgentChangesAMember: Asked = noAgentActs("RemovingMember.NoAgentChangesAMember")

/**
 * Only an admin removes a member: an admin's session, sent as themselves, in the command's organization, and held by
 * the record as an admin who is in.
 *
 * @see {@link onlyAnAdminInTheRecord} for the joint check on session and recorded role
 * @category properties
 */
export const OnlyAnAdminInTheRecordChangesAMember: Asked = onlyAnAdminInTheRecord(
  "RemovingMember.OnlyAnAdminInTheRecordChangesAMember"
)

/**
 * Only a member who is in, in a founded organization, is removed.
 *
 * @see {@link wasInAFoundedOrganization} for the membership and organization preconditions
 * @category properties
 */
export const OnlyAMemberWhoIsInIsChanged: Rule = wasInAFoundedOrganization

/**
 * The organization's count of admins moves exactly as the member's adminship does: down one for an admin removed.
 *
 * @see {@link theAdminCountFollowsTheMember} for how the before and after roles determine the count
 * @category properties
 */
export const TheAdminCountMovesOnlyWithTheMembersRole: Rule = theAdminCountFollowsTheMember

/**
 * The member is removed.
 *
 * @see {@link MemberState.Removed} for the identifiers retained after a removal
 * @category properties
 */
export const ARemovedMemberIsRemoved: Rule = ({ after }) => MemberState.guards.Removed(after.member)

/**
 * The account the command names is the member's: a removal never names the member under another account.
 *
 * @see {@link MemberState.In} for the account checked against the removal request
 * @category properties
 */
export const TheAccountNamedIsTheMembers: Rule = ({ before, command }) =>
  MemberState.guards.In(before.member) && before.member.userId === command.userId

/**
 * After a removal, the member removed holds no claim: their account is free in the organization, or another member's.
 *
 * @see {@link MemberAccountState.Free} for the state after releasing the claim
 * @category properties
 */
export const TheRemovedMembersAccountIsFree: Rule = ({ after, command }) =>
  !MemberAccountState.guards.Held(after.claim) || after.claim.memberId !== command.memberId

/**
 * A claim another member holds stays theirs: a removal releases only the removed member's own.
 *
 * @see {@link MemberAccountState.Held} for the member ID that prevents another claim from being released
 * @category properties
 */
export const AClaimOfAnotherMemberStaysHeld: Rule = ({ before, after, command }) =>
  !MemberAccountState.guards.Held(before.claim)
  || before.claim.memberId === command.memberId
  || (MemberAccountState.guards.Held(after.claim) && after.claim.memberId === before.claim.memberId)

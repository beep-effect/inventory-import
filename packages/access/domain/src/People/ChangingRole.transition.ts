/**
 * The rules of every step `ChangingRole` takes. Each is written with its type on its name: the lock keeps a rule's
 * text, and this is that text. The rules every member decision keeps are written once, in `Acting.transition.ts`.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import * as MemberState from "../Member/Member.state.ts"
import type { MemberTransition } from "./Acting.transition.ts"
import {
  noAgentActs,
  noOperatorActs,
  onlyAnAdminInTheRecord,
  theAdminCountFollowsTheMember,
  wasInAFoundedOrganization
} from "./Acting.transition.ts"
import type * as ChangeRole from "./commands/ChangeRole.command.ts"

/** One step `ChangingRole` takes: the states it read, the command, and the states after. */
type Transition = MemberTransition<ChangeRole.Command>
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * No operator changes a member's role, whether acting as a member or under their own membership.
 *
 * @see {@link noOperatorActs} for the shared restriction on operator sessions
 * @category properties
 */
export const NoOperatorChangesAMember: Asked = noOperatorActs("ChangingRole.NoOperatorChangesAMember")

/**
 * No agent changes a member's role.
 *
 * @see {@link noAgentActs} for the shared restriction on agent runs
 * @category properties
 */
export const NoAgentChangesAMember: Asked = noAgentActs("ChangingRole.NoAgentChangesAMember")

/**
 * Only an admin changes a member's role: an admin's session, sent as themselves, in the command's organization, and
 * held by the record as an admin who is in.
 *
 * @see {@link onlyAnAdminInTheRecord} for the joint check on session and recorded role
 * @category properties
 */
export const OnlyAnAdminInTheRecordChangesAMember: Asked = onlyAnAdminInTheRecord(
  "ChangingRole.OnlyAnAdminInTheRecordChangesAMember"
)

/**
 * Only a member who is in, in a founded organization, has their role changed.
 *
 * @see {@link wasInAFoundedOrganization} for the membership and organization preconditions
 * @category properties
 */
export const OnlyAMemberWhoIsInIsChanged: Rule = wasInAFoundedOrganization

/**
 * The organization's count of admins moves exactly as the member's adminship does.
 *
 * @see {@link theAdminCountFollowsTheMember} for how the before and after roles determine the count
 * @category properties
 */
export const TheAdminCountMovesOnlyWithTheMembersRole: Rule = theAdminCountFollowsTheMember

/**
 * The member is in with the role requested by {@link ChangeRole.Command}.
 *
 * @see {@link MemberState.In} for the role held after the change
 * @category properties
 */
export const TheMemberHoldsTheRoleAsked: Rule = ({ after, command }) =>
  MemberState.guards.In(after.member) && after.member.role === command.role

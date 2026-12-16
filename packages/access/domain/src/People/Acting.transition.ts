/**
 * The rules every member decision keeps, whichever takes the act: `AddingMember`, `ChangingRole` and `RemovingMember`.
 * Each decision's own file names them under its own rules, and the lock keeps that name's text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as MemberState from "../Member/Member.state.ts"
import type * as MemberAccountState from "../MemberAccount/MemberAccount.state.ts"
import * as OrganizationState from "../Organization/Organization.state.ts"

/**
 * What a member decision reads, before a step or after it: the organization, the member, and the sender.
 *
 * @category models
 */
export type MemberStates = {
  readonly organization: OrganizationState.State
  readonly member: MemberState.State
  readonly sender: MemberState.State
}

/**
 * One step a member decision takes: the states it read, the command, and the states after.
 *
 * @category models
 */
export type MemberTransition<Command> = {
  readonly before: MemberStates
  readonly after: MemberStates
  readonly command: Command
}

/**
 * What the decision of an add or a removal reads, before a step or after it: a member decision's states, and the claim
 * of the member's account in the organization.
 *
 * @category models
 */
export type ClaimStates = MemberStates & { readonly claim: MemberAccountState.State }

/**
 * One step the decision of an add or a removal takes: the states it read, with the claim, the command, and the states
 * after.
 *
 * @category models
 */
export type ClaimTransition<Command> = {
  readonly before: ClaimStates
  readonly after: ClaimStates
  readonly command: Command
}

/** What every member decision's step holds: the states around the step, and the command's organization and sender. */
type MemberStep = MemberTransition<{ readonly organizationId: OrganizationId; readonly by: MemberId }>
/** A rule that asks who is acting. */
type Asked = (transition: MemberStep) => Effect.Effect<boolean, never, CurrentActor>

/**
 * A rule that no operator changes a member, whether acting as a member or signed in under their own membership.
 *
 * **Details**
 *
 * `span` is the name of the decision's own rule, as the trace shows it.
 *
 * @see {@link CurrentActor} for the operator status supplied by the session
 * @category constructors
 */
export const noOperatorActs = (span: string): Asked =>
  Effect.fn(span)(function* (): Effect.fn.Return<boolean, never, CurrentActor> {
    const actor = yield* CurrentActor
    return actor.operator === "None"
  })

/**
 * A rule that no agent changes a member: the act carries no agent's run.
 *
 * **Details**
 *
 * `span` is the name of the decision's own rule, as the trace shows it.
 *
 * @see {@link CurrentActor} for the session's optional agent run
 * @category constructors
 */
export const noAgentActs = (span: string): Asked =>
  Effect.fn(span)(function* (): Effect.fn.Return<boolean, never, CurrentActor> {
    const actor = yield* CurrentActor
    return O.isNone(actor.agent)
  })

/**
 * A rule that only an admin changes a member: an admin's session, sent as themselves, in the command's organization,
 * and held by the record as an admin who is in.
 *
 * **Details**
 *
 * `span` is the name of the decision's own rule, as the trace shows it.
 *
 * @see {@link CurrentActor} for the session identity checked against the sender and organization
 * @see {@link MemberState.isAdminIn} for how the membership record establishes admin rights
 * @category constructors
 */
export const onlyAnAdminInTheRecord = (span: string): Asked =>
  Effect.fn(span)(function* ({ before, command }: MemberStep): Effect.fn.Return<boolean, never, CurrentActor> {
    const actor = yield* CurrentActor
    return (
      actor.role === "admin"
      && actor.memberId === command.by
      && actor.organizationId === command.organizationId
      && MemberState.isAdminIn(before.sender)
    )
  })

/**
 * Before the change, the member was in the {@link MemberState.In} state in a founded organization.
 *
 * @see {@link OrganizationState.Founded} for the organization state required before a change
 * @category predicates
 */
export const wasInAFoundedOrganization = ({ before }: Pick<MemberStep, "before">): boolean =>
  MemberState.guards.In(before.member) && OrganizationState.guards.Founded(before.organization)

/**
 * The organization's count of admins moved exactly as the member's adminship did: up one when they became an admin,
 * down one when they stopped being one, and not at all otherwise.
 *
 * @see {@link OrganizationState.Founded} for the state that records the admin count before and after the change
 * @see {@link MemberState.isAdminIn} for how each membership contributes to the count
 * @category predicates
 */
export const theAdminCountFollowsTheMember = ({ before, after }: Pick<MemberStep, "before" | "after">): boolean =>
  !OrganizationState.guards.Founded(before.organization)
  || !OrganizationState.guards.Founded(after.organization)
  || after.organization.admins - before.organization.admins
    === (MemberState.isAdminIn(after.member) ? 1 : 0) - (MemberState.isAdminIn(before.member) ? 1 : 0)

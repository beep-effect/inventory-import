/**
 * The rules of every step `Founding` takes. Each is written with its type on its name: the lock keeps a rule's text,
 * and this is that text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { CurrentOperator } from "../Actor/Operator.context.ts"
import * as MemberState from "../Member/Member.state.ts"
import * as MemberAccountState from "../MemberAccount/MemberAccount.state.ts"
import * as OrganizationState from "../Organization/Organization.state.ts"
import type * as FoundOrganization from "./commands/FoundOrganization.command.ts"

/** What `Founding` reads, before a step or after it: the organization, its first admin, and their account's claim. */
type States = {
  readonly organization: OrganizationState.State
  readonly founder: MemberState.State
  readonly claim: MemberAccountState.State
}
/** One step `Founding` takes: the states it read, the command, and the states after. */
type Transition = {
  readonly before: States
  readonly after: States
  readonly command: FoundOrganization.Command
}
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks which operator is founding. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentOperator>

/**
 * The founder is never the operator who founds: the first admin's account is not the operator's own.
 *
 * @category properties
 */
export const TheFounderIsNotTheOperator: Asked = Effect.fn("Founding.TheFounderIsNotTheOperator")(function* ({
  command
}: Transition): Effect.fn.Return<boolean, never, CurrentOperator> {
  const operator = yield* CurrentOperator
  return operator.userId !== command.userId
})

/**
 * An organization is founded once: the founding takes only an organization not founded yet.
 *
 * @category properties
 */
export const AnOrganizationIsFoundedOnce: Rule = ({ before }) => OrganizationState.guards.Unfounded(before.organization)

/**
 * The organization is founded with one admin, and the founder is that admin.
 *
 * @category properties
 */
export const TheFounderIsTheOneAdmin: Rule = ({ after }) =>
  OrganizationState.guards.Founded(after.organization)
  && after.organization.admins === 1
  && MemberState.isAdminIn(after.founder)

/**
 * The founder is the member the command names: in its organization, under its member id, with its account.
 *
 * @category properties
 */
export const TheFounderIsTheAccountNamed: Rule = ({ after, command }) =>
  MemberState.guards.In(after.founder)
  && after.founder.organizationId === command.organizationId
  && after.founder.memberId === command.memberId
  && after.founder.userId === command.userId

/**
 * The founder holds their account's claim in the organization, under the member id the command names.
 *
 * @category properties
 */
export const TheFounderHoldsTheirAccountsClaim: Rule = ({ after, command }) =>
  MemberAccountState.guards.Held(after.claim) && after.claim.memberId === command.memberId

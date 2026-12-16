/**
 * The rules of every step `Founding` takes. Each is written with its type on its name: the lock keeps a rule's text,
 * and this is that text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { CurrentOperator } from "../Actor/Operator.context.ts"
import * as MemberState from "../Member/Member.state.ts"
import type * as MemberJoined from "../Member/events/MemberJoined.event.ts"
import * as MemberAccountState from "../MemberAccount/MemberAccount.state.ts"
import type * as AccountClaimed from "../MemberAccount/events/AccountClaimed.event.ts"
import * as OrganizationState from "../Organization/Organization.state.ts"
import { OrganizationEvent } from "../Organization/events/OrganizationEvent.union.ts"
import type * as OrganizationFounded from "../Organization/events/OrganizationFounded.event.ts"
import type * as FoundOrganization from "./commands/FoundOrganization.command.ts"

/** What `Founding` reads, before a step or after it: the organization, its first admin, and their account's claim. */
type States = {
  readonly organization: OrganizationState.State
  readonly founder: MemberState.State
  readonly claim: MemberAccountState.State
}
/** One step `Founding` takes: the states it read, the command, the events it recorded, and the states after. */
type Transition = {
  readonly before: States
  readonly after: States
  readonly command: FoundOrganization.Command
  readonly events: ReadonlyArray<OrganizationFounded.Event | MemberJoined.Event | AccountClaimed.Event>
}
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks which operator is founding. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentOperator>

/**
 * The founder is never the operator who founds: the first admin's account is not the operator's own.
 *
 * @see {@link CurrentOperator} for the identity compared with the founder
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
 * @see {@link OrganizationState.Unfounded} for the starting state required to found an organization
 * @category properties
 */
export const AnOrganizationIsFoundedOnce: Rule = ({ before }) => OrganizationState.guards.Unfounded(before.organization)

/**
 * The organization is founded with one admin, and the founder is that admin.
 *
 * @see {@link OrganizationState.Founded} for the initial administrator count
 * @category properties
 */
export const TheFounderIsTheOneAdmin: Rule = ({ after }) =>
  OrganizationState.guards.Founded(after.organization)
  && after.organization.admins === 1
  && MemberState.isAdminIn(after.founder)

/**
 * The founder is the member the command names: in its organization, under its member id, with its account.
 *
 * @see {@link MemberState.In} for the account recorded for the founder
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
 * @see {@link MemberAccountState.Held} for the claim that ties the account to the founder
 * @category properties
 */
export const TheFounderHoldsTheirAccountsClaim: Rule = ({ after, command }) =>
  MemberAccountState.guards.Held(after.claim) && after.claim.memberId === command.memberId

/**
 * The founding the organization records names its first admin and their account as the command does, so the
 * founder's row is written from the organization's events alone.
 *
 * @see {@link OrganizationFounded.Event} for the founding record checked against the command
 * @category properties
 */
export const TheFoundingNamesItsFounder: Rule = ({ command, events }) =>
  A.every(
    events,
    (e) =>
      !OrganizationEvent.guards.OrganizationFounded(e)
      || (e.founder === command.memberId && e.account === command.userId)
  )

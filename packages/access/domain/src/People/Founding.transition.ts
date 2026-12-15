/**
 * The rules of every step `Founding` takes. Each is written with its type on its name: the lock keeps a rule's text,
 * and this is that text.
 *
 * @packageDocumentation
 */

import * as MemberState from "../Member/Member.state.ts"
import * as OrganizationState from "../Organization/Organization.state.ts"
import type * as FoundOrganization from "./commands/FoundOrganization.command.ts"

/** What `Founding` reads, before a step or after it: the organization, and its first admin. */
type States = { readonly organization: OrganizationState.State; readonly founder: MemberState.State }
/** One step `Founding` takes: the states it read, the command, and the states after. */
type Transition = {
  readonly before: States
  readonly after: States
  readonly command: FoundOrganization.Command
}
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean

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

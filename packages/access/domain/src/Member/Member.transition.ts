/**
 * The rules of every step of a member: what a decision may make of the state before it. Each is written with its type
 * on its name: the lock keeps a rule's text, and this is that text.
 *
 * These checks compare successive values of {@link MemberState.State}. It records the account and role held during
 * membership and the IDs retained after removal.
 *
 * @packageDocumentation
 */

import * as MemberState from "./Member.state.ts"

/** One step of a member: the states around what a decision recorded on it. */
type Transition = { readonly before: MemberState.State; readonly after: MemberState.State }
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean

/**
 * Once joined, a member keeps their organization, their id and their account, and never becomes unjoined.
 *
 * @see {@link MemberState.Absent} for the initial state before the first join
 * @category properties
 */
export const AMemberKeepsItsOrganizationAndAccount: Rule = ({ before, after }) =>
  MemberState.guards.Absent(before)
  || (!MemberState.guards.Absent(after)
    && after.organizationId === before.organizationId
    && after.memberId === before.memberId
    && after.userId === before.userId)

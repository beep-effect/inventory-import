/**
 * The rules of every step of an account's claim: what a decision may make of the state before it. Each is written
 * with its type on its name: the lock keeps a rule's text, and this is that text.
 *
 * @packageDocumentation
 */

import * as MemberAccountState from "./MemberAccount.state.ts"

/** One step of a claim: the states around what a decision recorded on it. */
type Transition = { readonly before: MemberAccountState.State; readonly after: MemberAccountState.State }
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean

/**
 * A held claim never passes straight to another member: it is released first.
 *
 * @category properties
 */
export const AClaimChangesHolderOnlyThroughFree: Rule = ({ before, after }) =>
  !MemberAccountState.guards.Held(before)
  || !MemberAccountState.guards.Held(after)
  || after.memberId === before.memberId

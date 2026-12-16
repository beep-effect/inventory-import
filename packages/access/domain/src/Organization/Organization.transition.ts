/**
 * The rules of every step of an organization: what a decision may make of the state before it. Each is written with
 * its type on its name: the lock keeps a rule's text, and this is that text.
 *
 * These checks compare successive values of {@link OrganizationState.State}. It records the administrator count
 * carried by a founded organization.
 *
 * @packageDocumentation
 */

import * as OrganizationState from "./Organization.state.ts"

/** One step of an organization: the states around what a decision recorded on it. */
type Transition = { readonly before: OrganizationState.State; readonly after: OrganizationState.State }
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean

/**
 * A founded organization stays founded: nothing makes it unfounded again.
 *
 * @see {@link OrganizationState.Founded} for the state preserved after founding
 * @category properties
 */
export const AFoundedOrganizationStaysFounded: Rule = ({ before, after }) =>
  OrganizationState.guards.Unfounded(before) || OrganizationState.guards.Founded(after)

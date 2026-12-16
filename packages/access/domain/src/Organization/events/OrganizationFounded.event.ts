/**
 * One event of an organization, and what it makes of the organization.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId, UserId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import * as OrganizationState from "../Organization.state.ts"
import { OrganizationName } from "../values/OrganizationName.value.ts"

/**
 * An operator founded the organization under a name, with its first admin
 *
 * **Details**
 *
 * `by` is the operator's own account. `founder` is the first admin's member id and `account` the account they sign in
 * with, so the organization's events alone name its first admin; the first admin also joins by `MemberJoined`,
 * recorded on the member in the same decision.
 *
 * @see {@link evolve} for the initial administrator count
 * @category models
 */
export class Event extends Domain.Event(
  "OrganizationFounded",
  {
    name: OrganizationName.pipe(S.annotateKey({ description: "The name it was founded with" })),
    founder: MemberId.pipe(S.annotateKey({ description: "The first admin's member id" })),
    account: UserId.pipe(S.annotateKey({ description: "The account the first admin signs in with" })),
    by: UserId.pipe(S.annotateKey({ description: "The operator's account that founded it" }))
  },
  $I.named("OrganizationFounded", {
    description: "An operator founded the organization under a name, with its first admin"
  })
) {
  static readonly is = S.is(this)
}

/**
 * What an organization is after `OrganizationFounded`: founded, with one admin.
 *
 * **Details**
 *
 * Only an organization not founded yet takes it; one already founded is left as it is.
 *
 * **Example** (Found an organization)
 *
 * ```ts
 * import { MemberId, UserId } from "@inventory/kernel/Ids"
 * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
 * import * as OrganizationFounded from "@inventory/access-domain/Organization/events/OrganizationFounded.event"
 *
 * const event = OrganizationFounded.Event.make({
 *   name: "Prairie Supply",
 *   founder: MemberId.make("m1"),
 *   account: UserId.make("u1"),
 *   by: UserId.make("u-op")
 * })
 *
 * event.name // => "Prairie Supply"
 * const founded = OrganizationFounded.evolve(OrganizationState.Unfounded.make({}))
 *
 * OrganizationState.guards.Founded(founded) && founded.admins // => 1
 * ```
 *
 * @see {@link Event} for the OrganizationFounded event applied to the prior state
 * @category combinators
 */
export const evolve = (s: OrganizationState.State): OrganizationState.State =>
  OrganizationState.guards.Unfounded(s) ? OrganizationState.Founded.make({ admins: 1 }) : s

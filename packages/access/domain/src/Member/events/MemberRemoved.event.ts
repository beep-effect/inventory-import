/**
 * One event of a member, and what it makes of the member.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import * as MemberState from "../Member.state.ts"

/**
 * A member was removed from their organization
 *
 * **Details**
 *
 * The member is marked and their events are kept. Who removed them, and the role they held, are recorded on the
 * organization's `LeaveCounted`, in the same decision.
 *
 * @see {@link evolve} for which identifiers survive removal
 * @category models
 */
export class Event extends Domain.Event(
  "MemberRemoved",
  {},
  $I.named("MemberRemoved", { description: "A member was removed from their organization" })
) {
  static readonly is = S.is(this)
}

/**
 * What a member is after `MemberRemoved`: {@link MemberState.Removed}, keeping the ids they were in under.
 *
 * **Details**
 *
 * Only a member in {@link MemberState.In} can be removed.
 *
 * **Example** (Remove an editor)
 *
 * ```ts
 * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
 * import * as MemberState from "@inventory/access-domain/Member/Member.state"
 * import * as MemberRemoved from "@inventory/access-domain/Member/events/MemberRemoved.event"
 *
 * const editor = MemberState.In.make({
 *   organizationId: OrganizationId.make("org-1"),
 *   memberId: MemberId.make("m2"),
 *   userId: UserId.make("u2"),
 *   role: "editor"
 * })
 * MemberRemoved.Event.make({})._tag // => "MemberRemoved"
 * const removed = MemberRemoved.evolve(editor)
 *
 * MemberState.guards.Removed(removed) && removed.memberId // => MemberId.make("m2")
 * ```
 *
 * @see {@link Event} for the MemberRemoved event applied to the prior state
 * @category combinators
 */
export const evolve = (s: MemberState.State): MemberState.State =>
  MemberState.guards.In(s)
    ? MemberState.Removed.make({ organizationId: s.organizationId, memberId: s.memberId, userId: s.userId })
    : s

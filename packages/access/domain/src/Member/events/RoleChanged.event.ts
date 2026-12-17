/**
 * One event of a member, and what it makes of the member.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Role } from "@inventory/kernel/Role"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as MemberState from "../Member.state.ts"

/**
 * A member's role changed
 *
 * **Details**
 *
 * Who changed it is recorded on the organization's `RoleChangeCounted`, in the same decision.
 *
 * @see {@link evolve} for how a current member takes the new role
 * @category models
 */
export class Event extends Domain.Event(
  "RoleChanged",
  {
    role: Role.pipe(S.annotateKey({ description: "The member's role now" }))
  },
  $I.named("RoleChanged", { description: "A member's role changed" })
) {
  static readonly is = S.is(this)
}

/**
 * What a member is after `RoleChanged`: in, with the same ids and the new role.
 *
 * **Details**
 *
 * Only a member in the {@link MemberState.In} state takes the new role. Other states stay unchanged.
 *
 * **Example** (Make an editor an admin)
 *
 * ```ts
 * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
 * import * as MemberState from "@inventory/access-domain/Member/Member.state"
 * import * as RoleChanged from "@inventory/access-domain/Member/events/RoleChanged.event"
 *
 * const editor = MemberState.In.make({
 *   organizationId: OrganizationId.make("org-1"),
 *   memberId: MemberId.make("m2"),
 *   userId: UserId.make("u2"),
 *   role: "editor"
 * })
 * const admin = RoleChanged.evolve(editor, RoleChanged.Event.make({ role: "admin" }))
 *
 * MemberState.guards.In(admin) && admin.role // => "admin"
 * ```
 *
 * @see {@link Event} for the RoleChanged event applied to the prior state
 * @category combinators
 */
export const evolve = evolveBy((s: MemberState.State, e: Event): MemberState.State =>
  MemberState.guards.In(s)
    ? MemberState.In.make({
        organizationId: s.organizationId,
        memberId: s.memberId,
        userId: s.userId,
        role: e.role
      })
    : s
)

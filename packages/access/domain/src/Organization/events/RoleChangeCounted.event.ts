/**
 * One event of an organization, and what it makes of the organization.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as OrganizationState from "../Organization.state.ts"

/**
 * The fields of a change of role: whose, from which role to which, and by which admin.
 *
 * **Details**
 *
 * The event and the write `MemberRows` makes from it both carry these, so they are declared once.
 *
 * @category constants
 */
export const change = S.Struct({
  memberId: MemberId.pipe(S.annotateKey({ description: "The member whose role changed" })),
  from: Role.pipe(S.annotateKey({ description: "Their role before" })),
  to: Role.pipe(S.annotateKey({ description: "Their role after" })),
  by: MemberId.pipe(S.annotateKey({ description: "The admin who changed it" }))
}).fields

/**
 * A member's role changed, counted on their organization
 *
 * **Details**
 *
 * The organization counts its admins from it: `from` and `to` are the member's role before and after, and `by` is the
 * admin who changed it.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "RoleChangeCounted",
  change,
  $I.named("RoleChangeCounted", { description: "A member's role changed, counted on their organization" })
) {}

/**
 * What an organization is after `RoleChangeCounted`: its count of admins moved as the member's role did.
 *
 * **Details**
 *
 * Only a founded organization takes it.
 *
 * **Example** (Make an editor an admin)
 *
 * ```ts
 * import { MemberId } from "@inventory/kernel/Ids"
 * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
 * import * as RoleChangeCounted from "@inventory/access-domain/Organization/events/RoleChangeCounted.event"
 *
 * const after = RoleChangeCounted.evolve(
 *   OrganizationState.Founded.make({ admins: 1 }),
 *   RoleChangeCounted.Event.make({ memberId: MemberId.make("m2"), from: "editor", to: "admin", by: MemberId.make("m1") })
 * )
 *
 * OrganizationState.guards.Founded(after) && after.admins // => 2
 * ```
 *
 * @category combinators
 */
export const evolve = evolveBy((s: OrganizationState.State, e: Event): OrganizationState.State =>
  OrganizationState.guards.Founded(s)
    ? OrganizationState.Founded.make({
        // Written out, not through a helper: the prover reads the evolve as it is written.
        admins: s.admins + (e.to === "admin" ? 1 : 0) - (e.from === "admin" ? 1 : 0)
      })
    : s
)

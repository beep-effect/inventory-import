/**
 * One event of an organization, and what it makes of the organization.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as OrganizationState from "../Organization.state.ts"

/**
 * A person was added as a member, counted on their organization
 *
 * **Details**
 *
 * `userId` is the account that joined, so the member's row can be written from the organization's events alone;
 * `role` is the role they joined with, so the organization counts one admin more when it is admin; `by` is the admin
 * who added them.
 *
 * @see {@link evolve} for when joining increases the administrator count
 * @category models
 */
export class Event extends Domain.Event(
  "JoinCounted",
  {
    memberId: MemberId.pipe(S.annotateKey({ description: "The member added" })),
    userId: UserId.pipe(S.annotateKey({ description: "The account joined" })),
    role: Role.pipe(S.annotateKey({ description: "The role they joined with" })),
    by: MemberId.pipe(S.annotateKey({ description: "The admin who added them" }))
  },
  $I.named("JoinCounted", { description: "A person was added as a member, counted on their organization" })
) {
  static readonly is = S.is(this)
}

/**
 * What an organization is after `JoinCounted`: one admin more when the person added joined as an admin.
 *
 * **Details**
 *
 * The event applies only in the {@link OrganizationState.Founded} state. Otherwise the state stays unchanged.
 *
 * **Example** (Add an admin)
 *
 * ```ts
 * import { MemberId, UserId } from "@inventory/kernel/Ids"
 * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
 * import * as JoinCounted from "@inventory/access-domain/Organization/events/JoinCounted.event"
 *
 * const after = JoinCounted.evolve(
 *   OrganizationState.Founded.make({ admins: 1 }),
 *   JoinCounted.Event.make({
 *     memberId: MemberId.make("m2"),
 *     userId: UserId.make("u2"),
 *     role: "admin",
 *     by: MemberId.make("m1")
 *   })
 * )
 *
 * OrganizationState.guards.Founded(after) && after.admins // => 2
 * ```
 *
 * @see {@link Event} for the JoinCounted event applied to the prior state
 * @category combinators
 */
export const evolve = evolveBy((s: OrganizationState.State, e: Event): OrganizationState.State =>
  OrganizationState.guards.Founded(s)
    ? OrganizationState.Founded.make({
        // Written out, not through a helper: the prover reads the evolve as it is written.
        admins: s.admins + (e.role === "admin" ? 1 : 0)
      })
    : s
)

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
 * A member was removed, counted on their organization
 *
 * **Details**
 *
 * `role` is the role the member held when removed, so the organization counts one admin fewer when it was admin; `by`
 * is the admin who removed them.
 *
 * @see {@link evolve} for when leaving reduces the administrator count
 * @category models
 */
export class Event extends Domain.Event(
  "LeaveCounted",
  {
    memberId: MemberId.pipe(S.annotateKey({ description: "The member removed" })),
    role: Role.pipe(S.annotateKey({ description: "The role they held when removed" })),
    by: MemberId.pipe(S.annotateKey({ description: "The admin who removed them" }))
  },
  $I.named("LeaveCounted", { description: "A member was removed, counted on their organization" })
) {}

/**
 * What an organization is after `LeaveCounted`: one admin fewer when the member removed was an admin.
 *
 * **Details**
 *
 * The event applies only in the {@link OrganizationState.Founded} state. Otherwise the state stays unchanged.
 *
 * **Example** (Remove an admin)
 *
 * ```ts
 * import { MemberId } from "@inventory/kernel/Ids"
 * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
 * import * as LeaveCounted from "@inventory/access-domain/Organization/events/LeaveCounted.event"
 *
 * const after = LeaveCounted.evolve(
 *   OrganizationState.Founded.make({ admins: 2 }),
 *   LeaveCounted.Event.make({ memberId: MemberId.make("m3"), role: "admin", by: MemberId.make("m1") })
 * )
 *
 * OrganizationState.guards.Founded(after) && after.admins // => 1
 * ```
 *
 * @see {@link Event} for the LeaveCounted event applied to the prior state
 * @category combinators
 */
export const evolve = evolveBy((s: OrganizationState.State, e: Event): OrganizationState.State =>
  OrganizationState.guards.Founded(s)
    ? OrganizationState.Founded.make({ admins: e.role === "admin" ? s.admins - 1 : s.admins })
    : s
)

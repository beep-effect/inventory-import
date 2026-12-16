/**
 * One event of a member, and what it makes of the member.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { evolveBy } from "../../internal/evolveBy.ts"
import { $I } from "../../internal/identity.ts"
import * as MemberState from "../Member.state.ts"

/**
 * A person joined an organization as a member, with their account and their role
 *
 * **Details**
 *
 * Ids only: the person's name and email stay with their account, so nothing recorded here has to be erased.
 *
 * @see {@link evolve} for how joining records the account and initial role
 * @category models
 */
export class Event extends Domain.Event(
  "MemberJoined",
  {
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization they joined" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "Who they are there" })),
    userId: UserId.pipe(S.annotateKey({ description: "The account they sign in with" })),
    role: Role.pipe(S.annotateKey({ description: "The role they joined with" }))
  },
  $I.named("MemberJoined", {
    description: "A person joined an organization as a member, with their account and their role"
  })
) {}

/**
 * What a member is after `MemberJoined`: {@link MemberState.In}, with the event's ids and role.
 *
 * **Details**
 *
 * Only {@link MemberState.Absent} can transition on a join. Current and removed members stay unchanged.
 *
 * **Example** (Join as an admin)
 *
 * ```ts
 * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
 * import * as MemberState from "@inventory/access-domain/Member/Member.state"
 * import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
 *
 * const joined = MemberJoined.evolve(
 *   MemberState.Absent.make({}),
 *   MemberJoined.Event.make({
 *     organizationId: OrganizationId.make("org-1"),
 *     memberId: MemberId.make("m1"),
 *     userId: UserId.make("u1"),
 *     role: "admin"
 *   })
 * )
 *
 * MemberState.guards.In(joined) && joined.role // => "admin"
 * ```
 *
 * @see {@link Event} for the MemberJoined event applied to the prior state
 * @category combinators
 */
export const evolve = evolveBy((s: MemberState.State, e: Event): MemberState.State =>
  MemberState.guards.Absent(s)
    ? MemberState.In.make({
        organizationId: e.organizationId,
        memberId: e.memberId,
        userId: e.userId,
        role: e.role
      })
    : s
)

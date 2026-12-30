/**
 * Change a member's role: what its decision decides of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import * as RoleChanged from "../../Member/events/RoleChanged.event.ts"
import * as RoleChangeCounted from "../../Organization/events/RoleChangeCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import type { MemberReads, MembershipRefusal } from "../Membership.rejection.ts"
import {
  LastAdmin,
  NotPermitted,
  OperatorNotPermitted,
  OrganizationNotFounded,
  PersonNotFound,
  openMembership
} from "../Membership.rejection.ts"

/**
 * Change a member's role, as an admin of their organization
 *
 * **Details**
 *
 * `by` is the sender's own member id, so the decision can read the sender's record; it is refused unless it is the
 * person acting.
 *
 * @see {@link decide} for the checks that precede changing a role
 * @category models
 */
export class Command extends Domain.Command(
  "ChangeRole",
  {
    middleware: [Session],
    input: { organizationId: OrganizationId, memberId: MemberId, by: MemberId, role: Role },
    events: [RoleChanged.Event, RoleChangeCounted.Event],
    rejects: [NotPermitted, OperatorNotPermitted, OrganizationNotFounded, PersonNotFound, LastAdmin]
  },
  $I.named("ChangeRole", { description: "Change a member's role, as an admin of their organization" })
) {}

/**
 * Events recorded by `ChangeRole`.
 *
 * @see {@link Command} for the request that produces these events
 * @category models
 */
export type Decided = ReadonlyArray<
  Domain.Decision.Recorded<RoleChanged.Event> | Domain.Decision.Recorded<RoleChangeCounted.Event>
>

/**
 * Refusals returned by `ChangeRole`.
 *
 * @see {@link decide} for the order in which these refusals are checked
 * @category errors
 */
export type Refusal = MembershipRefusal | LastAdmin

/**
 * What `ChangingRole` decides of `ChangeRole`: the member's new role and the organization's count, or a refusal.
 *
 * **Details**
 *
 * It opens with {@link openMembership}, which refuses whoever may not change this member. The role the member holds
 * already records nothing. No one can demote the only admin ({@link LastAdmin}), even that admin. Otherwise
 * the member records {@link RoleChanged.Event} to set the new role. The organization records
 * {@link RoleChangeCounted.Event} to adjust its admin count and identify the sender.
 *
 * @see {@link Decided} for the events returned after changing a role
 * @see {@link Refusal} for the reasons the request can fail
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Make an editor an admin)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
   * import { Actor, CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
   * import * as MemberState from "@inventory/access-domain/Member/Member.state"
   * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
   * import { Command, decide } from "@inventory/access-domain/People/commands/ChangeRole.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 1,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Founded.make({ admins: 1 }))
   * const member = read("org-1/m2", "Member/org-1/m2", MemberState.In.make({ organizationId, memberId: MemberId.make("m2"), userId: UserId.make("u2"), role: "editor" }))
   * const sender = read("org-1/m1", "Member/org-1/m1", MemberState.In.make({ organizationId, memberId: MemberId.make("m1"), userId: UserId.make("u1"), role: "admin" }))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1"), role: "admin" })
   * const recorded = decide(command)({ organization, member, sender }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "RoleChanged"
   * recorded[1]?.event._tag // => "RoleChangeCounted"
   * ```
   */
  (cmd: Command): (self: MemberReads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Make an editor an admin)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
   * import { Actor, CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
   * import * as MemberState from "@inventory/access-domain/Member/Member.state"
   * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
   * import { Command, decide } from "@inventory/access-domain/People/commands/ChangeRole.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 1,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Founded.make({ admins: 1 }))
   * const member = read("org-1/m2", "Member/org-1/m2", MemberState.In.make({ organizationId, memberId: MemberId.make("m2"), userId: UserId.make("u2"), role: "editor" }))
   * const sender = read("org-1/m1", "Member/org-1/m1", MemberState.In.make({ organizationId, memberId: MemberId.make("m1"), userId: UserId.make("u1"), role: "admin" }))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1"), role: "admin" })
   * const recorded = decide({ organization, member, sender }, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "RoleChanged"
   * recorded[1]?.event._tag // => "RoleChangeCounted"
   * ```
   */
  (self: MemberReads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("ChangingRole.decide")(function* (
    reads: MemberReads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const opened = yield* openMembership({ reads, command: cmd })
    if (opened.member.role === cmd.role) return []
    if (opened.member.role === "admin" && opened.organization.admins <= 1) return yield* LastAdmin.make({})
    return [
      reads.member.record(RoleChanged.Event.make({ role: cmd.role })),
      reads.organization.record(
        RoleChangeCounted.Event.make({ memberId: cmd.memberId, from: opened.member.role, to: cmd.role, by: cmd.by })
      )
    ]
  })
)

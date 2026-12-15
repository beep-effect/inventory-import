/**
 * Remove a member from their organization: what its decision decides of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import type { Member } from "../../Member/Member.aggregate.ts"
import * as MemberRemoved from "../../Member/events/MemberRemoved.event.ts"
import type { Organization } from "../../Organization/Organization.aggregate.ts"
import * as LeaveCounted from "../../Organization/events/LeaveCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import type { MembershipRefusal } from "../Membership.rejection.ts"
import {
  LastAdmin,
  NotPermitted,
  OperatorNotPermitted,
  openMembership,
  PersonNotFound
} from "../Membership.rejection.ts"

/**
 * Remove a member from their organization, as an admin of it
 *
 * **Details**
 *
 * The member is marked removed and their events are kept. `by` is the sender's own member id, so the decision can
 * read the sender's record; it is refused unless it is the person acting.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "RemoveMember",
  {
    middleware: [Session],
    input: { organizationId: OrganizationId, memberId: MemberId, by: MemberId },
    events: [MemberRemoved.Event, LeaveCounted.Event],
    rejects: [NotPermitted, OperatorNotPermitted, PersonNotFound, LastAdmin]
  },
  $I.named("RemoveMember", { description: "Remove a member from their organization, as an admin of it" })
) {}

/** What the decision reads for `RemoveMember`: the organization, the member removed, and the sender. */
type Reads = {
  readonly organization: Domain.Decision.Read<typeof Organization>
  readonly member: Domain.Decision.Read<typeof Member>
  readonly sender: Domain.Decision.Read<typeof Member>
}

/**
 * Events recorded by `RemoveMember`.
 *
 * @category models
 */
export type Decided = ReadonlyArray<
  Domain.Decision.Recorded<MemberRemoved.Event> | Domain.Decision.Recorded<LeaveCounted.Event>
>

/**
 * Refusals returned by `RemoveMember`.
 *
 * @category errors
 */
export type Refusal = MembershipRefusal | LastAdmin

/**
 * What `RemovingMember` decides of `RemoveMember`: the member marked removed and the organization's count, or a
 * refusal.
 *
 * **Details**
 *
 * It opens with `openMembership`, which refuses whoever may not change this member. The only admin is not removed
 * (`LastAdmin`), by another admin or by themselves. Otherwise the member records `MemberRemoved` and the organization
 * `LeaveCounted`, with the role the member held and the sender.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Remove an editor)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
   * import { Actor, CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
   * import * as MemberState from "@inventory/access-domain/Member/Member.state"
   * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
   * import { Command, decide } from "@inventory/access-domain/People/commands/RemoveMember.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 1,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Founded.make({ admins: 1 }))
   * const member = read("org-1/m2", "Member/org-1/m2", MemberState.In.make({ organizationId, memberId: MemberId.make("m2"), userId: UserId.make("u2"), role: "editor" }))
   * const sender = read("org-1/m1", "Member/org-1/m1", MemberState.In.make({ organizationId, memberId: MemberId.make("m1"), userId: UserId.make("u1"), role: "admin" }))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1") })
   * const recorded = decide(command)({ organization, member, sender }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "MemberRemoved"
   * recorded[1]?.event._tag // => "LeaveCounted"
   * ```
   */
  (cmd: Command): (self: Reads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Remove an editor)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
   * import { Actor, CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
   * import * as MemberState from "@inventory/access-domain/Member/Member.state"
   * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
   * import { Command, decide } from "@inventory/access-domain/People/commands/RemoveMember.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 1,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Founded.make({ admins: 1 }))
   * const member = read("org-1/m2", "Member/org-1/m2", MemberState.In.make({ organizationId, memberId: MemberId.make("m2"), userId: UserId.make("u2"), role: "editor" }))
   * const sender = read("org-1/m1", "Member/org-1/m1", MemberState.In.make({ organizationId, memberId: MemberId.make("m1"), userId: UserId.make("u1"), role: "admin" }))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1") })
   * const recorded = decide({ organization, member, sender }, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "MemberRemoved"
   * recorded[1]?.event._tag // => "LeaveCounted"
   * ```
   */
  (self: Reads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("RemovingMember.decide")(function* (
    { organization, member, sender }: Reads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const opened = yield* openMembership({
      organization: organization.state,
      member: member.state,
      sender: sender.state,
      command: cmd
    })
    if (opened.member.role === "admin" && opened.organization.admins <= 1) return yield* LastAdmin.make({})
    return [
      member.record(MemberRemoved.Event.make({})),
      organization.record(LeaveCounted.Event.make({ memberId: cmd.memberId, role: opened.member.role, by: cmd.by }))
    ]
  })
)

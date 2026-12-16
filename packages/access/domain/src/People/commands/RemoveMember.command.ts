/**
 * Remove a member from their organization: what its decision decides of it. The one thing not to break: the member's
 * account is released only by the member who holds it, so a removal never frees an account another member holds.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import * as MemberRemoved from "../../Member/events/MemberRemoved.event.ts"
import * as MemberAccountState from "../../MemberAccount/MemberAccount.state.ts"
import * as AccountReleased from "../../MemberAccount/events/AccountReleased.event.ts"
import * as LeaveCounted from "../../Organization/events/LeaveCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import type { ClaimReads, MembershipRefusal } from "../Membership.rejection.ts"
import {
  LastAdmin,
  NotPermitted,
  OperatorNotPermitted,
  PersonNotFound,
  openMembership
} from "../Membership.rejection.ts"

/**
 * Remove a member from their organization, as an admin of it
 *
 * **Details**
 *
 * The member is marked removed and their events are kept, and their account is released in the organization, so the
 * person can be added again later under a new member id. `userId` is the member's account, so the decision can read
 * its claim; it is refused unless it is the member's. `by` is the sender's own member id, so the decision can read the
 * sender's record; it is refused unless it is the person acting.
 *
 * @see {@link decide} for the checks that precede removing a member
 * @category models
 */
export class Command extends Domain.Command(
  "RemoveMember",
  {
    middleware: [Session],
    input: { organizationId: OrganizationId, memberId: MemberId, by: MemberId, userId: UserId },
    events: [MemberRemoved.Event, LeaveCounted.Event, AccountReleased.Event],
    rejects: [NotPermitted, OperatorNotPermitted, PersonNotFound, LastAdmin]
  },
  $I.named("RemoveMember", { description: "Remove a member from their organization, as an admin of it" })
) {}

/**
 * Events recorded by `RemoveMember`.
 *
 * @see {@link Command} for the request that produces these events
 * @category models
 */
export type Decided = ReadonlyArray<
  | Domain.Decision.Recorded<MemberRemoved.Event>
  | Domain.Decision.Recorded<LeaveCounted.Event>
  | Domain.Decision.Recorded<AccountReleased.Event>
>

/**
 * Refusals returned by `RemoveMember`.
 *
 * @see {@link decide} for the order in which these refusals are checked
 * @category errors
 */
export type Refusal = MembershipRefusal | LastAdmin

/**
 * What `RemovingMember` decides of `RemoveMember`: the member marked removed, the organization's count and the
 * account's claim released, or a refusal.
 *
 * **Details**
 *
 * It opens with `openMembership`, which refuses whoever may not change this member. An account that is not the
 * member's is not found (`PersonNotFound`), as a member who is not in is. The only admin is not removed (`LastAdmin`),
 * by another admin or by themselves. Otherwise the member records `MemberRemoved` and the organization `LeaveCounted`,
 * with the role the member held and the sender, and the account's claim `AccountReleased` when this member holds it: a
 * claim another member holds is left as it is.
 *
 * @see {@link Decided} for the events returned after removing a member
 * @see {@link Refusal} for the reasons the request can fail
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
   * import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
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
   * const claim = read("org-1/u2", "MemberAccount/org-1/u2", MemberAccountState.Held.make({ memberId: MemberId.make("m2") }))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1"), userId: UserId.make("u2") })
   * const recorded = decide(command)({ organization, member, sender, claim }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "MemberRemoved"
   * recorded[1]?.event._tag // => "LeaveCounted"
   * recorded[2]?.event._tag // => "AccountReleased"
   * ```
   */
  (cmd: Command): (self: ClaimReads) => Effect.Effect<Decided, Refusal, CurrentActor>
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
   * import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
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
   * const claim = read("org-1/u2", "MemberAccount/org-1/u2", MemberAccountState.Held.make({ memberId: MemberId.make("m2") }))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1"), userId: UserId.make("u2") })
   * const recorded = decide({ organization, member, sender, claim }, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "MemberRemoved"
   * recorded[1]?.event._tag // => "LeaveCounted"
   * recorded[2]?.event._tag // => "AccountReleased"
   * ```
   */
  (self: ClaimReads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("RemovingMember.decide")(function* (
    reads: ClaimReads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    const opened = yield* openMembership({ reads, command: cmd })
    if (opened.member.userId !== cmd.userId) return yield* PersonNotFound.make({})
    if (opened.member.role === "admin" && opened.organization.admins <= 1) return yield* LastAdmin.make({})
    const removed = [
      reads.member.record(MemberRemoved.Event.make({})),
      reads.organization.record(
        LeaveCounted.Event.make({ memberId: cmd.memberId, role: opened.member.role, by: cmd.by })
      )
    ]
    if (!MemberAccountState.guards.Held(reads.claim.state) || reads.claim.state.memberId !== cmd.memberId) {
      return removed
    }
    return [...removed, reads.claim.record(AccountReleased.Event.make({ memberId: cmd.memberId }))]
  })
)

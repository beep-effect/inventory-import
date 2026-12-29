/**
 * When adding an account to an organization, {@link decide} distinguishes three conflicts,
 * {@link AlreadyMember}, {@link AddedUnderAnotherId} and {@link MemberIdTaken}.
 * The one thing not to break: a member id names one account in one organization for good, and an account is in an
 * organization under one member id at a time, so an add never records on a member who joined or was removed under
 * that id, nor on an account another member holds.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual } from "effect/Function"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import type { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import * as MemberState from "../../Member/Member.state.ts"
import * as MemberJoined from "../../Member/events/MemberJoined.event.ts"
import * as MemberAccountState from "../../MemberAccount/MemberAccount.state.ts"
import * as AccountClaimed from "../../MemberAccount/events/AccountClaimed.event.ts"
import * as JoinCounted from "../../Organization/events/JoinCounted.event.ts"
import { $I } from "../../internal/identity.ts"
import type { ClaimReads, MembershipRefusal } from "../Membership.rejection.ts"
import {
  NotPermitted,
  OperatorNotPermitted,
  OrganizationNotFounded,
  PersonNotFound,
  openAdding
} from "../Membership.rejection.ts"

/**
 * The account is a member under this id already, with another role
 *
 * **Details**
 *
 * `memberId` is the member they are and `role` the role they hold, so the words can say it ("… is already in … as an
 * editor"). Nothing is changed: a change of role is `ChangeRole`, asked apart.
 *
 * @see {@link decide} for why repeating the same role does nothing and a different role raises this refusal
 * @category errors
 */
export class AlreadyMember extends Domain.Rejection(
  "AlreadyMember",
  {
    memberId: MemberId.pipe(S.annotateKey({ description: "The member they are" })),
    role: Role.pipe(S.annotateKey({ description: "The role they hold" }))
  },
  $I.named("AlreadyMember", {
    description: "The account is a member under this id already, with another role",
    httpApiStatus: 409
  })
) {
  /**
   * A conflict: one Warn line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
}

/**
 * The account is a member of this organization under another member id
 *
 * **Details**
 *
 * `memberId` is the member who holds the account there, so the add can be sent again under that id, which answers it
 * as the member stands, or `AlreadyMember` naming the role they hold. If that member is removed before the add is
 * sent again, the retry returns {@link MemberIdTaken}. The account can then be added under a fresh id.
 *
 * @see {@link AlreadyMember} for the case where the member ID matches but the role differs
 * @category errors
 */
export class AddedUnderAnotherId extends Domain.Rejection(
  "AddedUnderAnotherId",
  { memberId: MemberId.pipe(S.annotateKey({ description: "The member who holds the account here" })) },
  $I.named("AddedUnderAnotherId", {
    description: "The account is a member of this organization under another member id",
    httpApiStatus: 409
  })
) {
  /**
   * A conflict: one Warn line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
}

/**
 * The member id names another account, or a member who was removed
 *
 * **Details**
 *
 * An add under a member id no one joined under is never refused this. An add sent again under the id
 * `AddedUnderAnotherId` named is refused this when that member was removed in the meantime; the add is then sent once
 * more under a fresh id, which joins.
 *
 * @see {@link AddedUnderAnotherId} for the converse conflict where the account already has a different ID
 * @category errors
 */
export class MemberIdTaken extends Domain.Rejection(
  "MemberIdTaken",
  {},
  $I.named("MemberIdTaken", {
    description: "The member id names another account, or a member who was removed",
    httpApiStatus: 409
  })
) {
  /**
   * A conflict: one Warn line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
}

/**
 * Add an account to an organization with a role, as an admin of it
 *
 * **Details**
 *
 * `memberId` is the id the person is a member under, made by the add's handler for a person it has not found as a
 * member; `userId` is the account it found by the email typed. `by` is the sender's own member id, so the decision can
 * read the sender's record; it is refused unless it is the person acting.
 *
 * @see {@link decide} for the checks that precede adding a member
 * @category models
 */
export class Command extends Domain.Command(
  "AddMember",
  {
    middleware: [Session],
    input: { organizationId: OrganizationId, memberId: MemberId, by: MemberId, userId: UserId, role: Role },
    events: [MemberJoined.Event, JoinCounted.Event, AccountClaimed.Event],
    rejects: [
      NotPermitted,
      OperatorNotPermitted,
      OrganizationNotFounded,
      PersonNotFound,
      AlreadyMember,
      AddedUnderAnotherId,
      MemberIdTaken
    ]
  },
  $I.named("AddMember", { description: "Add an account to an organization with a role, as an admin of it" })
) {}

/**
 * Events recorded by `AddMember`.
 *
 * @see {@link Command} for the request that produces these events
 * @category models
 */
export type Decided = ReadonlyArray<
  | Domain.Decision.Recorded<MemberJoined.Event>
  | Domain.Decision.Recorded<JoinCounted.Event>
  | Domain.Decision.Recorded<AccountClaimed.Event>
>

/**
 * Refusals returned by `AddMember`.
 *
 * @see {@link decide} for the order in which these refusals are checked
 * @category errors
 */
export type Refusal = MembershipRefusal | AlreadyMember | AddedUnderAnotherId | MemberIdTaken

/**
 * What `AddingMember` decides of `AddMember`: the person joined, counted and their account claimed, nothing for the
 * same add again, or a refusal.
 *
 * **Details**
 *
 * {@link openAdding} checks who may add a member to this organization. If the member ID already belongs to
 * this account, requesting the same role records nothing. A different role returns {@link AlreadyMember}.
 * An ID that belongs to another account or a removed member returns {@link MemberIdTaken}. If the account
 * already belongs to the organization under a different ID, {@link AddedUnderAnotherId} supplies that ID.
 * Otherwise the member records `MemberJoined`, the organization `JoinCounted`, with the role asked and the sender, and
 * the account's claim `AccountClaimed`. A person removed can be added again: their claim was released, and the add is
 * under a new member id.
 *
 * @see {@link Decided} for the events returned after adding a member
 * @see {@link Refusal} for the reasons the request can fail
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Add an editor)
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
   * import { Command, decide } from "@inventory/access-domain/People/commands/AddMember.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 1,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Founded.make({ admins: 1 }))
   * const member = read("org-1/m2", "Member/org-1/m2", MemberState.Absent.make({}))
   * const sender = read("org-1/m1", "Member/org-1/m1", MemberState.In.make({ organizationId, memberId: MemberId.make("m1"), userId: UserId.make("u1"), role: "admin" }))
   * const claim = read("org-1/u2", "MemberAccount/org-1/u2", MemberAccountState.Free.make({}))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1"), userId: UserId.make("u2"), role: "editor" })
   * const recorded = decide(command)({ organization, member, sender, claim }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "MemberJoined"
   * recorded[1]?.event._tag // => "JoinCounted"
   * recorded[2]?.event._tag // => "AccountClaimed"
   * ```
   */
  (cmd: Command): (self: ClaimReads) => Effect.Effect<Decided, Refusal, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Add an editor)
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
   * import { Command, decide } from "@inventory/access-domain/People/commands/AddMember.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 1,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Founded.make({ admins: 1 }))
   * const member = read("org-1/m2", "Member/org-1/m2", MemberState.Absent.make({}))
   * const sender = read("org-1/m1", "Member/org-1/m1", MemberState.In.make({ organizationId, memberId: MemberId.make("m1"), userId: UserId.make("u1"), role: "admin" }))
   * const claim = read("org-1/u2", "MemberAccount/org-1/u2", MemberAccountState.Free.make({}))
   * const actor = Actor.make({ organizationId, memberId: MemberId.make("m1"), role: "admin", agent: O.none(), operator: "None" })
   * const command = Command.make({ organizationId, memberId: MemberId.make("m2"), by: MemberId.make("m1"), userId: UserId.make("u2"), role: "editor" })
   * const recorded = decide({ organization, member, sender, claim }, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "MemberJoined"
   * recorded[1]?.event._tag // => "JoinCounted"
   * recorded[2]?.event._tag // => "AccountClaimed"
   * ```
   */
  (self: ClaimReads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentActor>
} = dual(
  2,
  Effect.fn("AddingMember.decide")(function* (
    reads: ClaimReads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentActor> {
    yield* openAdding({ reads, command: cmd })
    if (MemberState.guards.In(reads.member.state)) {
      if (reads.member.state.userId !== cmd.userId) return yield* MemberIdTaken.make({})
      if (reads.member.state.role === cmd.role) return []
      return yield* AlreadyMember.make({ memberId: reads.member.state.memberId, role: reads.member.state.role })
    }
    if (MemberState.guards.Removed(reads.member.state)) return yield* MemberIdTaken.make({})
    if (MemberAccountState.guards.Held(reads.claim.state)) {
      return yield* AddedUnderAnotherId.make({ memberId: reads.claim.state.memberId })
    }
    return [
      reads.member.record(
        MemberJoined.Event.make({
          organizationId: cmd.organizationId,
          memberId: cmd.memberId,
          userId: cmd.userId,
          role: cmd.role
        })
      ),
      reads.organization.record(
        JoinCounted.Event.make({ memberId: cmd.memberId, role: cmd.role, userId: cmd.userId, by: cmd.by })
      ),
      reads.claim.record(AccountClaimed.Event.make({ memberId: cmd.memberId }))
    ]
  })
)

/**
 * Found an organization with its first admin: the rejections only it returns, and what its decision decides of it.
 * The one thing not to break: the first admin's account is claimed in the organization with the founding, so it is
 * never added there again under another member id.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual } from "effect/Function"
import type * as LogLevel from "effect/LogLevel"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"

import { AdminSession } from "../../Actor/AdminSession.middleware.ts"
import { CurrentOperator } from "../../Actor/Operator.context.ts"
import type { Member } from "../../Member/Member.aggregate.ts"
import * as MemberState from "../../Member/Member.state.ts"
import * as MemberJoined from "../../Member/events/MemberJoined.event.ts"
import type { MemberAccount } from "../../MemberAccount/MemberAccount.aggregate.ts"
import * as MemberAccountState from "../../MemberAccount/MemberAccount.state.ts"
import * as AccountClaimed from "../../MemberAccount/events/AccountClaimed.event.ts"
import type { Organization } from "../../Organization/Organization.aggregate.ts"
import * as OrganizationState from "../../Organization/Organization.state.ts"
import * as OrganizationFounded from "../../Organization/events/OrganizationFounded.event.ts"
import { OrganizationName } from "../../Organization/values/OrganizationName.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The organization was founded already, or its first admin is a member already
 *
 * **Details**
 *
 * A member already is a member record under the first admin's id, or the first admin's account held by a member of
 * the organization.
 *
 * @see {@link decide} for the organization, member and account checks that can each prevent founding
 * @category errors
 */
export class AlreadyFounded extends Domain.Rejection(
  "AlreadyFounded",
  {},
  $I.named("AlreadyFounded", {
    description: "The organization was founded already, or its first admin is a member already",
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
 * The operator may not found an organization with their own account as its first admin
 *
 * **Details**
 *
 * A named operator who is a member is refused every change of people, so an organization whose only admin is the
 * operator could never add, promote or remove anyone.
 *
 * @see {@link decide} for the identity check that runs before any record is read
 * @category errors
 */
export class FounderIsTheOperator extends Domain.Rejection(
  "FounderIsTheOperator",
  {},
  $I.named("FounderIsTheOperator", {
    description: "The operator may not found an organization with their own account as its first admin",
    httpApiStatus: 403
  })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * Found an organization under a name, with the account named as its first admin
 *
 * **Details**
 *
 * Only an operator sends it ({@link AdminSession}). `memberId` is the first admin's id in the organization.
 * `userId` names the account they sign in with, which is never the operator's own.
 *
 * @see {@link decide} for the checks that precede founding an organization
 * @category models
 */
export class Command extends Domain.Command(
  "FoundOrganization",
  {
    middleware: [AdminSession],
    input: { organizationId: OrganizationId, name: OrganizationName, memberId: MemberId, userId: UserId },
    events: [OrganizationFounded.Event, MemberJoined.Event, AccountClaimed.Event],
    rejects: [FounderIsTheOperator, AlreadyFounded]
  },
  $I.named("FoundOrganization", {
    description: "Found an organization under a name, with the account named as its first admin"
  })
) {}

/**
 * The decision reads the {@link Organization}, the first admin's {@link Member} record and the
 * {@link MemberAccount} claim for the account named in the {@link Command}.
 */
type Reads = {
  readonly organization: Domain.Decision.Read<typeof Organization>
  readonly founder: Domain.Decision.Read<typeof Member>
  readonly claim: Domain.Decision.Read<typeof MemberAccount>
}

/**
 * Events recorded by `FoundOrganization`.
 *
 * @see {@link Command} for the request that produces these events
 * @category models
 */
export type Decided = ReadonlyArray<
  | Domain.Decision.Recorded<OrganizationFounded.Event>
  | Domain.Decision.Recorded<MemberJoined.Event>
  | Domain.Decision.Recorded<AccountClaimed.Event>
>

/**
 * Refusals returned by `FoundOrganization`.
 *
 * @see {@link decide} for the order in which these refusals are checked
 * @category errors
 */
export type Refusal = FounderIsTheOperator | AlreadyFounded

/**
 * What `Founding` decides of `FoundOrganization`: the organization founded, its first admin joined and their account
 * claimed, or a refusal.
 *
 * **Details**
 *
 * It refuses, in this order: a first admin whose account is the operator's own ({@link FounderIsTheOperator}); and an
 * organization founded already, a first admin who is a member already, or a first admin whose account a member of the
 * organization holds ({@link AlreadyFounded}). Who asks is judged before the record is read, so a refused operator
 * learns nothing about it. The organization then records `OrganizationFounded`, by the operator's own account, the first
 * admin `MemberJoined`, as an admin, and their account's claim `AccountClaimed`.
 *
 * @see {@link Decided} for the events returned after founding an organization
 * @see {@link Refusal} for the reasons the request can fail
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Found an organization)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
   * import { CurrentOperator, Operator } from "@inventory/access-domain/Actor/Operator.context"
   * import * as MemberState from "@inventory/access-domain/Member/Member.state"
   * import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
   * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
   * import { Command, decide } from "@inventory/access-domain/People/commands/FoundOrganization.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 0,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Unfounded.make({}))
   * const founder = read("org-1/m1", "Member/org-1/m1", MemberState.Absent.make({}))
   * const claim = read("org-1/u1", "MemberAccount/org-1/u1", MemberAccountState.Free.make({}))
   * const operator = Operator.make({ userId: UserId.make("u-op") })
   * const command = Command.make({ organizationId, name: "Prairie Supply", memberId: MemberId.make("m1"), userId: UserId.make("u1") })
   * const recorded = decide(command)({ organization, founder, claim }).pipe(Effect.provideService(CurrentOperator, operator), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "OrganizationFounded"
   * recorded[1]?.event._tag // => "MemberJoined"
   * recorded[2]?.event._tag // => "AccountClaimed"
   * ```
   */
  (cmd: Command): (self: Reads) => Effect.Effect<Decided, Refusal, CurrentOperator>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Found an organization)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
   * import { CurrentOperator, Operator } from "@inventory/access-domain/Actor/Operator.context"
   * import * as MemberState from "@inventory/access-domain/Member/Member.state"
   * import * as MemberAccountState from "@inventory/access-domain/MemberAccount/MemberAccount.state"
   * import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
   * import { Command, decide } from "@inventory/access-domain/People/commands/FoundOrganization.command"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const read = <I extends string, S>(id: I, stream: string, state: S) => ({ id, stream, state, version: 0,
   *   record: <E>(event: E) => Decision.recorded(stream, event)
   * })
   * const organization = read(organizationId, "Organization/org-1", OrganizationState.Unfounded.make({}))
   * const founder = read("org-1/m1", "Member/org-1/m1", MemberState.Absent.make({}))
   * const claim = read("org-1/u1", "MemberAccount/org-1/u1", MemberAccountState.Free.make({}))
   * const operator = Operator.make({ userId: UserId.make("u-op") })
   * const command = Command.make({ organizationId, name: "Prairie Supply", memberId: MemberId.make("m1"), userId: UserId.make("u1") })
   * const recorded = decide({ organization, founder, claim }, command).pipe(Effect.provideService(CurrentOperator, operator), Effect.runSync)
   *
   * recorded[0]?.event._tag // => "OrganizationFounded"
   * recorded[1]?.event._tag // => "MemberJoined"
   * recorded[2]?.event._tag // => "AccountClaimed"
   * ```
   */
  (self: Reads, cmd: Command): Effect.Effect<Decided, Refusal, CurrentOperator>
} = dual(
  2,
  Effect.fn("Founding.decide")(function* (
    { organization, founder, claim }: Reads,
    cmd: Command
  ): Effect.fn.Return<Decided, Refusal, CurrentOperator> {
    const operator = yield* CurrentOperator
    if (cmd.userId === operator.userId) return yield* FounderIsTheOperator.make({})
    if (
      !OrganizationState.guards.Unfounded(organization.state) ||
      !MemberState.guards.Absent(founder.state) ||
      !MemberAccountState.guards.Free(claim.state)
    ) {
      return yield* AlreadyFounded.make({})
    }
    return [
      organization.record(
        OrganizationFounded.Event.make({
          name: cmd.name,
          founder: cmd.memberId,
          account: cmd.userId,
          by: operator.userId
        })
      ),
      founder.record(
        MemberJoined.Event.make({
          organizationId: cmd.organizationId,
          memberId: cmd.memberId,
          userId: cmd.userId,
          role: "admin"
        })
      ),
      claim.record(AccountClaimed.Event.make({ memberId: cmd.memberId }))
    ]
  })
)

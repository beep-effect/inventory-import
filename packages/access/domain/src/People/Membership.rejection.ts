/**
 * The rejections the member commands return (`AddMember`, `ChangeRole`, `RemoveMember`), and how their decide opens
 * ({@link openAdding}, {@link openMembership}). The one thing not to break: every refusal is asked before anything
 * is recorded, in one order, so a member's record is never told to someone who may not change it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { CurrentActor } from "../Actor/Actor.context.ts"
import type { Member } from "../Member/Member.aggregate.ts"
import * as MemberState from "../Member/Member.state.ts"
import type { MemberAccount } from "../MemberAccount/MemberAccount.aggregate.ts"
import type { Organization } from "../Organization/Organization.aggregate.ts"
import * as OrganizationState from "../Organization/Organization.state.ts"
import { $I } from "../internal/identity.ts"

/**
 * The person may not change members
 *
 * **Details**
 *
 * `required` is the lowest role that may do it. `held` is the role the refusing check read: the session's when the
 * session is not an admin's, carries an agent or names another member as the sender, and the record's (`none` when the
 * record holds them as no member) when the record no longer holds the sender as an admin, so the words can say which.
 *
 * @see {@link MemberState.HeldRole} for the role recorded for the requesting member
 * @category errors
 */
export class NotPermitted extends Domain.Rejection(
  "NotPermitted",
  {
    required: Role.pipe(S.annotateKey({ description: "The lowest role that may do this" })),
    held: MemberState.HeldRole.pipe(S.annotateKey({ description: "The role the refusing check read" }))
  },
  $I.named("NotPermitted", { description: "The person may not change members", httpApiStatus: 403 })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * An operator may not change members
 *
 * **Details**
 *
 * Refused alike for an operator acting as a member and for a named operator signed in under their own membership, as
 * the People handlers refuse both today.
 *
 * @see {@link CurrentActor} for the session checked for operator presence
 * @category errors
 */
export class OperatorNotPermitted extends Domain.Rejection(
  "OperatorNotPermitted",
  {},
  $I.named("OperatorNotPermitted", { description: "An operator may not change members", httpApiStatus: 403 })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * No member with this id is in the person's organization
 *
 * **Details**
 *
 * The member never joined, was removed, or is another organization's. All are answered alike, so nothing is told to
 * whoever names an id that is not theirs.
 *
 * @see {@link MemberState.State} for the distinction between absent and removed members
 * @category errors
 */
export class PersonNotFound extends Domain.Rejection(
  "PersonNotFound",
  {},
  $I.named("PersonNotFound", {
    description: "No member with this id is in the person's organization",
    httpApiStatus: 404
  })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * Nobody has set up the organization on the model yet
 *
 * **Details**
 *
 * An operator founds an organization with the people it already has. Until then the record holds none of its people,
 * so nothing is said of the member the command names: they may well be in the organization.
 *
 * @see {@link OrganizationState.Founded} for the state a change of members needs
 * @category errors
 */
export class OrganizationNotFounded extends Domain.Rejection(
  "OrganizationNotFounded",
  {},
  $I.named("OrganizationNotFounded", {
    description: "Nobody has set up the organization on the model yet",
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
 * The organization would be left with no admin
 *
 * **Details**
 *
 * The only admin is neither demoted nor removed, by another member or by themselves.
 *
 * @see {@link OrganizationState.AnOrganizationKeepsAnAdmin} for the invariant a change must preserve
 * @category errors
 */
export class LastAdmin extends Domain.Rejection(
  "LastAdmin",
  {},
  $I.named("LastAdmin", { description: "The organization would be left with no admin", httpApiStatus: 409 })
) {
  /**
   * A conflict: one Warn line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Warn"
}

/**
 * What {@link openMembership} and {@link openAdding} refuse.
 *
 * @see {@link openMembership} for the order in which membership checks can fail
 * @category errors
 */
export type MembershipRefusal = NotPermitted | OperatorNotPermitted | OrganizationNotFounded | PersonNotFound

/**
 * A member command reads the {@link Organization} and two {@link Member} records for the target and sender, keyed
 * `<organizationId>/<memberId>`.
 *
 * @category models
 */
export type MemberReads = {
  readonly organization: Domain.Decision.Read<typeof Organization>
  readonly member: Domain.Decision.Read<typeof Member>
  readonly sender: Domain.Decision.Read<typeof Member>
}

/**
 * An add or removal also reads the {@link MemberAccount} claim for the member's account in
 * the organization, keyed `<organizationId>/<userId>`.
 *
 * @see {@link MemberReads} for the reads shared with changes to existing members
 * @category models
 */
export type ClaimReads = MemberReads & { readonly claim: Domain.Decision.Read<typeof MemberAccount> }

/** What a member command's decide opens on: what its decision read, and the command's organization and sender. */
type Opening = {
  readonly reads: MemberReads
  readonly command: { readonly organizationId: OrganizationId; readonly by: MemberId }
}

/** What a member command's decide goes on with: the organization founded, and the member in. */
type Opened = { readonly organization: OrganizationState.Founded; readonly member: MemberState.In }

/**
 * Refuse a session that may not change members: an operator of either kind, a session that is not an admin's or
 * carries an agent, a sender that is not the person acting, and another organization.
 */
const openSession = Effect.fn("Membership.openSession")(function* (
  command: Opening["command"]
): Effect.fn.Return<void, MembershipRefusal, CurrentActor> {
  const actor = yield* CurrentActor
  if (actor.operator !== "None") return yield* OperatorNotPermitted.make({})
  if (actor.role !== "admin" || O.isSome(actor.agent)) {
    return yield* NotPermitted.make({ required: "admin", held: actor.role })
  }
  if (actor.memberId !== command.by) return yield* NotPermitted.make({ required: "admin", held: actor.role })
  if (actor.organizationId !== command.organizationId) return yield* PersonNotFound.make({})
})

/**
 * Refuse what the record does not allow of the sender: an organization not founded, and a sender the record does not
 * hold as an admin who is in.
 */
const openSender = Effect.fn("Membership.openSender")(function* ({
  organization,
  sender
}: Pick<MemberReads, "organization" | "sender">): Effect.fn.Return<OrganizationState.Founded, MembershipRefusal> {
  if (!OrganizationState.guards.Founded(organization.state)) return yield* OrganizationNotFounded.make({})
  if (!MemberState.isAdminIn(sender.state)) {
    return yield* NotPermitted.make({ required: "admin", held: MemberState.roleHeld(sender.state) })
  }
  return organization.state
})

/**
 * Refuse what the record does not allow: an organization not founded, a sender the record does not hold as an admin
 * who is in, and a member who is not in.
 */
const openRecords = Effect.fn("Membership.openRecords")(function* ({
  organization,
  member,
  sender
}: MemberReads): Effect.fn.Return<Opened, MembershipRefusal> {
  const founded = yield* openSender({ organization, sender })
  if (!MemberState.guards.In(member.state)) return yield* PersonNotFound.make({})
  return { organization: founded, member: member.state }
})

/**
 * Open a member command's decide: read who acts and refuse whoever may not change this member.
 *
 * **Details**
 *
 * It refuses, in this order: an operator of either kind ({@link OperatorNotPermitted}); a session that is not an
 * admin's or carries an agent ({@link NotPermitted}, holding the session's role); a sender that is not the person
 * acting ({@link NotPermitted}); another organization ({@link PersonNotFound}); one not founded
 * ({@link OrganizationNotFounded}); a sender the record does not hold as an admin who is in ({@link NotPermitted},
 * holding the record's role); and a member who is not in ({@link PersonNotFound}). The session is asked first, then the
 * record, and the sender before the member, so two admins demoting each other at once refuse the second as no longer an
 * admin.
 *
 * @see {@link openAdding} for the checks that stop before looking up the target member
 * @see {@link NotPermitted} for the authorization failure that precedes a target lookup
 * @category programs
 */
export const openMembership = Effect.fn("Membership.openMembership")(function* ({
  reads,
  command
}: Opening): Effect.fn.Return<Opened, MembershipRefusal, CurrentActor> {
  yield* openSession(command)
  return yield* openRecords(reads)
})

/**
 * Open the decide of an add: read who acts and refuse whoever may not add a member to this organization.
 *
 * **Details**
 *
 * It refuses as {@link openMembership} does, in the same order, up to the member: an operator of either kind
 * ({@link OperatorNotPermitted}); a session that is not an admin's or carries an agent ({@link NotPermitted},
 * holding the session's role); a sender that is not the person acting ({@link NotPermitted}); another organization
 * ({@link PersonNotFound}); one not founded ({@link OrganizationNotFounded}); and a sender the record does not hold as
 * an admin who is in ({@link NotPermitted}, holding the record's role). The member added is not asked here: who they
 * are is the add's own decision.
 *
 * @see {@link openMembership} for the corresponding checks on an existing membership
 * @category programs
 */
export const openAdding = Effect.fn("Membership.openAdding")(function* ({
  reads,
  command
}: Opening): Effect.fn.Return<OrganizationState.Founded, MembershipRefusal, CurrentActor> {
  yield* openSession(command)
  return yield* openSender(reads)
})

/**
 * The rejections both member commands return (`ChangeRole`, `RemoveMember`), and how their decide opens
 * (`openMembership`). The one thing not to break: every refusal is asked before anything is recorded, in one order, so
 * a member's record is never told to someone who may not change it.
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
import * as MemberState from "../Member/Member.state.ts"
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
 * The organization would be left with no admin
 *
 * **Details**
 *
 * The only admin is neither demoted nor removed, by another member or by themselves.
 *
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
 * What `openMembership` refuses.
 *
 * @category errors
 */
export type MembershipRefusal = NotPermitted | OperatorNotPermitted | PersonNotFound

/** What a member command's decide opens on: the organization, the member and the sender it read, and the command. */
type Opening = {
  readonly organization: OrganizationState.State
  readonly member: MemberState.State
  readonly sender: MemberState.State
  readonly command: { readonly organizationId: OrganizationId; readonly by: MemberId }
}

/** What a member command's decide goes on with: the organization founded, and the member in. */
type Opened = { readonly organization: OrganizationState.Founded; readonly member: MemberState.In }

/**
 * Open a member command's decide: read who acts and refuse whoever may not change this member.
 *
 * **Details**
 *
 * It refuses, in this order: an operator of either kind (`OperatorNotPermitted`); a session that is not an admin's or
 * carries an agent (`NotPermitted`, holding the session's role); a sender that is not the person acting
 * (`NotPermitted`); another organization or one not founded (`PersonNotFound`); a sender the record does not hold as
 * an admin who is in (`NotPermitted`, holding the record's role); and a member who is not in (`PersonNotFound`). The
 * sender is checked before the member, so two admins demoting each other at once refuse the second as no longer an
 * admin.
 *
 * @category programs
 */
export const openMembership = Effect.fn("Membership.openMembership")(function* ({
  organization,
  member,
  sender,
  command
}: Opening): Effect.fn.Return<Opened, MembershipRefusal, CurrentActor> {
  const actor = yield* CurrentActor
  if (actor.operator !== "None") return yield* OperatorNotPermitted.make({})
  if (actor.role !== "admin" || O.isSome(actor.agent)) {
    return yield* NotPermitted.make({ required: "admin", held: actor.role })
  }
  if (actor.memberId !== command.by) return yield* NotPermitted.make({ required: "admin", held: actor.role })
  if (!OrganizationState.guards.Founded(organization) || actor.organizationId !== command.organizationId) {
    return yield* PersonNotFound.make({})
  }
  if (!MemberState.isAdminIn(sender)) {
    return yield* NotPermitted.make({ required: "admin", held: MemberState.roleHeld(sender) })
  }
  if (!MemberState.guards.In(member)) return yield* PersonNotFound.make({})
  return { organization, member }
})

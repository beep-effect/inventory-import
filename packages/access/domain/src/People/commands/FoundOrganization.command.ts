/**
 * Found an organization with its first admin: the rejection only it returns, and what its decision decides of it.
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"

import { AdminSession } from "../../Actor/AdminSession.middleware.ts"
import * as MemberJoined from "../../Member/events/MemberJoined.event.ts"
import * as OrganizationFounded from "../../Organization/events/OrganizationFounded.event.ts"
import { OrganizationName } from "../../Organization/values/OrganizationName.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The organization was founded already, or its first admin is a member already
 *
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
 * Found an organization under a name, with the account named as its first admin
 *
 * **Details**
 *
 * Only an operator sends it (`AdminSession`). `memberId` is the first admin's id in the organization and `userId` the
 * account they sign in with.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "FoundOrganization",
  {
    middleware: [AdminSession],
    input: { organizationId: OrganizationId, name: OrganizationName, memberId: MemberId, userId: UserId },
    events: [OrganizationFounded.Event, MemberJoined.Event],
    rejects: [AlreadyFounded]
  },
  $I.named("FoundOrganization", {
    description: "Found an organization under a name, with the account named as its first admin"
  })
) {}

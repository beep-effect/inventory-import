/**
 * Dana's linked membership ({@link danaMembership}) and Better Auth session ({@link danaSession}) for the host's
 * session tests.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { AuthEmail, AuthOrganizationId, AuthSession, AuthUserId } from "@beep/better-auth/BetterAuthSession"

import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

export const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

export const danaAccount = { userId: "usr_mem_dana", name: dana.name, email: "dana@example.com" }

export const danaMembership = MemoryMembership.make({
  member: dana,
  link: MembershipLink.cases.Linked.make({ userId: UserId.make(danaAccount.userId) }),
  joinedAt: O.none()
})

/** The expiry Better Auth gives a new session at the test clock's epoch. */
export const sevenDayExpiry = DateTime.makeUnsafe("1970-01-08T00:00:00.000Z")

/** Dana's {@link AuthSession}, ending at `expiresAt`. */
export const danaSession = (expiresAt: DateTime.Utc) =>
  AuthSession.make({
    userId: AuthUserId.make(danaAccount.userId),
    email: Result.getOrThrow(AuthEmail.decodeResult(danaAccount.email)),
    activeOrganizationId: O.some(AuthOrganizationId.make(dana.organizationId)),
    expiresAt
  })

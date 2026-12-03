/**
 * Dana's linked membership and Better Auth session for the host's session tests.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { AuthEmail, AuthOrganizationId, AuthSession, AuthUserId } from "@beep/better-auth/BetterAuthSession"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { MembershipLink, MemoryMembership } from "@inventory/access-domain/Access.memory"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

/** An address as `AccountEmail` decodes it (trimmed, lower case), for a fixture built outside an Effect. */
export const accountEmail = (text: string): AccountEmail => Effect.runSync(S.decodeEffect(AccountEmail)(text))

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
  link: MembershipLink.cases.linked.make({ userId: UserId.make(danaAccount.userId) }),
  joinedAt: O.none()
})

/** The expiry Better Auth gives a new session at the test clock's epoch. */
export const sevenDayExpiry = DateTime.makeUnsafe("1970-01-08T00:00:00.000Z")

/** Dana's session, ending at `expiresAt`. */
export const danaSession = (expiresAt: DateTime.Utc) =>
  AuthSession.make({
    userId: AuthUserId.make(danaAccount.userId),
    email: Effect.runSync(S.decodeEffect(AuthEmail)(danaAccount.email)),
    activeOrganizationId: O.some(AuthOrganizationId.make(dana.organizationId)),
    expiresAt
  })

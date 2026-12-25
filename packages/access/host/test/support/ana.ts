/**
 * Ana, the member the MCP grant tests sign in as: her account ({@link ana}), a seat ({@link membership}), and the
 * reason for a denied listing ({@link refusal}).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { listGrantedItems } from "@inventory/access-host/McpItems"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

export const ana = { id: "user_ana", email: "ana@example.test", password: "ana-long-password" }

/** A {@link MemoryMembership} for {@link ana} as editor in one organization. */
export const membership = (seat: {
  readonly id: string
  readonly organizationId: string
  readonly organizationName: string
}) =>
  MemoryMembership.make({
    member: Member.make({
      id: MemberId.make(seat.id),
      name: "Ana",
      role: "editor",
      organizationId: OrganizationId.make(seat.organizationId),
      organizationName: seat.organizationName
    }),
    link: MembershipLink.cases.Linked.make({ userId: UserId.make(ana.id) }),
    joinedAt: O.none()
  })

/** Ask {@link listGrantedItems} for Ana's items in one organization, with or without her consent. */
export const ask = (grant: { readonly organizationId: string; readonly consent: boolean }) =>
  listGrantedItems({ consent: grant.consent, userId: ana.id, email: ana.email, organizationId: grant.organizationId })

/** Why {@link ask} refuses a grant, or "Listed" when it is not. */
export const refusal = (grant: { readonly organizationId: string; readonly consent: boolean }) =>
  ask(grant).pipe(
    Effect.as("Listed"),
    Effect.catchTag("McpRefused", (refused) => Effect.succeed(refused.reason))
  )

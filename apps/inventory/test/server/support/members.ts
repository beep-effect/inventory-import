/**
 * The members the server tests act as, each built once: Dana, an admin, Marcus, an editor, and Priya, a viewer, all of the seeded
 * organization Example Works, and Tom, an editor of the other seeded organization (seeds/organizations.sql).
 *
 * @packageDocumentation
 */

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

/** Dana Whitfield, an admin of Example Works (test). */
export const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** Priya Nair, a viewer of Example Works (test). */
export const priya = Member.make({
  id: MemberId.make("mem_priya"),
  name: "Priya Nair",
  role: "viewer",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** Marcus Oyelaran, an editor of Example Works (test). */
export const marcus = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** Tom Becker, an editor of Sample Supply Co. (test), the other organization. */
export const tom = Member.make({
  id: MemberId.make("mem_tom"),
  name: "Tom Becker",
  role: "editor",
  organizationId: OrganizationId.make("org_northline"),
  organizationName: "Sample Supply Co. (test)"
})

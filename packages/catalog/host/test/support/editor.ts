/**
 * The person the catalog's fixtures belong to, apart from the database that holds them: a test of the in-memory stores
 * takes the editor and opens no database.
 *
 * @packageDocumentation
 */

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

/** The seeded editor who owns the catalog fixtures. */
export const editor = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

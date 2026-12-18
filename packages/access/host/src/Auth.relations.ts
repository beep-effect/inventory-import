/**
 * The relations of Better Auth's tables, for its Drizzle adapter's joins: the same keys and joins Better Auth's own
 * schema generator writes for this configuration (its relations-v2 output), over our tables. Our own queries read no
 * relation: they join explicitly, with Drizzle's core builders.
 *
 * **Details**
 *
 * The rule not to break: a relation's key in {@link authJoins} is the name Better Auth asks for (`sessions`,
 * `members`, `user`, `organization`), because the adapter finds a join by that key.
 *
 * @packageDocumentation
 */

import { defineRelations } from "drizzle-orm"

import { account } from "./Account.table.ts"
import { invitation } from "./Invitation.table.ts"
import { member } from "./Member.table.ts"
import { operatorActivity } from "./OperatorActivity.table.ts"
import { organization } from "./Organization.table.ts"
import { organizationRole } from "./OrganizationRole.table.ts"
import { passkey } from "./Passkey.table.ts"
import { rateLimit } from "./RateLimit.table.ts"
import { session } from "./Session.table.ts"
import { team } from "./Team.table.ts"
import { teamMember } from "./TeamMember.table.ts"
import { user } from "./User.table.ts"
import { verification } from "./Verification.table.ts"
import { authJoins } from "./internal/authJoins.ts"

/**
 * Better Auth's tables, keyed by the model names its adapter uses.
 * {@link authRelations} adds the {@link passkey} table and defines the joins for the adapter.
 *
 * @category models
 */
export const authTables = {
  user,
  session,
  account,
  verification,
  organization,
  member,
  invitation,
  team,
  teamMember,
  organizationRole,
  rateLimit,
  operatorActivity
}

/**
 * The joins that {@link authJoins} defines over {@link authTables} and the {@link passkey} table for Better Auth:
 * a user's sessions, accounts, memberships and the invitations they sent; an organization's members and invitations;
 * and the one row each of those points back at.
 *
 * @category models
 */
export const authRelations = defineRelations({ ...authTables, passkey }, (r) => authJoins(r))

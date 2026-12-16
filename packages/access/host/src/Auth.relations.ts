/**
 * The relations of Better Auth's tables, for its Drizzle adapter's joins: the same keys and joins Better Auth's own
 * schema generator writes for this configuration (its relations-v2 output), over our tables. Our own queries read no
 * relation: they join explicitly, with Drizzle's core builders.
 *
 * **Details**
 *
 * The rule not to break: a relation's key is the name Better Auth asks for (`sessions`, `members`, `user`,
 * `organization`), because the adapter finds a join by that key.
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

/**
 * Better Auth's tables, keyed by the model name its adapter addresses each by.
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
 * The joins Better Auth's adapter reads: a user's sessions, accounts, memberships and the invitations they sent; an
 * organization's members and invitations; and the one row each of those points back at.
 *
 * @category models
 */
export const authRelations = defineRelations({ ...authTables, passkey }, (r) => ({
  user: {
    passkeys: r.many.passkey({ from: r.user.id, to: r.passkey.userId }),
    sessions: r.many.session({ from: r.user.id, to: r.session.userId }),
    accounts: r.many.account({ from: r.user.id, to: r.account.userId }),
    members: r.many.member({ from: r.user.id, to: r.member.userId }),
    invitations: r.many.invitation({ from: r.user.id, to: r.invitation.inviterId })
  },
  session: {
    user: r.one.user({ from: r.session.userId, to: r.user.id })
  },
  passkey: {
    user: r.one.user({ from: r.passkey.userId, to: r.user.id })
  },
  account: {
    user: r.one.user({ from: r.account.userId, to: r.user.id })
  },
  organization: {
    members: r.many.member({ from: r.organization.id, to: r.member.organizationId }),
    invitations: r.many.invitation({ from: r.organization.id, to: r.invitation.organizationId }),
    teams: r.many.team({ from: r.organization.id, to: r.team.organizationId })
  },
  team: {
    organization: r.one.organization({ from: r.team.organizationId, to: r.organization.id }),
    teamMember: r.many.teamMember({ from: r.team.id, to: r.teamMember.teamId })
  },
  teamMember: {
    team: r.one.team({ from: r.teamMember.teamId, to: r.team.id }),
    user: r.one.user({ from: r.teamMember.userId, to: r.user.id })
  },
  organizationRole: {
    organization: r.one.organization({ from: r.organizationRole.organizationId, to: r.organization.id })
  },
  member: {
    organization: r.one.organization({ from: r.member.organizationId, to: r.organization.id }),
    user: r.one.user({ from: r.member.userId, to: r.user.id })
  },
  invitation: {
    organization: r.one.organization({ from: r.invitation.organizationId, to: r.organization.id }),
    user: r.one.user({ from: r.invitation.inviterId, to: r.user.id })
  }
}))

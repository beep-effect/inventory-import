/**
 * The joins a team, a defined role and the organization's membership share. D1 and the PostgreSQL trial both read
 * these keys, which are the names Better Auth's adapter looks up.
 *
 * @packageDocumentation
 */

import type { RelationsBuilder, Table } from "drizzle-orm"

type GroupSchema = {
  readonly user: Table
  readonly session: Table
  readonly account: Table
  readonly organization: Table
  readonly member: Table
  readonly invitation: Table
  readonly team: Table
  readonly teamMember: Table
  readonly organizationRole: Table
}

/**
 * Session, account, organization, team, membership, defined role, member and invitation joins.
 *
 * @category constructors
 */
export const groupRelations = <T extends GroupSchema>(r: RelationsBuilder<T>) => ({
  session: {
    user: r.one.user({ from: r.session.userId, to: r.user.id })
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
})

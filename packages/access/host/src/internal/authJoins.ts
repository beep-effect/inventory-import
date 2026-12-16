/**
 * Better Auth uses the same joins on D1 and PostgreSQL. Each builder supplies its own table columns.
 *
 * @packageDocumentation
 */

import type { Many, One, RelationsBuilderColumnBase } from "drizzle-orm"

interface Join {
  readonly from: RelationsBuilderColumnBase
  readonly to: RelationsBuilderColumnBase
}

type Columns<Table extends string, Keys extends string> = Readonly<Record<Keys, RelationsBuilderColumnBase<Table>>>

interface AuthJoins {
  readonly user: Columns<"user", "id">
  readonly session: Columns<"session", "userId">
  readonly passkey: Columns<"passkey", "userId">
  readonly account: Columns<"account", "userId">
  readonly organization: Columns<"organization", "id">
  readonly team: Columns<"team", "id" | "organizationId">
  readonly teamMember: Columns<"teamMember", "teamId" | "userId">
  readonly organizationRole: Columns<"organizationRole", "organizationId">
  readonly member: Columns<"member", "userId" | "organizationId">
  readonly invitation: Columns<"invitation", "inviterId" | "organizationId">
  readonly one: { readonly [K in "user" | "organization" | "team"]: (join: Join) => One<K, true> }
  readonly many: {
    readonly [K in "passkey" | "session" | "account" | "member" | "invitation" | "team" | "teamMember"]: (
      join: Join
    ) => Many<K>
  }
}

/**
 * The adapter follows these relation keys by name. The PostgreSQL trial adds its own plugin relations.
 *
 * @category constructors
 */
export const authJoins = (r: AuthJoins) => ({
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
})

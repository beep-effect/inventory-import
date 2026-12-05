/**
 * Teams and defined roles on D1, in the same membership tables Better Auth's organization plugin uses.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, isNull, sql } from "drizzle-orm"

import { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import {
  DefinedRoleRefused,
  GroupNotFound,
  TeamMemberRefused
} from "@inventory/access-contract/People/Groups.rejection"
import { DefinedRole, DefinedRoleGrant } from "@inventory/access-contract/People/values/DefinedRole.value"
import { DefinedRoleName, PluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { Team, TeamId } from "@inventory/access-contract/People/values/Team.value"
import type { GroupStoreShape } from "@inventory/access-domain/People/GroupStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import { grantBeforeBase, permissionsFitBase } from "@inventory/access-domain/People/PluginPermission.rules"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { DisplayName, Sentence } from "@inventory/kernel/Text"

import { activity } from "./Activity.table.ts"
import { member } from "./Member.table.ts"
import { organizationRole } from "./OrganizationRole.table.ts"
import { team } from "./Team.table.ts"
import { teamMember } from "./TeamMember.table.ts"
import { drizzleReads } from "./internal/reads.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const missing = (reason: string) => GroupNotFound.make({ reason: Sentence.make(reason) })
const refused = (reason: string) => DefinedRoleRefused.make({ reason: Sentence.make(reason) })

const TeamLine = S.Struct({
  id: TeamId,
  name: DisplayName,
  memberId: MemberId.pipe(S.OptionFromNullOr)
})

const RoleLine = S.Struct({
  role: DefinedRoleName,
  base: Role,
  permission: S.fromJsonString(PluginPermissions)
})

const GrantLine = S.Struct({
  memberId: MemberId,
  definedRole: DefinedRoleName
})

const MemberLine = S.Struct({
  id: MemberId,
  name: DisplayName,
  role: Role,
  userId: UserId.pipe(S.OptionFromNullOr)
})

/**
 * `GroupStore` over `team`, `teamMember`, `organizationRole` and `member.definedRole`.
 *
 * @category layers
 */
export const GroupStoreD1: Layer.Layer<GroupStore, never, D1 | D1Client.D1Client> = Layer.effect(
  GroupStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const { batch } = yield* D1
    const note = yield* Drizzle.statement({
      Request: S.Struct({
        line: Activity,
        fact: S.String
      }),
      Result: S.Array(S.Struct({ id: S.String })),
      build: ({ request: { line, fact }, db }) =>
        db
          .insert(activity)
          .values({
            id: line.id,
            organizationId: line.organizationId,
            actorId: line.actorId,
            actorName: line.actorName,
            action: line.action,
            detail: line.detail,
            createdAt: line.createdAt,
            fact
          })
          .returning({ id: activity.id })
    })
    const record = (input: { readonly line: Activity; readonly fact: ActivityFact }) =>
      S.encodeEffect(S.fromJsonString(ActivityFact))(input.fact).pipe(
        Effect.orDie,
        Effect.flatMap((fact) => batch([note({ line: input.line, fact })])),
        writeRefused("GroupStore.activity")
      )

    const teamLines = SqlSchema.findAll({
      Request: OrganizationId,
      Result: TeamLine,
      execute: (organization) =>
        query((db) =>
          db
            .select({ id: team.id, name: team.name, memberId: member.id })
            .from(team)
            .leftJoin(teamMember, eq(teamMember.teamId, team.id))
            .leftJoin(
              member,
              and(
                eq(member.userId, teamMember.userId),
                eq(member.organizationId, team.organizationId),
                isNull(member.removedAt)
              )
            )
            .where(eq(team.organizationId, organization))
            .orderBy(team.name, team.id, member.id)
        )
    })

    const listTeams: GroupStoreShape["listTeams"] = (organization) =>
      teamLines(organization).pipe(
        Effect.map((rows) => {
          const ids = A.dedupe(A.map(rows, (row) => row.id))
          return A.flatMap(ids, (id) => {
            const group = A.filter(rows, (row) => row.id === id)
            const first = A.head(group)
            if (O.isNone(first)) return []
            return [
              Team.make({
                id,
                name: first.value.name,
                members: A.flatMap(group, (row) =>
                  O.match(row.memberId, { onNone: () => [], onSome: (memberId) => [memberId] })
                )
              })
            ]
          })
        }),
        readRefused("GroupStore.listTeams")
      )

    const insertTeam = yield* Drizzle.statement({
      Request: S.Struct({ id: TeamId, organization: OrganizationId, name: DisplayName, at: S.DateTimeUtc }),
      Result: S.Array(S.Struct({ id: TeamId })),
      build: ({ request: r, db }) =>
        db
          .insert(team)
          .values({
            id: r.id,
            name: r.name,
            organizationId: r.organization,
            memberCount: 0,
            createdAt: DateTime.formatIso(r.at)
          })
          .returning({ id: team.id })
    })

    const createTeam: GroupStoreShape["createTeam"] = Effect.fn("GroupStore.createTeam")(function* (input) {
      const at = yield* DateTime.now
      yield* batch([insertTeam({ ...input, at })]).pipe(writeRefused("GroupStore.createTeam"))
      yield* record(input)
      return Team.make({ id: input.id, name: input.name, members: [] })
    })

    const rename = yield* Drizzle.statement({
      Request: S.Struct({ id: TeamId, organization: OrganizationId, name: DisplayName, at: S.DateTimeUtc }),
      Result: S.Array(S.Struct({ id: TeamId })),
      build: ({ request: r, db }) =>
        db
          .update(team)
          .set({ name: r.name, updatedAt: DateTime.formatIso(r.at) })
          .where(and(eq(team.id, r.id), eq(team.organizationId, r.organization)))
          .returning({ id: team.id })
    })

    const renameTeam: GroupStoreShape["renameTeam"] = Effect.fn("GroupStore.renameTeam")(function* (input) {
      const at = yield* DateTime.now
      const [rows] = yield* batch([rename({ ...input, at })]).pipe(writeRefused("GroupStore.renameTeam"))
      if (rows.length === 0) return yield* missing("That team is not in this organization.")
      yield* record(input)
      return yield* listTeams(input.organization).pipe(
        Effect.flatMap((teams) =>
          Effect.fromOption(
            A.findFirst(teams, (one) => one.id === input.id),
            () => missing("That team is not in this organization.")
          )
        )
      )
    })

    const removeTeam = yield* Drizzle.statement({
      Request: S.Struct({ id: TeamId, organization: OrganizationId }),
      Result: S.Array(S.Struct({ id: TeamId })),
      build: ({ request: r, db }) =>
        db
          .delete(team)
          .where(and(eq(team.id, r.id), eq(team.organizationId, r.organization)))
          .returning({ id: team.id })
    })

    const deleteTeam: GroupStoreShape["deleteTeam"] = Effect.fn("GroupStore.deleteTeam")(function* (input) {
      const [rows] = yield* batch([removeTeam(input)]).pipe(writeRefused("GroupStore.deleteTeam"))
      if (rows.length === 0) return yield* missing("That team is not in this organization.")
      yield* record(input)
    })

    const findMember = SqlSchema.findOneOption({
      Request: S.Struct({ organization: OrganizationId, member: MemberId }),
      Result: MemberLine,
      execute: ({ organization, member: memberId }) =>
        query((db) =>
          db
            .select({ id: member.id, name: member.name, role: member.role, userId: member.userId })
            .from(member)
            .where(and(eq(member.organizationId, organization), eq(member.id, memberId), isNull(member.removedAt)))
        )
    })

    const insertMember = yield* Drizzle.statement({
      Request: S.Struct({
        id: S.String,
        teamId: TeamId,
        userId: UserId,
        key: S.String,
        at: S.DateTimeUtc
      }),
      Result: S.Array(S.Struct({ id: S.String })),
      build: ({ request: r, db }) =>
        db
          .insert(teamMember)
          .values({
            id: r.id,
            teamId: r.teamId,
            userId: r.userId,
            membershipKey: r.key,
            createdAt: DateTime.formatIso(r.at)
          })
          .onConflictDoNothing({ target: [teamMember.teamId, teamMember.userId] })
          .returning({ id: teamMember.id })
    })

    const addMember: GroupStoreShape["addMember"] = Effect.fn("GroupStore.addMember")(function* (input) {
      const found = yield* findMember({ organization: input.organization, member: input.member }).pipe(
        readRefused("GroupStore.addMember")
      )
      if (O.isNone(found)) return yield* missing("That person is not in this organization.")
      if (O.isNone(found.value.userId)) {
        return yield* TeamMemberRefused.make({
          reason: Sentence.make(`${found.value.name} has no sign-in account, so they cannot join a team.`)
        })
      }
      const at = yield* DateTime.now
      const userId = found.value.userId.value
      yield* batch([
        insertMember({
          id: `${input.id}_${userId}`,
          teamId: input.id,
          userId,
          key: `${input.id}:${userId}`,
          at
        })
      ]).pipe(writeRefused("GroupStore.addMember"))
      yield* record(input)
      return yield* listTeams(input.organization).pipe(
        Effect.flatMap((teams) =>
          Effect.fromOption(
            A.findFirst(teams, (one) => one.id === input.id),
            () => missing("That team is not in this organization.")
          )
        )
      )
    })

    const deleteMember = yield* Drizzle.statement({
      Request: S.Struct({ teamId: TeamId, userId: UserId }),
      Result: S.Array(S.Struct({ id: S.String })),
      build: ({ request: r, db }) =>
        db
          .delete(teamMember)
          .where(and(eq(teamMember.teamId, r.teamId), eq(teamMember.userId, r.userId)))
          .returning({ id: teamMember.id })
    })

    const removeMember: GroupStoreShape["removeMember"] = Effect.fn("GroupStore.removeMember")(function* (input) {
      const found = yield* findMember({ organization: input.organization, member: input.member }).pipe(
        readRefused("GroupStore.removeMember")
      )
      if (O.isSome(found) && O.isSome(found.value.userId)) {
        yield* batch([deleteMember({ teamId: input.id, userId: found.value.userId.value })]).pipe(
          writeRefused("GroupStore.removeMember")
        )
        yield* record(input)
      }
      return yield* listTeams(input.organization).pipe(
        Effect.flatMap((teams) =>
          Effect.fromOption(
            A.findFirst(teams, (one) => one.id === input.id),
            () => missing("That team is not in this organization.")
          )
        )
      )
    })

    const roleLines = SqlSchema.findAll({
      Request: OrganizationId,
      Result: RoleLine,
      execute: (organization) =>
        query((db) =>
          db
            .select({
              role: organizationRole.role,
              base: organizationRole.base,
              permission: organizationRole.permission
            })
            .from(organizationRole)
            .where(eq(organizationRole.organizationId, organization))
            .orderBy(organizationRole.role)
        )
    })

    const listRoles: GroupStoreShape["listRoles"] = (organization) =>
      roleLines(organization).pipe(
        Effect.map((rows) =>
          A.map(rows, (row) => DefinedRole.make({ name: row.role, base: row.base, permissions: row.permission }))
        ),
        readRefused("GroupStore.listRoles")
      )

    const insertRole = yield* Drizzle.statement({
      Request: S.Struct({
        id: S.String,
        organization: OrganizationId,
        name: DefinedRoleName,
        base: Role,
        permission: S.String,
        at: S.DateTimeUtc
      }),
      Result: S.Array(S.Struct({ id: S.String })),
      build: ({ request: r, db }) =>
        db
          .insert(organizationRole)
          .values({
            id: r.id,
            organizationId: r.organization,
            role: r.name,
            base: r.base,
            permission: r.permission,
            createdAt: DateTime.formatIso(r.at)
          })
          .onConflictDoNothing({ target: [organizationRole.organizationId, organizationRole.role] })
          .returning({ id: organizationRole.id })
    })

    const defineRole: GroupStoreShape["defineRole"] = Effect.fn("GroupStore.defineRole")(function* (input) {
      if (!permissionsFitBase({ base: input.role.base, permissions: input.role.permissions })) {
        return yield* refused(
          `A ${input.role.base} role can only keep permissions that ${input.role.base} already has.`
        )
      }
      const at = yield* DateTime.now
      const permission = yield* S.encodeEffect(S.fromJsonString(PluginPermissions))(
        PluginPermissions.make(input.role.permissions)
      ).pipe(Effect.mapError(() => refused("That role's permissions could not be stored.")))
      const [rows] = yield* batch([
        insertRole({
          id: input.id,
          organization: input.organization,
          name: input.role.name,
          base: input.role.base,
          permission,
          at
        })
      ]).pipe(writeRefused("GroupStore.defineRole"))
      if (rows.length === 0) {
        return yield* refused(`${input.role.name} is already a role in this organization.`)
      }
      return input.role
    })

    const grantLines = SqlSchema.findAll({
      Request: OrganizationId,
      Result: GrantLine,
      execute: (organization) =>
        query((db) =>
          db
            .select({ memberId: member.id, definedRole: member.definedRole })
            .from(member)
            .where(
              and(
                eq(member.organizationId, organization),
                isNull(member.removedAt),
                sql`${member.definedRole} is not null`
              )
            )
        )
    })

    const listGrants: GroupStoreShape["listGrants"] = (organization) =>
      grantLines(organization).pipe(
        Effect.map((rows) =>
          A.map(rows, (row) => DefinedRoleGrant.make({ memberId: row.memberId, name: row.definedRole }))
        ),
        readRefused("GroupStore.listGrants")
      )

    const writeGrant = yield* Drizzle.statement({
      Request: S.Struct({
        organization: OrganizationId,
        member: MemberId,
        name: S.NullOr(DefinedRoleName)
      }),
      Result: S.Array(S.Struct({ id: MemberId })),
      build: ({ request: r, db }) =>
        db
          .update(member)
          .set({ definedRole: r.name })
          .where(and(eq(member.organizationId, r.organization), eq(member.id, r.member), isNull(member.removedAt)))
          .returning({ id: member.id })
    })

    const grant: GroupStoreShape["grant"] = Effect.fn("GroupStore.grant")(function* (input) {
      const found = yield* findMember({ organization: input.organization, member: input.member }).pipe(
        readRefused("GroupStore.grant")
      )
      if (O.isNone(found)) return yield* missing("That person is not in this organization.")
      const roles = yield* listRoles(input.organization)
      const defined = A.findFirst(roles, (role) => role.name === input.name)
      if (O.isNone(defined)) return yield* missing("That role is not in this organization.")
      if (found.value.role !== defined.value.base) {
        return yield* refused(
          grantBeforeBase({
            person: found.value.name,
            role: found.value.role,
            defined: defined.value.name,
            base: defined.value.base
          })
        )
      }
      const [rows] = yield* batch([
        writeGrant({ organization: input.organization, member: input.member, name: input.name })
      ]).pipe(writeRefused("GroupStore.grant"))
      if (rows.length === 0) return yield* missing("That person is not in this organization.")
      yield* record(input)
      return DefinedRoleGrant.make({ memberId: input.member, name: input.name })
    })

    const revoke: GroupStoreShape["revoke"] = Effect.fn("GroupStore.revoke")(function* (input) {
      const holding = yield* listGrants(input.organization)
      if (!A.some(holding, (grant) => grant.memberId === input.member)) {
        return yield* missing("That person does not hold a defined role.")
      }
      yield* batch([writeGrant({ organization: input.organization, member: input.member, name: null })]).pipe(
        writeRefused("GroupStore.revoke")
      )
      yield* record(input)
    })

    return GroupStore.of({
      listTeams,
      createTeam,
      renameTeam,
      deleteTeam,
      addMember,
      removeMember,
      listRoles,
      defineRole,
      listGrants,
      grant,
      revoke
    })
  })
).pipe(Layer.provide(Drizzle.layer))

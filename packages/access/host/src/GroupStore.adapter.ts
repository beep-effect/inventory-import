/**
 * {@link GroupStoreD1} implements {@link GroupStore} using the membership tables shared with Better Auth's
 * organization plugin. Reads use the {@link BetterAuth} adapter. Team writes and defined role creation use its
 * `api` endpoints. Team after-hooks record audit lines through {@link TeamAuditHooks} provided for each call.
 * The app writes `member.definedRole` directly for `grant` and `revoke`.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { and, eq, isNull } from "drizzle-orm"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthApiError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { HookRefused } from "@beep/better-auth/Hooks"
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
import { AuthRefusalCode } from "@inventory/access-contract/Session/values/AuthRefusalCode.value"
import type { GroupStoreShape } from "@inventory/access-domain/People/GroupStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import { grantBeforeBase, roleWithinBase } from "@inventory/access-domain/People/PluginPermission.rules"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import { StorageUnavailable, storageUnreachable } from "@inventory/kernel/Storage"
import { DisplayName, Sentence } from "@inventory/kernel/Text"

import { activity } from "./Activity.table.ts"
import { member } from "./Member.table.ts"
import { missingEndpoint, refusalCodeOf, requireActingHeaders } from "./internal/authApi.ts"
import type { StoredMember, StoredOrganizationRole, StoredTeam, StoredTeamMember } from "./internal/authRead.ts"
import { AuthModels, findAuthRow, findAuthRows, findAuthRowsByIds, resolveMemberName } from "./internal/authRead.ts"
import { $I } from "./internal/identity.ts"
import type { TeamAuditHooksShape } from "./internal/organizationHooks.ts"
import { TeamAuditHooks } from "./internal/organizationHooks.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const missing = (reason: string) => GroupNotFound.make({ reason: Sentence.make(reason) })
const refused = (reason: string) => DefinedRoleRefused.make({ reason: Sentence.make(reason) })
const writeDefect = (failure: unknown): Effect.Effect<never, StorageUnavailable> =>
  storageUnreachable({ during: "Write", failure })

const decodeAnswer =
  <A>(options: { readonly label: string; readonly decode: (input: unknown) => Effect.Effect<A, S.SchemaError> }) =>
  (raw: unknown): Effect.Effect<A> =>
    options
      .decode(raw)
      .pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: `${options.label} answer failed schema decode` }))
        )
      )

const roleInvalidCodes: ReadonlyArray<string> = [
  AuthRefusalCode.Enum.INVALID_ROLE_NAME,
  AuthRefusalCode.Enum.INVALID_RESOURCE,
  AuthRefusalCode.Enum.TOO_MANY_ROLES,
  "DEFINED_ROLE_BEYOND_BASE"
]

const teamOrder: Order.Order<StoredTeam> = Order.combine(
  Order.mapInput(Order.String, (row) => row.name),
  Order.mapInput(Order.String, (row) => row.id)
)

const roleOrder: Order.Order<StoredOrganizationRole> = Order.mapInput(Order.String, (row) => row.role)

const teamMemberIds = (options: {
  readonly byTeam: Readonly<
    R.ReadonlyRecord.GroupByResult<string, A.NonEmptyReadonlyArray<{ readonly memberId: MemberId }>>
  >
  readonly teamId: TeamId
}): ReadonlyArray<MemberId> => {
  const entries = R.get(options.byTeam, options.teamId)
  if (O.isNone(entries)) return []
  return A.sort(A.dedupe(A.map(entries.value, (entry) => entry.memberId)), Order.String)
}

class TeamAnswer extends S.Opaque<TeamAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: TeamId.pipe(S.annotateKey({ description: "The team identifier returned by Better Auth" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The team name returned by Better Auth" }))
  }).pipe($I.annotate("TeamAnswer", { description: "The team returned by Better Auth team endpoints" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class TeamMemberAnswer extends S.Opaque<TeamMemberAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The team membership identifier returned by Better Auth" })),
    teamId: TeamId.pipe(S.annotateKey({ description: "The team identifier" })),
    userId: UserId.pipe(S.annotateKey({ description: "The user identifier" }))
  }).pipe($I.annotate("TeamMemberAnswer", { description: "The team membership returned by Better Auth addTeamMember" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class CreateOrgRoleAnswer extends S.Opaque<CreateOrgRoleAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    roleData: S.Struct({
      role: DefinedRoleName.pipe(S.annotateKey({ description: "The defined role name stored by Better Auth" })),
      base: Role.pipe(S.annotateKey({ description: "The built-in role the defined role narrows" })),
      permission: PluginPermissions.pipe(
        S.annotateKey({ description: "The plugin permissions returned by Better Auth" })
      )
    }).pipe(S.annotateKey({ description: "The created organization role record" }))
  }).pipe($I.annotate("CreateOrgRoleAnswer", { description: "The role payload returned by Better Auth createOrgRole" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const decodeTeam = decodeAnswer({ label: "GroupStore.team", decode: TeamAnswer.decodeUnknownEffect })
const decodeTeamMember = decodeAnswer({ label: "GroupStore.addMember", decode: TeamMemberAnswer.decodeUnknownEffect })
const decodeDefinedRole = decodeAnswer({
  label: "GroupStore.defineRole",
  decode: CreateOrgRoleAnswer.decodeUnknownEffect
})

/**
 * {@link GroupStore} over `team`, `teamMember`, `organizationRole` and `member.definedRole`. Reads use the
 * {@link BetterAuth} adapter. Team writes and defined role creation use its `api` endpoints. The app writes
 * `member.definedRole` directly for `grant` and `revoke`.
 *
 * @category layers
 */
export const GroupStoreD1: Layer.Layer<GroupStore, never, BetterAuth | D1 | D1Client.D1Client> = Layer.effect(
  GroupStore,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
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
            agent: line.agent,
            operator: line.operator,
            reference: line.reference,
            createdAt: line.createdAt,
            fact
          })
          .returning({ id: activity.id })
    })
    const writeActivity = (input: { readonly line: Activity; readonly fact: ActivityFact }) =>
      ActivityFact.FromJson.encodeEffect(input.fact).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: "An activity fact did not encode as JSON" }))
        ),
        Effect.flatMap((fact) => batch([note({ line: input.line, fact })]))
      )
    const record = (input: { readonly line: Activity; readonly fact: ActivityFact }) =>
      writeActivity(input).pipe(writeRefused("GroupStore.activity"))
    const recordFromHook = (input: {
      readonly line: Activity
      readonly fact: ActivityFact
    }): Effect.Effect<void, HookRefused> =>
      writeActivity(input).pipe(
        Effect.mapError(() => HookRefused.make({ message: "The activity line could not be saved." })),
        Effect.asVoid
      )
    const auditHookFor = (options: {
      readonly expected: Parameters<TeamAuditHooksShape["onTeamChange"]>[0]
      readonly line: Activity
      readonly fact: ActivityFact
    }): TeamAuditHooksShape => {
      const onTeamChange: TeamAuditHooksShape["onTeamChange"] = (kind) =>
        kind === options.expected ? recordFromHook({ line: options.line, fact: options.fact }) : Effect.void
      return { onTeamChange }
    }

    const readTeams = Effect.fnUntraced(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Team>, BetterAuthError | S.SchemaError> {
      const teams = yield* findAuthRows({
        adapter: auth.adapter,
        spec: AuthModels.team,
        where: [{ field: "organizationId", value: organization }]
      })
      if (!A.isReadonlyArrayNonEmpty(teams)) return []
      const sortedTeams = A.sort(teams, teamOrder)
      const teamIds = A.map(sortedTeams, (row) => row.id)
      const links = yield* findAuthRowsByIds({
        adapter: auth.adapter,
        spec: AuthModels.teamMember,
        field: "teamId",
        ids: teamIds
      })
      const members = yield* findAuthRows({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: organization },
          { field: "removedAt", value: null }
        ]
      })
      const memberByUserId = R.fromEntries(
        A.filterMap(
          members,
          Filter.fromPredicateOption((row) =>
            row.userId.pipe(O.map((userId): readonly [string, MemberId] => [userId, row.id]))
          )
        )
      )
      const membersByTeam = A.groupBy(
        A.filterMap(
          links,
          Filter.fromPredicateOption((link: StoredTeamMember) =>
            R.get(memberByUserId, link.userId).pipe(
              O.map((memberId): { readonly teamId: TeamId; readonly memberId: MemberId } => ({
                teamId: link.teamId,
                memberId
              }))
            )
          )
        ),
        (entry) => entry.teamId
      )
      return A.map(sortedTeams, (row) =>
        Team.make({
          id: row.id,
          name: row.name,
          members: teamMemberIds({ byTeam: membersByTeam, teamId: row.id })
        })
      )
    })

    const listTeams: GroupStoreShape["listTeams"] = (organization) =>
      readTeams(organization).pipe(readRefused("GroupStore.listTeams"))
    const teamNow: {
      (id: TeamId): (organization: OrganizationId) => Effect.Effect<Team, GroupNotFound | StorageUnavailable>
      (organization: OrganizationId, id: TeamId): Effect.Effect<Team, GroupNotFound | StorageUnavailable>
    } = dual(2, (organization: OrganizationId, id: TeamId): Effect.Effect<Team, GroupNotFound | StorageUnavailable> =>
      listTeams(organization).pipe(
        Effect.flatMap((found) =>
          Effect.fromOption(
            A.findFirst(found, (one) => one.id === id),
            () => missing("That team is not in this organization.")
          )
        )
      )
    )

    const handleTeamApiFailure = (options: {
      readonly failure: BetterAuthApiError
      readonly missingMember: boolean
      readonly ignoreNotInTeam: boolean
    }): Effect.Effect<void, GroupNotFound | StorageUnavailable> => {
      const code = refusalCodeOf(options.failure)
      if (O.contains(code, AuthRefusalCode.Enum.TEAM_NOT_FOUND)) {
        return Effect.fail(missing("That team is not in this organization."))
      }
      if (options.missingMember && O.contains(code, AuthRefusalCode.Enum.USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION)) {
        return Effect.fail(missing("That person is not in this organization."))
      }
      if (options.ignoreNotInTeam && O.contains(code, AuthRefusalCode.Enum.USER_IS_NOT_A_MEMBER_OF_THE_TEAM)) {
        return Effect.void
      }
      return writeDefect(options.failure)
    }

    const runAuditedTeamCall = <A, E>(options: {
      readonly method: string
      readonly invoke: O.Option<Effect.Effect<A, BetterAuthApiError>>
      readonly expected: Parameters<TeamAuditHooksShape["onTeamChange"]>[0]
      readonly line: Activity
      readonly fact: ActivityFact
      readonly onApiError: (failure: BetterAuthApiError) => Effect.Effect<A, E>
    }): Effect.Effect<A, E | StorageUnavailable> =>
      O.isNone(options.invoke)
        ? missingEndpoint(options.method)
        : options.invoke.value.pipe(
            Effect.provideService(
              TeamAuditHooks,
              auditHookFor({ expected: options.expected, line: options.line, fact: options.fact })
            ),
            Effect.catchDefect(writeDefect),
            Effect.catchTag("BetterAuthApiError", options.onApiError)
          )

    const createTeam: GroupStoreShape["createTeam"] = Effect.fn("GroupStore.createTeam")(function* (
      input: Parameters<GroupStoreShape["createTeam"]>[0]
    ): Effect.fn.Return<Team, StorageUnavailable> {
      const created = yield* runAuditedTeamCall({
        method: "createTeam",
        invoke: O.map(O.fromUndefinedOr(auth.api.createTeam), (fn) =>
          fn({ body: { name: input.name, organizationId: input.organization } }).pipe(
            BetterAuth.runApi,
            Effect.flatMap(decodeTeam)
          )
        ),
        expected: "Created",
        line: input.line,
        fact: input.fact,
        onApiError: writeDefect
      })
      return Team.make({ id: created.id, name: created.name, members: [] })
    })

    const renameTeam: GroupStoreShape["renameTeam"] = Effect.fn("GroupStore.renameTeam")(function* (
      input: Parameters<GroupStoreShape["renameTeam"]>[0]
    ): Effect.fn.Return<Team, GroupNotFound | StorageUnavailable> {
      const headers = yield* requireActingHeaders("GroupStore.renameTeam")
      yield* runAuditedTeamCall({
        method: "updateTeam",
        invoke: O.map(O.fromUndefinedOr(auth.api.updateTeam), (fn) =>
          fn({
            body: { teamId: input.id, data: { name: input.name, organizationId: input.organization } },
            headers
          }).pipe(BetterAuth.runApi, Effect.flatMap(decodeTeam), Effect.asVoid)
        ),
        expected: "Updated",
        line: input.line,
        fact: input.fact,
        onApiError: (failure) => handleTeamApiFailure({ failure, missingMember: false, ignoreNotInTeam: false })
      })
      return yield* teamNow(input.organization, input.id)
    })

    const deleteTeam: GroupStoreShape["deleteTeam"] = Effect.fn("GroupStore.deleteTeam")(function* (
      input: Parameters<GroupStoreShape["deleteTeam"]>[0]
    ): Effect.fn.Return<void, GroupNotFound | StorageUnavailable> {
      yield* runAuditedTeamCall({
        method: "removeTeam",
        invoke: O.map(O.fromUndefinedOr(auth.api.removeTeam), (fn) =>
          fn({ body: { teamId: input.id, organizationId: input.organization } }).pipe(BetterAuth.runApi, Effect.asVoid)
        ),
        expected: "Deleted",
        line: input.line,
        fact: input.fact,
        onApiError: (failure) => handleTeamApiFailure({ failure, missingMember: false, ignoreNotInTeam: false })
      })
    })

    const findMember = (input: { readonly organization: OrganizationId; readonly member: MemberId }) =>
      findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: input.organization },
          { field: "id", value: input.member },
          { field: "removedAt", value: null }
        ]
      })

    const runTeamMemberWrite = <E = never>(options: {
      readonly input: Parameters<GroupStoreShape["addMember"]>[0]
      readonly scope: string
      readonly method: "addTeamMember" | "removeTeamMember"
      readonly expected: Parameters<TeamAuditHooksShape["onTeamChange"]>[0]
      readonly missingMember: boolean
      readonly ignoreNotInTeam: boolean
      readonly requireUser: (found: O.Option<StoredMember>) => Effect.Effect<O.Option<UserId>, E>
    }): Effect.Effect<Team, E | GroupNotFound | StorageUnavailable> =>
      requireActingHeaders(options.scope).pipe(
        Effect.flatMap((headers) =>
          findMember({
            organization: options.input.organization,
            member: options.input.member
          }).pipe(
            readRefused(options.scope),
            Effect.mapError(() => StorageUnavailable.make({ during: "Write" })),
            Effect.flatMap(options.requireUser),
            Effect.flatMap((userId) => {
              if (O.isNone(userId)) return Effect.void
              const body = {
                teamId: options.input.id,
                userId: userId.value,
                organizationId: options.input.organization
              }
              const invoke =
                options.method === "addTeamMember"
                  ? O.fromUndefinedOr(auth.api.addTeamMember).pipe(
                      O.map((fn) =>
                        fn({ body, headers }).pipe(BetterAuth.runApi, Effect.flatMap(decodeTeamMember), Effect.asVoid)
                      )
                    )
                  : O.fromUndefinedOr(auth.api.removeTeamMember).pipe(
                      O.map((fn) => fn({ body, headers }).pipe(BetterAuth.runApi, Effect.asVoid))
                    )
              return runAuditedTeamCall({
                method: options.method,
                invoke,
                expected: options.expected,
                line: options.input.line,
                fact: options.input.fact,
                onApiError: (failure) =>
                  handleTeamApiFailure({
                    failure,
                    missingMember: options.missingMember,
                    ignoreNotInTeam: options.ignoreNotInTeam
                  })
              })
            })
          )
        ),
        Effect.andThen(teamNow(options.input.organization, options.input.id))
      )

    const addMember: GroupStoreShape["addMember"] = Effect.fn("GroupStore.addMember")(function* (
      input: Parameters<GroupStoreShape["addMember"]>[0]
    ): Effect.fn.Return<Team, GroupNotFound | TeamMemberRefused | StorageUnavailable> {
      return yield* runTeamMemberWrite({
        input,
        scope: "GroupStore.addMember",
        method: "addTeamMember",
        expected: "MemberAdded",
        missingMember: true,
        ignoreNotInTeam: false,
        requireUser: Effect.fnUntraced(function* (
          found: O.Option<StoredMember>
        ): Effect.fn.Return<O.Option<UserId>, GroupNotFound | TeamMemberRefused> {
          if (O.isNone(found)) return yield* missing("That person is not in this organization.")
          if (O.isNone(found.value.userId)) {
            const name = yield* resolveMemberName({ member: found.value, user: O.none() })
            return yield* TeamMemberRefused.make({
              reason: Sentence.make(`${name} has no sign-in account, so they cannot join a team.`)
            })
          }
          return O.some(found.value.userId.value)
        })
      })
    })

    const removeMember: GroupStoreShape["removeMember"] = Effect.fn("GroupStore.removeMember")(function* (
      input: Parameters<GroupStoreShape["removeMember"]>[0]
    ): Effect.fn.Return<Team, GroupNotFound | StorageUnavailable> {
      return yield* runTeamMemberWrite({
        input,
        scope: "GroupStore.removeMember",
        method: "removeTeamMember",
        expected: "MemberRemoved",
        missingMember: false,
        ignoreNotInTeam: true,
        requireUser: (found): Effect.Effect<O.Option<UserId>> =>
          Effect.succeed(found.pipe(O.flatMap((memberRow) => memberRow.userId)))
      })
    })

    const listRoles: GroupStoreShape["listRoles"] = (organization) =>
      findAuthRows({
        adapter: auth.adapter,
        spec: AuthModels.organizationRole,
        where: [{ field: "organizationId", value: organization }]
      }).pipe(
        Effect.map((rows) =>
          A.map(A.sort(rows, roleOrder), (row) =>
            DefinedRole.make({ name: row.role, base: row.base, permissions: row.permission })
          )
        ),
        readRefused("GroupStore.listRoles")
      )

    const handleDefineRoleFailure = (input: {
      readonly failure: BetterAuthApiError
      readonly name: DefinedRoleName
    }): Effect.Effect<never, DefinedRoleRefused | StorageUnavailable> => {
      const code = refusalCodeOf(input.failure)
      if (O.contains(code, AuthRefusalCode.Enum.ROLE_NAME_IS_ALREADY_TAKEN)) {
        return Effect.fail(refused(`${input.name} is already a role in this organization.`))
      }
      if (O.exists(code, (value) => A.contains(roleInvalidCodes, value))) {
        return Effect.fail(refused("That role could not be defined for this organization."))
      }
      return writeDefect(input.failure)
    }

    const defineRole: GroupStoreShape["defineRole"] = Effect.fn("GroupStore.defineRole")(function* (
      input: Parameters<GroupStoreShape["defineRole"]>[0]
    ): Effect.fn.Return<DefinedRole, DefinedRoleRefused | StorageUnavailable> {
      yield* roleWithinBase(input.role)
      const headers = yield* requireActingHeaders("GroupStore.defineRole")
      const endpoint = O.fromUndefinedOr(auth.api.createOrgRole)
      if (O.isNone(endpoint)) return yield* missingEndpoint("createOrgRole")
      const permission: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
        organization: input.role.permissions.organization,
        member: input.role.permissions.member,
        invitation: input.role.permissions.invitation,
        team: input.role.permissions.team,
        ac: input.role.permissions.ac
      }
      return yield* endpoint
        .value({
          body: {
            organizationId: input.organization,
            role: input.role.name,
            permission,
            additionalFields: { base: input.role.base }
          },
          headers
        })
        .pipe(
          BetterAuth.runApi,
          Effect.catchDefect(writeDefect),
          Effect.flatMap(decodeDefinedRole),
          Effect.map(({ roleData }) =>
            DefinedRole.make({ name: roleData.role, base: roleData.base, permissions: roleData.permission })
          ),
          Effect.catchTag("BetterAuthApiError", (failure) =>
            handleDefineRoleFailure({ failure, name: input.role.name })
          )
        )
    })

    const listGrants: GroupStoreShape["listGrants"] = (organization) =>
      findAuthRows({
        adapter: auth.adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: organization },
          { field: "removedAt", value: null },
          { field: "definedRole", operator: "ne", value: null }
        ]
      }).pipe(
        Effect.map((rows) =>
          A.filterMap(
            rows,
            Filter.fromPredicateOption((row) =>
              row.definedRole.pipe(O.map((name) => DefinedRoleGrant.make({ memberId: row.id, name })))
            )
          )
        ),
        readRefused("GroupStore.listGrants")
      )

    // Stays our own write: definedRole is an additional member field with no dedicated Better Auth endpoint, and
    // storing a defined role in member.role would change every read of admin, editor and viewer.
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

    const grant: GroupStoreShape["grant"] = Effect.fn("GroupStore.grant")(function* (
      input: Parameters<GroupStoreShape["grant"]>[0]
    ): Effect.fn.Return<DefinedRoleGrant, GroupNotFound | DefinedRoleRefused | StorageUnavailable> {
      const found = yield* findMember({ organization: input.organization, member: input.member }).pipe(
        readRefused("GroupStore.grant")
      )
      if (O.isNone(found)) return yield* missing("That person is not in this organization.")
      const roles = yield* listRoles(input.organization)
      const defined = A.findFirst(roles, (role) => role.name === input.name)
      if (O.isNone(defined)) return yield* missing("That role is not in this organization.")
      if (found.value.role !== defined.value.base) {
        const person = yield* resolveMemberName({ member: found.value, user: O.none() })
        return yield* refused(
          grantBeforeBase({
            person,
            role: found.value.role,
            defined: defined.value.name,
            base: defined.value.base
          })
        )
      }
      const [rows] = yield* batch([
        writeGrant({ organization: input.organization, member: input.member, name: input.name })
      ]).pipe(writeRefused("GroupStore.grant"))
      if (A.isReadonlyArrayEmpty(rows)) return yield* missing("That person is not in this organization.")
      yield* record(input)
      return DefinedRoleGrant.make({ memberId: input.member, name: input.name })
    })

    const revoke: GroupStoreShape["revoke"] = Effect.fn("GroupStore.revoke")(function* (
      input: Parameters<GroupStoreShape["revoke"]>[0]
    ): Effect.fn.Return<void, GroupNotFound | StorageUnavailable> {
      const found = yield* findMember({ organization: input.organization, member: input.member }).pipe(
        readRefused("GroupStore.revoke")
      )
      if (O.isNone(found) || O.isNone(found.value.definedRole)) {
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

/**
 * Teams and admin-defined roles of one organization. A team is a group of that organization's members. A defined
 * role sits under the member's stored role and is not written into `member.role`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"

import {
  DefinedRoleRefused,
  GroupNotFound,
  TeamMemberRefused
} from "@inventory/access-contract/People/Groups.rejection"
import type { DefinedRole, DefinedRoleGrant } from "@inventory/access-contract/People/values/DefinedRole.value"
import { DefinedRoleGrant as DefinedRoleGrantSchema } from "@inventory/access-contract/People/values/DefinedRole.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { TeamId, Team as TeamSchema } from "@inventory/access-contract/People/values/Team.value"
import type { Activity } from "@inventory/kernel/Activity"
import type { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName, Sentence } from "@inventory/kernel/Text"

import { AccessMemoryRef, AccessMemoryState, MemoryMembership } from "../AccessState.memory.ts"
import { $I } from "../internal/identity.ts"
import { grantBeforeBase, permissionsFitBase } from "./PluginPermission.rules.ts"

const missing = (reason: string) => GroupNotFound.make({ reason: Sentence.make(reason) })
const refused = (reason: string) => DefinedRoleRefused.make({ reason: Sentence.make(reason) })

const teamOf = (row: StoredTeam): Team => TeamSchema.make({ id: row.id, name: row.name, members: row.members })

/**
 * What the group store does for one organization.
 *
 * @category services
 */
export interface GroupStoreShape {
  readonly listTeams: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<Team>, StorageUnavailable>
  readonly createTeam: (input: {
    readonly organization: OrganizationId
    readonly id: TeamId
    readonly name: DisplayName
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<Team, StorageUnavailable>
  readonly renameTeam: (input: {
    readonly organization: OrganizationId
    readonly id: TeamId
    readonly name: DisplayName
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<Team, GroupNotFound | StorageUnavailable>
  readonly deleteTeam: (input: {
    readonly organization: OrganizationId
    readonly id: TeamId
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<void, GroupNotFound | StorageUnavailable>
  readonly addMember: (input: {
    readonly organization: OrganizationId
    readonly id: TeamId
    readonly member: MemberId
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<Team, GroupNotFound | TeamMemberRefused | StorageUnavailable>
  readonly removeMember: (input: {
    readonly organization: OrganizationId
    readonly id: TeamId
    readonly member: MemberId
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<Team, GroupNotFound | StorageUnavailable>
  readonly listRoles: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<DefinedRole>, StorageUnavailable>
  readonly defineRole: (input: {
    readonly organization: OrganizationId
    readonly id: string
    readonly role: DefinedRole
  }) => Effect.Effect<DefinedRole, DefinedRoleRefused | StorageUnavailable>
  readonly listGrants: (
    organization: OrganizationId
  ) => Effect.Effect<ReadonlyArray<DefinedRoleGrant>, StorageUnavailable>
  readonly grant: (input: {
    readonly organization: OrganizationId
    readonly member: MemberId
    readonly name: DefinedRole["name"]
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<DefinedRoleGrant, GroupNotFound | DefinedRoleRefused | StorageUnavailable>
  readonly revoke: (input: {
    readonly organization: OrganizationId
    readonly member: MemberId
    readonly line: Activity
    readonly fact: ActivityFact
  }) => Effect.Effect<void, GroupNotFound | StorageUnavailable>
}

interface StoredTeam {
  readonly id: TeamId
  readonly organizationId: OrganizationId
  readonly name: DisplayName
  readonly members: ReadonlyArray<MemberId>
}

interface StoredRole {
  readonly id: string
  readonly organizationId: OrganizationId
  readonly role: DefinedRole
}

/** One organization's team, by its id. */
interface TeamAt {
  readonly organization: OrganizationId
  readonly id: TeamId
}

/** A change to one team's members. */
interface MembersChange extends TeamAt {
  readonly membersOf: (current: ReadonlyArray<MemberId>) => ReadonlyArray<MemberId>
}

interface StoredGrant {
  readonly organizationId: OrganizationId
  readonly memberId: MemberId
  readonly name: DefinedRole["name"]
}

const inOrganization = (organization: OrganizationId) => (row: { readonly organizationId: OrganizationId }) =>
  row.organizationId === organization

/**
 * Teams and defined roles.
 *
 * @category services
 */
export class GroupStore extends Context.Service<GroupStore, GroupStoreShape>()($I.id("GroupStore")) {
  /** Teams and defined roles over the shared memberships, with their own rows. */
  static readonly memory: Layer.Layer<GroupStore, never, AccessMemoryRef> = Layer.effect(
    GroupStore,
    Effect.gen(function* () {
      const memberships = yield* AccessMemoryRef
      const teams = yield* Ref.make<ReadonlyArray<StoredTeam>>([])
      const roles = yield* Ref.make<ReadonlyArray<StoredRole>>([])
      const grants = yield* Ref.make<ReadonlyArray<StoredGrant>>([])

      const findTeam: {
        (at: TeamAt): (rows: ReadonlyArray<StoredTeam>) => O.Option<StoredTeam>
        (rows: ReadonlyArray<StoredTeam>, at: TeamAt): O.Option<StoredTeam>
      } = dual(2, (rows: ReadonlyArray<StoredTeam>, at: TeamAt): O.Option<StoredTeam> =>
        A.findFirst(rows, (row) => row.id === at.id && row.organizationId === at.organization)
      )

      const currentMember: {
        (member: MemberId): (organization: OrganizationId) => Effect.Effect<O.Option<MemoryMembership>>
        (organization: OrganizationId, member: MemberId): Effect.Effect<O.Option<MemoryMembership>>
      } = dual(2, (organization: OrganizationId, member: MemberId): Effect.Effect<O.Option<MemoryMembership>> =>
        Ref.get(memberships).pipe(
          Effect.map((state) =>
            A.findFirst(
              state.memberships,
              (row) => row.member.id === member && MemoryMembership.isCurrentIn(row, organization)
            )
          )
        )
      )

      const changeMembers: {
        (
          change: MembersChange
        ): (rows: ReadonlyArray<StoredTeam>) => readonly [O.Option<Team>, ReadonlyArray<StoredTeam>]
        (rows: ReadonlyArray<StoredTeam>, change: MembersChange): readonly [O.Option<Team>, ReadonlyArray<StoredTeam>]
      } = dual(
        2,
        (
          rows: ReadonlyArray<StoredTeam>,
          change: MembersChange
        ): readonly [O.Option<Team>, ReadonlyArray<StoredTeam>] => {
          const found = findTeam(rows, change)
          if (O.isNone(found)) return [O.none<Team>(), rows] as const
          const members = change.membersOf(found.value.members)
          const next = A.map(rows, (row) => (row.id === change.id ? { ...row, members } : row))
          return [O.some(teamOf({ ...found.value, members })), next] as const
        }
      )

      const note = (line: Activity) =>
        Ref.update(memberships, (state) =>
          AccessMemoryState.make(Struct.assign(state, { lines: A.append(state.lines, line) }))
        )

      const listTeams: GroupStoreShape["listTeams"] = (organization) =>
        Ref.get(teams).pipe(Effect.map((rows) => A.map(A.filter(rows, inOrganization(organization)), teamOf)))

      const createTeam: GroupStoreShape["createTeam"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["createTeam"]>[0]
      ): Effect.fn.Return<Team, StorageUnavailable> {
        const team = yield* Ref.modify(teams, (rows) => {
          const row: StoredTeam = { id: input.id, organizationId: input.organization, name: input.name, members: [] }
          return [teamOf(row), A.append(rows, row)] as const
        })
        yield* note(input.line)
        return team
      })

      const renameTeam: GroupStoreShape["renameTeam"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["renameTeam"]>[0]
      ): Effect.fn.Return<Team, GroupNotFound | StorageUnavailable> {
        const renamed = yield* Ref.modify(teams, (rows) => {
          const found = findTeam(rows, { organization: input.organization, id: input.id })
          if (O.isNone(found)) return [O.none<Team>(), rows] as const
          const next = A.map(rows, (row) => (row.id === input.id ? { ...row, name: input.name } : row))
          return [O.some(teamOf({ ...found.value, name: input.name })), next] as const
        })
        if (O.isNone(renamed)) return yield* missing("That team is not in this organization.")
        yield* note(input.line)
        return renamed.value
      })

      const deleteTeam: GroupStoreShape["deleteTeam"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["deleteTeam"]>[0]
      ): Effect.fn.Return<void, GroupNotFound | StorageUnavailable> {
        const removed = yield* Ref.modify(teams, (rows) => {
          const found = findTeam(rows, { organization: input.organization, id: input.id })
          if (O.isNone(found)) return [false, rows] as const
          return [true, A.filter(rows, (row) => row.id !== input.id)] as const
        })
        if (!removed) return yield* missing("That team is not in this organization.")
        yield* note(input.line)
      })

      const addMember: GroupStoreShape["addMember"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["addMember"]>[0]
      ): Effect.fn.Return<Team, GroupNotFound | TeamMemberRefused | StorageUnavailable> {
        const member = yield* currentMember(input.organization, input.member)
        if (O.isNone(member)) return yield* missing("That person is not in this organization.")
        if (O.isNone(MemoryMembership.userOf(member.value))) {
          return yield* TeamMemberRefused.make({
            reason: Sentence.make(`${member.value.member.name} has no sign-in account, so they cannot join a team.`)
          })
        }
        const added = yield* Ref.modify(teams, (rows) =>
          changeMembers(rows, {
            organization: input.organization,
            id: input.id,
            membersOf: (members) => (A.contains(members, input.member) ? members : A.append(members, input.member))
          })
        )
        if (O.isNone(added)) return yield* missing("That team is not in this organization.")
        yield* note(input.line)
        return added.value
      })

      const removeMember: GroupStoreShape["removeMember"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["removeMember"]>[0]
      ): Effect.fn.Return<Team, GroupNotFound | StorageUnavailable> {
        const removed = yield* Ref.modify(teams, (rows) =>
          changeMembers(rows, {
            organization: input.organization,
            id: input.id,
            membersOf: (members) => A.filter(members, (member) => member !== input.member)
          })
        )
        if (O.isNone(removed)) return yield* missing("That team is not in this organization.")
        yield* note(input.line)
        return removed.value
      })

      const listRoles: GroupStoreShape["listRoles"] = (organization) =>
        Ref.get(roles).pipe(
          Effect.map((rows) => A.map(A.filter(rows, inOrganization(organization)), (row) => row.role))
        )

      const defineRole: GroupStoreShape["defineRole"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["defineRole"]>[0]
      ): Effect.fn.Return<DefinedRole, DefinedRoleRefused | StorageUnavailable> {
        if (!permissionsFitBase({ base: input.role.base, permissions: input.role.permissions })) {
          return yield* refused(
            `A ${input.role.base} role can only keep permissions that ${input.role.base} already has.`
          )
        }
        const saved = yield* Ref.modify(roles, (rows) => {
          const taken = A.some(
            rows,
            (row) => row.organizationId === input.organization && row.role.name === input.role.name
          )
          if (taken) return [false, rows] as const
          return [true, A.append(rows, { id: input.id, organizationId: input.organization, role: input.role })] as const
        })
        if (!saved) return yield* refused(`${input.role.name} is already a role in this organization.`)
        return input.role
      })

      const listGrants: GroupStoreShape["listGrants"] = (organization) =>
        Ref.get(grants).pipe(
          Effect.map((rows) =>
            A.map(A.filter(rows, inOrganization(organization)), (row) =>
              DefinedRoleGrantSchema.make({ memberId: row.memberId, name: row.name })
            )
          )
        )

      const grant: GroupStoreShape["grant"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["grant"]>[0]
      ): Effect.fn.Return<DefinedRoleGrant, GroupNotFound | DefinedRoleRefused | StorageUnavailable> {
        const member = yield* currentMember(input.organization, input.member)
        if (O.isNone(member)) return yield* missing("That person is not in this organization.")
        const roleRows = yield* Ref.get(roles)
        const defined = A.findFirst(
          roleRows,
          (row) => row.organizationId === input.organization && row.role.name === input.name
        )
        if (O.isNone(defined)) return yield* missing("That role is not in this organization.")
        if (member.value.member.role !== defined.value.role.base) {
          return yield* refused(
            grantBeforeBase({
              person: member.value.member.name,
              role: member.value.member.role,
              defined: defined.value.role.name,
              base: defined.value.role.base
            })
          )
        }
        const grantRow: StoredGrant = { organizationId: input.organization, memberId: input.member, name: input.name }
        yield* Ref.update(grants, (rows) =>
          A.append(
            A.filter(rows, (row) => row.organizationId !== input.organization || row.memberId !== input.member),
            grantRow
          )
        )
        yield* note(input.line)
        return DefinedRoleGrantSchema.make({ memberId: input.member, name: input.name })
      })

      const revoke: GroupStoreShape["revoke"] = Effect.fnUntraced(function* (
        input: Parameters<GroupStoreShape["revoke"]>[0]
      ): Effect.fn.Return<void, GroupNotFound | StorageUnavailable> {
        const removed = yield* Ref.modify(grants, (rows) => {
          const found = A.findFirst(
            rows,
            (row) => row.organizationId === input.organization && row.memberId === input.member
          )
          if (O.isNone(found)) return [false, rows] as const
          return [
            true,
            A.filter(rows, (row) => row.organizationId !== input.organization || row.memberId !== input.member)
          ] as const
        })
        if (!removed) return yield* missing("That person does not hold a defined role.")
        yield* note(input.line)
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
  )
}

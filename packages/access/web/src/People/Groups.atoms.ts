/**
 * Teams and defined roles on the People page. An admin creates them; every member can read the lists.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import {
  AddTeamMember,
  CreateTeam,
  DefineRole,
  GrantDefinedRole,
  RenameTeam
} from "@inventory/access-contract/People/Groups.payload"
import {
  DefinedRoleName,
  PluginPermissions,
  pluginPermissionsOf
} from "@inventory/access-contract/People/values/PluginPermissions.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import { outlivesThePage } from "@inventory/client/Api.runtime"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { accessKeys } from "../Access.data.ts"
import { accessApi } from "../Access.runtime.ts"

/**
 * The organization's teams.
 *
 * @category constants
 */
export const teams = shown(
  accessApi.query((api) => api.people.listTeams(), { keep: "Unwatched", reactivityKeys: O.some(accessKeys.teams) })
)

/**
 * Roles an admin defined for this organization.
 *
 * @category constants
 */
export const definedRoles = shown(
  accessApi.query((api) => api.people.listRoles(), { keep: "Unwatched", reactivityKeys: O.some(accessKeys.roles) })
)

/**
 * Who holds a defined role here.
 *
 * @category constants
 */
export const definedGrants = shown(
  accessApi.query((api) => api.people.listGrants(), { keep: "Unwatched", reactivityKeys: O.some(accessKeys.roles) })
)

/**
 * The name typed for a new team.
 *
 * @category constants
 */
export const teamName = Atom.make("")

/**
 * The base a new defined role sits under.
 *
 * @category constants
 */
export const roleBase = Atom.make<Role>("editor")

/**
 * The name typed for a new defined role.
 *
 * @category constants
 */
export const roleName = Atom.make("")

/**
 * Plugin actions taken away from the base, as `resource:action`.
 *
 * @category constants
 */
export const takenAway = Atom.make(HashSet.empty<string>())

/**
 * A permission's key, `resource:action`, as `takenAway` holds it.
 *
 * @category formatting
 */
export const permissionKey: {
  /**
   * Data-last. Naming one action's key for a resource given later.
   *
   * **Example** (Naming one action's key for a resource given later)
   *
   * ```ts
   * import { permissionKey } from "./Groups.atoms.ts"
   *
   * permissionKey("create")("invitation") // => "invitation:create"
   * ```
   */
  (action: string): (resource: string) => string
  /**
   * Data-first. Naming a resource's action as `takenAway` holds it.
   *
   * **Example** (Naming a resource's action as `takenAway` holds it)
   *
   * ```ts
   * import { permissionKey } from "./Groups.atoms.ts"
   *
   * permissionKey("member", "delete") // => "member:delete"
   * ```
   */
  (resource: string, action: string): string
} = dual(2, (resource: string, action: string): string => `${resource}:${action}`)

/**
 * The plugin permissions still kept: the base, minus what was taken away.
 *
 * @category getters
 */
export const keptPermissions = Atom.readable((get): PluginPermissions => {
  const base = pluginPermissionsOf(get(roleBase))
  const away = get(takenAway)
  const keep: {
    <Action extends string>(actions: ReadonlyArray<Action>): (resource: string) => ReadonlyArray<Action>
    <Action extends string>(resource: string, actions: ReadonlyArray<Action>): ReadonlyArray<Action>
  } = dual(2, <Action extends string>(resource: string, actions: ReadonlyArray<Action>): ReadonlyArray<Action> =>
    A.filter(actions, (action) => !HashSet.has(away, permissionKey(resource, action)))
  )
  return PluginPermissions.make({
    organization: keep("organization", base.organization),
    member: keep("member", base.member),
    invitation: keep("invitation", base.invitation),
    team: keep("team", base.team),
    ac: keep("ac", base.ac)
  })
})

/**
 * Creates the named team and reads the list again.
 *
 * @category programs
 */
export const createNamedTeam = optimisticWrite({
  send: (name: DisplayName) =>
    accessApi.send((api) => outlivesThePage(api.people.createTeam({ payload: CreateTeam.make({ name }) }))),
  changes: [],
  failed: () => "The team was not created.",
  settled: O.some(accessKeys.teams)
})

/**
 * Renames a team.
 *
 * @category programs
 */
export const renameNamedTeam = optimisticWrite({
  send: (input: { readonly id: TeamId; readonly name: DisplayName }) =>
    accessApi.send((api) =>
      outlivesThePage(
        api.people.renameTeam({
          params: { teamId: input.id },
          payload: RenameTeam.make({ name: input.name })
        })
      )
    ),
  changes: [],
  failed: () => "The team was not renamed.",
  settled: O.some(accessKeys.teams)
})

/**
 * Deletes a team.
 *
 * @category programs
 */
export const deleteNamedTeam = optimisticWrite({
  send: (id: TeamId) => accessApi.send((api) => outlivesThePage(api.people.deleteTeam({ params: { teamId: id } }))),
  changes: [],
  failed: () => "The team was not deleted.",
  settled: O.some(accessKeys.teams)
})

/**
 * Adds a member of this organization to a team.
 *
 * @category programs
 */
export const addMemberToTeam = optimisticWrite({
  send: (input: { readonly id: TeamId; readonly member: MemberId }) =>
    accessApi.send((api) =>
      outlivesThePage(
        api.people.addTeamMember({
          params: { teamId: input.id },
          payload: AddTeamMember.make({ memberId: input.member })
        })
      )
    ),
  changes: [],
  failed: () => "That person was not added to the team.",
  settled: O.some(accessKeys.teams)
})

/**
 * Removes a member from a team.
 *
 * @category programs
 */
export const removeMemberFromTeam = optimisticWrite({
  send: (input: { readonly id: TeamId; readonly member: MemberId }) =>
    accessApi.send((api) =>
      outlivesThePage(api.people.removeTeamMember({ params: { teamId: input.id, memberId: input.member } }))
    ),
  changes: [],
  failed: () => "That person was not removed from the team.",
  settled: O.some(accessKeys.teams)
})

/**
 * Defines a role from the base and the permissions still kept.
 *
 * @category programs
 */
export const defineNamedRole = optimisticWrite({
  send: (input: { readonly name: DefinedRoleName; readonly base: Role; readonly permissions: PluginPermissions }) =>
    accessApi.send((api) =>
      outlivesThePage(
        api.people.defineRole({
          payload: DefineRole.make({ name: input.name, base: input.base, permissions: input.permissions })
        })
      )
    ),
  changes: [],
  failed: () => "The role was not defined.",
  settled: O.some(accessKeys.roles)
})

/**
 * Grants a defined role. The stored role is not changed.
 *
 * @category programs
 */
export const grantNamedRole = optimisticWrite({
  send: (input: { readonly member: MemberId; readonly name: DefinedRoleName }) =>
    accessApi.send((api) =>
      outlivesThePage(
        api.people.grantRole({ payload: GrantDefinedRole.make({ memberId: input.member, name: input.name }) })
      )
    ),
  changes: [],
  failed: () => "The role was not granted.",
  settled: O.some(accessKeys.roles)
})

/**
 * Revokes a defined role.
 *
 * @category programs
 */
export const revokeNamedRole = optimisticWrite({
  send: (member: MemberId) =>
    accessApi.send((api) => outlivesThePage(api.people.revokeRole({ params: { memberId: member } }))),
  changes: [],
  failed: () => "The role was not revoked.",
  settled: O.some(accessKeys.roles)
})

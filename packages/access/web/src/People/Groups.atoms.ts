/**
 * Teams and defined roles on the People page. An admin creates them; every member can read the lists.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import {
  AddTeamMember,
  CreateTeam,
  DefineRole,
  GrantDefinedRole,
  RenameTeam
} from "@inventory/access-contract/People/Groups.payload"
import { DefinedRoleName, PluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import { outlivesThePage } from "@inventory/client/Api.runtime"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { accessKeys } from "../Access.data.ts"
import { accessApi } from "../Access.runtime.ts"
import { peopleBook, peopleDetailBook } from "./People.catalog.ts"
import * as RoleEditorState from "./RoleEditor.state.ts"
import * as TeamEditorState from "./TeamEditor.state.ts"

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

/** Scope the draft and confirmation to the same team as the outgoing request.
 * @category constructors
 */
export const teamEditorOf = perKey((id: TeamId): Atom.Writable<TeamEditorState.State, TeamEditorState.Message> => {
  const held = Atom.make<TeamEditorState.State>(TeamEditorState.initial)
  return Atom.writable(
    (get) => get(held),
    (ctx, message) => {
      const { state, intents } = TeamEditorState.update(ctx.get(held), message)
      ctx.set(held, state)
      for (const intent of intents) {
        TeamEditorState.Intent.$match(intent, {
          Rename: ({ name }) => ctx.set(renameNamedTeam, { id, name }),
          Delete: () => ctx.set(deleteNamedTeam, id)
        })
      }
    }
  )
})

/** Labels in the current reader's language.
 * @category getters
 */
export const peopleLabels = Atom.map(readerWording, (words) => words.say(peopleBook))

/** Count and action sentences in the current reader's language.
 * @category getters
 */
export const peopleDetails = Atom.map(readerWording, (words) => words.say(peopleDetailBook))

const roleDraft = Atom.make<RoleEditorState.State>(RoleEditorState.initial)

/** Run the define request only when the editor accepts the draft.
 * @category getters
 */
export const roleEditor: Atom.Writable<RoleEditorState.State, RoleEditorState.Message> = Atom.writable(
  (get) => get(roleDraft),
  (ctx, message) => {
    const { state, intents } = RoleEditorState.update(ctx.get(roleDraft), message)
    ctx.set(roleDraft, state)
    for (const intent of intents) ctx.set(defineNamedRole, intent)
  }
)

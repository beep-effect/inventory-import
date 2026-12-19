/**
 * Teams and defined roles on the People page. An admin creates them and every member can read both lists
 * through {@link teams} and {@link definedRoles}.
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
 * The organization's teams. An admin can add a team with {@link createNamedTeam}.
 *
 * @category constants
 */
export const teams = shown(
  accessApi.query((api) => api.people.listTeams(), { keep: "Unwatched", reactivityKeys: O.some(accessKeys.teams) })
)

/**
 * Roles an admin defined for this organization with {@link defineNamedRole}.
 *
 * @category constants
 */
export const definedRoles = shown(
  accessApi.query((api) => api.people.listRoles(), { keep: "Unwatched", reactivityKeys: O.some(accessKeys.roles) })
)

/**
 * Who holds one of the {@link definedRoles} granted through {@link grantNamedRole}.
 *
 * @category constants
 */
export const definedGrants = shown(
  accessApi.query((api) => api.people.listGrants(), { keep: "Unwatched", reactivityKeys: O.some(accessKeys.roles) })
)

/**
 * The name typed for a new team before the admin submits it to {@link createNamedTeam}.
 *
 * @category constants
 */
export const teamName = Atom.make("")

/**
 * Sends the name in a {@link CreateTeam} payload and reads {@link teams} again.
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
 * Renames a team. When {@link teamEditorOf} accepts the new name, this sends it in a {@link RenameTeam} payload.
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
 * Deletes a team. {@link teamEditorOf} requests deletion only after the admin confirms.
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
 * Adds an existing member of this organization to a team using the member ID required by
 * {@link AddTeamMember}.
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
 * Removes a member from a team. Use {@link addMemberToTeam} to add them back.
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
 * Sends {@link DefineRole} with the base {@link Role} and the {@link PluginPermissions} the new role retains.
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
 * Sends {@link GrantDefinedRole} without changing the member's stored {@link Role}.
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
 * Revokes a defined role granted through {@link grantNamedRole}. The member no longer appears in {@link definedGrants}.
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

/** Keep the draft and confirmation from {@link TeamEditorState.update} scoped to the team that
 * {@link renameNamedTeam} or {@link deleteNamedTeam} will change.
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

/** Labels from {@link peopleBook} in the current reader's language.
 * @category getters
 */
export const peopleLabels = Atom.map(readerWording, (words) => words.say(peopleBook))

/** Count and action sentences from {@link peopleDetailBook} in the current reader's language.
 * @category getters
 */
export const peopleDetails = Atom.map(readerWording, (words) => words.say(peopleDetailBook))

const roleDraft = Atom.make<RoleEditorState.State>(RoleEditorState.initial)

/** Run {@link defineNamedRole} only when {@link RoleEditorState.update} accepts the draft.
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

/**
 * Teams and defined roles for the signed-in member's organization. Reading is any member's. Creating, changing and
 * deleting need the admin role. A defined role never rewrites the stored admin, editor or viewer role.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type {
  AddTeamMember,
  CreateTeam,
  DefineRole,
  GrantDefinedRole,
  RenameTeam
} from "@inventory/access-contract/People/Groups.payload"
import type {
  DefinedRoleRefused,
  GroupNotFound,
  TeamMemberRefused
} from "@inventory/access-contract/People/Groups.rejection"
import type { DefinedRole, DefinedRoleGrant } from "@inventory/access-contract/People/values/DefinedRole.value"
import { DefinedRole as DefinedRoleSchema } from "@inventory/access-contract/People/values/DefinedRole.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import type { MemberId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { GroupStore } from "./GroupStore.port.ts"

/**
 * The organization's teams.
 *
 * @category programs
 */
export const listTeams = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<Team>,
  StorageUnavailable,
  CurrentActor | GroupStore
> {
  const actor = yield* CurrentActor
  const store = yield* GroupStore
  return yield* store.listTeams(actor.organizationId)
})

/**
 * Creates a team. Needs the admin role.
 *
 * @category programs
 */
export const createTeam = Effect.fnUntraced(function* (
  command: CreateTeam
): Effect.fn.Return<Team, Forbidden | StorageUnavailable, CurrentActor | GroupStore | SecureRandom.SecureRandom> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const random = yield* SecureRandom.SecureRandom
  const rawId = yield* random.uuidV4()
  const id = TeamId.make(rawId)
  return yield* store.createTeam({ organization: actor.organizationId, id, name: command.name })
})

/**
 * Renames a team in this organization. Needs the admin role.
 *
 * @category programs
 */
export const renameTeam = Effect.fnUntraced(function* (input: {
  readonly id: TeamId
  readonly command: RenameTeam
}): Effect.fn.Return<Team, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor | GroupStore> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  return yield* store.renameTeam({ organization: actor.organizationId, id: input.id, name: input.command.name })
})

/**
 * Deletes a team. Needs the admin role.
 *
 * @category programs
 */
export const deleteTeam = Effect.fnUntraced(function* (
  id: TeamId
): Effect.fn.Return<void, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor | GroupStore> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  return yield* store.deleteTeam({ organization: actor.organizationId, id })
})

/**
 * Adds a member of this organization to a team. A member of another organization is refused.
 *
 * @category programs
 */
export const addTeamMember = Effect.fnUntraced(function* (input: {
  readonly id: TeamId
  readonly command: AddTeamMember
}): Effect.fn.Return<
  Team,
  Forbidden | GroupNotFound | TeamMemberRefused | StorageUnavailable,
  CurrentActor | GroupStore
> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  return yield* store.addMember({ organization: actor.organizationId, id: input.id, member: input.command.memberId })
})

/**
 * Removes a member from a team. Needs the admin role.
 *
 * @category programs
 */
export const removeTeamMember = Effect.fnUntraced(function* (input: {
  readonly id: TeamId
  readonly member: MemberId
}): Effect.fn.Return<Team, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor | GroupStore> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  return yield* store.removeMember({ organization: actor.organizationId, id: input.id, member: input.member })
})

/**
 * The organization's defined roles.
 *
 * @category programs
 */
export const listRoles = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<DefinedRole>,
  StorageUnavailable,
  CurrentActor | GroupStore
> {
  const actor = yield* CurrentActor
  const store = yield* GroupStore
  return yield* store.listRoles(actor.organizationId)
})

/**
 * Defines a role under admin, editor or viewer. Permissions beyond that base are refused.
 *
 * @category programs
 */
export const defineRole = Effect.fnUntraced(function* (
  command: DefineRole
): Effect.fn.Return<
  DefinedRole,
  Forbidden | DefinedRoleRefused | StorageUnavailable,
  CurrentActor | GroupStore | SecureRandom.SecureRandom
> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const random = yield* SecureRandom.SecureRandom
  const id = yield* random.uuidV4()
  return yield* store.defineRole({
    organization: actor.organizationId,
    id,
    role: DefinedRoleSchema.make({ name: command.name, base: command.base, permissions: command.permissions })
  })
})

/**
 * Who holds a defined role in this organization.
 *
 * @category programs
 */
export const listGrants = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<DefinedRoleGrant>,
  StorageUnavailable,
  CurrentActor | GroupStore
> {
  const actor = yield* CurrentActor
  const store = yield* GroupStore
  return yield* store.listGrants(actor.organizationId)
})

/**
 * Grants a defined role. The member's stored role must already be the base, and is not changed. Another
 * organization is not changed.
 *
 * @category programs
 */
export const grantRole = Effect.fnUntraced(function* (
  command: GrantDefinedRole
): Effect.fn.Return<
  DefinedRoleGrant,
  Forbidden | GroupNotFound | DefinedRoleRefused | StorageUnavailable,
  CurrentActor | GroupStore
> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  return yield* store.grant({ organization: actor.organizationId, member: command.memberId, name: command.name })
})

/**
 * Revokes a defined role. The stored admin, editor or viewer role stays.
 *
 * @category programs
 */
export const revokeRole = Effect.fnUntraced(function* (
  member: MemberId
): Effect.fn.Return<void, Forbidden | GroupNotFound | StorageUnavailable, CurrentActor | GroupStore> {
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  return yield* store.revoke({ organization: actor.organizationId, member })
})

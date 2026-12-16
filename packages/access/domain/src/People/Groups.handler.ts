/**
 * Any member can read the {@link Team | teams} and {@link DefinedRole | defined roles} in their organization.
 * Only admins can create, change or delete them. A defined role never rewrites the stored admin, editor or viewer role.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type {
  AddTeamMember,
  CreateTeam,
  DefineRole,
  GrantDefinedRole,
  RenameTeam
} from "@inventory/access-contract/People/Groups.payload"
import type { DefinedRoleRefused, TeamMemberRefused } from "@inventory/access-contract/People/Groups.rejection"
import { GroupNotFound } from "@inventory/access-contract/People/Groups.rejection"
import type { DefinedRole, DefinedRoleGrant } from "@inventory/access-contract/People/values/DefinedRole.value"
import { DefinedRole as DefinedRoleSchema } from "@inventory/access-contract/People/values/DefinedRole.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { Activity } from "@inventory/kernel/Activity"
import { withActingOperator } from "@inventory/kernel/Activity"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName, Sentence } from "@inventory/kernel/Text"

import { activityLine } from "../internal/activityLine.ts"
import { GroupChange, recordedOf } from "../internal/groupsAudit.ts"
import { refuseOperator } from "../internal/operatorRefusal.ts"
import { GroupStore } from "./GroupStore.port.ts"
import { PeopleStore } from "./PeopleStore.port.ts"

const missingTeam = GroupNotFound.make({ reason: Sentence.make("That team is not in this organization.") })
const missingPerson = GroupNotFound.make({ reason: Sentence.make("That person is not in this organization.") })

const teamAndPerson = Effect.fnUntraced(function* (input: {
  readonly actor: Member
  readonly team: TeamId
  readonly member: MemberId
}): Effect.fn.Return<
  { readonly team: DisplayName; readonly name: DisplayName },
  GroupNotFound | StorageUnavailable,
  GroupStore | PeopleStore
> {
  const groups = yield* GroupStore
  const people = yield* PeopleStore
  const teams = yield* groups.listTeams(input.actor.organizationId)
  const team = A.findFirst(teams, (one) => one.id === input.team)
  if (O.isNone(team)) return yield* missingTeam
  const person = yield* people.find({ organization: input.actor.organizationId, member: input.member })
  if (O.isNone(person)) return yield* missingPerson
  return { team: team.value.name, name: person.value.name }
})

/** What one {@link Activity} line says was done. */
interface LineRecord {
  readonly action: string
  readonly detail: string
}

const lineFor: {
  (record: LineRecord): (actor: Member) => Effect.Effect<Activity, never, SecureRandom.SecureRandom>
  (actor: Member, record: LineRecord): Effect.Effect<Activity, never, SecureRandom.SecureRandom>
} = dual(2, (actor: Member, record: LineRecord): Effect.Effect<Activity, never, SecureRandom.SecureRandom> =>
  activityLine({ actor, action: record.action, detail: record.detail }).pipe(Effect.flatMap(withActingOperator))
)

const teamNamed: {
  (id: TeamId): (actor: Member) => Effect.Effect<Team, GroupNotFound | StorageUnavailable, GroupStore>
  (actor: Member, id: TeamId): Effect.Effect<Team, GroupNotFound | StorageUnavailable, GroupStore>
} = dual(
  2,
  Effect.fnUntraced(function* (
    actor: Member,
    id: TeamId
  ): Effect.fn.Return<Team, GroupNotFound | StorageUnavailable, GroupStore> {
    const store = yield* GroupStore
    const teams = yield* store.listTeams(actor.organizationId)
    const current = A.findFirst(teams, (team) => team.id === id)
    if (O.isNone(current)) return yield* missingTeam
    return current.value
  })
)

/**
 * The organization's teams.
 *
 * @see {@link Team} for the membership information returned for each team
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
 * @see {@link CreateTeam} for the fields needed to create a team
 * @category programs
 */
export const createTeam = Effect.fnUntraced(function* (
  command: CreateTeam
): Effect.fn.Return<Team, Forbidden | StorageUnavailable, CurrentActor | GroupStore | SecureRandom.SecureRandom> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const random = yield* SecureRandom.SecureRandom
  const rawId = yield* random.uuidV4()
  const id = TeamId.make(rawId)
  const record = recordedOf(GroupChange.cases.TeamCreated.make({ team: command.name }))
  const line = yield* lineFor(actor, record)
  return yield* store.createTeam({
    organization: actor.organizationId,
    id,
    name: command.name,
    line,
    fact: record.fact
  })
})

/**
 * Renames a team in this organization. Needs the admin role.
 *
 * @see {@link RenameTeam} for the replacement name
 * @category programs
 */
export const renameTeam = Effect.fnUntraced(function* (input: {
  readonly id: TeamId
  readonly command: RenameTeam
}): Effect.fn.Return<
  Team,
  Forbidden | GroupNotFound | StorageUnavailable,
  CurrentActor | GroupStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const current = yield* teamNamed(actor, input.id)
  const record = recordedOf(GroupChange.cases.TeamRenamed.make({ from: current.name, to: input.command.name }))
  const line = yield* lineFor(actor, record)
  return yield* store.renameTeam({
    organization: actor.organizationId,
    id: input.id,
    name: input.command.name,
    line,
    fact: record.fact
  })
})

/**
 * Deletes a team. Needs the admin role.
 *
 * @see {@link GroupNotFound} for the response when the team no longer exists
 * @category programs
 */
export const deleteTeam = Effect.fnUntraced(function* (
  id: TeamId
): Effect.fn.Return<
  void,
  Forbidden | GroupNotFound | StorageUnavailable,
  CurrentActor | GroupStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const current = yield* teamNamed(actor, id)
  const record = recordedOf(GroupChange.cases.TeamDeleted.make({ team: current.name }))
  const line = yield* lineFor(actor, record)
  return yield* store.deleteTeam({ organization: actor.organizationId, id, line, fact: record.fact })
})

/**
 * Adds a member of this organization to a team. A member of another organization is refused.
 *
 * @see {@link GroupNotFound} for a team or person missing from this organization
 * @see {@link TeamMemberRefused} for the refusal when the person has no sign-in account
 * @category programs
 */
export const addTeamMember = Effect.fnUntraced(function* (input: {
  readonly id: TeamId
  readonly command: AddTeamMember
}): Effect.fn.Return<
  Team,
  Forbidden | GroupNotFound | TeamMemberRefused | StorageUnavailable,
  CurrentActor | GroupStore | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const named = yield* teamAndPerson({ actor, team: input.id, member: input.command.memberId })
  const record = recordedOf(GroupChange.cases.TeamMemberAdded.make(named))
  const line = yield* lineFor(actor, record)
  return yield* store.addMember({
    organization: actor.organizationId,
    id: input.id,
    member: input.command.memberId,
    line,
    fact: record.fact
  })
})

/**
 * Removes a member from a team. Needs the admin role.
 *
 * @see {@link GroupNotFound} for a team or person missing from this organization
 * @category programs
 */
export const removeTeamMember = Effect.fnUntraced(function* (input: {
  readonly id: TeamId
  readonly member: MemberId
}): Effect.fn.Return<
  Team,
  Forbidden | GroupNotFound | StorageUnavailable,
  CurrentActor | GroupStore | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const named = yield* teamAndPerson({ actor, team: input.id, member: input.member })
  const record = recordedOf(GroupChange.cases.TeamMemberRemoved.make(named))
  const line = yield* lineFor(actor, record)
  return yield* store.removeMember({
    organization: actor.organizationId,
    id: input.id,
    member: input.member,
    line,
    fact: record.fact
  })
})

/**
 * The organization's defined roles.
 *
 * @see {@link DefinedRole} for the permissions described by each role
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
 * @see {@link DefinedRoleRefused} for the reasons a role definition can be rejected
 * @category programs
 */
export const defineRole = Effect.fnUntraced(function* (
  command: DefineRole
): Effect.fn.Return<
  DefinedRole,
  Forbidden | DefinedRoleRefused | StorageUnavailable,
  CurrentActor | GroupStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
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
 * @see {@link DefinedRoleGrant} for the association between a member and a defined role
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
 * @see {@link DefinedRoleRefused} for the reasons a grant can be refused
 * @category programs
 */
export const grantRole = Effect.fnUntraced(function* (
  command: GrantDefinedRole
): Effect.fn.Return<
  DefinedRoleGrant,
  Forbidden | GroupNotFound | DefinedRoleRefused | StorageUnavailable,
  CurrentActor | GroupStore | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const people = yield* PeopleStore
  const person = yield* people.find({ organization: actor.organizationId, member: command.memberId })
  if (O.isNone(person)) return yield* missingPerson
  const record = recordedOf(GroupChange.cases.DefinedRoleGranted.make({ name: person.value.name, role: command.name }))
  const line = yield* lineFor(actor, record)
  return yield* store.grant({
    organization: actor.organizationId,
    member: command.memberId,
    name: command.name,
    line,
    fact: record.fact
  })
})

/**
 * Revokes a defined role. The stored admin, editor or viewer role stays.
 *
 * @see {@link DefinedRoleGrant} for the member and role identified by a grant
 * @category programs
 */
export const revokeRole = Effect.fnUntraced(function* (
  member: MemberId
): Effect.fn.Return<
  void,
  Forbidden | GroupNotFound | StorageUnavailable,
  CurrentActor | GroupStore | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* GroupStore
  const people = yield* PeopleStore
  const person = yield* people.find({ organization: actor.organizationId, member })
  if (O.isNone(person)) return yield* missingPerson
  const grants = yield* store.listGrants(actor.organizationId)
  const held = A.findFirst(grants, (grant) => grant.memberId === member)
  if (O.isNone(held))
    return yield* GroupNotFound.make({ reason: Sentence.make("That person does not hold a defined role.") })
  const record = recordedOf(
    GroupChange.cases.DefinedRoleRevoked.make({ name: person.value.name, role: held.value.name })
  )
  const line = yield* lineFor(actor, record)
  return yield* store.revoke({ organization: actor.organizationId, member, line, fact: record.fact })
})

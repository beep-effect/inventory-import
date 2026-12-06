/**
 * Teams and defined roles on the People page. An admin groups members and defines a role under the three. A team
 * does not change who may see or change items and imports.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { DefinedRole } from "@inventory/access-contract/People/values/DefinedRole.value"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { DefinedRoleName } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { pluginPermissionsOf } from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { failureOf, sayError } from "@inventory/client/SayError.rules"
import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"
import { Button } from "@inventory/ui/components/button"
import { Input } from "@inventory/ui/components/input"
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"

import { roleWords } from "../Access.data.ts"
import {
  addMemberToTeam,
  createNamedTeam,
  defineNamedRole,
  definedGrants,
  definedRoles,
  deleteNamedTeam,
  grantNamedRole,
  keptPermissions,
  removeMemberFromTeam,
  revokeNamedRole,
  roleBase,
  roleName,
  takenAway,
  teamName,
  teams
} from "./Groups.atoms.ts"
import { people } from "./People.atoms.ts"

const resources = ["organization", "member", "invitation", "team", "ac"] as const

const permissionKey: {
  (action: string): (resource: string) => string
  (resource: string, action: string): string
} = dual(2, (resource: string, action: string): string => `${resource}:${action}`)

const nameOf: {
  (memberId: string): (members: ReadonlyArray<Person>) => string
  (members: ReadonlyArray<Person>, memberId: string): string
} = dual(2, (members: ReadonlyArray<Person>, memberId: string): string => {
  const person = A.findFirst(members, (one) => one.memberId === memberId)
  return O.match(person, { onNone: () => memberId, onSome: (one) => one.name })
})

const membersOf = (peopleList: AsyncResult.AsyncResult<ReadonlyArray<Person>, unknown>): ReadonlyArray<Person> =>
  pipe(AsyncResult.value(peopleList), O.toArray, A.flatten)

function CreateTeam() {
  const [name, setName] = useAtom(teamName)
  const createTeam = useAtomSet(createNamedTeam)
  useAtomMount(createNamedTeam)
  const submit = () => {
    const team = DisplayName.decodeOption(name)
    if (O.isNone(team)) return
    createTeam(team.value)
    setName("")
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Input
        aria-label="Team name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Floor"
      />
      <Button variant="outline" onClick={submit}>
        Create team
      </Button>
    </div>
  )
}

function TeamMemberRow(props: {
  readonly team: Team
  readonly memberId: MemberId
  readonly members: ReadonlyArray<Person>
}) {
  const removeMember = useAtomSet(removeMemberFromTeam)
  return (
    <div className="flex items-center gap-2 text-sm">
      <span>{nameOf(props.members, props.memberId)}</span>
      <Button variant="ghost" size="sm" onClick={() => removeMember({ id: props.team.id, member: props.memberId })}>
        Remove
      </Button>
    </div>
  )
}

function AddToTeam(props: { readonly team: Team; readonly members: ReadonlyArray<Person> }) {
  const addMember = useAtomSet(addMemberToTeam)
  const choose = (value: string) => {
    const member = MemberId.decodeOption(value)
    if (O.isNone(member)) return
    addMember({ id: props.team.id, member: member.value })
  }
  return (
    <NativeSelect
      aria-label={`Add someone to ${props.team.name}`}
      value=""
      onChange={(event) => choose(event.target.value)}
    >
      <NativeSelectOption value="">Add someone</NativeSelectOption>
      {A.map(props.members, (person) => (
        <NativeSelectOption key={person.memberId} value={person.memberId}>
          {person.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

function TeamCard(props: { readonly team: Team; readonly members: ReadonlyArray<Person> }) {
  const removeTeam = useAtomSet(deleteNamedTeam)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{props.team.name}</span>
        <Button variant="ghost" size="sm" onClick={() => removeTeam(props.team.id)}>
          Delete
        </Button>
      </div>
      {A.map(props.team.members, (memberId) => (
        <TeamMemberRow key={memberId} team={props.team} memberId={memberId} members={props.members} />
      ))}
      <AddToTeam team={props.team} members={props.members} />
    </div>
  )
}

function TeamList() {
  const teamList = useAtomValue(teams)
  const members = membersOf(useAtomValue(people))
  useAtomMount(deleteNamedTeam)
  useAtomMount(addMemberToTeam)
  useAtomMount(removeMemberFromTeam)
  if (AsyncResult.isFailure(teamList)) {
    return (
      <p className="text-sm text-destructive">
        {pipe(teamList.cause, failureOf, (words) => sayError(words, { fields: {} })).sentence}
      </p>
    )
  }
  const rows = AsyncResult.value(teamList)
  if (O.isNone(rows)) return null
  if (A.isReadonlyArrayEmpty(rows.value)) {
    return <p className="text-sm text-muted-foreground">No teams yet. Name one to group people.</p>
  }
  return A.map(rows.value, (team) => <TeamCard key={team.id} team={team} members={members} />)
}

function TeamsSection() {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium">Teams</h2>
      <p className="text-sm text-muted-foreground">
        A team is a group of people in this organization. It does not change who may see or change items and imports.
      </p>
      <CreateTeam />
      <TeamList />
    </section>
  )
}

function DefineRoleForm() {
  const [base, setBase] = useAtom(roleBase)
  const [newRole, setNewRole] = useAtom(roleName)
  const [, setAway] = useAtom(takenAway)
  const kept = useAtomValue(keptPermissions)
  const defineRole = useAtomSet(defineNamedRole)
  useAtomMount(defineNamedRole)
  const chooseBase = (value: string) => {
    if (!Role.is(value)) return
    setBase(value)
    setAway(HashSet.empty())
  }
  const submit = () => {
    const named = DefinedRoleName.decodeOption(newRole)
    if (O.isNone(named)) return
    defineRole({ name: named.value, base, permissions: kept })
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Input
        aria-label="Role name"
        value={newRole}
        onChange={(event) => setNewRole(event.target.value)}
        placeholder="floor-lead"
      />
      <NativeSelect aria-label="Base role" value={base} onChange={(event) => chooseBase(event.target.value)}>
        {A.map(Role.literals, (role) => (
          <NativeSelectOption key={role} value={role}>
            {roleWords[role]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button variant="outline" onClick={submit}>
        Define role
      </Button>
    </div>
  )
}

function PermissionButton(props: {
  readonly resource: string
  readonly action: string
  readonly away: HashSet.HashSet<string>
  readonly setAway: (next: HashSet.HashSet<string>) => void
}) {
  const key = permissionKey(props.resource, props.action)
  const removed = HashSet.has(props.away, key)
  const toggle = () => props.setAway(removed ? HashSet.remove(props.away, key) : HashSet.add(props.away, key))
  const label = removed ? `Put back ${props.resource} ${props.action}` : `Take away ${props.resource} ${props.action}`
  return (
    <Button variant="ghost" size="sm" onClick={toggle}>
      {label}
    </Button>
  )
}

function PermissionResource(props: {
  readonly resource: (typeof resources)[number]
  readonly away: HashSet.HashSet<string>
  readonly setAway: (next: HashSet.HashSet<string>) => void
}) {
  const base = useAtomValue(roleBase)
  return A.map(pluginPermissionsOf(base)[props.resource], (action) => (
    <PermissionButton
      key={permissionKey(props.resource, action)}
      resource={props.resource}
      action={action}
      away={props.away}
      setAway={props.setAway}
    />
  ))
}

function PermissionList() {
  const [away, setAway] = useAtom(takenAway)
  return A.map(resources, (resource) => (
    <PermissionResource key={resource} resource={resource} away={away} setAway={setAway} />
  ))
}

function RoleLines() {
  const roleList = useAtomValue(definedRoles)
  const rows = AsyncResult.value(roleList)
  if (O.isNone(rows)) return null
  if (A.isReadonlyArrayEmpty(rows.value)) return <p className="text-sm text-muted-foreground">No defined roles yet.</p>
  return A.map(rows.value, (role) => (
    <p key={role.name} className="text-sm">
      {role.name} under {roleWords[role.base]}
    </p>
  ))
}

function grantChoice(value: string): O.Option<{ readonly member: MemberId; readonly name: DefinedRoleName }> {
  const parts = Str.split(value, ":")
  const member = MemberId.decodeOption(A.headNonEmpty(parts))
  const role = O.flatMap(A.get(parts, 1), DefinedRoleName.decodeOption)
  if (O.isNone(member) || O.isNone(role)) return O.none()
  return O.some({ member: member.value, name: role.value })
}

function GrantOption(props: { readonly person: Person; readonly role: DefinedRole }) {
  return (
    <NativeSelectOption value={`${props.person.memberId}:${props.role.name}`}>
      {props.person.name}: {props.role.name}
    </NativeSelectOption>
  )
}

function GrantControl() {
  const grant = useAtomSet(grantNamedRole)
  const roles = pipe(AsyncResult.value(useAtomValue(definedRoles)), O.toArray, A.flatten)
  const members = membersOf(useAtomValue(people))
  useAtomMount(grantNamedRole)
  const choose = (value: string) => {
    const choice = grantChoice(value)
    if (O.isNone(choice)) return
    grant(choice.value)
  }
  return (
    <NativeSelect aria-label="Person to grant" value="" onChange={(event) => choose(event.target.value)}>
      <NativeSelectOption value="">Grant a role</NativeSelectOption>
      {A.flatMap(roles, (role) =>
        A.map(members, (person) => <GrantOption key={`${person.memberId}:${role.name}`} person={person} role={role} />)
      )}
    </NativeSelect>
  )
}

function GrantRow(props: {
  readonly memberId: MemberId
  readonly role: string
  readonly members: ReadonlyArray<Person>
}) {
  const revoke = useAtomSet(revokeNamedRole)
  return (
    <div className="flex items-center gap-2 text-sm">
      <span>
        {nameOf(props.members, props.memberId)} holds {props.role}
      </span>
      <Button variant="ghost" size="sm" onClick={() => revoke(props.memberId)}>
        Revoke
      </Button>
    </div>
  )
}

function GrantLines() {
  const grants = useAtomValue(definedGrants)
  const members = membersOf(useAtomValue(people))
  useAtomMount(revokeNamedRole)
  const rows = AsyncResult.value(grants)
  if (O.isNone(rows)) return null
  return A.map(rows.value, (grantRow) => (
    <GrantRow key={grantRow.memberId} memberId={grantRow.memberId} role={grantRow.name} members={members} />
  ))
}

function DefinedRolesSection() {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium">Defined roles</h2>
      <p className="text-sm text-muted-foreground">
        A defined role sits under admin, editor or viewer and can only take permissions away. The stored role stays one
        of those three.
      </p>
      <DefineRoleForm />
      <PermissionList />
      <RoleLines />
      <div className="flex flex-wrap gap-2">
        <GrantControl />
      </div>
      <GrantLines />
    </section>
  )
}

/**
 * Teams and defined roles. Rendered for an admin.
 *
 * @category constructors
 */
export function GroupsPanel() {
  return (
    <div className="flex flex-col gap-8 px-4 pb-8 sm:px-9">
      <TeamsSection />
      <DefinedRolesSection />
    </div>
  )
}

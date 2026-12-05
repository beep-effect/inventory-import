/**
 * Teams and defined roles on the People page. An admin groups members and defines a role under the three. A team
 * does not change who may see or change items and imports.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { DefinedRoleName } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { pluginPermissionsOf } from "@inventory/access-contract/People/values/PluginPermissions.value"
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
  definedGrants,
  definedRoles,
  defineNamedRole,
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

const permissionKey = (resource: string, action: string): string => `${resource}:${action}`

/**
 * Teams and defined roles. Rendered for an admin.
 *
 * @category constructors
 */
export function GroupsPanel() {
  const teamList = useAtomValue(teams)
  const roleList = useAtomValue(definedRoles)
  const grants = useAtomValue(definedGrants)
  const peopleList = useAtomValue(people)
  const [name, setName] = useAtom(teamName)
  const createTeam = useAtomSet(createNamedTeam)
  const removeTeam = useAtomSet(deleteNamedTeam)
  const addMember = useAtomSet(addMemberToTeam)
  const removeMember = useAtomSet(removeMemberFromTeam)
  const [base, setBase] = useAtom(roleBase)
  const [newRole, setNewRole] = useAtom(roleName)
  const [away, setAway] = useAtom(takenAway)
  const kept = useAtomValue(keptPermissions)
  const defineRole = useAtomSet(defineNamedRole)
  const grant = useAtomSet(grantNamedRole)
  const revoke = useAtomSet(revokeNamedRole)
  useAtomMount(createNamedTeam)
  useAtomMount(deleteNamedTeam)
  useAtomMount(addMemberToTeam)
  useAtomMount(removeMemberFromTeam)
  useAtomMount(defineNamedRole)
  useAtomMount(grantNamedRole)
  useAtomMount(revokeNamedRole)
  const members = O.getOrElse(AsyncResult.value(peopleList), () => A.empty<Person>())
  const basePermissions = pluginPermissionsOf(base)
  const resources = ["organization", "member", "invitation", "team", "ac"] as const
  return (
    <div className="flex flex-col gap-8 px-4 pb-8 sm:px-9">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Teams</h2>
        <p className="text-sm text-muted-foreground">
          A team is a group of people in this organization. It does not change who may see or change items and imports.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Team name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Floor"
          />
          <Button
            variant="outline"
            onClick={() => {
              const team = S.decodeOption(DisplayName)(name)
              if (O.isSome(team)) {
                createTeam(team.value)
                setName("")
              }
            }}
          >
            Create team
          </Button>
        </div>
        {O.match(AsyncResult.value(teamList), {
          onNone: () => null,
          onSome: (rows) =>
            rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No teams yet. Name one to group people.</p>
            ) : (
              A.map(rows, (team) => (
                <div key={team.id} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{team.name}</span>
                    <Button variant="ghost" size="sm" onClick={() => removeTeam(team.id)}>
                      Delete
                    </Button>
                  </div>
                  {A.map(team.members, (memberId) => {
                    const person = A.findFirst(members, (one) => one.memberId === memberId)
                    return (
                      <div key={memberId} className="flex items-center gap-2 text-sm">
                        <span>{O.match(person, { onNone: () => memberId, onSome: (one) => one.name })}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMember({ id: team.id, member: memberId })}
                        >
                          Remove
                        </Button>
                      </div>
                    )
                  })}
                  <NativeSelect
                    aria-label={`Add someone to ${team.name}`}
                    value=""
                    onChange={(event) => {
                      const member = S.decodeOption(MemberId)(event.target.value)
                      if (O.isSome(member)) addMember({ id: team.id, member: member.value })
                    }}
                  >
                    <NativeSelectOption value="">Add someone</NativeSelectOption>
                    {A.map(members, (person) => (
                      <NativeSelectOption key={person.memberId} value={person.memberId}>
                        {person.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ))
            )
        })}
        {AsyncResult.isFailure(teamList) ? (
          <p className="text-sm text-destructive">{sayError(failureOf(teamList.cause), { fields: {} }).sentence}</p>
        ) : null}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Defined roles</h2>
        <p className="text-sm text-muted-foreground">
          A defined role sits under admin, editor or viewer and can only take permissions away. The stored role stays
          one of those three.
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Role name"
            value={newRole}
            onChange={(event) => setNewRole(event.target.value)}
            placeholder="floor-lead"
          />
          <NativeSelect
            aria-label="Base role"
            value={base}
            onChange={(event) => {
              const next = event.target.value
              if (S.is(Role)(next)) {
                setBase(next)
                setAway(HashSet.empty())
              }
            }}
          >
            {A.map(Role.literals, (role) => (
              <NativeSelectOption key={role} value={role}>
                {roleWords[role]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            variant="outline"
            onClick={() => {
              const named = S.decodeOption(DefinedRoleName)(newRole)
              if (O.isSome(named)) defineRole({ name: named.value, base, permissions: kept })
            }}
          >
            Define role
          </Button>
        </div>
        {A.map(resources, (resource) =>
          A.map(basePermissions[resource], (action) => {
            const key = permissionKey(resource, action)
            const removed = HashSet.has(away, key)
            return (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                onClick={() => setAway(removed ? HashSet.remove(away, key) : HashSet.add(away, key))}
              >
                {removed ? `Put back ${resource} ${action}` : `Take away ${resource} ${action}`}
              </Button>
            )
          })
        )}
        {O.match(AsyncResult.value(roleList), {
          onNone: () => null,
          onSome: (rows) =>
            rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No defined roles yet.</p>
            ) : (
              A.map(rows, (role) => (
                <p key={role.name} className="text-sm">
                  {role.name} under {roleWords[role.base]}
                </p>
              ))
            )
        })}
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            aria-label="Person to grant"
            value=""
            onChange={(event) => {
              const [memberText, roleText] = Str.split(event.target.value, ":")
              const member = S.decodeOption(MemberId)(memberText)
              const role = roleText === undefined ? O.none() : S.decodeOption(DefinedRoleName)(roleText)
              if (O.isSome(member) && O.isSome(role)) grant({ member: member.value, name: role.value })
            }}
          >
            <NativeSelectOption value="">Grant a role</NativeSelectOption>
            {A.flatMap(
              O.getOrElse(AsyncResult.value(roleList), () => A.empty()),
              (role) =>
                A.map(members, (person) => (
                  <NativeSelectOption key={`${person.memberId}:${role.name}`} value={`${person.memberId}:${role.name}`}>
                    {person.name}: {role.name}
                  </NativeSelectOption>
                ))
            )}
          </NativeSelect>
        </div>
        {O.match(AsyncResult.value(grants), {
          onNone: () => null,
          onSome: (rows) =>
            A.map(rows, (grantRow) => {
              const person = A.findFirst(members, (one) => one.memberId === grantRow.memberId)
              return (
                <div key={grantRow.memberId} className="flex items-center gap-2 text-sm">
                  <span>
                    {O.match(person, { onNone: () => grantRow.memberId, onSome: (one) => one.name })} holds{" "}
                    {grantRow.name}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => revoke(grantRow.memberId)}>
                    Revoke
                  </Button>
                </div>
              )
            })
        })}
      </section>
    </div>
  )
}

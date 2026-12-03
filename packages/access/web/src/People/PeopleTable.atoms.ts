/**
 * The People list's columns, for the person signed in: an admin's Role is a choice and their rows have Remove.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { hasRole } from "@inventory/kernel/Role"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"

import { roleWords } from "../Access.data.ts"
import { actor as signedIn } from "../Session/Session.atoms.ts"
import { changeRole, remove } from "./People.atoms.ts"
import {
  PeopleTableEmailCell,
  PeopleTableJoinedCell,
  PeopleTableNameCell,
  PeopleTableRemoveCell,
  PeopleTableRoleCell
} from "./PeopleTable.component.tsx"
import type { PersonRow } from "./values/PersonRow.value.ts"

/**
 * The list's columns, for the person signed in: an admin's Role is a choice and their rows have Remove. The cells
 * write through the registry they are read in, so the columns are made again only when the person signed in changes.
 */
export const peopleColumns = Atom.readable((get): ReadonlyArray<ListColumn<PersonRow>> => {
  const actor = get(signedIn)
  const admin = O.exists(actor, (member) => hasRole(member.role, "admin"))
  const registry = get.registry
  const removePerson = (person: Person) => registry.set(remove, person)
  return [
    {
      title: O.none(),
      id: "name",
      label: "Name",
      width: O.some(280),
      value: O.some(({ person }) => person.name),
      // The signed-in person's own row says so: the role and Remove beside it act on themself.
      cell: O.some(({ person }) =>
        PeopleTableNameCell({ person, you: O.exists(actor, (member) => person.memberId === member.id) })
      )
    },
    {
      width: O.none(),
      id: "email",
      label: "Email",
      // Opened for the screen: the search reads this value, and a Redacted would read as nothing.
      value: O.some(({ person }) => O.match(person.email, { onNone: () => "", onSome: Redacted.value })),
      cell: O.some(PeopleTableEmailCell),
      title: O.some(({ person }) => O.match(person.email, { onNone: () => "Not set", onSome: Redacted.value })),
      blank: ({ person }) => O.isNone(person.email)
    },
    {
      title: O.none(),
      id: "role",
      label: "Role",
      width: O.some(260),
      // Admin, Editor, Viewer: in the order of what each may do, and alphabetical too.
      value: O.some(({ person }) => roleWords[person.role]),
      facet: true,
      cell: O.some(({ person, saving }) =>
        PeopleTableRoleCell({ person, saving, admin, onRole: (role) => changeRole(registry)(person, role) })
      )
    },
    {
      id: "joined",
      label: "Joined",
      width: O.some(190),
      // Sorted by the moment itself, as ISO text.
      value: O.some(({ person }) => O.match(person.joinedAt, { onNone: () => "", onSome: DateTime.formatIso })),
      searchable: false,
      cell: O.some(PeopleTableJoinedCell),
      title: O.some(({ person }) => O.match(person.joinedAt, { onNone: () => "Not set", onSome: when })),
      blank: ({ person }) => O.isNone(person.joinedAt)
    },
    ...(admin
      ? [
          {
            title: O.none(),
            value: O.none(),
            id: "actions",
            label: "Remove",
            width: O.some(120),
            end: true,
            cell: O.some(({ person }: PersonRow) => PeopleTableRemoveCell({ person, actor, onRemove: removePerson }))
          }
        ]
      : [])
  ]
})

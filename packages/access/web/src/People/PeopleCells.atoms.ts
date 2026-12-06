/**
 * What each cell of the People table draws, by the member its row is: the table hands a cell the row's fields only, so
 * a cell finds the person, whether their role is being saved, and who is looking here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { hasRole } from "@inventory/kernel/Role"

import { actor as signedIn } from "../Session/Session.atoms.ts"
import { changeRole, peopleRows, remove } from "./People.atoms.ts"
import type { PersonRow } from "./values/PersonRow.value.ts"

/**
 * The row of a member, with whether their role is on its way to the server; none once they are gone.
 *
 * @category getters
 */
export const personRowOf = perKey((memberId: string) =>
  Atom.readable((get): O.Option<PersonRow> =>
    A.findFirst(get(peopleRows), ({ person }) => person.memberId === memberId)
  )
)

/**
 * Whether a member is the one signed in: their row says "(you)".
 *
 * @category getters
 */
export const youOf = perKey((memberId: string) =>
  Atom.readable((get): boolean => O.exists(get(signedIn), (member) => member.id === memberId))
)

/**
 * What a member's role cell takes: the person, whether their role is being saved, whether an admin is looking, and
 * what to do with a role chosen.
 *
 * @category getters
 */
export const roleCellOf = perKey((memberId: string) =>
  Atom.readable(
    (
      get
    ): O.Option<{
      readonly person: Person
      readonly saving: boolean
      readonly admin: boolean
      readonly onRole: (role: Role) => void
    }> => {
      const admin = O.exists(get(signedIn), (member) => hasRole(member.role, "admin"))
      const registry = get.registry
      return O.map(get(personRowOf(memberId)), ({ person, saving }) => ({
        person,
        saving,
        admin,
        onRole: (role: Role) => changeRole(registry)(person, role)
      }))
    }
  )
)

/**
 * What a member's Remove cell takes: the person, the member signed in, and what to do once the removal is confirmed.
 *
 * @category getters
 */
export const removeCellOf = perKey((memberId: string) =>
  Atom.readable(
    (
      get
    ): O.Option<{
      readonly person: Person
      readonly actor: O.Option<Member>
      readonly onRemove: (person: Person) => void
    }> => {
      const actor = get(signedIn)
      const registry = get.registry
      return O.map(get(personRowOf(memberId)), ({ person }) => ({
        person,
        actor,
        onRemove: (gone: Person) => registry.set(remove, gone)
      }))
    }
  )
)

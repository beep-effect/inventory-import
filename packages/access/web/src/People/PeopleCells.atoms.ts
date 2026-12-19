/**
 * People table cells receive only the row's fields. Given a member ID, {@link roleCellOf} finds the person and
 * whether their role is being saved. {@link removeCellOf} identifies the person and the signed-in member, and
 * {@link youOf} tells the name cell whether to show "(you)".
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { PeopleWritePath } from "@inventory/access-contract/People/PeopleWritePath.read"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { memberKey } from "@inventory/client/Member.atoms"
import type { Member } from "@inventory/kernel/Member"
import { sameMemberKey } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { hasRole } from "@inventory/kernel/Role"

import { actor as signedIn } from "../Session/Session.atoms.ts"
import { peopleDetails, peopleLabels } from "./Groups.atoms.ts"
import { changeRole, peopleRows, peopleWritePath, remove } from "./People.atoms.ts"
import { isOnlyAdmin } from "./People.rules.ts"
import type { PersonRow } from "./values/PersonRow.value.ts"

/**
 * The member's {@link PersonRow} in {@link peopleRows}, including whether their role is on its way to the server.
 * Once the member leaves, the lookup returns none.
 *
 * @category getters
 */
const personRowOf = perKey((memberId: string) =>
  Atom.readable((get): O.Option<PersonRow> =>
    A.findFirst(get(peopleRows), ({ person }) => person.memberId === memberId)
  )
)

/**
 * Whether a member is the one signed in ({@link signedIn}). Their row says "(you)".
 *
 * @category getters
 */
export const youOf = perKey((memberId: string) =>
  Atom.readable((get): boolean => O.exists(get(signedIn), (member) => member.id === memberId))
)

/**
 * What a member's role cell takes: the person, whether their role is being saved, whether an admin can edit with
 * the current {@link peopleWritePath}, and how to apply the chosen role with {@link changeRole}.
 *
 * @category getters
 */
export const roleCellOf = perKey((memberId: string) =>
  Atom.readable(
    (
      get
    ): O.Option<{
      readonly say: Atom.Type<typeof peopleLabels>
      readonly detail: Atom.Type<typeof peopleDetails>
      readonly person: Person
      readonly saving: boolean
      readonly admin: boolean
      readonly onRole: (role: Role) => void
    }> => {
      const admin = O.isSome(get(peopleWritePath)) && O.exists(get(signedIn), (member) => hasRole(member.role, "admin"))
      const registry = get.registry
      const pressedAs = get(memberKey)
      return O.map(get(personRowOf(memberId)), ({ person, saving }) => ({
        say: get(peopleLabels),
        detail: get(peopleDetails),
        person,
        saving,
        admin,
        onRole: (role: Role) => {
          if (sameMemberKey(pressedAs, registry.get(memberKey))) changeRole(registry)({ person, role })
        }
      }))
    }
  )
)

/**
 * What a member's Remove cell takes: the person, the member signed in, whether they are the only admin of the list
 * as shown ({@link isOnlyAdmin}, which holds their Remove button), and how to call {@link remove} after
 * confirmation. There is no cell until {@link peopleWritePath} is known. The Model case of
 * {@link PeopleWritePath} also requires a linked account.
 *
 * @category getters
 */
export const removeCellOf = perKey((memberId: string) =>
  Atom.readable(
    (
      get
    ): O.Option<{
      readonly say: Atom.Type<typeof peopleLabels>
      readonly detail: Atom.Type<typeof peopleDetails>
      readonly person: Person
      readonly actor: O.Option<Member>
      readonly onlyAdmin: boolean
      readonly onRemove: (person: Person) => void
    }> => {
      const actor = get(signedIn)
      const shown = A.map(get(peopleRows), ({ person }) => person)
      const registry = get.registry
      const pressedAs = get(memberKey)
      const path = get(peopleWritePath)
      return get(personRowOf(memberId)).pipe(
        O.filter(({ person }) =>
          O.exists(path, (path) => PeopleWritePath.guards.Stored(path) || O.isSome(person.userId))
        ),
        O.map(({ person }) => ({
          say: get(peopleLabels),
          detail: get(peopleDetails),
          person,
          actor,
          onlyAdmin: isOnlyAdmin({ people: shown, person }),
          onRemove: (gone: Person) => {
            if (sameMemberKey(pressedAs, registry.get(memberKey))) registry.set(remove, gone)
          }
        }))
      )
    }
  )
)

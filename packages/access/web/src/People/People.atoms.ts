/**
 * The People list, the optimistic role changes and removals it shows while the server answers, and whether the Add
 * person dialog is open.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { outlivesThePage } from "@inventory/client/Api.runtime"
import { ofMember } from "@inventory/client/Member.atoms"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import type { MemberId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"
import { toast } from "@inventory/ui/components/toast"

import { accessKeys } from "../Access.data.ts"
import type { AccessApiClient, AccessClient } from "../Access.runtime.ts"
import { accessApi } from "../Access.runtime.ts"
import { PersonRow } from "./values/PersonRow.value.ts"
import { RoleChange } from "./values/RoleChange.value.ts"

/**
 * The people of the organization, as the server has them, with each optimistic change on top while it is saved.
 *
 * @category constants
 */
export const people = shown(
  accessApi.query((api) => api.people.list(), { keep: "Unwatched", reactivityKeys: O.some(accessKeys.people) })
)

/** The people whose role is on its way to the server: their row shows the new role, and waits for it. */
const savingRoles = Atom.make(HashSet.empty<MemberId>())

/**
 * A change the server recorded before its list showed it: said as news, with no failure title, in the server's
 * sentence ("Tom Becker was removed. The list will show the change in a moment."). Any other answer says nothing.
 */
const sayListBehind: {
  <Input>(input: Input, registry: AtomRegistry.AtomRegistry): (answer: unknown) => void
  <Input>(answer: unknown, input: Input, registry: AtomRegistry.AtomRegistry): void
} = dual(3, <Input>(answer: unknown, _input: Input, _registry: AtomRegistry.AtomRegistry): void => {
  if (ListBehind.is(answer)) toast.info(answer.reason)
})

/** What sending a role change can fail with: whatever the client's `setRole` fails with. */
type RoleChangeFailure = Effect.Error<ReturnType<AccessApiClient["people"]["setRole"]>> | NotSentElsewhere

/**
 * A role change, shown at once and put back, with the reason, if the server refuses (the last admin of an
 * organization cannot become a viewer). It writes an audit line, so the activity is asked again.
 */
const sendRoleChange = Effect.fn("PeopleScreen.setRole")(function* (
  input: RoleChange
): Effect.fn.Return<Person | ListBehind, RoleChangeFailure, AtomRegistry.AtomRegistry | AccessClient> {
  const registry = yield* AtomRegistry.AtomRegistry
  const memberId = input.person.memberId
  registry.update(savingRoles, HashSet.add(memberId))
  return yield* accessApi
    .send((api) =>
      outlivesThePage(api.people.setRole({ params: { memberId }, payload: ChangeRole.make({ role: input.role }) }))
    )
    .pipe(Effect.ensuring(Effect.sync(() => registry.update(savingRoles, HashSet.remove(memberId)))))
})

/**
 * The optimistic write behind each role selector. A change recorded before the list showed it is said as news.
 *
 * @category programs
 */
export const setRole = optimisticWrite({
  send: sendRoleChange,
  changes: [
    optimisticChange(people, (list: ReadonlyArray<Person>, input: RoleChange) =>
      A.map(list, (entry) =>
        entry.memberId === input.person.memberId ? Person.make(Struct.assign(entry, { role: input.role })) : entry
      )
    )
  ],
  failed: (input) => `${input.person.name}'s role was not changed.`,
  settled: O.some(accessKeys.activity),
  onAnswer: sayListBehind
})

/**
 * A removal, shown at once and put back, with the reason, if the server refuses (an organization keeps an admin). A
 * removal recorded before the list showed it is said as news.
 *
 * @category programs
 */
export const remove = optimisticWrite({
  send: (person: Person) =>
    accessApi.send((api) => outlivesThePage(api.people.remove({ params: { memberId: person.memberId } }))),
  changes: [
    optimisticChange(people, (list: ReadonlyArray<Person>, person: Person) =>
      A.filter(list, (entry) => entry.memberId !== person.memberId)
    )
  ],
  failed: (person) => `${person.name} was not removed.`,
  settled: O.some(accessKeys.activity),
  onAnswer: sayListBehind
})

/** Writes the selected person's role through the same registry as their table.
 *
 * @category programs
 */
export const changeRole =
  (registry: AtomRegistry.AtomRegistry) =>
  (person: Person, role: Role): void =>
    registry.set(setRole, RoleChange.make({ person, role }))

/**
 * The list's rows: each says whether its role is on its way to the server. Carried in the row itself: the table
 * redraws a row when its data changes, and the list the server sends back after a change can be the very object shown
 * before.
 *
 * @category getters
 */
export const peopleRows = Atom.readable((get): ReadonlyArray<PersonRow> => {
  const saving = get(savingRoles)
  return get(people).pipe(
    AsyncResult.value,
    O.match({ onNone: A.empty<Person>, onSome: identity }),
    A.map((person) => PersonRow.make({ person, saving: HashSet.has(saving, person.memberId) }))
  )
})

/**
 * Whether the Add person dialog is open: the signed-in member's, as everything they open is.
 *
 * @category constants
 */
export const addOpen = ofMember(() => false)

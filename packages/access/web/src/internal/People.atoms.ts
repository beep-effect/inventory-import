/**
 * The People list and the optimistic role changes and removals it shows while the server answers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ChangeRole } from "@inventory/access-contract/People/People.payload"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { outlivesThePage } from "@inventory/client/Api.runtime"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { optimisticWrite, shown } from "@inventory/client/Optimistic.atoms"
import { optimisticChange } from "@inventory/client/Optimistic.rules"
import type { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { accessKeys } from "../Access.data.ts"
import type { AccessApiClient, AccessClient } from "../Access.runtime.ts"
import { accessApi } from "../Access.runtime.ts"
import { $AccessWebId } from "./identity.ts"

const $I = $AccessWebId.create("People")

/** A person as the table shows them: with whether their role is being saved. */
export class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(
  S.Struct({
    person: Person,
    saving: S.Boolean.pipe(S.annotateKey({ description: "Whether this row's role write is pending." }))
  }).pipe($I.annoteSchema("PersonRow", { description: "A person and whether their role is being saved." }))
) {}

/** The encoded table row. */
export declare namespace Row {
  export interface Encoded {
    readonly person: Person.Encoded
    readonly saving: boolean
  }
}

/** A member and the saving state displayed beside their role. */
export type PersonRow = Row

/** The people of the organization, as the server has them, with each optimistic change on top while it is saved. */
export const people = shown(
  accessApi.query((api) => api.people.list(), { keep: "unwatched", reactivityKeys: O.some(accessKeys.people) })
)

/** The people whose role is on its way to the server: their row shows the new role, and waits for it. */
const savingRoles = Atom.make(HashSet.empty<MemberId>())

/** A role change the person made on one row. */
export class RoleChange extends S.Opaque<RoleChange, { readonly brand: unique symbol }>()(
  S.Struct({
    person: Person,
    role: Role.pipe(S.annotateKey({ description: "The new role selected for the write." }))
  }).pipe($I.annoteSchema("RoleChange", { description: "The role chosen for one person." }))
) {}

/** The encoded selection of a new role. */
export declare namespace RoleChange {
  export interface Encoded {
    readonly person: Person.Encoded
    readonly role: Role.Encoded
  }
}

/** What sending a role change can fail with: whatever the client's `setRole` fails with. */
type RoleChangeFailure = Effect.Error<ReturnType<AccessApiClient["people"]["setRole"]>> | NotSentElsewhere

/**
 * A role change, shown at once and put back, with the reason, if the server refuses (the last admin of an
 * organization cannot become a viewer). It writes an audit line, so the activity is asked again.
 */
const sendRoleChange = Effect.fn("PeopleScreen.setRole")(function* (
  input: RoleChange
): Effect.fn.Return<Person, RoleChangeFailure, AtomRegistry.AtomRegistry | AccessClient> {
  const registry = yield* AtomRegistry.AtomRegistry
  const memberId = input.person.memberId
  registry.update(savingRoles, HashSet.add(memberId))
  return yield* accessApi
    .send((api) =>
      outlivesThePage(api.people.setRole({ params: { memberId }, payload: ChangeRole.make({ role: input.role }) }))
    )
    .pipe(Effect.ensuring(Effect.sync(() => registry.update(savingRoles, HashSet.remove(memberId)))))
})

/** The optimistic write behind each role selector. */
export const setRole = optimisticWrite({
  send: sendRoleChange,
  changes: [
    optimisticChange(people, (list: ReadonlyArray<Person>, input: RoleChange) =>
      A.map(list, (entry) =>
        entry.memberId === input.person.memberId ? Person.make({ ...entry, role: input.role }) : entry
      )
    )
  ],
  failed: (input) => `${input.person.name}'s role was not changed.`,
  settled: O.some(accessKeys.activity)
})

/** A removal, shown at once and put back, with the reason, if the server refuses (an organization keeps an admin). */
export const remove = optimisticWrite({
  send: (person: Person) =>
    accessApi.send((api) => outlivesThePage(api.people.remove({ params: { memberId: person.memberId } }))),
  changes: [
    optimisticChange(people, (list: ReadonlyArray<Person>, person: Person) =>
      A.filter(list, (entry) => entry.memberId !== person.memberId)
    )
  ],
  failed: (person) => `${person.name} was not removed.`,
  settled: O.some(accessKeys.activity)
})

/** Writes the selected person's role through the same registry as their table. */
export const changeRole =
  (registry: AtomRegistry.AtomRegistry) =>
  (person: Person, role: Role): void =>
    registry.set(setRole, RoleChange.make({ person, role }))

/**
 * The list's rows: each says whether its role is on its way to the server. Carried in the row itself: the table
 * redraws a row when its data changes, and the list the server sends back after a change can be the very object shown
 * before.
 */
export const peopleRows = Atom.readable((get): ReadonlyArray<PersonRow> => {
  const saving = get(savingRoles)
  return A.map(O.match(AsyncResult.value(get(people)), { onNone: A.empty<Person>, onSome: identity }), (person) =>
    Row.make({ person, saving: HashSet.has(saving, person.memberId) })
  )
})

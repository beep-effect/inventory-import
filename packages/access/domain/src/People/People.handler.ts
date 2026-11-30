/**
 * The four things done about an organization's people. Reading the list is any member's; adding, changing a role
 * and removing need the admin role, and each writes one audit line with its change or nothing at all.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { AddPerson, AddPersonOutcome, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import { ActivityId, MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { $AccessDomainId } from "../internal/identity.ts"
import { alreadyMember, noAccount } from "./AddPerson.rules.ts"
import { lastAdminSentence, personNotFoundSentence } from "./LastAdmin.rules.ts"
import type { PeopleStoreShape } from "./PeopleStore.port.ts"
import { AddPersonWrite, PeopleStore, RemovePersonWrite, SetRoleWrite } from "./PeopleStore.port.ts"
import { AddWrite } from "./values/AddWrite.value.ts"
import { RemoveWrite } from "./values/RemoveWrite.value.ts"
import { RoleWrite } from "./values/RoleWrite.value.ts"

const $I = $AccessDomainId.create("People/People")

const PeopleAction = LiteralKit(["Added a person", "Changed a role", "Removed a person"]).pipe(
  $I.annoteSchema("PeopleAction", { description: "The action recorded for a change to an organization's people" })
)

/** The action and detail displayed for a People audit line. */
class Said extends S.Opaque<Said, { readonly brand: unique symbol }>()(
  S.Struct({ action: PeopleAction, detail: Activity.fields.detail }).pipe(
    $I.annoteSchema("Said", { description: "What a People audit line says happened" })
  )
) {}

/** The audit line of something `actor` did to their organization's people, stamped now. */
const auditLine: {
  (said: Said): (actor: Member) => Effect.Effect<Activity, never, SecureRandom.SecureRandom>
  (actor: Member, said: Said): Effect.Effect<Activity, never, SecureRandom.SecureRandom>
} = dual(
  2,
  Effect.fnUntraced(function* (
    actor: Member,
    said: Said
  ): Effect.fn.Return<Activity, never, SecureRandom.SecureRandom> {
    const random = yield* SecureRandom.SecureRandom
    const id = yield* random.uuidV4()
    const createdAt = yield* DateTime.now
    return Activity.make({
      id: ActivityId.make(id),
      organizationId: actor.organizationId,
      actorId: actor.id,
      actorName: actor.name,
      action: said.action,
      detail: said.detail,
      agent: O.none(),
      createdAt
    })
  })
)

/**
 * Everyone in the actor's organization. Any member may read it.
 *
 * @category handlers
 */
export const listPeople = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<Person>,
  never,
  CurrentActor | PeopleStore
> {
  const actor = yield* CurrentActor
  const store = yield* PeopleStore
  return yield* store.list(actor.organizationId)
})

/**
 * Adds the person who signed up with the command's email. Answers the person, or why not as data: nobody signed up
 * with that email, or they are already a member with another role. Already there with the role asked for is the
 * same add: the person comes back and nothing is written.
 *
 * @category handlers
 */
export const addPerson = Effect.fnUntraced(function* (
  command: AddPerson
): Effect.fn.Return<AddPersonOutcome, Forbidden, CurrentActor | PeopleStore | SecureRandom.SecureRandom> {
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const account = yield* store.accountByEmail(command.email)
  if (O.isNone(account)) return Result.fail(noAccount(command.email)) satisfies AddPersonOutcome
  const random = yield* SecureRandom.SecureRandom
  const member = yield* random.uuidV4()
  const audit = yield* auditLine(
    actor,
    Said.make({ action: "Added a person", detail: `${account.value.name} as ${command.role}` })
  )
  const write = yield* store.add(
    AddPersonWrite.make({ member: MemberId.make(member), account: account.value, role: command.role, audit })
  )
  return AddWrite.match(write, {
    added: ({ person }): AddPersonOutcome => Result.succeed(person),
    alreadyMember: ({ existing }): AddPersonOutcome =>
      O.match(
        O.filter(existing, (person) => person.role === command.role),
        {
          onSome: Result.succeed,
          onNone: () =>
            Result.fail(alreadyMember({ name: account.value.name, existing, organization: actor.organizationName }))
        }
      )
  })
})

/** The person the address names, or `PersonNotFound`. */
const personNamed: {
  (
    scope: Parameters<PeopleStoreShape["find"]>[0]
  ): (store: Pick<PeopleStoreShape, "find">) => Effect.Effect<Person, PersonNotFound>
  (
    store: Pick<PeopleStoreShape, "find">,
    scope: Parameters<PeopleStoreShape["find"]>[0]
  ): Effect.Effect<Person, PersonNotFound>
} = dual(
  2,
  Effect.fnUntraced(function* (
    store: Pick<PeopleStoreShape, "find">,
    scope: Parameters<PeopleStoreShape["find"]>[0]
  ): Effect.fn.Return<Person, PersonNotFound> {
    const found = yield* store.find(scope)
    if (O.isNone(found)) return yield* PersonNotFound.make({ reason: personNotFoundSentence })
    return found.value
  })
)

/**
 * Gives a member a role. Refused with `LastAdmin` when it would leave the organization with no admin; the audit
 * line is written only if the role was.
 *
 * @category handlers
 */
export const changeRole = Effect.fnUntraced(function* (change: {
  readonly member: MemberId
  readonly command: ChangeRole
}): Effect.fn.Return<
  Person,
  Forbidden | PersonNotFound | LastAdmin,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const before = yield* personNamed(store, { organization: actor.organizationId, member: change.member })
  const audit = yield* auditLine(
    actor,
    Said.make({ action: "Changed a role", detail: `${before.name}: ${before.role} to ${change.command.role}` })
  )
  const write = yield* store.setRole(
    SetRoleWrite.make({
      member: change.member,
      role: change.command.role,
      before: before.role,
      audit
    })
  )
  return yield* RoleWrite.match(write, {
    changed: ({ person }): Effect.Effect<Person, PersonNotFound | LastAdmin> => Effect.succeed(person),
    lastAdmin: () =>
      Effect.fail(
        LastAdmin.make({ reason: lastAdminSentence({ person: before.name, organization: actor.organizationName }) })
      ),
    missing: () => Effect.fail(PersonNotFound.make({ reason: personNotFoundSentence }))
  })
})

/**
 * Removes a member from the organization. Refused with `LastAdmin` when it would leave no admin.
 *
 * @category handlers
 */
export const removePerson = Effect.fnUntraced(function* (
  member: MemberId
): Effect.fn.Return<
  void,
  Forbidden | PersonNotFound | LastAdmin,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const before = yield* personNamed(store, { organization: actor.organizationId, member })
  const audit = yield* auditLine(
    actor,
    Said.make({ action: "Removed a person", detail: `${before.name} (${before.role})` })
  )
  const write = yield* store.remove(RemovePersonWrite.make({ member, audit }))
  return yield* RemoveWrite.match(write, {
    removed: (): Effect.Effect<void, PersonNotFound | LastAdmin> => Effect.void,
    lastAdmin: () =>
      Effect.fail(
        LastAdmin.make({ reason: lastAdminSentence({ person: before.name, organization: actor.organizationName }) })
      ),
    missing: () => Effect.fail(PersonNotFound.make({ reason: personNotFoundSentence }))
  })
})

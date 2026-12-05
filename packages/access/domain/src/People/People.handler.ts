/**
 * The four things done about an organization's people. Reading the list is any member's; adding, changing a role
 * and removing need the admin role, and each writes one audit line with its change or nothing at all.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { AddPerson, AddPersonOutcome, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { Activity, withActingOperator } from "@inventory/kernel/Activity"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import { ActivityId, MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Said } from "../internal/peopleAudit.ts"
import { PeopleChange, saidOf } from "../internal/peopleAudit.ts"
import { alreadyMember, noAccount } from "./AddPerson.rules.ts"
import { lastAdminSentence, personNotFoundSentence } from "./LastAdmin.rules.ts"
import { OperatorMembership } from "./OperatorMembership.port.ts"
import type { PeopleStoreShape } from "./PeopleStore.port.ts"
import { AddPersonWrite, PeopleStore, RemovePersonWrite, RoleLine, SetRoleWrite } from "./PeopleStore.port.ts"
import { AddWrite } from "./values/AddWrite.value.ts"
import { RemoveWrite } from "./values/RemoveWrite.value.ts"
import { RoleWrite } from "./values/RoleWrite.value.ts"

/** An account on the operator list cannot change memberships, in any organization. */
const refuseOperator = Effect.fn("People.operator")(function* (): Effect.fn.Return<void, Forbidden, CurrentActor> {
  const operator = yield* Effect.serviceOption(OperatorMembership)
  if (O.isNone(operator)) return
  const actor = yield* CurrentActor
  return yield* Forbidden.make({
    detail: AccessReason.cases.OperatorMembership.make({ organization: actor.organizationName }),
    required: "admin"
  })
})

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
 * @category programs
 */
export const listPeople = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<Person>,
  StorageUnavailable,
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
 * @category programs
 */
export const addPerson = Effect.fnUntraced(function* (
  command: AddPerson
): Effect.fn.Return<
  AddPersonOutcome,
  Forbidden | StorageUnavailable,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const account = yield* store.accountByEmail(command.email)
  if (O.isNone(account)) return command.email.pipe(noAccount, Result.fail) satisfies AddPersonOutcome
  const random = yield* SecureRandom.SecureRandom
  const member = yield* random.uuidV4()
  const drafted = yield* auditLine(
    actor,
    saidOf(PeopleChange.cases.Added.make({ name: account.value.name, role: command.role }))
  )
  const audit = yield* withActingOperator(drafted)
  const write = yield* store.add(
    AddPersonWrite.make({ member: MemberId.make(member), account: account.value, role: command.role, audit })
  )
  return AddWrite.match(write, {
    Added: ({ person }): AddPersonOutcome => Result.succeed(person),
    AlreadyMember: ({ existing }): AddPersonOutcome =>
      existing.pipe(
        O.filter((person) => person.role === command.role),
        O.match({
          onSome: Result.succeed,
          onNone: () =>
            Result.fail(alreadyMember({ name: account.value.name, existing, organization: actor.organizationName }))
        })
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
  ): Effect.fn.Return<Person, PersonNotFound | StorageUnavailable> {
    const found = yield* store.find(scope)
    if (O.isNone(found)) return yield* PersonNotFound.make({ reason: personNotFoundSentence })
    return found.value
  })
)

/**
 * Gives a member a role. Refused with `LastAdmin` when it would leave the organization with no admin; the audit
 * line is written only if the role was.
 *
 * @category programs
 */
export const changeRole = Effect.fnUntraced(function* (change: {
  readonly member: MemberId
  readonly command: ChangeRole
}): Effect.fn.Return<
  Person,
  Forbidden | PersonNotFound | LastAdmin | StorageUnavailable,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const before = yield* personNamed(store, { organization: actor.organizationId, member: change.member })
  const to = change.command.role
  // The role read here may change before the write lands, so the line is ready for each role the member may hold
  // then; the store records the one that matches, or none when nothing changes.
  const lines = yield* Effect.all(
    A.map(Role.literals, (from) =>
      auditLine(actor, saidOf(PeopleChange.cases.RoleChanged.make({ name: before.name, from, to }))).pipe(
        Effect.flatMap(withActingOperator),
        Effect.map((audit) => RoleLine.make({ from, audit }))
      )
    ),
    { concurrency: 1 }
  )
  const write = yield* store.setRole(SetRoleWrite.make({ member: change.member, role: to, lines }))
  return yield* RoleWrite.match(write, {
    Changed: ({ person }): Effect.Effect<Person, PersonNotFound | LastAdmin> => Effect.succeed(person),
    LastAdmin: () =>
      Effect.fail(
        LastAdmin.make({ reason: lastAdminSentence({ person: before.name, organization: actor.organizationName }) })
      ),
    Missing: () => Effect.fail(PersonNotFound.make({ reason: personNotFoundSentence }))
  })
})

/**
 * Removes a member from the organization. Refused with `LastAdmin` when it would leave no admin.
 *
 * @category programs
 */
export const removePerson = Effect.fnUntraced(function* (
  member: MemberId
): Effect.fn.Return<
  void,
  Forbidden | PersonNotFound | LastAdmin | StorageUnavailable,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const before = yield* personNamed(store, { organization: actor.organizationId, member })
  const drafted = yield* auditLine(
    actor,
    saidOf(PeopleChange.cases.Removed.make({ name: before.name, role: before.role }))
  )
  const audit = yield* withActingOperator(drafted)
  const write = yield* store.remove(RemovePersonWrite.make({ member, audit }))
  return yield* RemoveWrite.match(write, {
    Removed: (): Effect.Effect<void, PersonNotFound | LastAdmin> => Effect.void,
    LastAdmin: () =>
      Effect.fail(
        LastAdmin.make({ reason: lastAdminSentence({ person: before.name, organization: actor.organizationName }) })
      ),
    Missing: () => Effect.fail(PersonNotFound.make({ reason: personNotFoundSentence }))
  })
})

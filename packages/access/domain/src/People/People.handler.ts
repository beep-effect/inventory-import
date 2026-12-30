/**
 * The four things done about an organization's people. Reading the list is any member's; adding, changing a role
 * and removing need the admin role and are the access model's commands ({@link MemberCommands}): the model records
 * the change and writes its one audit line. An organization nobody has set up on the model can be read and not
 * changed.
 *
 * **Details**
 *
 * decision: 2026-12-29-people-are-changed-only-after-an-organization-is-set-up
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Query from "@alchemy.run/domain/Query"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { OrganizationSetUp } from "@inventory/access-contract/People/OrganizationSetUp.read"
import type { AddPerson, AddPersonOutcome, ChangeRole } from "@inventory/access-contract/People/People.payload"
import type {
  LastAdmin,
  OrganizationNotSetUp,
  PersonNotFound
} from "@inventory/access-contract/People/People.rejection"
import type { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { refuseOperator } from "../internal/operatorRefusal.ts"
import { alreadyMember, noAccount, removedMeanwhile } from "./AddPerson.rules.ts"
import { addedBeforeTheList, removedBeforeTheList, roleChangedBeforeTheList } from "./ListBehind.rules.ts"
import {
  missingPersonError,
  notPermittedNow,
  notSetUpError,
  operatorRefused,
  recordsDisagree,
  sayMemberActRefusal
} from "./MemberAct.rules.ts"
import type { MemberCommandsShape } from "./MemberCommands.port.ts"
import { MemberCommands } from "./MemberCommands.port.ts"
import type { PeopleStoreShape } from "./PeopleStore.port.ts"
import { PeopleStore } from "./PeopleStore.port.ts"
import * as AddMember from "./commands/AddMember.command.ts"
import * as ChangeRoleCommand from "./commands/ChangeRole.command.ts"
import * as RemoveMember from "./commands/RemoveMember.command.ts"
import type { Account } from "./values/Account.value.ts"

// A write refused for a person no longer in the organization.
const missingPerson = () => Effect.fail(missingPersonError())

/**
 * The list read at the commits a people act left, or none when it did not show them within the model's ten seconds:
 * the act stands, and the caller returns {@link ListBehind}. A list that caught up is some, whatever it holds.
 */
const listedAfter = (
  read: Effect.Effect<ReadonlyArray<Person>, ConsistencyTimeout | StorageUnavailable>
): Effect.Effect<O.Option<ReadonlyArray<Person>>, StorageUnavailable> =>
  read.pipe(
    Effect.asSome,
    Effect.catchTag("ConsistencyTimeout", () => Effect.succeedNone)
  )

/**
 * A change of role or a removal sent to the access model: its refusal in the handler's words
 * ({@link sayMemberActRefusal}), then the list read at the commits it left, or none when the list is behind.
 */
const listedAfterAct = (act: {
  readonly model: MemberCommandsShape
  readonly actor: Member
  readonly person: Person
  readonly sent: ReturnType<MemberCommandsShape["changeRole"]>
}): Effect.Effect<
  O.Option<ReadonlyArray<Person>>,
  Forbidden | PersonNotFound | LastAdmin | OrganizationNotSetUp | StorageUnavailable
> =>
  act.sent.pipe(
    sayMemberActRefusal({ actor: act.actor, person: act.person }),
    Effect.flatMap((commits) => act.model.people(commits).pipe(listedAfter))
  )

const mintMember = Effect.fnUntraced(function* (): Effect.fn.Return<MemberId, never, SecureRandom.SecureRandom> {
  const random = yield* SecureRandom.SecureRandom
  const id = yield* random.uuidV4()
  return MemberId.make(id)
})

/**
 * Why the person cannot be added, answered before a command is sent. Where nobody has set up the organization the add
 * is refused for that instead, so an admin is not told to have someone sign up for an add that would still be refused.
 */
const heldBeforeTheAdd = Effect.fnUntraced(function* (held: {
  readonly model: Pick<MemberCommandsShape, "founded">
  readonly actor: Member
  readonly problem: AddPersonProblem
}): Effect.fn.Return<AddPersonOutcome, OrganizationNotSetUp | StorageUnavailable> {
  const founded = yield* held.model.founded(held.actor.organizationId)
  return yield* founded ? Effect.succeed(Result.fail(held.problem)) : Effect.fail(notSetUpError())
})

/**
 * The add on the access model uses a stored active member id or a fresh one. An active row with a different role
 * is reported as already a member. If another admin just added the account, {@link AddMember.AddedUnderAnotherId}
 * supplies the account's member ID for the retry. If the member was removed between the two sends, the admin decides
 * whether to add them anew.
 */
const addOnModel = Effect.fnUntraced(function* (add: {
  readonly model: MemberCommandsShape
  readonly actor: Member
  readonly account: Account
  readonly email: AddPerson["email"]
  readonly role: Role
  readonly store: Pick<PeopleStoreShape, "membershipOfAccount">
}): Effect.fn.Return<
  AddPersonOutcome | ListBehind,
  Forbidden | OrganizationNotSetUp | StorageUnavailable,
  SecureRandom.SecureRandom
> {
  const stored = yield* add.store.membershipOfAccount({
    organization: add.actor.organizationId,
    userId: add.account.userId
  })
  const active = O.filter(stored, (row) => !row.removed)
  if (O.exists(active, (row) => row.role !== add.role)) {
    const problem = alreadyMember({
      name: add.account.name,
      existing: active,
      organization: add.actor.organizationName
    })
    return yield* heldBeforeTheAdd({ model: add.model, actor: add.actor, problem })
  }
  const member = yield* O.match(active, {
    onSome: (row) => Effect.succeed(row.memberId),
    onNone: mintMember
  })
  const sent = (member: MemberId) =>
    add.model
      .add({
        command: AddMember.Command.make({
          organizationId: add.actor.organizationId,
          memberId: member,
          by: add.actor.id,
          userId: add.account.userId,
          role: add.role
        })
      })
      .pipe(Effect.map((commits) => ({ member, commits })))
  const joined = yield* sent(member).pipe(
    Effect.catchTag("AddedUnderAnotherId", (holder) => sent(holder.memberId)),
    Effect.map(Result.succeed),
    Effect.catchTags({
      NotPermitted: notPermittedNow(add.actor),
      OperatorNotPermitted: () => operatorRefused(add.actor),
      OrganizationNotFounded: () => Effect.fail(notSetUpError()),
      PersonNotFound: () => recordsDisagree("People.add"),
      AlreadyMember: ({ memberId }) =>
        add.model.people([]).pipe(
          Effect.catchTag("ConsistencyTimeout", () => Effect.succeed<ReadonlyArray<Person>>([])),
          Effect.map((people) =>
            Result.fail(
              alreadyMember({
                name: add.account.name,
                existing: A.findFirst(people, (person) => person.memberId === memberId),
                organization: add.actor.organizationName
              })
            )
          )
        ),
      // The member the first add made was removed before this add reached them, or the account was added again
      // under yet another id: held and shown, for the admin to send again.
      AddedUnderAnotherId: () => Effect.succeed(Result.fail(removedMeanwhile(add.account.name))),
      MemberIdTaken: () => Effect.succeed(Result.fail(removedMeanwhile(add.account.name)))
    })
  )
  if (Result.isFailure(joined)) return Result.fail(joined.failure) satisfies AddPersonOutcome
  const listed = yield* add.model.people(joined.success.commits).pipe(listedAfter)
  // The list did not catch up: the member as the add recorded them, whose joining time only the list will show.
  if (O.isNone(listed)) {
    return ListBehind.make({
      commits: O.some(Query.receiptsOf(joined.success.commits)),
      person: Person.make({
        memberId: joined.success.member,
        userId: O.some(add.account.userId),
        name: add.account.name,
        email: O.some(add.email),
        role: add.role,
        joinedAt: O.none()
      }),
      reason: addedBeforeTheList(add.account.name)
    })
  }
  // The list holds the add's commits and not the member: another admin removed them since, which the admin is shown.
  return O.match(
    A.findFirst(listed.value, (one) => one.memberId === joined.success.member),
    {
      onNone: (): AddPersonOutcome => Result.fail(removedMeanwhile(add.account.name)),
      onSome: (person): AddPersonOutcome => Result.succeed(person)
    }
  )
})

/**
 * One {@link Person} per member in the actor's organization. Any member may read the list.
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
 * Whether an operator has set up the actor's organization, as {@link OrganizationSetUp}. Any member may ask.
 *
 * @see {@link addPerson} for an act that is refused until then
 * @category programs
 */
export const organizationSetUp = Effect.fnUntraced(function* (): Effect.fn.Return<
  OrganizationSetUp,
  StorageUnavailable,
  CurrentActor | MemberCommands
> {
  const actor = yield* CurrentActor
  const model = yield* MemberCommands
  const founded = yield* model.founded(actor.organizationId)
  return founded ? OrganizationSetUp.cases.SetUp.make({}) : OrganizationSetUp.cases.NotSetUp.make({})
})

/**
 * Adds the person who signed up with the command's email. Answers the person, or why not as data: nobody signed up
 * with that email, or they are already a member with another role. In an organization nobody has set up it is refused
 * for that, whoever the email names. Already there with the role asked for is the
 * same add: the person comes back and nothing is written. The add is the model's {@link AddMember.Command}. The
 * handler waits up to ten seconds for the list to show the new member. If the list still lags, {@link ListBehind}
 * returns the recorded person and explains the delay. If the list caught up but the member is gone, the handler
 * reports that they were just removed.
 *
 * @see {@link AddPersonOutcome} for how to distinguish a new membership from a refused add
 * @category programs
 */
export const addPerson = Effect.fnUntraced(function* (
  command: AddPerson
): Effect.fn.Return<
  AddPersonOutcome | ListBehind,
  Forbidden | OrganizationNotSetUp | StorageUnavailable,
  CurrentActor | PeopleStore | MemberCommands | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const model = yield* MemberCommands
  const account = yield* store.accountByEmail(command.email)
  if (O.isNone(account)) return yield* heldBeforeTheAdd({ model, actor, problem: noAccount(command.email) })
  return yield* addOnModel({
    model,
    actor,
    account: account.value,
    email: command.email,
    role: command.role,
    store
  })
})

/** The person the address names, or {@link PersonNotFound}. */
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
    if (O.isNone(found)) return yield* missingPerson()
    return found.value
  })
)

/** The acting admin, their store and the person the address names: where every write to one person begins. */
const adminOver = Effect.fnUntraced(function* (
  member: MemberId
): Effect.fn.Return<
  { readonly actor: Member; readonly store: PeopleStoreShape; readonly before: Person },
  Forbidden | PersonNotFound | StorageUnavailable,
  CurrentActor | PeopleStore
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const before = yield* personNamed(store, { organization: actor.organizationId, member })
  return { actor, store, before }
})

/**
 * Changes a member's role. {@link LastAdmin} prevents removing the last admin's privileges. Only a change writes an
 * audit line. The handler sends {@link ChangeRoleCommand.Command} and waits up to ten seconds for the list to reflect
 * the new role. {@link ListBehind} returns the updated member if the list is still behind. If the list catches up and
 * the member has left, the result is {@link PersonNotFound}.
 *
 * @category programs
 */
export const changeRole = Effect.fnUntraced(function* (change: {
  readonly member: MemberId
  readonly command: ChangeRole
}): Effect.fn.Return<
  Person | ListBehind,
  Forbidden | PersonNotFound | LastAdmin | OrganizationNotSetUp | StorageUnavailable,
  CurrentActor | PeopleStore | MemberCommands
> {
  const { actor, before } = yield* adminOver(change.member)
  const to = change.command.role
  const model = yield* MemberCommands
  const listed = yield* listedAfterAct({
    model,
    actor,
    person: before,
    sent: model.changeRole({
      command: ChangeRoleCommand.Command.make({
        organizationId: actor.organizationId,
        memberId: change.member,
        by: actor.id,
        role: to
      })
    })
  })
  if (O.isNone(listed)) {
    return ListBehind.make({
      person: Person.make(Struct.assign(before, { role: to })),
      reason: roleChangedBeforeTheList({ name: before.name, role: to })
    })
  }
  // The list holds the change's commits and not the member: removed since.
  const after = A.findFirst(listed.value, (person) => person.memberId === change.member)
  if (O.isNone(after)) return yield* missingPerson()
  return after.value
})

/**
 * Removes a member from the organization. Refused with {@link LastAdmin} when it would leave no admin. The
 * handler sends {@link RemoveMember.Command} and waits up to ten seconds for the member to disappear from the list.
 * If the list still lags, {@link ListBehind} returns the previous member record and explains the delay.
 *
 * @category programs
 */
export const removePerson = Effect.fnUntraced(function* (
  member: MemberId
): Effect.fn.Return<
  void | ListBehind,
  Forbidden | PersonNotFound | LastAdmin | OrganizationNotSetUp | StorageUnavailable,
  CurrentActor | PeopleStore | MemberCommands
> {
  const { actor, store, before } = yield* adminOver(member)
  const model = yield* MemberCommands
  // The account the member signs in with, so the model releases it with the membership.
  const account = yield* store.accountOf({ organization: actor.organizationId, member })
  if (O.isNone(account)) {
    // Where nobody has set up the organization the member may well be in it, so they are not said to be missing.
    const founded = yield* model.founded(actor.organizationId)
    return yield* founded ? missingPerson() : Effect.fail(notSetUpError())
  }
  const listed = yield* listedAfterAct({
    model,
    actor,
    person: before,
    sent: model.remove({
      command: RemoveMember.Command.make({
        organizationId: actor.organizationId,
        memberId: member,
        by: actor.id,
        userId: account.value
      })
    })
  })
  if (O.isNone(listed)) return ListBehind.make({ person: before, reason: removedBeforeTheList(before.name) })
})

/**
 * The four things done about an organization's people. Reading the list is any member's; adding, changing a role
 * and removing need the admin role, and each writes one audit line with its change or nothing at all. For an
 * organization the access model holds as founded, the three writes are the model's commands instead
 * (`MemberCommands`), and the line is the model's to write: one writer of an organization's people at every commit.
 *
 * **Details**
 *
 * decision: 2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { AddPerson, AddPersonOutcome, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { Activity, withActingOperator } from "@inventory/kernel/Activity"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { activityLine } from "../internal/activityLine.ts"
import { refuseOperator } from "../internal/operatorRefusal.ts"
import type { Said } from "../internal/peopleAudit.ts"
import { PeopleChange, saidOf } from "../internal/peopleAudit.ts"
import { alreadyMember, noAccount, removedMeanwhile } from "./AddPerson.rules.ts"
import { lastAdminSentence, personNotFoundSentence } from "./LastAdmin.rules.ts"
import { addedBeforeTheList, removedBeforeTheList, roleChangedBeforeTheList } from "./ListBehind.rules.ts"
import type { MemberCommandsShape } from "./MemberCommands.port.ts"
import { MemberCommands } from "./MemberCommands.port.ts"
import * as Membership from "./Membership.rejection.ts"
import type { PeopleStoreShape } from "./PeopleStore.port.ts"
import { AddPersonWrite, PeopleStore, RemovePersonWrite, RoleLine, SetRoleWrite } from "./PeopleStore.port.ts"
import * as AddMember from "./commands/AddMember.command.ts"
import * as ChangeRoleCommand from "./commands/ChangeRole.command.ts"
import * as RemoveMember from "./commands/RemoveMember.command.ts"
import type { Account } from "./values/Account.value.ts"
import { AddWrite } from "./values/AddWrite.value.ts"
import { RemoveWrite } from "./values/RemoveWrite.value.ts"
import { RoleWrite } from "./values/RoleWrite.value.ts"

// A write refused for leaving the organization with no admin, named for the person and the organization.
const leavesNoAdmin = (input: { readonly person: string; readonly organization: string }) =>
  Effect.fail(LastAdmin.make({ reason: lastAdminSentence(input) }))

// A write refused for a person no longer in the organization.
const missingPerson = () => Effect.fail(PersonNotFound.make({ reason: personNotFoundSentence }))

/**
 * The access model's people acts when it holds the actor's organization as founded; none, and the act takes today's
 * path. Founded is the model's `MemberRows` having written the organization's rows (a marker stands), or else the
 * model's own record of the founding: the rows can land before that record's view has, and an act sent to today's
 * path then would write beside the model. Absent `MemberCommands` (a test of today's path, the directory's handoff),
 * every organization is today's.
 */
const modelActsFor: {
  (
    store: Pick<PeopleStoreShape, "rowsWritten">
  ): (actor: Member) => Effect.Effect<O.Option<MemberCommandsShape>, StorageUnavailable>
  (
    actor: Member,
    store: Pick<PeopleStoreShape, "rowsWritten">
  ): Effect.Effect<O.Option<MemberCommandsShape>, StorageUnavailable>
} = dual(
  2,
  Effect.fnUntraced(function* (
    actor: Member,
    store: Pick<PeopleStoreShape, "rowsWritten">
  ): Effect.fn.Return<O.Option<MemberCommandsShape>, StorageUnavailable> {
    const commands = yield* Effect.serviceOption(MemberCommands)
    if (O.isNone(commands)) return O.none()
    if (yield* store.rowsWritten(actor.organizationId)) return commands
    const founded = yield* commands.value.founded(actor.organizationId)
    return O.filter(commands, () => founded)
  })
)

/** The refusals the access model shares across a change of role and a removal, read by their tag. */
const MemberActRefusal = S.Union([
  Membership.NotPermitted,
  Membership.OperatorNotPermitted,
  Membership.PersonNotFound,
  Membership.LastAdmin
]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * A sender the record no longer holds as an admin, in the record's words: the role they hold now, or that they are no
 * longer a member. The session said admin, so today's words would name a role they no longer have.
 */
const notPermittedNow: {
  (actor: Member): (refusal: Membership.NotPermitted) => Effect.Effect<never, Forbidden>
  (refusal: Membership.NotPermitted, actor: Member): Effect.Effect<never, Forbidden>
} = dual(2, (refusal: Membership.NotPermitted, actor: Member): Effect.Effect<never, Forbidden> =>
  Effect.fail(
    Forbidden.make({
      detail: O.match(Role.decodeUnknownOption(refusal.held), {
        onNone: () => AccessReason.cases.LeftNow.make({ organization: actor.organizationName }),
        onSome: (held) => AccessReason.cases.RoleNow.make({ held, organization: actor.organizationName })
      }),
      required: refusal.required
    })
  )
)

/** An operator refused by the model, in today's words for it. */
const operatorRefused = (actor: Member): Effect.Effect<never, Forbidden> =>
  Effect.fail(
    Forbidden.make({
      detail: AccessReason.cases.OperatorMembership.make({ organization: actor.organizationName }),
      required: "admin"
    })
  )

/**
 * A refusal the model's record makes that the site's own reads ruled out (an organization not founded after `founded`
 * said it was, a minted id another account holds): the records not agreeing, said as the records not reached.
 */
const recordsDisagree = (step: string): Effect.Effect<never, StorageUnavailable> =>
  Effect.logWarning("The access model refused a people act the site's records allowed").pipe(
    Effect.annotateLogs("app.step", step),
    Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Write" })))
  )

/** A change of role or a removal the model refused, in today's words, or the record's for the sender's own role. */
const memberActRefused: {
  (scope: {
    readonly actor: Member
    readonly person: Person
  }): (refusal: ChangeRoleCommand.Refusal) => Effect.Effect<never, Forbidden | PersonNotFound | LastAdmin>
  (
    refusal: ChangeRoleCommand.Refusal,
    scope: { readonly actor: Member; readonly person: Person }
  ): Effect.Effect<never, Forbidden | PersonNotFound | LastAdmin>
} = dual(
  2,
  (
    refusal: ChangeRoleCommand.Refusal,
    scope: { readonly actor: Member; readonly person: Person }
  ): Effect.Effect<never, Forbidden | PersonNotFound | LastAdmin> =>
    MemberActRefusal.match(refusal, {
      NotPermitted: notPermittedNow(scope.actor),
      OperatorNotPermitted: () => operatorRefused(scope.actor),
      PersonNotFound: missingPerson,
      LastAdmin: () => leavesNoAdmin({ person: scope.person.name, organization: scope.actor.organizationName })
    })
)

/**
 * The list read at the commits a people act left, or none when it did not show them within the model's ten seconds:
 * the act stands, and the answer says the list is behind. A list that caught up is some, whatever it holds.
 */
const listedAfter = (
  read: Effect.Effect<ReadonlyArray<Person>, ConsistencyTimeout | StorageUnavailable>
): Effect.Effect<O.Option<ReadonlyArray<Person>>, StorageUnavailable> =>
  read.pipe(
    Effect.asSome,
    Effect.catchTag("ConsistencyTimeout", () => Effect.succeedNone)
  )

/**
 * A change of role or a removal sent to the access model: its refusal in the handler's words, then the list read at
 * the commits it left, or none when the list is behind.
 */
const listedAfterAct = (act: {
  readonly model: MemberCommandsShape
  readonly actor: Member
  readonly person: Person
  readonly sent: ReturnType<MemberCommandsShape["changeRole"]>
}): Effect.Effect<O.Option<ReadonlyArray<Person>>, Forbidden | PersonNotFound | LastAdmin | StorageUnavailable> =>
  act.sent.pipe(
    Effect.catchIf(MemberActRefusal.is, memberActRefused({ actor: act.actor, person: act.person })),
    Effect.flatMap((commits) => act.model.people(commits).pipe(listedAfter))
  )

const mintMember = Effect.fnUntraced(function* (): Effect.fn.Return<MemberId, never, SecureRandom.SecureRandom> {
  const random = yield* SecureRandom.SecureRandom
  const id = yield* random.uuidV4()
  return MemberId.make(id)
})

/**
 * The add on the access model uses a stored active member id or a fresh one. An active row with a different role
 * is reported as already a member. If another admin added the account a moment before, the command is sent again
 * under that admin's member id. If the member was removed between the two sends, the admin decides whether to add
 * them anew.
 */
const addOnModel = Effect.fnUntraced(function* (add: {
  readonly model: MemberCommandsShape
  readonly actor: Member
  readonly account: Account
  readonly email: AddPerson["email"]
  readonly role: Role
  readonly store: Pick<PeopleStoreShape, "membershipOfAccount">
}): Effect.fn.Return<AddPersonOutcome | ListBehind, Forbidden | StorageUnavailable, SecureRandom.SecureRandom> {
  const stored = yield* add.store.membershipOfAccount({
    organization: add.actor.organizationId,
    userId: add.account.userId
  })
  const active = O.filter(stored, (row) => !row.removed)
  if (O.exists(active, (row) => row.role !== add.role)) {
    return Result.fail(
      alreadyMember({
        name: add.account.name,
        existing: active,
        organization: add.actor.organizationName
      })
    )
  }
  const member = yield* O.match(active, {
    onSome: (row) => Effect.succeed(row.memberId),
    onNone: mintMember
  })
  const sent = (member: MemberId) =>
    add.model
      .add(
        AddMember.Command.make({
          organizationId: add.actor.organizationId,
          memberId: member,
          by: add.actor.id,
          userId: add.account.userId,
          role: add.role
        })
      )
      .pipe(Effect.map((commits) => ({ member, commits })))
  const joined = yield* sent(member).pipe(
    Effect.catchTag("AddedUnderAnotherId", (holder) => sent(holder.memberId)),
    Effect.map(Result.succeed),
    Effect.catchTags({
      NotPermitted: notPermittedNow(add.actor),
      OperatorNotPermitted: () => operatorRefused(add.actor),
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
      person: Person.make({
        memberId: joined.success.member,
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

/** The audit line of something `actor` did to their organization's people, stamped now. */
const auditLine: {
  (said: Said): (actor: Member) => Effect.Effect<Activity, never, SecureRandom.SecureRandom>
  (actor: Member, said: Said): Effect.Effect<Activity, never, SecureRandom.SecureRandom>
} = dual(2, (actor: Member, said: Said): Effect.Effect<Activity, never, SecureRandom.SecureRandom> =>
  activityLine({ actor, action: said.action, detail: said.detail })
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
 * same add: the person comes back and nothing is written. In an organization the access model holds, the add is the
 * model's `AddMember`, answered once the list shows it, or with {@link ListBehind} (the person as recorded, and a sentence
 * saying the list follows) when it has not within the model's ten seconds; a list that caught up and no longer holds
 * the member says they were removed a moment ago.
 *
 * @see {@link AddPersonOutcome} for how to distinguish a new membership from a refused add
 * @category programs
 */
export const addPerson = Effect.fnUntraced(function* (
  command: AddPerson
): Effect.fn.Return<
  AddPersonOutcome | ListBehind,
  Forbidden | StorageUnavailable,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const account = yield* store.accountByEmail(command.email)
  if (O.isNone(account)) return command.email.pipe(noAccount, Result.fail) satisfies AddPersonOutcome
  const model = yield* modelActsFor(actor, store)
  if (O.isSome(model)) {
    return yield* addOnModel({
      model: model.value,
      actor,
      account: account.value,
      email: command.email,
      role: command.role,
      store
    })
  }
  const member = yield* mintMember()
  const drafted = yield* auditLine(
    actor,
    saidOf(PeopleChange.cases.Added.make({ name: account.value.name, role: command.role }))
  )
  const audit = yield* withActingOperator(drafted)
  const write = yield* store.add(AddPersonWrite.make({ member, account: account.value, role: command.role, audit }))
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
 * Changes a member's role. {@link LastAdmin} prevents removing the last admin's privileges. Only a change writes an
 * audit line. For organizations held by the model, `ChangeRole` waits up to ten seconds for the list to reflect the
 * new role. {@link ListBehind} returns the updated member if the list is still behind. If the list catches up and
 * the member has left, the result is {@link PersonNotFound}.
 *
 * @category programs
 */
export const changeRole = Effect.fnUntraced(function* (change: {
  readonly member: MemberId
  readonly command: ChangeRole
}): Effect.fn.Return<
  Person | ListBehind,
  Forbidden | PersonNotFound | LastAdmin | StorageUnavailable,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const before = yield* personNamed(store, { organization: actor.organizationId, member: change.member })
  const to = change.command.role
  const model = yield* modelActsFor(actor, store)
  if (O.isSome(model)) {
    const listed = yield* listedAfterAct({
      model: model.value,
      actor,
      person: before,
      sent: model.value.changeRole(
        ChangeRoleCommand.Command.make({
          organizationId: actor.organizationId,
          memberId: change.member,
          by: actor.id,
          role: to
        })
      )
    })
    if (O.isNone(listed)) {
      return ListBehind.make({
        person: Person.make(Struct.assign(before, { role: to })),
        reason: roleChangedBeforeTheList({ name: before.name, role: to })
      })
    }
    // The list holds the change's commits and not the member: removed since, as today's path says of a missing person.
    const after = A.findFirst(listed.value, (person) => person.memberId === change.member)
    if (O.isNone(after)) return yield* missingPerson()
    return after.value
  }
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
    LastAdmin: () => leavesNoAdmin({ person: before.name, organization: actor.organizationName }),
    Missing: missingPerson
  })
})

/** The removal on today's records, with its audit line, once the person to remove is read. */
const removeStored = Effect.fnUntraced(function* ({
  actor,
  store,
  member,
  before
}: {
  readonly actor: Member
  readonly store: PeopleStoreShape
  readonly member: MemberId
  readonly before: Person
}): Effect.fn.Return<void, PersonNotFound | LastAdmin | StorageUnavailable, SecureRandom.SecureRandom> {
  const drafted = yield* auditLine(
    actor,
    saidOf(PeopleChange.cases.Removed.make({ name: before.name, role: before.role }))
  )
  const audit = yield* withActingOperator(drafted)
  const write = yield* store.remove(RemovePersonWrite.make({ member, audit }))
  return yield* RemoveWrite.match(write, {
    Removed: (): Effect.Effect<void, PersonNotFound | LastAdmin> => Effect.void,
    LastAdmin: () => leavesNoAdmin({ person: before.name, organization: actor.organizationName }),
    Missing: missingPerson
  })
})

/**
 * Removes a member from the organization as today's records hold it: the directory's handoff, which never sends to
 * the access model, and `removePerson` for an organization the model does not hold. Refused with {@link LastAdmin} when it
 * would leave no admin.
 *
 * @category programs
 */
export const removeStoredPerson = Effect.fnUntraced(function* (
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
  return yield* removeStored({ actor, store, member, before })
})

/**
 * Removes a member from the organization. Refused with {@link LastAdmin} when it would leave no admin. In an organization
 * the access model holds, the removal is the model's `RemoveMember`, answered once the list no longer shows them, or
 * with {@link ListBehind} (the member as they were, and a sentence saying the list follows) when the list has not caught up
 * within the model's ten seconds.
 *
 * @category programs
 */
export const removePerson = Effect.fnUntraced(function* (
  member: MemberId
): Effect.fn.Return<
  void | ListBehind,
  Forbidden | PersonNotFound | LastAdmin | StorageUnavailable,
  CurrentActor | PeopleStore | SecureRandom.SecureRandom
> {
  yield* refuseOperator()
  const actor = yield* requireRole("admin")
  const store = yield* PeopleStore
  const before = yield* personNamed(store, { organization: actor.organizationId, member })
  const model = yield* modelActsFor(actor, store)
  if (O.isNone(model)) return yield* removeStored({ actor, store, member, before })
  // The account the member signs in with, so the model releases it with the membership.
  const account = yield* store.accountOf({ organization: actor.organizationId, member })
  if (O.isNone(account)) return yield* missingPerson()
  const listed = yield* listedAfterAct({
    model: model.value,
    actor,
    person: before,
    sent: model.value.remove(
      RemoveMember.Command.make({
        organizationId: actor.organizationId,
        memberId: member,
        by: actor.id,
        userId: account.value
      })
    )
  })
  if (O.isNone(listed)) return ListBehind.make({ person: before, reason: removedBeforeTheList(before.name) })
})

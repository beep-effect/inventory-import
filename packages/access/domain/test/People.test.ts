/**
 * Who may add, promote and remove people, over the in-memory twins: the rules the People page relies on. The same
 * scenario runs on D1 through HTTP in the app's People.slow.test.ts.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { AddPerson, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccessMemoryRef, accessMemory } from "@inventory/access-domain/Access.memory"
import { recentActivity } from "@inventory/access-domain/Activity/Activity.handler"
import type { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { addPerson, changeRole, listPeople, removePerson } from "@inventory/access-domain/People/People.handler"
import type { PeopleStoreShape } from "@inventory/access-domain/People/PeopleStore.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { AddWrite } from "@inventory/access-domain/People/values/AddWrite.value"
import { RemoveWrite } from "@inventory/access-domain/People/values/RemoveWrite.value"
import { RoleWrite } from "@inventory/access-domain/People/values/RoleWrite.value"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { actorOf, sessionState } from "@inventory/access-domain/Session/Session.handler"
import { Forbidden } from "@inventory/kernel/AccessError"
import type { CurrentActor } from "@inventory/kernel/Actor"
import type { Role } from "@inventory/kernel/Role"

import { as, dana, danaAccount, danaAtSupply, elena, marcus, priya, samAccount, seed, signedIn } from "./support.ts"

const App = Layer.mergeAll(accessMemory(seed), SecureRandom.layerWebCrypto)
const add: {
  (
    role: Role
  ): (
    email: string
  ) => Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | S.SchemaError,
    CurrentActor | PeopleStore | SecureRandom.SecureRandom
  >
  (
    email: string,
    role: Role
  ): Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | S.SchemaError,
    CurrentActor | PeopleStore | SecureRandom.SecureRandom
  >
} = dual(
  2,
  (
    email: string,
    role: Role
  ): Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | S.SchemaError,
    CurrentActor | PeopleStore | SecureRandom.SecureRandom
  > => Effect.flatMap(S.decodeEffect(AddPerson)({ email, role }), addPerson)
)
/** Runs `effect`, which must be refused, and expects the refusal to be of `kind`. */
const refusedAs: {
  (
    kind: abstract new (...args: never) => unknown
  ): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<void, A, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, kind: abstract new (...args: never) => unknown): Effect.Effect<void, A, R>
} = dual(
  2,
  <A, E, R>(
    effect: Effect.Effect<A, E, R>,
    kind: abstract new (...args: never) => unknown
  ): Effect.Effect<void, A, R> =>
    Effect.map(Effect.flip(effect), (error) => {
      expect(error).toBeInstanceOf(kind)
    })
)
/** Runs `effect` and expects what it answers. */
const reads: {
  (expected: unknown): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<void, E, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, expected: unknown): Effect.Effect<void, E, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, expected: unknown): Effect.Effect<void, E, R> =>
  Effect.map(effect, (answer) => {
    expect(answer).toEqual(expected)
  })
)
const lines = Effect.map(recentActivity(), (found) => A.map(found, (line) => `${line.action}: ${line.detail}`))

describe("people", () => {
  layer(App)("adding", (it) => {
    it.effect("everyone sees the list; only an admin adds, and an add is one audit line", () =>
      Effect.gen(function* () {
        const seen = yield* listPeople().pipe(as(priya))
        expect(A.map(seen, (person) => [person.name, person.role, person.email])).toEqual([
          ["Dana Whitfield", "admin", O.some("dana@example-works.test")],
          ["Marcus Oyelaran", "editor", O.some("marcus@example-works.test")],
          ["Priya Raman", "viewer", O.none()]
        ])
        yield* refusedAs(add("sam@example.test", "editor").pipe(as(priya)), Forbidden)
        yield* refusedAs(add("sam@example.test", "editor").pipe(as(marcus)), Forbidden)

        const now = DateTime.makeUnsafe("2026-02-03T04:05:06.000Z")
        yield* now.pipe(DateTime.toEpochMillis, TestClock.setTime)
        // Typed with spaces and capitals, found whatever the case the account was made with.
        const sam = yield* add("  SAM@example.TEST ", "editor").pipe(as(dana), Effect.flatMap(Effect.fromResult))
        expect([sam.name, sam.role, sam.email]).toEqual(["Sam Okafor", "editor", O.some("Sam@Example.test")])
        assertSome(sam.joinedAt, now)
        const people = yield* listPeople().pipe(as(dana))
        assertSome(
          A.findFirst(people, (person) => person.memberId === sam.memberId),
          sam
        )
        const audit = yield* recentActivity().pipe(as(dana))
        const line = audit[0]
        assertDefined(line)
        expect(line.actorName).toBe("Dana Whitfield")
        expect(line.createdAt).toEqual(now)

        // A second press is the same add: the person comes back and nothing more is written.
        const again = yield* add("sam@example.test", "editor").pipe(as(dana), Effect.flatMap(Effect.fromResult))
        expect(again).toEqual(sam)
        yield* reads(lines.pipe(as(dana)), ["Added a person: Sam Okafor as editor"])

        const other = yield* add("sam@example.test", "viewer").pipe(as(dana))
        assertFailure(
          other,
          AddPersonProblem.make({
            kind: "alreadyMember",
            problem: "Sam Okafor is already in Example Works (test) as an editor.",
            todo: "Change their role in the list instead."
          })
        )
        const nobody = yield* add(" Nobody@Example.test", "viewer").pipe(as(dana))
        assertFailure(
          nobody,
          AddPersonProblem.make({
            kind: "noAccount",
            problem: "Nobody has signed up with nobody@example.test yet.",
            todo: "Ask them to create an account, then add them here."
          })
        )
        yield* reads(lines.pipe(as(dana)), ["Added a person: Sam Okafor as editor"])
        // The other organization saw none of it.
        yield* reads(lines.pipe(as(elena)), [])
      })
    )
  })

  layer(App)("a conflicting viewer add", (it) => {
    it.effect(
      "names the existing viewer role and leaves one membership and one audit line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Forbidden | S.SchemaError | AddPersonProblem | Cause.NoSuchElementError,
        MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const sam = yield* add("sam@example.test", "viewer").pipe(as(dana), Effect.flatMap(Effect.fromResult))
        const other = yield* add("sam@example.test", "editor").pipe(as(dana))
        assertFailure(
          other,
          AddPersonProblem.make({
            kind: "alreadyMember",
            problem: "Sam Okafor is already in Example Works (test) as a viewer.",
            todo: "Change their role in the list instead."
          })
        )
        const people = yield* listPeople().pipe(as(dana))
        expect(A.filter(people, (person) => O.contains(person.email, samAccount.email))).toEqual([sam])
        yield* reads(lines.pipe(as(dana)), ["Added a person: Sam Okafor as viewer"])
      })
    )
  })

  layer(App)("changing roles", (it) => {
    it.effect(
      "refuses editors and viewers and preserves the target role and audit trail",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Person | Cause.NoSuchElementError,
        MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const change = changeRole({ member: marcus.member.id, command: ChangeRole.make({ role: "admin" }) })
        yield* refusedAs(change.pipe(as(marcus)), Forbidden)
        yield* refusedAs(change.pipe(as(priya)), Forbidden)
        const people = yield* listPeople().pipe(as(dana))
        assertSome(
          O.map(
            A.findFirst(people, (person) => person.memberId === marcus.member.id),
            (person) => person.role
          ),
          "editor"
        )
        yield* reads(lines.pipe(as(dana)), [])
      })
    )
  })

  layer(App)("the last admin", (it) => {
    it.effect("cannot be demoted or removed; with a second admin the first steps down", () =>
      Effect.gen(function* () {
        const role = (role: Role) => ChangeRole.make({ role })
        const self = dana.member.id
        const refusal = LastAdmin.make({
          reason: "Dana Whitfield is the only admin of Example Works (test). Make someone else an admin first."
        })
        const danaRole = listPeople().pipe(
          as(dana),
          Effect.map((people) =>
            O.map(
              A.findFirst(people, (person) => person.memberId === self),
              (person) => person.role
            )
          )
        )
        yield* reads(changeRole({ member: self, command: role("editor") }).pipe(as(dana), Effect.flip), refusal)
        const roleAfterDemotion = yield* danaRole
        assertSome(roleAfterDemotion, "admin")
        yield* reads(removePerson(self).pipe(as(dana), Effect.flip), refusal)
        const roleAfterRemoval = yield* danaRole
        assertSome(roleAfterRemoval, "admin")
        // A refused change writes no audit line.
        yield* reads(lines.pipe(as(dana)), [])
        // Asked for the role they have, nothing changes and nothing is recorded.
        const same = yield* changeRole({ member: self, command: role("admin") }).pipe(as(dana))
        expect(same.role).toBe("admin")
        yield* reads(lines.pipe(as(dana)), [])

        const promoted = yield* changeRole({ member: marcus.member.id, command: role("admin") }).pipe(as(dana))
        expect(promoted.role).toBe("admin")
        const stepped = yield* changeRole({ member: self, command: role("editor") }).pipe(as(dana))
        expect(stepped.role).toBe("editor")
        // An admin who has no account does not count: Marcus is now the only admin who can sign in.
        yield* changeRole({ member: priya.member.id, command: role("admin") }).pipe(as(marcus))
        yield* refusedAs(changeRole({ member: marcus.member.id, command: role("viewer") }).pipe(as(marcus)), LastAdmin)

        // Dana is an editor now and can no longer manage people.
        yield* refusedAs(removePerson(priya.member.id).pipe(as(dana)), Forbidden)

        yield* removePerson(self).pipe(as(marcus))
        const left = yield* listPeople().pipe(as(marcus))
        expect(A.map(left, (person) => person.name)).toEqual(["Marcus Oyelaran", "Priya Raman"])
        // Removed: their account no longer opens this organization, and they cannot be removed twice.
        const user = signedIn({ ...danaAccount, active: dana.member.organizationId })
        const refused = yield* user.pipe(actorOf, Effect.flip)
        expect(refused.reason).toBe("You are no longer a member of that organization.")
        const request = yield* Effect.sync(() => expect.unreachable("a removed member cannot act")).pipe(
          as(dana),
          Effect.flip
        )
        assertTrue(Cause.isNoSuchElementError(request))

        const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
        const choices = [{ id: "org_northline", name: "Sample Supply Co. (test)" }]
        const removedSession = yield* sessionState({ user, features })
        expect(removedSession).toEqual({
          status: "no-organization",
          email: danaAccount.email,
          organizations: choices,
          features
        })
        const surviving = signedIn({ ...danaAccount, active: danaAtSupply.member.organizationId })
        const remainingSession = yield* sessionState({ user: surviving, features })
        expect(remainingSession).toEqual({
          status: "ready",
          actor: danaAtSupply.member,
          email: danaAccount.email,
          organizations: choices,
          features
        })

        const ref = yield* AccessMemoryRef
        const state = yield* Ref.get(ref)
        const retired = A.findFirst(state.memberships, (row) => row.member.id === self)
        assertTrue(O.isSome(retired))
        expect(retired.value.member).toEqual({ ...dana.member, role: "editor" })
        expect(retired.value.joinedAt).toEqual(dana.joinedAt)
        expect(retired.value.removed).toBe(true)
        assertNone(retired.value.userId)
        yield* refusedAs(removePerson(self).pipe(as(marcus)), PersonNotFound)
        yield* reads(lines.pipe(as(marcus)), [
          "Removed a person: Dana Whitfield (editor)",
          "Changed a role: Priya Raman: viewer to admin",
          "Changed a role: Dana Whitfield: admin to editor",
          "Changed a role: Marcus Oyelaran: editor to admin"
        ])
      })
    )
  })

  const person = Person.make({
    memberId: marcus.member.id,
    name: marcus.member.name,
    role: marcus.member.role,
    email: O.none(),
    joinedAt: marcus.joinedAt
  })
  const racedStore = Layer.sync(PeopleStore, () => {
    const list: PeopleStoreShape["list"] = Effect.fn("TestPeopleStore.list")(() => Effect.succeed([person]))
    const find: PeopleStoreShape["find"] = Effect.fn("TestPeopleStore.find")(() => Effect.succeedSome(person))
    const accountByEmail: PeopleStoreShape["accountByEmail"] = Effect.fn("TestPeopleStore.accountByEmail")(() =>
      Effect.succeed(Account.makeOption({ userId: samAccount.userId, name: samAccount.name }))
    )
    const add: PeopleStoreShape["add"] = Effect.fn("TestPeopleStore.add")(() =>
      Effect.succeed(AddWrite.cases.alreadyMember.make({ existing: O.none() }))
    )
    const setRole: PeopleStoreShape["setRole"] = Effect.fn("TestPeopleStore.setRole")(() =>
      Effect.succeed(RoleWrite.cases.missing.make({}))
    )
    const remove: PeopleStoreShape["remove"] = Effect.fn("TestPeopleStore.remove")(() =>
      Effect.succeed(RemoveWrite.cases.missing.make({}))
    )
    return PeopleStore.of({ list, find, accountByEmail, add, setRole, remove })
  }).pipe(Layer.provideMerge(App))

  layer(racedStore)("writes that race with membership changes", (it) => {
    const missing = PersonNotFound.make({ reason: "That person is not a member of your organization." })

    it.effect("refuses a role change when the member disappears after the read", () =>
      changeRole({ member: person.memberId, command: ChangeRole.make({ role: "admin" }) }).pipe(
        as(dana),
        Effect.flip,
        reads(missing)
      )
    )

    it.effect("refuses removal when the member disappears after the read", () =>
      removePerson(person.memberId).pipe(as(dana), Effect.flip, reads(missing))
    )

    it.effect(
      "gives a conflict without a role when the existing membership cannot be read back",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Forbidden | S.SchemaError | Cause.NoSuchElementError,
        MemberDirectory | PeopleStore | SecureRandom.SecureRandom
      > {
        const result = yield* add("sam@example.test", "editor").pipe(as(dana))
        assertFailure(
          result,
          AddPersonProblem.make({
            kind: "alreadyMember",
            problem: "Sam Okafor is already in Example Works (test).",
            todo: "Change their role in the list instead."
          })
        )
      })
    )
  })
})

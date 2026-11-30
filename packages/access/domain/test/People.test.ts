/**
 * Who may add, promote and remove people, over the in-memory twins: the rules the People page relies on. The same
 * scenario runs on D1 through HTTP in the app's People.slow.test.ts.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type { NoSuchElementError } from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { AddPerson, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { accessMemory } from "@inventory/access-domain/Access.memory"
import { recentActivity } from "@inventory/access-domain/Activity/Activity.handler"
import type { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { addPerson, changeRole, listPeople, removePerson } from "@inventory/access-domain/People/People.handler"
import type { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { actorOf } from "@inventory/access-domain/Session/Session.handler"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { Forbidden } from "@inventory/kernel/AccessError"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { as, dana, elena, marcus, priya, seed } from "./support.ts"

const App = Layer.mergeAll(accessMemory(seed), SecureRandom.layerWebCrypto)
const add: {
  (
    role: "viewer" | "editor" | "admin"
  ): (
    email: string
  ) => Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | S.SchemaError,
    CurrentActor | PeopleStore | SecureRandom.SecureRandom
  >
  (
    email: string,
    role: "viewer" | "editor" | "admin"
  ): Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | S.SchemaError,
    CurrentActor | PeopleStore | SecureRandom.SecureRandom
  >
} = dual(
  2,
  (
    email: string,
    role: "viewer" | "editor" | "admin"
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
    it.effect(
      "everyone sees the list; only an admin adds, and an add is one audit line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | Forbidden | NoSuchElementError | AddPersonProblem | Result.Result<Person, AddPersonProblem>,
        MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const seen = yield* listPeople().pipe(as(priya))
        expect(A.map(seen, (person) => [person.name, person.role, person.email])).toEqual([
          ["Dana Whitfield", "admin", O.some("dana@example-works.test")],
          ["Marcus Oyelaran", "editor", O.some("marcus@example-works.test")],
          ["Priya Raman", "viewer", O.none()]
        ])
        yield* refusedAs(add("sam@example.test", "editor").pipe(as(priya)), Forbidden)
        yield* refusedAs(add("sam@example.test", "editor").pipe(as(marcus)), Forbidden)

        // Typed with spaces and capitals, found whatever the case the account was made with.
        const sam = yield* add("  SAM@example.TEST ", "editor").pipe(as(dana), Effect.flatMap(Effect.fromResult))
        expect([sam.name, sam.role, sam.email]).toEqual(["Sam Okafor", "editor", O.some("Sam@Example.test")])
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

  layer(App)("the last admin", (it) => {
    it.effect(
      "cannot be demoted or removed; with a second admin the first steps down",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        void | NoSuchElementError | Forbidden | LastAdmin | PersonNotFound | Person | Member,
        MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const role = (role: "viewer" | "editor" | "admin") => ChangeRole.make({ role })
        const self = dana.member.id
        yield* refusedAs(changeRole({ member: self, command: role("editor") }).pipe(as(dana)), LastAdmin)
        yield* refusedAs(removePerson(self).pipe(as(dana)), LastAdmin)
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
        const user = SignedInUser.make({
          userId: UserId.make("usr_dana"),
          email: AccountEmail.make("dana@example-works.test"),
          active: O.some(OrganizationId.make("org_prairie"))
        })
        const refused = yield* O.some(user).pipe(actorOf, Effect.flip)
        expect(refused.reason).toBe("You are no longer a member of that organization.")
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
})

/**
 * Who can submit {@link AddPerson} and {@link ChangeRole} or remove people ({@link removePerson})?
 * The in-memory twins in {@link siteStores} exercise the rules the People page relies on.
 * The same scenario runs on D1 through HTTP in the app's People.slow.test.ts.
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
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import { OrganizationSetUp } from "@inventory/access-contract/People/OrganizationSetUp.read"
import { AddPerson, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, OrganizationNotSetUp, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { ListBehind } from "@inventory/access-contract/People/values/ListBehind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccessMemoryRef, MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { recentActivity } from "@inventory/access-domain/Activity/Activity.handler"
import type { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { noAccount } from "@inventory/access-domain/People/AddPerson.rules"
import { organizationNotSetUpSentence } from "@inventory/access-domain/People/LastAdmin.rules"
import type { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import { OperatorMembership } from "@inventory/access-domain/People/OperatorMembership.port"
import {
  addPerson,
  changeRole,
  listPeople,
  organizationSetUp,
  removePerson
} from "@inventory/access-domain/People/People.handler"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { actorOf, sessionState } from "@inventory/access-domain/Session/Session.handler"
import { AccessReason, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { ActingOperator } from "@inventory/kernel/Actor"
import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { foundedSite, unfoundedSite } from "./founded.ts"
import {
  as,
  dana,
  danaAccount,
  danaAtSupply,
  elena,
  elenaAccount,
  marcus,
  marcusAccount,
  priya,
  samAccount,
  seed,
  signedIn
} from "./support.ts"

/** The seed with both organizations held by the access model, so an act goes to it as the site sends it. */
const Founded = foundedSite(seed)
const updatedMarcus = { ...marcusAccount, name: DisplayName.make("Marcus A. Oyelaran") }
const renamedAccount = {
  ...seed,
  accounts: A.map(seed.accounts, (account) =>
    account.userId === updatedMarcus.userId ? { ...account, name: updatedMarcus.name } : account
  )
}
const add: {
  (
    role: Role
  ): (
    email: string
  ) => Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | OrganizationNotSetUp | S.SchemaError,
    CurrentActor | MemberCommands | PeopleStore | SecureRandom.SecureRandom
  >
  (
    email: string,
    role: Role
  ): Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | OrganizationNotSetUp | S.SchemaError,
    CurrentActor | MemberCommands | PeopleStore | SecureRandom.SecureRandom
  >
} = dual(
  2,
  (
    email: string,
    role: Role
  ): Effect.Effect<
    Result.Result<Person, AddPersonProblem>,
    Forbidden | OrganizationNotSetUp | S.SchemaError | StorageUnavailable,
    CurrentActor | MemberCommands | PeopleStore | SecureRandom.SecureRandom
  > =>
    AddPerson.decodeEffect({ email, role }).pipe(
      Effect.flatMap(addPerson),
      // Every act is delivered to the rows before it answers: an answer that the list is behind is a defect of the test.
      Effect.filterOrElse(
        (
          answer: Result.Result<Person, AddPersonProblem> | ListBehind
        ): answer is Result.Result<Person, AddPersonProblem> => !ListBehind.is(answer),
        () => Effect.die(Invariant.make({ message: "Expected the people list to be caught up" }))
      )
    )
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
    effect.pipe(
      Effect.flip,
      Effect.map((error) => {
        expect(error).toBeInstanceOf(kind)
      })
    )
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
  layer(Founded)("email privacy", (it) => {
    it.effect(
      "keeps the email out of JSON logs for a session, person and failed lookup",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError | StorageUnavailable | Cause.NoSuchElementError | Forbidden | OrganizationNotSetUp,
        MemberCommands | MemberDirectory | PeopleStore | SecureRandom.SecureRandom
      > {
        const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
        const user = O.some(signedIn({ ...danaAccount, active: dana.member.organizationId }))
        const session = yield* sessionState({ impersonatorName: O.none(), user, features })
        const people = yield* listPeople().pipe(as(dana))
        const person = yield* Effect.fromOption(A.findFirst(people, (row) => O.isSome(row.email)))
        const lookup = yield* add("Nobody@Example.test", "viewer").pipe(as(dana))
        const searched = yield* EmailToFind.decodeEffect("nobody@example.test")
        assertFailure(lookup, noAccount(searched))
        expect(Redacted.value(lookup.failure.problem)).toBe("Nobody has signed up with nobody@example.test yet.")
        const lines: Array<string> = []
        const logger = Logger.map(Logger.formatJson, (line) => {
          lines.push(line)
        })
        yield* Effect.forEach([session, person, lookup.failure], (value) => Effect.logInfo(value), {
          concurrency: 1
        }).pipe(Effect.withLogger(logger))
        expect(lines).toHaveLength(3)
        for (const line of lines) {
          expect(line).toContain("redacted")
          expect(line).not.toContain("@")
        }
      })
    )
  })
  layer(foundedSite(renamedAccount))("adding", (it) => {
    it.effect(
      "everyone sees the list; only an admin adds, and an add is one audit line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | S.SchemaError
        | Forbidden
        | Cause.NoSuchElementError
        | AddPersonProblem
        | Result.Result<Person, AddPersonProblem>
        | OrganizationNotSetUp
        | StorageUnavailable,
        MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const seen = yield* listPeople().pipe(as(priya))
        expect(A.map(seen, ({ memberId, name, role }) => [memberId, name, role])).toEqual([
          [dana.member.id, "Dana Whitfield", "admin"],
          [marcus.member.id, "Marcus A. Oyelaran", "editor"],
          [priya.member.id, "Priya Raman", "viewer"]
        ])
        const [admin, editor, viewer] = seen
        assertDefined(admin)
        assertDefined(editor)
        assertDefined(viewer)
        admin.userId.pipe(O.contains(danaAccount.userId), assertTrue)
        editor.userId.pipe(O.contains(marcusAccount.userId), assertTrue)
        assertNone(viewer.userId)
        admin.email.pipe(O.contains(danaAccount.email), assertTrue)
        editor.email.pipe(O.contains(marcusAccount.email), assertTrue)
        assertNone(viewer.email)
        yield* refusedAs(add("sam@example.test", "editor").pipe(as(priya)), Forbidden)
        yield* refusedAs(add("sam@example.test", "editor").pipe(as(marcus)), Forbidden)
        // Refused before the account is looked up, so neither learns whether an email has signed up.
        yield* refusedAs(add("nobody@example.test", "editor").pipe(as(priya)), Forbidden)
        yield* refusedAs(add("nobody@example.test", "editor").pipe(as(marcus)), Forbidden)
        const held = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
          effect.pipe(as(dana), Effect.provideService(OperatorMembership, { held: true }), Effect.result)
        const acting = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
          effect.pipe(
            as(dana),
            Effect.provideService(ActingOperator, { name: DisplayName.make("Casey Operator") }),
            Effect.result
          )
        const refusal = (outcome: Result.Result<unknown, unknown>) =>
          Result.match(outcome, {
            onFailure: (error) => (Forbidden.is(error) ? error.reason : ""),
            onSuccess: () => ""
          })
        const sentence =
          "An operator cannot change memberships in Example Works (test). Ask another admin of Example Works (test) to make the change."
        const added = yield* held(add("sam@example.test", "editor"))
        const changed = yield* held(
          changeRole({ member: marcus.member.id, command: ChangeRole.make({ role: "viewer" }) })
        )
        const removed = yield* held(removePerson(marcus.member.id))
        expect(refusal(added)).toBe(sentence)
        expect(refusal(changed)).toBe(sentence)
        expect(refusal(removed)).toBe(sentence)

        const addedActing = yield* acting(add("sam@example.test", "editor"))
        const changedActing = yield* acting(
          changeRole({ member: marcus.member.id, command: ChangeRole.make({ role: "viewer" }) })
        )
        const removedActing = yield* acting(removePerson(marcus.member.id))
        expect(refusal(addedActing)).toBe(sentence)
        expect(refusal(changedActing)).toBe(sentence)
        expect(refusal(removedActing)).toBe(sentence)

        const now = DateTime.makeUnsafe("2026-02-03T04:05:06.000Z")
        yield* now.pipe(DateTime.toEpochMillis, TestClock.setTime)
        // Typed with spaces and capitals, found whatever the case the account was made with.
        const sam = yield* add("  SAM@example.TEST ", "editor").pipe(as(dana), Effect.flatMap(Effect.fromResult))
        expect([sam.name, sam.role]).toEqual(["Sam Okafor", "editor"])
        sam.email.pipe(O.contains(samAccount.email), assertTrue)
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
        // The line names who added, by member id, not only by a name another member may share.
        expect(line.actorId).toBe(dana.member.id)
        expect(line.createdAt).toEqual(now)

        // A second press is the same add: the person comes back and nothing more is written.
        const again = yield* add("sam@example.test", "editor").pipe(as(dana), Effect.flatMap(Effect.fromResult))
        expect(again).toEqual(sam)
        yield* reads(lines.pipe(as(dana)), ["AddedPerson: Sam Okafor as editor"])

        const other = yield* add("sam@example.test", "viewer").pipe(as(dana))
        assertFailure(
          other,
          AddPersonProblem.make({
            kind: "AlreadyMember",
            problem: Redacted.make("Sam Okafor is already in Example Works (test) as an editor."),
            todo: "Change their role in the list instead."
          })
        )
        const nobody = yield* add(" Nobody@Example.test", "viewer").pipe(as(dana))
        assertFailure(
          nobody,
          AddPersonProblem.make({
            kind: "NoAccount",
            problem: Redacted.make("Nobody has signed up with nobody@example.test yet."),
            todo: "Ask them to create an account, then add them here."
          })
        )
        yield* reads(lines.pipe(as(dana)), ["AddedPerson: Sam Okafor as editor"])
        // The other organization saw none of it.
        yield* reads(lines.pipe(as(elena)), [])
      })
    )
  })

  layer(Founded)("adding an account from another organization", (it) => {
    it.effect(
      "links the account to a distinct membership and opens each chosen organization",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Forbidden
        | OrganizationNotSetUp
        | NotSignedIn
        | S.SchemaError
        | AddPersonProblem
        | Cause.NoSuchElementError
        | StorageUnavailable,
        MemberCommands | MemberDirectory | PeopleStore | SecureRandom.SecureRandom
      > {
        const added = yield* elenaAccount.email.pipe(
          Redacted.value,
          add("editor"),
          as(dana),
          Effect.flatMap(Effect.fromResult)
        )
        const works = yield* actorOf(O.some(signedIn({ ...elenaAccount, active: dana.member.organizationId })))
        const supply = yield* actorOf(O.some(signedIn({ ...elenaAccount, active: elena.member.organizationId })))
        expect(added.memberId).not.toBe(elena.member.id)
        expect([works.id, works.organizationId, works.role]).toEqual([
          added.memberId,
          dana.member.organizationId,
          "editor"
        ])
        expect(supply).toEqual(elena.member)
      })
    )
  })

  layer(Founded)("a conflicting viewer add", (it) => {
    it.effect(
      "names the existing viewer role and leaves one membership and one audit line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Forbidden
        | OrganizationNotSetUp
        | S.SchemaError
        | AddPersonProblem
        | Cause.NoSuchElementError
        | StorageUnavailable,
        MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const sam = yield* add("sam@example.test", "viewer").pipe(as(dana), Effect.flatMap(Effect.fromResult))
        const other = yield* add("sam@example.test", "editor").pipe(as(dana))
        assertFailure(
          other,
          AddPersonProblem.make({
            kind: "AlreadyMember",
            problem: Redacted.make("Sam Okafor is already in Example Works (test) as a viewer."),
            todo: "Change their role in the list instead."
          })
        )
        const people = yield* listPeople().pipe(as(dana))
        expect(A.filter(people, (person) => O.contains(person.email, samAccount.email))).toEqual([sam])
        yield* reads(lines.pipe(as(dana)), ["AddedPerson: Sam Okafor as viewer"])
      })
    )
  })

  layer(foundedSite({ ...seed, memberships: [priya, marcus, dana, elena] }))("the list", (it) => {
    it.effect(
      "reads everyone by name whatever order they joined in, as D1 lists them",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Cause.NoSuchElementError | StorageUnavailable,
        MemberDirectory | PeopleStore
      > {
        const people = yield* listPeople().pipe(as(dana))
        expect(A.map(people, (person) => person.name)).toEqual(["Dana Whitfield", "Marcus Oyelaran", "Priya Raman"])
      })
    )
  })

  layer(Founded)("changing roles", (it) => {
    it.effect(
      "refuses editors and viewers and preserves the target role and audit trail",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Person | Cause.NoSuchElementError | ListBehind | StorageUnavailable,
        MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const change = changeRole({ member: marcus.member.id, command: ChangeRole.make({ role: "admin" }) })
        yield* refusedAs(change.pipe(as(marcus)), Forbidden)
        yield* refusedAs(change.pipe(as(priya)), Forbidden)
        // Refused before the person is looked up, so an editor does not learn whether an id is a member.
        const unknown = changeRole({
          member: MemberId.make("mem_nobody"),
          command: ChangeRole.make({ role: "admin" })
        })
        yield* refusedAs(unknown.pipe(as(marcus)), Forbidden)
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

  layer(unfoundedSite(seed))("an organization no operator has set up", (it) => {
    it.effect(
      "lists its people to an admin and a viewer, and refuses every change without saying the person is missing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | void
        | Person
        | ListBehind
        | Result.Result<Person, AddPersonProblem>
        | S.SchemaError
        | Cause.NoSuchElementError
        | StorageUnavailable,
        AccessMemoryRef | MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const names = ["Dana Whitfield", "Marcus Oyelaran", "Priya Raman"]
        const list = Effect.map(listPeople(), (people) => A.map(people, (person) => person.name))
        const ref = yield* AccessMemoryRef
        const before = yield* Ref.get(ref)
        yield* reads(list.pipe(as(dana)), names)
        yield* reads(list.pipe(as(priya)), names)
        yield* reads(organizationSetUp().pipe(as(priya)), OrganizationSetUp.cases.NotSetUp.make({}))

        const notSetUp = OrganizationNotSetUp.make({ reason: organizationNotSetUpSentence })
        yield* reads(add("sam@example.test", "editor").pipe(as(dana), Effect.flip), notSetUp)
        // Neither an email nobody signed up with nor a member with another role is answered before the set-up is.
        yield* reads(add("nobody@example.test", "editor").pipe(as(dana), Effect.flip), notSetUp)
        yield* reads(add("marcus@example-works.test", "viewer").pipe(as(dana), Effect.flip), notSetUp)
        const change = changeRole({ member: marcus.member.id, command: ChangeRole.make({ role: "viewer" }) })
        yield* reads(change.pipe(as(dana), Effect.flip), notSetUp)
        yield* reads(removePerson(marcus.member.id).pipe(as(dana), Effect.flip), notSetUp)
        // Priya has no account, so their removal is settled before a command is sent.
        yield* reads(removePerson(priya.member.id).pipe(as(dana), Effect.flip), notSetUp)
        // An id the list does not hold is somebody who is not there, whoever set the organization up.
        const nobody = MemberId.make("mem_nobody")
        yield* refusedAs(removePerson(nobody).pipe(as(dana)), PersonNotFound)

        const after = yield* Ref.get(ref)
        expect(after).toEqual(before)
        yield* reads(lines.pipe(as(dana)), [])
      })
    )
  })

  layer(Founded)("an organization an operator has set up", (it) => {
    it.effect("answers a viewer that it is, and says a member with no account is not one of its people", () =>
      organizationSetUp().pipe(
        as(priya),
        reads(OrganizationSetUp.cases.SetUp.make({})),
        Effect.andThen(refusedAs(removePerson(priya.member.id).pipe(as(dana)), PersonNotFound))
      )
    )
  })

  layer(Founded)("the last admin", (it) => {
    it.effect(
      "cannot be demoted or removed; with a second admin the first steps down",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | void
        | Cause.NoSuchElementError
        | Forbidden
        | LastAdmin
        | ListBehind
        | OrganizationNotSetUp
        | PersonNotFound
        | Person
        | Member
        | StorageUnavailable,
        MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom | AccessMemoryRef
      > {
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
        assertTrue(!ListBehind.is(same), "Expected the people list to be caught up")
        expect(same.role).toBe("admin")
        yield* reads(lines.pipe(as(dana)), [])

        const promoted = yield* changeRole({ member: marcus.member.id, command: role("admin") }).pipe(as(dana))
        assertTrue(!ListBehind.is(promoted), "Expected the people list to be caught up")
        expect(promoted.role).toBe("admin")
        const stepped = yield* changeRole({ member: self, command: role("editor") }).pipe(as(dana))
        assertTrue(!ListBehind.is(stepped), "Expected the people list to be caught up")
        expect(stepped.role).toBe("editor")
        // The model knows a member by their account, so it holds no Priya to make an admin of: Marcus is the only one.
        yield* refusedAs(
          changeRole({ member: priya.member.id, command: role("admin") }).pipe(as(marcus)),
          PersonNotFound
        )
        yield* refusedAs(changeRole({ member: marcus.member.id, command: role("viewer") }).pipe(as(marcus)), LastAdmin)

        // Dana is an editor now and can no longer manage people.
        yield* refusedAs(removePerson(priya.member.id).pipe(as(dana)), Forbidden)

        yield* removePerson(self).pipe(as(marcus))
        const left = yield* listPeople().pipe(as(marcus))
        expect(A.map(left, (person) => person.name)).toEqual(["Marcus Oyelaran", "Priya Raman"])
        // Removed: their account no longer opens this organization, and they cannot be removed twice.
        const user = O.some(signedIn({ ...danaAccount, active: dana.member.organizationId }))
        const refused = yield* user.pipe(actorOf, Effect.flip)
        expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.MembershipEnded.make({}) }))
        const request = yield* Effect.sync(() => expect.unreachable("a removed member cannot act")).pipe(
          as(dana),
          Effect.flip
        )
        assertTrue(Cause.isNoSuchElementError(request))

        const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
        const choices = [
          { id: "org_northline", memberId: O.some(danaAtSupply.member.id), name: "Sample Supply Co. (test)" }
        ]
        const removedSession = yield* sessionState({ impersonatorName: O.none(), user, features })
        expect(removedSession).toEqual({
          status: "NoOrganization",
          impersonatorName: O.none(),
          email: danaAccount.email,
          organizations: choices,
          features
        })
        const surviving = O.some(signedIn({ ...danaAccount, active: danaAtSupply.member.organizationId }))
        const remainingSession = yield* sessionState({ impersonatorName: O.none(), user: surviving, features })
        expect(remainingSession).toEqual({
          status: "Ready",
          impersonatorName: O.none(),
          actor: danaAtSupply.member,
          email: danaAccount.email,
          organizations: choices,
          features
        })

        const ref = yield* AccessMemoryRef
        const state = yield* Ref.get(ref)
        const retired = A.findFirst(state.memberships, (row) => row.member.id === self)
        assertSome(
          retired,
          MemoryMembership.make(
            Struct.assign(dana, {
              member: Member.make(Struct.assign(dana.member, { role: "editor" } as const)),
              link: MembershipLink.cases.Removed.make({})
            })
          )
        )
        const directory = yield* MemberDirectory
        const historicalMember = yield* directory.byId(self)
        const currentMember = yield* directory.stillIn(dana.member)
        assertSome(historicalMember, retired.value.member)
        assertNone(currentMember)
        yield* refusedAs(removePerson(self).pipe(as(marcus)), PersonNotFound)
        yield* reads(lines.pipe(as(marcus)), [
          "RemovedPerson: Dana Whitfield (editor)",
          "ChangedRole: Dana Whitfield: admin to editor",
          "ChangedRole: Marcus Oyelaran: editor to admin"
        ])
      })
    )
  })

  layer(Founded)("a former member rejoins", (it) => {
    it.effect(
      "creates a new sign-in membership and preserves the retired one",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof removePerson>>
        | NotSignedIn
        | S.SchemaError
        | AddPersonProblem
        | Cause.NoSuchElementError,
        AccessMemoryRef | MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        yield* removePerson(marcus.member.id).pipe(as(dana))
        const added = yield* marcusAccount.email.pipe(
          Redacted.value,
          add("editor"),
          as(dana),
          Effect.flatMap(Effect.fromResult)
        )
        expect(added.memberId).not.toBe(marcus.member.id)

        const ref = yield* AccessMemoryRef
        const state = yield* Ref.get(ref)
        assertSome(
          A.findFirst(state.memberships, (row) => row.member.id === marcus.member.id),
          MemoryMembership.make(Struct.assign(marcus, { link: MembershipLink.cases.Removed.make({}) }))
        )
        const actor = yield* actorOf(O.some(signedIn({ ...marcusAccount, active: dana.member.organizationId })))
        expect(actor.id).toBe(added.memberId)
        yield* reads(lines.pipe(as(dana)), [
          "AddedPerson: Marcus Oyelaran as editor",
          "RemovedPerson: Marcus Oyelaran (editor)"
        ])
      })
    )
  })

  layer(Founded)("writes across organizations", (it) => {
    it.effect(
      "refuses both writes and keeps the other organization's viewer and both audit trails intact",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Person | void | Cause.NoSuchElementError | ListBehind | StorageUnavailable,
        MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        const member = danaAtSupply.member.id
        const missing = PersonNotFound.make({ reason: "That person is not a member of your organization." })
        yield* changeRole({ member, command: ChangeRole.make({ role: "editor" }) }).pipe(
          as(dana),
          Effect.flip,
          reads(missing)
        )
        yield* removePerson(member).pipe(as(dana), Effect.flip, reads(missing))
        // The site's own read finds the member in their organization only, whatever the model would answer.
        const store = yield* PeopleStore
        const elsewhere = yield* store.find({ organization: dana.member.organizationId, member })
        assertNone(elsewhere)
        const atHome = yield* store.find({ organization: elena.member.organizationId, member })
        assertSome(atHome.pipe(O.map((person) => person.role)), "viewer")
        const people = yield* listPeople().pipe(as(elena))
        assertSome(
          O.map(
            A.findFirst(people, (person) => person.memberId === member),
            (person) => person.role
          ),
          "viewer"
        )
        yield* reads(lines.pipe(as(dana)), [])
        yield* reads(lines.pipe(as(elena)), [])
      })
    )
  })

  layer(Founded)("removing one of two admins", (it) => {
    it.effect(
      "lets one linked admin leave while another remains and records one removal",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Forbidden
        | PersonNotFound
        | LastAdmin
        | ListBehind
        | OrganizationNotSetUp
        | Cause.NoSuchElementError
        | StorageUnavailable,
        MemberCommands | MemberDirectory | PeopleStore | AuditTrailStore | SecureRandom.SecureRandom
      > {
        yield* changeRole({ member: marcus.member.id, command: ChangeRole.make({ role: "admin" }) }).pipe(as(dana))
        expect(MemoryMembership.withRole(marcus, "admin")).toEqual(
          Struct.assign(marcus, {
            member: Struct.assign(marcus.member, { role: "admin" })
          })
        )
        yield* removePerson(dana.member.id).pipe(as(dana))
        const people = yield* listPeople().pipe(as(marcus))
        assertNone(A.findFirst(people, (person) => person.memberId === dana.member.id))
        assertSome(
          O.map(
            A.findFirst(people, (person) => person.memberId === marcus.member.id),
            (person) => person.role
          ),
          "admin"
        )
        yield* reads(lines.pipe(as(marcus)), [
          "RemovedPerson: Dana Whitfield (admin)",
          "ChangedRole: Marcus Oyelaran: editor to admin"
        ])
      })
    )
  })
})

/**
 * The access adapters on the application's D1 migrations and seeded memberships.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Headers from "effect/http/Headers"
import * as Reactivity from "effect/reactivity/Reactivity"
import * as SqlClient from "effect/sql/SqlClient"
import * as Statement from "effect/sql/Statement"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import {
  AddPersonWrite,
  PeopleStore,
  RemovePersonWrite,
  SetRoleWrite
} from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { AddWrite } from "@inventory/access-domain/People/values/AddWrite.value"
import { RemoveWrite } from "@inventory/access-domain/People/values/RemoveWrite.value"
import { RoleWrite } from "@inventory/access-domain/People/values/RoleWrite.value"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { HeaderSessions } from "@inventory/access-host/AccessTest"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { PeopleStoreD1 } from "@inventory/access-host/PeopleStoreD1"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { Instant } from "@inventory/kernel/Text"

const app = new URL("../../../../apps/inventory/", import.meta.url)
const database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("migrations/", app),
    seeds: [new URL("seeds/organizations.sql", app), new URL("seeds/accounts.sql", app)]
  })
)
const adapters = Layer.mergeAll(PeopleStoreD1, MemberDirectoryD1, AuditTrailStoreD1).pipe(Layer.provideMerge(database))

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")
const dana = MemberId.make("mem_dana")
const marcus = MemberId.make("mem_marcus")
const danaUser = UserId.make("usr_dana")
const marcusUser = UserId.make("usr_marcus")
const danaEmail = AccountEmail.make("dana@example-works.test")
const seededDana = Person.make({
  memberId: dana,
  name: "Dana Whitfield",
  email: AccountEmail.makeOption(danaEmail),
  role: "admin",
  joinedAt: Instant.makeOption(DateTime.makeUnsafe("2026-11-01T00:00:00.000Z"))
})
const seededMarcus = Person.make({
  memberId: marcus,
  name: "Marcus Oyelaran",
  email: AccountEmail.makeOption("marcus@example-works.test"),
  role: "editor",
  joinedAt: Instant.makeOption(DateTime.makeUnsafe("2026-11-01T00:00:00.001Z"))
})
const prairieDana = Member.make({
  id: dana,
  name: seededDana.name,
  role: seededDana.role,
  organizationId: prairie,
  organizationName: "Example Works (test)"
})
const firstId = ActivityId.make("00000000-0000-4000-8000-000000000001")
const secondId = ActivityId.make("00000000-0000-4000-8000-000000000002")
const thirdId = ActivityId.make("00000000-0000-4000-8000-000000000003")

const audit = (id: ActivityId) =>
  Activity.make({
    id,
    organizationId: prairie,
    actorId: dana,
    actorName: "Dana Whitfield",
    action: "Changed people",
    detail: "People adapter test",
    agent: O.none(),
    createdAt: DateTime.makeUnsafe("2026-11-14T00:00:00.000Z")
  })

layer(adapters, { buildPerTest: true })("the access adapters on D1", (it) => {
  it.effect(
    "refuses a removed active organization and falls back to Prairie only without a selection",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PeopleStore | MemberDirectory> {
      const people = yield* PeopleStore
      const directory = yield* MemberDirectory
      const removed = yield* people.remove(
        RemovePersonWrite.make({
          member: MemberId.make("mem_dana_northline"),
          audit: Activity.make({
            ...audit(firstId),
            organizationId: northline,
            actorId: MemberId.make("mem_elena"),
            actorName: "Elena Sokolova"
          })
        })
      )
      expect(removed).toEqual(RemoveWrite.cases.removed.make({}))

      const selected = SignedInUser.make({
        userId: danaUser,
        email: danaEmail,
        active: OrganizationId.makeOption(northline)
      })
      const stale = yield* directory.actorFor(selected)
      assertNone(stale)
      const fallback = yield* directory.actorFor(SignedInUser.make({ ...selected, active: O.none() }))
      assertSome(fallback, prairieDana)
    })
  )

  it.effect(
    "keeps requested test-account order and repetitions, with earliest memberships first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberDirectory> {
      const directory = yield* MemberDirectory
      const empty = yield* directory.testAccounts([])
      const unknown = yield* directory.testAccounts([UserId.make("usr_unknown")])
      expect(empty).toEqual([])
      expect(unknown).toEqual([])
      const accounts = yield* directory.testAccounts([marcusUser, danaUser, UserId.make("usr_unknown"), danaUser])
      expect(
        A.map(accounts, (account) => [account.name, A.map(account.memberships, (row) => row.organizationName)])
      ).toEqual([
        ["Marcus Oyelaran", ["Example Works (test)"]],
        ["Dana Whitfield", ["Example Works (test)", "Sample Supply Co. (test)"]],
        ["Dana Whitfield", ["Example Works (test)", "Sample Supply Co. (test)"]]
      ])
    })
  )

  it.effect(
    "lets only one of two linked admins be demoted concurrently and audits only that change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PeopleStore | AuditTrailStore> {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const promoted = yield* people.setRole(
        SetRoleWrite.make({ member: marcus, before: "editor", role: "admin", audit: audit(firstId) })
      )
      expect(RoleWrite.guards.changed(promoted)).toBe(true)
      const countBefore = yield* activity.count(prairie)
      const [danaResult, marcusResult] = yield* Effect.all(
        [
          people.setRole(SetRoleWrite.make({ member: dana, before: "admin", role: "editor", audit: audit(secondId) })),
          people.setRole(SetRoleWrite.make({ member: marcus, before: "admin", role: "editor", audit: audit(thirdId) }))
        ],
        { concurrency: 2 }
      )
      const demotions = [danaResult, marcusResult]
      expect(A.length(A.filter(demotions, RoleWrite.guards.changed))).toBe(1)
      expect(A.length(A.filter(demotions, RoleWrite.guards.lastAdmin))).toBe(1)
      const members = yield* people.list(prairie)
      const admins = A.filter(members, (member) => member.role === "admin" && O.isSome(member.email))
      const danaWon = RoleWrite.guards.changed(danaResult)
      expect(A.map(admins, (member) => member.memberId)).toEqual([danaWon ? marcus : dana])
      const winner = danaWon ? dana : marcus
      assertSome(
        A.findFirst(members, (member) => member.memberId === winner),
        {
          ...(danaWon ? seededDana : seededMarcus),
          role: "editor"
        }
      )
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore + 1)
      const lines = yield* activity.recent(prairie)
      expect(A.map(lines, (line) => line.id)).toEqual(expect.arrayContaining([firstId, danaWon ? secondId : thirdId]))
    })
  )

  it.effect(
    "keeps role and audit count unchanged when a member already has the requested role",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PeopleStore | AuditTrailStore> {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const target = { organization: prairie, member: marcus }
      const original = yield* people.find(target)
      assertSome(original, seededMarcus)
      const countBefore = yield* activity.count(prairie)
      const answer = yield* people.setRole(
        SetRoleWrite.make({ member: marcus, before: "editor", role: "editor", audit: audit(firstId) })
      )
      expect(RoleWrite.guards.changed(answer)).toBe(true)
      expect(answer).toMatchObject({ person: { role: "editor" } })
      const stored = yield* people.find(target)
      assertSome(stored, original.value)
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore)
    })
  )

  it.effect(
    "an unlinked admin in the same organization cannot take the place of the last linked admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PeopleStore | AuditTrailStore | SqlClient.SqlClient> {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const sql = yield* SqlClient.SqlClient
      yield* sql`INSERT INTO member (id, organizationId, name, role, createdAt)
        VALUES ('mem_unlinked_admin', ${prairie}, 'Unlinked admin', 'admin', '2026-11-14T00:00:00.000Z')`.pipe(
        Effect.orDie
      )
      const target = { organization: prairie, member: dana }
      const original = yield* people.find(target)
      assertSome(original, seededDana)
      assertSome(original.value.email, danaEmail)
      const countBefore = yield* activity.count(prairie)
      const demoted = yield* people.setRole(
        SetRoleWrite.make({ member: dana, before: "admin", role: "editor", audit: audit(firstId) })
      )
      expect(demoted).toEqual(RoleWrite.cases.lastAdmin.make({}))
      const removed = yield* people.remove(RemovePersonWrite.make({ member: dana, audit: audit(secondId) }))
      expect(removed).toEqual(RemoveWrite.cases.lastAdmin.make({}))
      const stored = yield* people.find(target)
      assertSome(stored, original.value)
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore)
    })
  )

  it.effect(
    "returns the existing person without adding an audit line when the account is already a member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PeopleStore | AuditTrailStore> {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const existing = yield* people.find({ organization: prairie, member: marcus })
      assertSome(existing, seededMarcus)
      const countBefore = yield* activity.count(prairie)
      const answer = yield* people.add(
        AddPersonWrite.make({
          member: MemberId.make("mem_duplicate_marcus"),
          account: Account.make({ userId: marcusUser, name: existing.value.name }),
          role: "viewer",
          audit: audit(firstId)
        })
      )
      expect(answer).toEqual(AddWrite.cases.alreadyMember.make({ existing }))
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore)
      const lines = yield* activity.recent(prairie)
      expect(A.map(lines, (line) => line.id)).not.toContain(firstId)
    })
  )

  it.effect(
    "audits a successful removal once and leaves no line for repeated or last-admin removals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PeopleStore | AuditTrailStore> {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const removed = yield* people.remove(RemovePersonWrite.make({ member: marcus, audit: audit(firstId) }))
      const again = yield* people.remove(RemovePersonWrite.make({ member: marcus, audit: audit(secondId) }))
      const last = yield* people.remove(RemovePersonWrite.make({ member: dana, audit: audit(thirdId) }))
      expect([removed, again, last]).toEqual([
        RemoveWrite.cases.removed.make({}),
        RemoveWrite.cases.missing.make({}),
        RemoveWrite.cases.lastAdmin.make({})
      ])
      const lines = yield* activity.recent(prairie)
      expect(A.map(lines, (line) => line.id)).toEqual([firstId])
    })
  )

  it.effect(
    "returns the newest 500 entries for one tenant and counts all its activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AuditTrailStore | SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const activity = yield* AuditTrailStore
      yield* sql`WITH RECURSIVE entries(n) AS (VALUES (1) UNION ALL SELECT n + 1 FROM entries WHERE n < 501)
        INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        SELECT printf('00000000-0000-4000-8000-%012d', n), ${prairie}, ${dana}, 'Dana Whitfield',
          'Changed people', '', printf('2026-11-14T00:00:00.%03dZ', n)
        FROM entries`.pipe(Effect.orDie)
      yield* sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        VALUES (${firstId}, ${northline}, 'mem_elena', 'Elena Sokolova', 'Changed people', '', '2026-11-15T00:00:00.000Z')`.pipe(
        Effect.orDie
      )

      const emptyOrg = OrganizationId.make("org_empty")
      yield* sql`INSERT INTO organization (id, name, slug, createdAt)
        VALUES (${emptyOrg}, 'Empty tenant', ${emptyOrg}, '2026-11-14T00:00:00.000Z')`.pipe(Effect.orDie)
      const recent = yield* activity.recent(prairie)
      const date = DateTime.makeUnsafe("2026-11-14T00:00:00.000Z")
      expect(A.map(recent, (line) => [line.organizationId, DateTime.formatIso(line.createdAt)])).toEqual(
        A.makeBy(500, (index) => [prairie, date.pipe(DateTime.add({ milliseconds: 501 - index }), DateTime.formatIso)])
      )
      const prairieCount = yield* activity.count(prairie)
      const northlineCount = yield* activity.count(northline)
      const emptyCount = yield* activity.count(emptyOrg)
      expect(prairieCount).toBe(501)
      expect(northlineCount).toBe(1)
      expect(emptyCount).toBe(0)
    })
  )
})

layer(HeaderSessions.pipe(Layer.provide(MemberDirectoryD1), Layer.provide(database)))(
  "the test session header",
  (it) => {
    it.effect(
      "defaults only an omitted header and refuses malformed and unknown members in the same words",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | void, SessionLookup> {
        const sessions = yield* SessionLookup
        const omitted = yield* sessions.verdictOf(Headers.empty)
        expect(omitted.member).toEqual(prairieDana)
        const known = yield* sessions.verdictOf(Headers.set(Headers.empty, actingAsHeader, marcus))
        expect(known.member).toEqual(
          Member.make({ ...prairieDana, id: marcus, name: seededMarcus.name, role: seededMarcus.role })
        )
        for (const value of ["!", MemberId.make("mem_unknown")]) {
          const rejected = yield* sessions
            .verdictOf(Headers.set(Headers.empty, actingAsHeader, value))
            .pipe(Effect.asVoid, Effect.flip)
          expect(rejected.reason).toBe("The test identity names no member of this app.")
        }
      })
    )
  }
)

const emptyRows = () => Effect.succeed([])
const emptySql = Layer.effect(
  SqlClient.SqlClient,
  SqlClient.make({
    acquirer: Effect.succeed({
      execute: emptyRows,
      executeRaw: emptyRows,
      executeStream: () => Stream.empty,
      executeValues: emptyRows,
      executeValuesUnprepared: emptyRows,
      executeUnprepared: emptyRows
    }),
    compiler: Statement.makeCompilerSqlite(),
    driver: "test",
    spanAttributes: []
  })
).pipe(Layer.provide(Reactivity.layer))

layer(AuditTrailStoreD1.pipe(Layer.provide(emptySql)))("an audit count with no SQL result row", (it) => {
  it.effect(
    "dies with the missing count invariant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, AuditTrailStore> {
      const activity = yield* AuditTrailStore
      const failed = yield* activity.count(prairie).pipe(Effect.asVoid, Effect.sandbox, Effect.flip)
      assertSuccess(Cause.findDefect(failed), Invariant.make({ message: "COUNT(*) returned no activity count row" }))
    })
  )
})

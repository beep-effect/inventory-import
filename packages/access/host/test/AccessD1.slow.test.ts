/**
 * {@link database} applies the application's D1 migrations and seeds memberships for the access adapter tests.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as Cookies from "effect/http/Cookies"
import * as Headers from "effect/http/Headers"
import * as SqlClient from "effect/sql/SqlClient"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { readerTags } from "@beep/locale/LocaleTag"
import { UnknownValue } from "@beep/schema/Wire"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import {
  DefinedRoleRefused,
  GroupNotFound,
  TeamMemberRefused
} from "@inventory/access-contract/People/Groups.rejection"
import { DefinedRole, DefinedRoleGrant } from "@inventory/access-contract/People/values/DefinedRole.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { adminPluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import { ReaderSettings } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import { MemberRowStore } from "@inventory/access-domain/People/MemberRowStore.port"
import { OrganizationMirror } from "@inventory/access-domain/People/OrganizationMirror.port"
import {
  AddPersonWrite,
  PeopleStore,
  RemovePersonWrite,
  RoleLine,
  SetRoleWrite
} from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { AddWrite } from "@inventory/access-domain/People/values/AddWrite.value"
import { MemberRowWrite } from "@inventory/access-domain/People/values/MemberRowWrite.value"
import { RemoveWrite } from "@inventory/access-domain/People/values/RemoveWrite.value"
import { RoleWrite } from "@inventory/access-domain/People/values/RoleWrite.value"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { HeaderSessions, withActingHeaders } from "@inventory/access-host/AccessTest"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { GroupStoreD1 } from "@inventory/access-host/GroupStoreD1"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { MemberRowStoreD1 } from "@inventory/access-host/MemberRowStoreD1"
import { PeopleStoreD1 } from "@inventory/access-host/PeopleStoreD1"
import { ReaderPreferences, ReaderPreferencesD1 } from "@inventory/access-host/ReaderPreferences"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId, MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName, Instant } from "@inventory/kernel/Text"

import { database, signInLayer, testConfig } from "./support/seededD1.ts"

const adapters = Layer.mergeAll(
  PeopleStoreD1,
  GroupStoreD1,
  MemberDirectoryD1,
  MemberRowStoreD1.pipe(Layer.provide(OrganizationMirror.none)),
  AuditTrailStoreD1,
  ReaderPreferencesD1
).pipe(Layer.provideMerge(signInLayer), Layer.provideMerge(database), Layer.provide(testConfig))

const signInAs = Effect.fnUntraced(function* (email: string): Effect.fn.Return<globalThis.Headers, never, BetterAuth> {
  const auth = yield* BetterAuth
  const body = yield* Effect.orDie(UnknownValue.FromJson.encodeEffect({ email, password: testAccountPassword }))
  const response = yield* Effect.orDie(
    auth.handle(
      new Request("http://localhost/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body
      })
    )
  )
  expect(response.status).toBe(200)
  const cookie = Cookies.toCookieHeader(Cookies.fromSetCookie(response.headers.getSetCookie()))
  return new globalThis.Headers({ cookie, origin: "http://localhost" })
})

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")
const dana = MemberId.make("mem_dana")
const marcus = MemberId.make("mem_marcus")
const danaUser = UserId.make("usr_dana")
const marcusUser = UserId.make("usr_marcus")
const danaEmail = Result.getOrThrow(AccountEmail.decodeResult("dana@example-works.test"))
const marcusEmail = Result.getOrThrow(AccountEmail.decodeResult("marcus@example-works.test"))
const seededDana = Person.make({
  memberId: dana,
  userId: O.some(danaUser),
  name: "Dana Whitfield",
  email: O.some(danaEmail),
  role: "admin",
  joinedAt: Instant.makeOption(DateTime.makeUnsafe("2026-11-01T00:00:00.000Z"))
})
const seededMarcus = Person.make({
  memberId: marcus,
  userId: O.some(marcusUser),
  name: "Marcus Oyelaran",
  email: AccountEmail.decodeOption("marcus@example-works.test"),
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
const prairieMarcus = Member.make({
  id: marcus,
  name: seededMarcus.name,
  role: seededMarcus.role,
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

/**
 * A {@link SetRoleWrite} with a {@link RoleLine} for each role the member may hold as it lands, each line its own id.
 */
const everyLine = ({
  member,
  role,
  ids
}: {
  readonly member: MemberId
  readonly role: Role
  readonly ids: R.ReadonlyRecord<Role, ActivityId>
}) =>
  SetRoleWrite.make({
    member,
    role,
    lines: [
      RoleLine.make({ from: "viewer", audit: audit(ids.viewer) }),
      RoleLine.make({ from: "editor", audit: audit(ids.editor) }),
      RoleLine.make({ from: "admin", audit: audit(ids.admin) })
    ]
  })
const lineId = (n: number) => ActivityId.make(`00000000-0000-4000-8000-0000000001${n}0`)

const groupAudit = ({
  id,
  action,
  detail
}: {
  readonly id: ActivityId
  readonly action: string
  readonly detail: string
}) => Activity.make(Struct.assign(audit(id), { action, detail }))

layer(adapters, { buildPerTest: true })("the access adapters on D1", (it) => {
  it.effect(
    "refuses a removed active organization and falls back to Prairie only without a selection",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, PeopleStore | MemberDirectory> {
      const people = yield* PeopleStore
      const directory = yield* MemberDirectory
      const removed = yield* people.remove(
        RemovePersonWrite.make({
          member: MemberId.make("mem_dana_northline"),
          audit: Activity.make(
            Struct.assign(audit(firstId), {
              organizationId: northline,
              actorId: MemberId.make("mem_elena"),
              actorName: "Elena Sokolova"
            })
          )
        })
      )
      expect(removed).toEqual(RemoveWrite.cases.Removed.make({}))

      const selected = SignedInUser.make({
        userId: danaUser,
        email: danaEmail,
        active: OrganizationId.makeOption(northline)
      })
      const stale = yield* directory.actorFor(selected)
      assertNone(stale)
      const fallback = yield* directory.actorFor(SignedInUser.make(Struct.assign(selected, { active: O.none() })))
      assertSome(fallback, prairieDana)
      const caseInsensitive = yield* people.accountByEmail(
        Result.getOrThrow(AccountEmail.decodeResult("DANA@EXAMPLE-WORKS.TEST"))
      )
      assertSome(caseInsensitive, Account.make({ userId: danaUser, name: seededDana.name }))
      const missingAccount = yield* people.accountByEmail(
        Result.getOrThrow(AccountEmail.decodeResult("nobody@example-works.test"))
      )
      assertNone(missingAccount)
    })
  )

  it.effect(
    "chooses the earliest linked membership without an active organization even when its ID sorts later",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberDirectory | SqlClient.SqlClient> {
      const directory = yield* MemberDirectory
      const sql = yield* SqlClient.SqlClient
      const earlier = MemberId.make("mem_dana_northline")
      yield* sql`UPDATE member SET createdAt = '2026-10-01T00:00:00.000Z' WHERE id = ${earlier}`.pipe(Effect.orDie)

      const member = yield* directory.actorFor(
        SignedInUser.make({ userId: danaUser, email: danaEmail, active: O.none() })
      )
      assertSome(
        member,
        Member.make({
          id: earlier,
          name: seededDana.name,
          role: "viewer",
          organizationId: northline,
          organizationName: "Sample Supply Co. (test)"
        })
      )
    })
  )

  it.effect(
    "uses the current account name for linked members and the stored name for unlinked members",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberDirectory | SqlClient.SqlClient> {
      const directory = yield* MemberDirectory
      const sql = yield* SqlClient.SqlClient
      const unlinkedId = MemberId.make("mem_unlinked")
      yield* sql`UPDATE member SET name = 'Old membership name' WHERE id = ${dana}`.pipe(Effect.orDie)
      yield* sql`INSERT INTO member (id, organizationId, name, role, createdAt)
        VALUES (${unlinkedId}, ${prairie}, 'Unlinked member', 'viewer', '2026-11-14T00:00:00.000Z')`.pipe(Effect.orDie)

      const linked = yield* directory.byId(dana)
      assertSome(linked, prairieDana)
      const unlinked = yield* directory.byId(unlinkedId)
      assertSome(
        unlinked,
        Member.make(Struct.assign(prairieDana, { id: unlinkedId, name: "Unlinked member", role: "viewer" } as const))
      )
    })
  )

  it.effect(
    "keeps requested test-account order and repetitions, with earliest memberships first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberDirectory> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | PeopleStore | AuditTrailStore
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const danaHeaders = yield* signInAs("dana@example-works.test")
      const promoted = yield* people
        .setRole(
          SetRoleWrite.make({
            member: marcus,
            role: "admin",
            lines: [RoleLine.make({ from: "editor", audit: audit(firstId) })]
          })
        )
        .pipe(withActingHeaders(danaHeaders))
      expect(RoleWrite.guards.Changed(promoted)).toBe(true)
      const countBefore = yield* activity.count(prairie)
      const [danaResult, marcusResult] = yield* Effect.all(
        [
          people
            .setRole(
              SetRoleWrite.make({
                member: dana,
                role: "editor",
                lines: [RoleLine.make({ from: "admin", audit: audit(secondId) })]
              })
            )
            .pipe(withActingHeaders(danaHeaders)),
          people
            .setRole(
              SetRoleWrite.make({
                member: marcus,
                role: "editor",
                lines: [RoleLine.make({ from: "admin", audit: audit(thirdId) })]
              })
            )
            .pipe(withActingHeaders(danaHeaders))
        ],
        { concurrency: 2 }
      )
      const demotions = [danaResult, marcusResult]
      expect(A.length(A.filter(demotions, RoleWrite.guards.Changed))).toBe(1)
      expect(A.length(A.filter(demotions, RoleWrite.guards.LastAdmin))).toBe(1)
      const members = yield* people.list(prairie)
      const admins = A.filter(members, (member) => member.role === "admin" && O.isSome(member.email))
      const danaWon = RoleWrite.guards.Changed(danaResult)
      expect(A.map(admins, (member) => member.memberId)).toEqual([danaWon ? marcus : dana])
      const winner = danaWon ? dana : marcus
      assertSome(
        A.findFirst(members, (member) => member.memberId === winner),
        Person.make(
          Struct.assign(danaWon ? seededDana : seededMarcus, {
            role: "editor"
          } as const)
        )
      )
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore + 1)
      const lines = yield* activity.recent(prairie)
      expect(A.map(lines, (line) => line.id)).toEqual(expect.arrayContaining([firstId, danaWon ? secondId : thirdId]))
    })
  )

  it.effect(
    "keeps the person and audit count unchanged for a same-role write, including the sole linked admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | PeopleStore | AuditTrailStore
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const danaHeaders = yield* signInAs("dana@example-works.test")
      for (const [person, auditId] of [
        [seededMarcus, firstId],
        [seededDana, secondId]
      ] as const) {
        const { memberId, role } = person
        const target = { organization: prairie, member: memberId }
        const original = yield* people.find(target)
        assertSome(original, person)
        const countBefore = yield* activity.count(prairie)
        const answer = yield* people
          .setRole(
            SetRoleWrite.make({ member: memberId, role, lines: [RoleLine.make({ from: role, audit: audit(auditId) })] })
          )
          .pipe(withActingHeaders(danaHeaders))
        expect(answer).toEqual(RoleWrite.cases.Changed.make({ person }))
        const stored = yield* people.find(target)
        assertSome(stored, person)
        const countAfter = yield* activity.count(prairie)
        expect(countAfter).toBe(countBefore)
      }
    })
  )

  it.effect(
    "removes a linked admin when another linked admin remains and adds exactly one audit line",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | PeopleStore | AuditTrailStore
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const danaHeaders = yield* signInAs("dana@example-works.test")
      const marcusAdmin = Person.make(Struct.assign(seededMarcus, { role: "admin" } as const))
      const promoted = yield* people
        .setRole(
          SetRoleWrite.make({
            member: marcus,
            role: "admin",
            lines: [RoleLine.make({ from: "editor", audit: audit(firstId) })]
          })
        )
        .pipe(withActingHeaders(danaHeaders))
      expect(promoted).toEqual(RoleWrite.cases.Changed.make({ person: marcusAdmin }))
      const countBefore = yield* activity.count(prairie)

      const removed = yield* people.remove(RemovePersonWrite.make({ member: dana, audit: audit(secondId) }))
      expect(removed).toEqual(RemoveWrite.cases.Removed.make({}))
      const members = yield* people.list(prairie)
      expect(A.map(members, (person) => person.memberId)).not.toContain(dana)
      assertSome(
        A.findFirst(members, (person) => person.memberId === marcus),
        marcusAdmin
      )
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore + 1)
      const lines = yield* activity.recent(prairie)
      expect(A.map(lines, (line) => line.id)).toEqual(expect.arrayContaining([secondId]))
    })
  )

  it.effect(
    "an unlinked admin in the same organization cannot take the place of the last linked admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | PeopleStore | AuditTrailStore | SqlClient.SqlClient
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const sql = yield* SqlClient.SqlClient
      const danaHeaders = yield* signInAs("dana@example-works.test")
      yield* sql`INSERT INTO member (id, organizationId, name, role, createdAt)
        VALUES ('mem_unlinked_admin', ${prairie}, 'Unlinked admin', 'admin', '2026-11-14T00:00:00.000Z')`.pipe(
        Effect.orDie
      )
      const target = { organization: prairie, member: dana }
      const original = yield* people.find(target)
      assertSome(original, seededDana)
      assertSome(original.value.email, danaEmail)
      const countBefore = yield* activity.count(prairie)
      const demoted = yield* people
        .setRole(
          SetRoleWrite.make({
            member: dana,
            role: "editor",
            lines: [RoleLine.make({ from: "admin", audit: audit(firstId) })]
          })
        )
        .pipe(withActingHeaders(danaHeaders))
      expect(demoted).toEqual(RoleWrite.cases.LastAdmin.make({}))
      const removed = yield* people.remove(RemovePersonWrite.make({ member: dana, audit: audit(secondId) }))
      expect(removed).toEqual(RemoveWrite.cases.LastAdmin.make({}))
      const stored = yield* people.find(target)
      assertSome(stored, original.value)
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore)
    })
  )

  it.effect(
    "returns the existing person without adding an audit line when the account is already a member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, PeopleStore | AuditTrailStore> {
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
      expect(answer).toEqual(AddWrite.cases.AlreadyMember.make({ existing }))
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore)
      const lines = yield* activity.recent(prairie)
      expect(A.map(lines, (line) => line.id)).not.toContain(firstId)
    })
  )

  it.effect(
    "audits a successful removal once and leaves no line for repeated or last-admin removals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, PeopleStore | AuditTrailStore> {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const removed = yield* people.remove(RemovePersonWrite.make({ member: marcus, audit: audit(firstId) }))
      const again = yield* people.remove(RemovePersonWrite.make({ member: marcus, audit: audit(secondId) }))
      const last = yield* people.remove(RemovePersonWrite.make({ member: dana, audit: audit(thirdId) }))
      expect([removed, again, last]).toEqual([
        RemoveWrite.cases.Removed.make({}),
        RemoveWrite.cases.Missing.make({}),
        RemoveWrite.cases.LastAdmin.make({})
      ])
      const lines = yield* activity.recent(prairie)
      expect(A.map(lines, (line) => line.id)).toEqual([firstId])
    })
  )

  it.effect(
    "returns the newest 500 entries for one tenant and counts all its activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, AuditTrailStore | SqlClient.SqlClient> {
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

  it.effect(
    "a role change that lands after the member's removal changes nothing and records nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | PeopleStore | AuditTrailStore
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const danaHeaders = yield* signInAs("dana@example-works.test")
      const removed = yield* people.remove(RemovePersonWrite.make({ member: marcus, audit: audit(firstId) }))
      expect(removed).toEqual(RemoveWrite.cases.Removed.make({}))
      const countBefore = yield* activity.count(prairie)
      const changed = yield* people
        .setRole(
          everyLine({ member: marcus, role: "viewer", ids: { viewer: lineId(1), editor: lineId(2), admin: lineId(3) } })
        )
        .pipe(withActingHeaders(danaHeaders))
      expect(changed).toEqual(RoleWrite.cases.Missing.make({}))
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore)
    })
  )

  it.effect(
    "two requests for the same change record it once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | PeopleStore | AuditTrailStore
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const danaHeaders = yield* signInAs("dana@example-works.test")
      const countBefore = yield* activity.count(prairie)
      const first = yield* people
        .setRole(
          everyLine({ member: marcus, role: "viewer", ids: { viewer: lineId(1), editor: lineId(2), admin: lineId(3) } })
        )
        .pipe(withActingHeaders(danaHeaders))
      const second = yield* people
        .setRole(
          everyLine({ member: marcus, role: "viewer", ids: { viewer: lineId(4), editor: lineId(5), admin: lineId(6) } })
        )
        .pipe(withActingHeaders(danaHeaders))
      const viewer = RoleWrite.cases.Changed.make({
        person: Person.make(Struct.assign(seededMarcus, { role: "viewer" } as const))
      })
      expect([first, second]).toEqual([viewer, viewer])
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore + 1)
      const recorded = yield* activity.recent(prairie)
      expect(A.map(recorded, (line) => line.id)).toContain(lineId(2))
    })
  )

  it.effect(
    "a change made in between is named by the role it really replaced",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | PeopleStore | AuditTrailStore
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const danaHeaders = yield* signInAs("dana@example-works.test")
      // Marcus was read as an editor; another admin makes him an admin before this request to make him a viewer lands.
      yield* people
        .setRole(
          everyLine({ member: marcus, role: "admin", ids: { viewer: lineId(1), editor: lineId(2), admin: lineId(3) } })
        )
        .pipe(withActingHeaders(danaHeaders))
      yield* people
        .setRole(
          everyLine({ member: marcus, role: "viewer", ids: { viewer: lineId(4), editor: lineId(5), admin: lineId(6) } })
        )
        .pipe(withActingHeaders(danaHeaders))
      const recent = yield* activity.recent(prairie)
      const recorded = A.map(recent, (line) => line.id)
      expect(recorded).toEqual(expect.arrayContaining([lineId(2), lineId(6)]))
      expect(recorded).not.toContain(lineId(5))
    })
  )

  it.effect(
    "adds a user through BetterAuth.api and records PersonAdded via the after-hook",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      PeopleStore | AuditTrailStore | SqlClient.SqlClient
    > {
      const people = yield* PeopleStore
      const activity = yield* AuditTrailStore
      const sql = yield* SqlClient.SqlClient
      const newUser = UserId.make("usr_sam")
      yield* sql`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt)
        VALUES (${newUser}, 'Sam Okafor', 'sam@example.test', 1, '2026-11-13T00:00:00.000Z', '2026-11-13T00:00:00.000Z')`.pipe(
        Effect.orDie
      )
      const countBefore = yield* activity.count(prairie)
      const answer = yield* people.add(
        AddPersonWrite.make({
          member: MemberId.make("mem_sam_ignored"),
          account: Account.make({ userId: newUser, name: DisplayName.make("Sam Okafor") }),
          role: "editor",
          audit: audit(firstId)
        })
      )
      expect(AddWrite.guards.Added(answer)).toBe(true)
      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore + 1)
      const lines = yield* activity.recent(prairie)
      expect(A.findFirst(lines, (line) => line.id === firstId)).toEqual(
        O.some(expect.objectContaining({ action: "AddedPerson", detail: "Sam Okafor as editor" }))
      )
    })
  )

  it.effect(
    "fails closed as a write when acting person headers are absent on setRole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, PeopleStore> {
      const people = yield* PeopleStore
      const refused = yield* people
        .setRole(
          everyLine({ member: marcus, role: "viewer", ids: { viewer: lineId(1), editor: lineId(2), admin: lineId(3) } })
        )
        .pipe(Effect.flip)
      expect(refused).toEqual(StorageUnavailable.make({ during: "Write" }))
      const still = yield* Effect.orDie(people.find({ organization: prairie, member: marcus }))
      assertSome(still, seededMarcus)
    })
  )

  it.effect(
    "manages teams through BetterAuth.api, records team audit lines, and allows removing the last team",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      GroupNotFound | StorageUnavailable | TeamMemberRefused | Team | void,
      BetterAuth | GroupStore | AuditTrailStore | SqlClient.SqlClient
    > {
      const groups = yield* GroupStore
      const activity = yield* AuditTrailStore
      const sql = yield* SqlClient.SqlClient
      const danaHeaders = yield* signInAs("dana@example-works.test")
      const asDana = withActingHeaders(danaHeaders)
      yield* sql`INSERT INTO member (id, organizationId, name, role, createdAt)
        VALUES ('mem_unlinked', ${prairie}, 'Unlinked member', 'viewer', '2026-11-14T00:00:00.000Z')`.pipe(Effect.orDie)
      const countBefore = yield* activity.count(prairie)
      const created = yield* groups.createTeam({
        organization: prairie,
        id: TeamId.make("team_ignored"),
        name: DisplayName.make("Floor"),
        line: groupAudit({ id: firstId, action: "CreatedTeam", detail: "Floor" }),
        fact: ActivityFact.cases.TeamCreated.make({ team: DisplayName.make("Floor") })
      })
      expect(created.name).toBe("Floor")
      expect(created.members).toEqual([])

      const renamed = yield* groups
        .renameTeam({
          organization: prairie,
          id: created.id,
          name: DisplayName.make("Warehouse"),
          line: groupAudit({ id: secondId, action: "RenamedTeam", detail: "Floor to Warehouse" }),
          fact: ActivityFact.cases.TeamRenamed.make({
            from: DisplayName.make("Floor"),
            to: DisplayName.make("Warehouse")
          })
        })
        .pipe(asDana)
      expect(renamed.name).toBe("Warehouse")

      const added = yield* groups
        .addMember({
          organization: prairie,
          id: created.id,
          member: marcus,
          line: groupAudit({ id: thirdId, action: "AddedTeamMember", detail: "Marcus Oyelaran to Warehouse" }),
          fact: ActivityFact.cases.TeamMemberAdded.make({
            name: DisplayName.make("Marcus Oyelaran"),
            team: DisplayName.make("Warehouse")
          })
        })
        .pipe(asDana)
      expect(added.members).toEqual([marcus])

      const noAccount = yield* groups
        .addMember({
          organization: prairie,
          id: created.id,
          member: MemberId.make("mem_unlinked"),
          line: groupAudit({ id: lineId(9), action: "AddedTeamMember", detail: "Unlinked member to Warehouse" }),
          fact: ActivityFact.cases.TeamMemberAdded.make({
            name: DisplayName.make("Unlinked member"),
            team: DisplayName.make("Warehouse")
          })
        })
        .pipe(asDana, Effect.flip)
      expect(TeamMemberRefused.is(noAccount)).toBe(true)

      const crossOrg = yield* groups
        .addMember({
          organization: prairie,
          id: created.id,
          member: MemberId.make("mem_elena"),
          line: groupAudit({ id: lineId(8), action: "AddedTeamMember", detail: "Elena Sokolova to Warehouse" }),
          fact: ActivityFact.cases.TeamMemberAdded.make({
            name: DisplayName.make("Elena Sokolova"),
            team: DisplayName.make("Warehouse")
          })
        })
        .pipe(asDana, Effect.flip)
      expect(GroupNotFound.is(crossOrg)).toBe(true)

      const removed = yield* groups
        .removeMember({
          organization: prairie,
          id: created.id,
          member: marcus,
          line: groupAudit({ id: lineId(1), action: "RemovedTeamMember", detail: "Marcus Oyelaran from Warehouse" }),
          fact: ActivityFact.cases.TeamMemberRemoved.make({
            name: DisplayName.make("Marcus Oyelaran"),
            team: DisplayName.make("Warehouse")
          })
        })
        .pipe(asDana)
      expect(removed.members).toEqual([])

      const removedAgain = yield* groups
        .removeMember({
          organization: prairie,
          id: created.id,
          member: marcus,
          line: groupAudit({ id: lineId(2), action: "RemovedTeamMember", detail: "Marcus Oyelaran from Warehouse" }),
          fact: ActivityFact.cases.TeamMemberRemoved.make({
            name: DisplayName.make("Marcus Oyelaran"),
            team: DisplayName.make("Warehouse")
          })
        })
        .pipe(asDana)
      expect(removedAgain.members).toEqual([])

      yield* groups.deleteTeam({
        organization: prairie,
        id: created.id,
        line: groupAudit({ id: lineId(3), action: "DeletedTeam", detail: "Warehouse" }),
        fact: ActivityFact.cases.TeamDeleted.make({ team: DisplayName.make("Warehouse") })
      })
      const remainingTeams = yield* groups.listTeams(prairie)
      expect(remainingTeams).toEqual([])

      const missingDelete = yield* groups
        .deleteTeam({
          organization: prairie,
          id: created.id,
          line: groupAudit({ id: lineId(4), action: "DeletedTeam", detail: "Warehouse" }),
          fact: ActivityFact.cases.TeamDeleted.make({ team: DisplayName.make("Warehouse") })
        })
        .pipe(Effect.flip)
      expect(GroupNotFound.is(missingDelete)).toBe(true)

      const countAfter = yield* activity.count(prairie)
      expect(countAfter).toBe(countBefore + 5)
      const recentActivity = yield* activity.recent(prairie)
      const recorded = A.map(recentActivity, (line) => line.id)
      expect(recorded).toEqual(expect.arrayContaining([firstId, secondId, thirdId, lineId(1), lineId(3)]))
      expect(recorded).not.toContain(lineId(2))
      expect(recorded).not.toContain(lineId(4))
    })
  )

  it.effect(
    "defines roles through BetterAuth.api, enforces constraints, and persists grants on member.definedRole",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      DefinedRoleRefused | GroupNotFound | StorageUnavailable | DefinedRole | DefinedRoleGrant,
      BetterAuth | GroupStore | AuditTrailStore
    > {
      const groups = yield* GroupStore
      const activity = yield* AuditTrailStore
      const danaHeaders = yield* signInAs("dana@example-works.test")
      const asDana = withActingHeaders(danaHeaders)
      const beyond = yield* groups
        .defineRole({
          organization: prairie,
          id: "role_ignored_beyond",
          role: DefinedRole.make({ name: "bad-editor", base: "editor", permissions: adminPluginPermissions })
        })
        .pipe(asDana, Effect.flip)
      expect(DefinedRoleRefused.is(beyond)).toBe(true)

      const reduced = Struct.assign(adminPluginPermissions, { team: ["create", "update"] as const })
      const role = DefinedRole.make({ name: "floor-lead", base: "admin", permissions: reduced })
      const created = yield* groups.defineRole({ organization: prairie, id: "role_ignored", role }).pipe(asDana)
      expect(created).toEqual(role)
      const roles = yield* groups.listRoles(prairie)
      expect(roles).toEqual([role])

      const duplicate = yield* groups
        .defineRole({ organization: prairie, id: "role_dup", role })
        .pipe(asDana, Effect.flip)
      expect(DefinedRoleRefused.is(duplicate)).toBe(true)

      const wrongBase = yield* groups
        .grant({
          organization: prairie,
          member: marcus,
          name: "floor-lead",
          line: groupAudit({ id: firstId, action: "GrantedDefinedRole", detail: "Marcus Oyelaran: floor-lead" }),
          fact: ActivityFact.cases.DefinedRoleGranted.make({
            name: DisplayName.make("Marcus Oyelaran"),
            role: "floor-lead"
          })
        })
        .pipe(asDana, Effect.flip)
      expect(DefinedRoleRefused.is(wrongBase)).toBe(true)

      const granted = yield* groups.grant({
        organization: prairie,
        member: dana,
        name: "floor-lead",
        line: groupAudit({ id: firstId, action: "GrantedDefinedRole", detail: "Dana Whitfield: floor-lead" }),
        fact: ActivityFact.cases.DefinedRoleGranted.make({
          name: DisplayName.make("Dana Whitfield"),
          role: "floor-lead"
        })
      })
      const expectedGrant = DefinedRoleGrant.make({ memberId: dana, name: "floor-lead" })
      expect(granted).toEqual(expectedGrant)
      const grantsAfterGrant = yield* groups.listGrants(prairie)
      expect(grantsAfterGrant).toEqual([expectedGrant])

      yield* groups.revoke({
        organization: prairie,
        member: dana,
        line: groupAudit({ id: secondId, action: "RevokedDefinedRole", detail: "Dana Whitfield: floor-lead" }),
        fact: ActivityFact.cases.DefinedRoleRevoked.make({
          name: DisplayName.make("Dana Whitfield"),
          role: "floor-lead"
        })
      })
      const grantsAfterRevoke = yield* groups.listGrants(prairie)
      expect(grantsAfterRevoke).toEqual([])
      const recentActivity = yield* activity.recent(prairie)
      const recorded = A.map(recentActivity, (line) => line.id)
      expect(recorded).toEqual(expect.arrayContaining([firstId, secondId]))
    })
  )

  it.effect(
    "fails closed as a write when acting person headers are absent on session-scoped GroupStore methods",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, GroupStore> {
      const groups = yield* GroupStore
      const teamId = TeamId.make("team_missing_headers")
      const fact = ActivityFact.cases.TeamCreated.make({ team: DisplayName.make("Floor") })
      const line = groupAudit({ id: firstId, action: "CreatedTeam", detail: "Floor" })
      const refusals = yield* Effect.all(
        [
          groups
            .renameTeam({ organization: prairie, id: teamId, name: DisplayName.make("Floor"), line, fact })
            .pipe(Effect.asVoid, Effect.flip),
          groups
            .addMember({ organization: prairie, id: teamId, member: marcus, line, fact })
            .pipe(Effect.asVoid, Effect.flip),
          groups
            .removeMember({ organization: prairie, id: teamId, member: marcus, line, fact })
            .pipe(Effect.asVoid, Effect.flip),
          groups
            .defineRole({
              organization: prairie,
              id: "role_missing_headers",
              role: DefinedRole.make({ name: "floor-lead", base: "admin", permissions: adminPluginPermissions })
            })
            .pipe(Effect.asVoid, Effect.flip)
        ],
        { concurrency: 1 }
      )
      expect(refusals).toEqual(A.makeBy(4, () => StorageUnavailable.make({ during: "Write" })))
    })
  )

  it.effect(
    "keeps team and grant reads working when an unrelated member row stores an overlong name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, GroupStore | SqlClient.SqlClient> {
      const groups = yield* GroupStore
      const sql = yield* SqlClient.SqlClient
      const longName = A.join(
        A.makeBy(250, () => "a"),
        ""
      )
      yield* sql`INSERT INTO member (id, organizationId, name, role, createdAt)
        VALUES ('mem_long_name', ${prairie}, ${longName}, 'viewer', '2026-11-14T00:00:00.000Z')`.pipe(Effect.orDie)

      const teams = yield* groups.listTeams(prairie)
      const grants = yield* groups.listGrants(prairie)
      expect(teams).toEqual([])
      expect(grants).toEqual([])
    })
  )

  // The founded switch's read: an organization is the model's once `MemberRows` wrote its rows, whatever another
  // projection marked for it.
  it.effect(
    "reads an organization's rows as written by the model once a MemberRows marker stands for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      MemberRowStore | PeopleStore | SqlClient.SqlClient
    > {
      const people = yield* PeopleStore
      const rows = yield* MemberRowStore
      const sql = yield* SqlClient.SqlClient
      const before = yield* people.rowsWritten(prairie)
      yield* rows.write(
        MemberRowWrite.cases.Founded.make({
          organizationId: prairie,
          place: WritePlace.make({ stream: "Organization/org_prairie", seq: 1 }),
          at: DateTime.makeUnsafe("2026-12-16T09:00:00.000Z"),
          name: "Prairie Tools",
          founder: MemberId.make("mem_dana"),
          account: UserId.make("usr_dana")
        })
      )
      yield* sql`INSERT INTO accessProjectionMarker (organizationId, projection, stream, seq)
        VALUES (${northline}, 'AnotherProjection', 'Organization/org_northline', 1)`.pipe(Effect.orDie)
      const written = yield* Effect.all([people.rowsWritten(prairie), people.rowsWritten(northline)], {
        concurrency: 1
      })
      expect([before, ...written]).toEqual([false, true, false])
    })
  )
})

layer(adapters, { buildPerTest: true })("reader preferences through Better Auth", (it) => {
  it.effect(
    "reads user preferences and picks the active or earliest organization's default language",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      ReaderPreferences | SqlClient.SqlClient
    > {
      const preferences = yield* ReaderPreferences
      const sql = yield* SqlClient.SqlClient
      const unknownUser = yield* preferences.read(
        SignedInUser.make({ userId: UserId.make("usr_unknown"), email: danaEmail, active: O.none() })
      )
      assertNone(unknownUser)

      yield* sql`UPDATE organization SET defaultLanguage = ${readerTags.mexicanSpanish} WHERE id = ${northline}`.pipe(
        Effect.orDie
      )
      yield* sql`UPDATE "user" SET timeZone = 'America/Chicago' WHERE id = ${danaUser}`.pipe(Effect.orDie)

      const withNorthline = yield* preferences.read(
        SignedInUser.make({ userId: danaUser, email: danaEmail, active: O.some(northline) })
      )
      const expectedNorthline = yield* ReaderSettings.decodeEffect({
        language: null,
        defaultLanguage: readerTags.mexicanSpanish,
        timeZone: "America/Chicago"
      }).pipe(Effect.orDie)
      assertSome(withNorthline, expectedNorthline)

      const earliestFallback = yield* preferences.read(
        SignedInUser.make({ userId: danaUser, email: danaEmail, active: O.none() })
      )
      const expectedPrairie = yield* ReaderSettings.decodeEffect({
        language: null,
        defaultLanguage: null,
        timeZone: "America/Chicago"
      }).pipe(Effect.orDie)
      assertSome(earliestFallback, expectedPrairie)
    })
  )

  it.effect(
    "saves the member's language through BetterAuth.api.updateUser while keeping /api/auth/update-user disabled",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | NotSignedIn | void,
      BetterAuth | ReaderPreferences
    > {
      const auth = yield* BetterAuth
      const preferences = yield* ReaderPreferences
      const danaHeaders = yield* signInAs("dana@example-works.test")
      const marcusHeaders = yield* signInAs("marcus@example-works.test")

      yield* preferences
        .save({ member: prairieDana, language: readerTags.spanish })
        .pipe(withActingHeaders(danaHeaders))
      const afterSave = yield* preferences.read(
        SignedInUser.make({ userId: danaUser, email: danaEmail, active: O.none() })
      )
      const expectedSaved = yield* ReaderSettings.decodeEffect({
        language: readerTags.spanish,
        defaultLanguage: null,
        timeZone: null
      }).pipe(Effect.orDie)
      assertSome(afterSave, expectedSaved)

      const withoutHeaders = yield* preferences
        .save({ member: prairieDana, language: readerTags.english })
        .pipe(Effect.flip)
      expect(withoutHeaders).toEqual(StorageUnavailable.make({ during: "Write" }))

      const wrongMember = yield* preferences
        .save({ member: prairieDana, language: readerTags.english })
        .pipe(withActingHeaders(marcusHeaders), Effect.flip)
      expect(wrongMember).toEqual(NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}) }))

      const danaAfterRefusals = yield* preferences.read(
        SignedInUser.make({ userId: danaUser, email: danaEmail, active: O.none() })
      )
      assertSome(danaAfterRefusals, expectedSaved)

      const marcusAfterRefusals = yield* preferences.read(
        SignedInUser.make({ userId: marcusUser, email: marcusEmail, active: O.some(prairie) })
      )
      const expectedMarcus = yield* ReaderSettings.decodeEffect({
        language: null,
        defaultLanguage: null,
        timeZone: null
      }).pipe(Effect.orDie)
      assertSome(marcusAfterRefusals, expectedMarcus)

      const httpBody = yield* UnknownValue.FromJson.encodeEffect({ language: readerTags.english }).pipe(Effect.orDie)
      const blockedHeaders = new globalThis.Headers(danaHeaders)
      blockedHeaders.set("content-type", "application/json")
      const blocked = yield* auth
        .handle(
          new Request("http://localhost/api/auth/update-user", {
            method: "POST",
            headers: blockedHeaders,
            body: httpBody
          })
        )
        .pipe(Effect.orDie)
      expect(blocked.status).toBe(404)
    })
  )

  it.effect(
    "refuses a removed member saving preferences with MembershipChanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | void,
      BetterAuth | PeopleStore | ReaderPreferences
    > {
      const people = yield* PeopleStore
      const preferences = yield* ReaderPreferences
      const marcusHeaders = yield* signInAs("marcus@example-works.test")

      const removed = yield* people.remove(RemovePersonWrite.make({ member: marcus, audit: audit(firstId) }))
      expect(removed).toEqual(RemoveWrite.cases.Removed.make({}))

      const refused = yield* preferences
        .save({ member: prairieMarcus, language: readerTags.spanish })
        .pipe(withActingHeaders(marcusHeaders), Effect.flip)
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.MembershipChanged.make({}) }))
    })
  )
})

layer(
  HeaderSessions.pipe(
    Layer.provide(MemberDirectoryD1),
    Layer.provide(signInLayer),
    Layer.provide(database),
    Layer.provide(testConfig)
  )
)("the test session header", (it) => {
  it.effect(
    "defaults only an omitted header and refuses malformed and unknown members in the same words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable | void, SessionLookup> {
      const sessions = yield* SessionLookup
      const omitted = yield* sessions.verdictOf(Headers.empty)
      expect(omitted.member).toEqual(prairieDana)
      const known = yield* sessions.verdictOf(Headers.set(Headers.empty, actingAsHeader, marcus))
      expect(known.member).toEqual(
        Member.make(Struct.assign(prairieDana, { id: marcus, name: seededMarcus.name, role: seededMarcus.role }))
      )
      for (const value of ["!", MemberId.make("mem_unknown")]) {
        const rejected = yield* sessions
          .verdictOf(Headers.set(Headers.empty, actingAsHeader, value))
          .pipe(Effect.asVoid, Effect.flip)
        expect(rejected).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      }
    })
  )
})

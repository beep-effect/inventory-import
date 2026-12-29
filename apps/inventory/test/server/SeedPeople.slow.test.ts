/**
 * Replay the post-deploy seed through the local site's signed-in routes. The in-memory model writes MemberRows to D1.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestConsole from "effect/testing/TestConsole"

import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"
import { and, eq, isNotNull, isNull } from "drizzle-orm"

import { D1Binding } from "@beep/d1/D1"
import { D1Test } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { accessProjectionMarker } from "@inventory/access-host/AccessProjectionMarker.table"
import { activity } from "@inventory/access-host/Activity.table"
import { member } from "@inventory/access-host/Member.table"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { CommandFailed } from "../../cli/src/Cli.errors.ts"
import { foundOrganizations, signInLocalOperator } from "../../cli/src/commands/Seeds/LocalFounding.task.ts"
import { LocalOrganization } from "../../cli/src/commands/Seeds/LocalRoster.schema.ts"
import { organizationsQuery } from "../../cli/src/commands/Seeds/LocalRoster.task.ts"
import { SeedOperator } from "../../cli/src/commands/Seeds/Seed.schema.ts"
import { seedPeople } from "../../cli/src/commands/Seeds/SeedPeople.task.ts"
import { $I } from "../../src/internal/identity.ts"
import { TestFetch, answerAs, browser, signInApp, signInStart, standInHttp, testOrigin } from "./support/app.ts"

const operatorEmail = "priya@example-works.test"

/** The seed fixture needs only the delivery status of the shared in-memory platform. */
export interface SeedPlatformShape {
  /** Whether all queued projections have settled. */
  readonly idle: InMemoryPlatform.Control["idle"]
}

class SeedPlatform extends Context.Service<SeedPlatform, SeedPlatformShape>()($I.id("SeedPlatform")) {}

/** Every queued delivery has run: `MemberRows` has written each membership the commands before it recorded. */
const settled = Effect.gen(function* () {
  const { idle } = yield* SeedPlatform
  yield* Effect.yieldNow.pipe(Effect.andThen(idle), Effect.repeat({ until: (done) => done }))
})

const snapshot = Effect.gen(function* () {
  // A command receipt can precede its detached MemberRows delivery, especially when
  // the very next HTTP request is intercepted. Read only after the platform settles.
  yield* settled
  const members = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: S.Struct({ id: MemberId, organizationId: OrganizationId, userId: UserId, role: Role }),
    execute: () =>
      Drizzle.query((db) =>
        db
          .select({
            id: member.id,
            organizationId: member.organizationId,
            userId: member.userId,
            role: member.role
          })
          .from(member)
          .where(and(isNull(member.removedAt), isNotNull(member.userId)))
          .orderBy(member.id)
      )
  })(undefined)
  const markers = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: S.Struct({ organizationId: OrganizationId, stream: S.String, seq: S.Int }),
    execute: () =>
      Drizzle.query((db) => {
        const { organizationId, stream, seq, projection } = accessProjectionMarker
        return db
          .select({ organizationId, stream, seq })
          .from(accessProjectionMarker)
          .where(eq(projection, "MemberRows"))
          .orderBy(organizationId, stream, seq)
      })
  })(undefined)
  const lines = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: S.Struct({ id: S.String }),
    execute: () => Drizzle.query((db) => db.select({ id: activity.id }).from(activity).orderBy(activity.id))
  })(undefined)
  return { members, markers, lines }
}).pipe(Effect.orDie)

const reading = { method: "GET", body: O.none(), extra: {} } as const

const seedClient = TestFetch.pipe(
  Effect.map(({ handle }) =>
    standInHttp((request) =>
      request.pipe(
        // The in-process handler needs the same Host as a server would see on this origin.
        HttpClientRequest.setHeaders({ host: new URL(testOrigin).host, "cf-connecting-ip": "10.0.3.3" }),
        HttpClientRequest.toWeb,
        Effect.orDie,
        Effect.flatMap(handle),
        Effect.map((response) => HttpClientResponse.fromWeb(request, response))
      )
    )
  ),
  Layer.unwrap
)

// Interrupt one signed-in request. All earlier requests reach the real handler and projection.
const stopBefore = (input: { readonly path: string; readonly ordinal: number }) => {
  const count = MutableRef.make(0)
  return Effect.updateService(HttpClient.HttpClient, (client) =>
    HttpClient.transform(client, (response, request) => {
      if (request.method !== "POST" || new URL(request.url).pathname !== input.path) return response
      return MutableRef.incrementAndGet(count) === input.ordinal
        ? Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 503 })))
        : response
    })
  )
}

// Both the seed command and the SQL snapshots use this one site's database.
const fixture = Layer.unwrap(
  Effect.clockWith((clock) => {
    const memory = InMemoryPlatform.make({ now: () => clock.currentTimeMillisUnsafe() })
    const site = signInApp({
      ...signInStart,
      settings: { AUTH_OPERATOR_EMAILS: operatorEmail, TEST_ACCOUNTS: "true" },
      memberRowsD1: O.some(memory.layer),
      production: true
    })
    const platform = Layer.sync(SeedPlatform, () => {
      const idle: SeedPlatformShape["idle"] = memory.control.idle
      return SeedPlatform.of({ idle })
    })
    return Effect.succeed(Layer.mergeAll(seedClient, Drizzle.layer, platform).pipe(Layer.provideMerge(site)))
  })
)

const seed = Effect.gen(function* () {
  const operator = yield* SeedOperator.decodeEffect({
    email: operatorEmail,
    password: testAccountPassword
  }).pipe(Effect.orDie)
  return yield* seedPeople({
    site: { origin: testOrigin, access: O.none() },
    operator,
    adminPassword: Redacted.make(testAccountPassword)
  })
})

layer(fixture, { timeout: "60 seconds" })("seeding stored memberships", (it) => {
  it.effect(
    "resumes after founding and a partial roster, preserves all links and activity on replay, then an open session answers a changed role",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      TestFetch | HttpClient.HttpClient | Effect.Services<typeof snapshot>
    > {
      const before = yield* snapshot
      expect(before).toEqual({ members: [], markers: [], lines: [] })
      const founding = yield* seed.pipe(stopBefore({ path: "/api/model/access/admin", ordinal: 2 }), Effect.result)
      assertFailure(founding, CommandFailed.make({ message: "Founding Northline was refused (HTTP 503)." }))
      const prairie = yield* snapshot
      expect(A.map(prairie.members, (row) => row.id)).toEqual(["mem_dana"])

      const partial = yield* seed.pipe(stopBefore({ path: "/api/v1/people", ordinal: 2 }), Effect.result)
      assertFailure(
        partial,
        CommandFailed.make({
          message: "Adding Priya Raman to Prairie as viewer could not reach the stage's records (HTTP 503)."
        })
      )
      const halfway = yield* snapshot
      expect(A.map(halfway.members, (row) => row.id)).toEqual(["mem_dana", "mem_elena", "mem_marcus"])
      expect(halfway.markers).toHaveLength(3)
      expect(halfway.lines).toEqual([])

      yield* seed.pipe(Effect.orDie)
      const once = yield* snapshot
      expect(A.map(once.members, (row) => [row.organizationId, row.id, row.userId, row.role])).toEqual([
        ["org_prairie", "mem_dana", "usr_dana", "admin"],
        ["org_northline", "mem_dana_northline", "usr_dana", "viewer"],
        ["org_northline", "mem_elena", "usr_elena", "admin"],
        ["org_prairie", "mem_marcus", "usr_marcus", "editor"],
        ["org_prairie", "mem_priya", "usr_priya", "viewer"],
        ["org_northline", "mem_tom", "usr_tom", "editor"]
      ])
      expect(A.map(once.markers, (row) => row.organizationId)).toEqual([
        "org_northline",
        "org_northline",
        "org_northline",
        "org_prairie",
        "org_prairie",
        "org_prairie"
      ])
      expect(once.lines).toEqual([])
      yield* seed.pipe(Effect.orDie)
      const twice = yield* snapshot
      expect(twice).toEqual(once)

      const dana = browser("10.0.3.4")
      const danaSession = yield* dana.signIn("dana@example-works.test")
      expect(danaSession.status).toBe(200)
      const me = yield* dana.send("/api/v1/identity/me", reading)
      expect(me.json).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "admin" })
      const elena = browser("10.0.3.5")
      const elenaSession = yield* elena.signIn("elena@sample-supply.test")
      expect(elenaSession.status).toBe(200)
      const read = yield* elena.send("/api/v1/people", reading)
      const people = yield* answerAs(read, S.Array(Person))
      expect(people).toHaveLength(3)
      expect(A.map(people, (person) => person.memberId)).toEqual(
        expect.arrayContaining(["mem_dana_northline", "mem_elena", "mem_tom"])
      )

      // Marcus's session was open before the change. It is judged on MemberRows, so it answers the new role once the
      // projection has written it, with no new sign-in.
      const marcus = browser("10.0.3.7")
      const marcusSession = yield* marcus.signIn("marcus@example-works.test")
      expect(marcusSession.status).toBe(200)
      const opened = yield* marcus.send("/api/v1/identity/session", reading)
      expect(opened.json).toMatchObject({ status: "Ready", actor: { id: "mem_marcus", role: "editor" } })
      const changed = yield* dana.send("/api/v1/people/mem_marcus/role", {
        method: "POST",
        body: O.some({ role: "viewer" }),
        extra: {}
      })
      expect(changed.status).toBe(200)
      yield* settled
      const caughtUp = yield* marcus.send("/api/v1/identity/session", reading)
      expect(caughtUp.json).toMatchObject({ status: "Ready", actor: { id: "mem_marcus", role: "viewer" } })
      const trail = yield* dana.send("/api/v1/activity", reading)
      const lines = yield* answerAs(trail, AuditTrail)
      expect(A.map(lines, (line) => [line.action, line.detail, line.actorName])).toEqual([
        ["ChangedRole", "Marcus Oyelaran: editor to viewer", "Dana Whitfield"]
      ])
    }),
    120_000
  )
})

const prelinked = D1Test.seed(new URL("../../seeds/local-memberships.sql", import.meta.url)).pipe(
  Layer.orDie,
  Layer.provideMerge(fixture)
)

layer(prelinked, { timeout: "60 seconds" })("an existing rehearsal", (it) => {
  it.effect(
    "adopts the same six memberships without a line and never relinks a removed id",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      TestFetch | HttpClient.HttpClient | Effect.Services<typeof snapshot>
    > {
      const before = yield* snapshot
      expect(before.members).toHaveLength(6)
      expect(before.markers).toEqual([])
      yield* seed.pipe(Effect.orDie)
      const adopted = yield* snapshot
      expect(adopted.members).toEqual(before.members)
      expect(adopted.lines).toEqual([])
      expect(adopted.markers).toHaveLength(6)
      const dana = browser("10.0.3.6")
      const danaSession = yield* dana.signIn("dana@example-works.test")
      expect(danaSession.status).toBe(200)
      const removed = yield* dana.send("/api/v1/people/mem_marcus", { ...reading, method: "DELETE" })
      expect(removed.status).toBe(204)
      const afterRemoval = yield* snapshot
      expect(afterRemoval.members).toHaveLength(5)
      expect(afterRemoval.lines).toHaveLength(1)
      yield* seed.pipe(Effect.orDie)
      const replayed = yield* snapshot
      expect(replayed).toEqual(afterRemoval)
    }),
    120_000
  )
})

// What a local database holds from before its stack founded anything: an organization Tom opened for themself, one
// whose admin has no account, and one whose longest-standing admin is the operator.
const older = [
  `INSERT INTO organization (id, name, slug, createdAt) VALUES
    ('org_open', 'Tom Supplies', 'org_open', '2026-11-02T00:00:00.000Z'),
    ('org_unlinked', 'No Account Works', 'org_unlinked', '2026-11-02T00:00:00.000Z'),
    ('org_operator', 'Raman Stores', 'org_operator', '2026-11-02T00:00:00.000Z')`,
  `INSERT INTO member (id, organizationId, userId, name, role, createdAt) VALUES
    ('mem_open_marcus', 'org_open', 'usr_marcus', 'Marcus Oyelaran', 'editor', '2026-11-02T00:00:00.001Z'),
    ('mem_open_tom', 'org_open', 'usr_tom', 'Tom Becker', 'admin', '2026-11-02T00:00:00.002Z'),
    ('mem_unlinked', 'org_unlinked', NULL, 'Ada Field', 'admin', '2026-11-02T00:00:00.000Z'),
    ('mem_operator', 'org_operator', 'usr_priya', 'Priya Raman', 'admin', '2026-11-02T00:00:00.000Z'),
    ('mem_operator_dana', 'org_operator', 'usr_dana', 'Dana Whitfield', 'admin', '2026-11-02T00:00:00.001Z')`
] as const

/** One start of a local stack: list what the database holds, then found what it lacks. Answers the lines it printed. */
const started = Effect.gen(function* () {
  const { length } = yield* TestConsole.logLines
  const database = yield* D1Binding
  const { results } = yield* Effect.promise(() => database.prepare(organizationsQuery).all())
  const stored = yield* LocalOrganization.decodeRows(results)
  const cookies = yield* signInLocalOperator(testOrigin)
  yield* foundOrganizations({ origin: testOrigin, cookies, stored })
  yield* settled
  const out = yield* TestConsole.logLines
  const err = yield* TestConsole.errorLines
  return { out: A.drop(out, length), err }
}).pipe(Effect.orDie)

layer(prelinked, { timeout: "60 seconds" })("a local stack's stored organizations", (it) => {
  it.effect(
    "founds each one it can, names those it leaves with the reason, and adds nothing at the next start",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      TestFetch | HttpClient.HttpClient | D1Binding | Effect.Services<typeof snapshot>
    > {
      const database = yield* D1Binding
      yield* Effect.promise(() => database.batch(A.map(older, (text) => database.prepare(text))))
      const before = yield* snapshot
      expect(before.markers).toEqual([])

      const first = yield* started
      expect(first.err).toEqual([])
      const left = [
        "Left Raman Stores (org_operator) as it is. Its longest-standing admin is the local operator, who cannot found their own.",
        "Left No Account Works (org_unlinked) as it is. Give an active admin in this organization a linked account, then resend the founding."
      ]
      expect(A.takeRight(first.out, 5)).toEqual([
        "Founded Tom Supplies (org_open) with Tom Becker as its first admin.",
        "  These people are not in it until an admin adds them again on People, at the same role:",
        "  Marcus Oyelaran · editor",
        ...left
      ])
      const founded = yield* snapshot
      expect(A.map(founded.markers, (row) => row.organizationId)).toEqual([
        "org_northline",
        "org_northline",
        "org_northline",
        "org_open",
        "org_prairie",
        "org_prairie",
        "org_prairie"
      ])
      expect(founded.members).toEqual(before.members)
      expect(founded.lines).toEqual([])

      const second = yield* started
      expect(second).toEqual({ out: left, err: [] })
      const again = yield* snapshot
      expect(again).toEqual(founded)

      const dana = browser("10.0.3.8")
      const session = yield* dana.signIn("dana@example-works.test")
      expect(session.status).toBe(200)
      const changed = yield* dana.send("/api/v1/people/mem_marcus/role", {
        method: "POST",
        body: O.some({ role: "viewer" }),
        extra: {}
      })
      expect(changed.status).toBe(200)
      const after = yield* snapshot
      expect(A.findFirst(after.members, (row) => row.id === "mem_marcus").pipe(O.map((row) => row.role))).toEqual(
        O.some("viewer")
      )
      expect(after.lines).toHaveLength(1)
    }),
    120_000
  )
})

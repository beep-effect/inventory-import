/**
 * Replay the post-deploy seed through the local site's signed-in routes. The in-memory model writes MemberRows to D1.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as SqlSchema from "effect/sql/SqlSchema"

import { eq, isNull } from "drizzle-orm"

import { Drizzle } from "@beep/d1/Drizzle"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import { accessProjectionMarker } from "@inventory/access-host/AccessProjectionMarker.table"
import { member } from "@inventory/access-host/Member.table"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { SeedOperator } from "../../cli/src/commands/Seeds/Seed.schema.ts"
import { seedPeople } from "../../cli/src/commands/Seeds/SeedPeople.task.ts"
import { TestFetch, answerAs, browser, signInApp, signInStart, standInHttp, testOrigin } from "./support/app.ts"

const operatorEmail = "priya@example-works.test"

const snapshot = Effect.gen(function* () {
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
          .where(isNull(member.removedAt))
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
  return { members, markers }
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

// Both the seed command and the SQL snapshots use this one site's database.
const site = signInApp({
  ...signInStart,
  settings: { AUTH_OPERATOR_EMAILS: operatorEmail },
  memberRowsD1: true,
  production: true
})
const fixture = Layer.merge(seedClient, Drizzle.layer).pipe(Layer.provideMerge(site))

layer(fixture, { timeout: "60 seconds" })("seeding stored memberships", (it) => {
  it.effect(
    "keeps the same six memberships and model positions on a second seed and scopes each admin's list",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      TestFetch | HttpClient.HttpClient | Effect.Services<typeof snapshot>
    > {
      const operator = yield* SeedOperator.decodeEffect({
        email: operatorEmail,
        password: testAccountPassword
      }).pipe(Effect.orDie)
      const seed = seedPeople({
        site: { origin: testOrigin, access: O.none() },
        operator,
        adminPassword: Redacted.make(testAccountPassword)
      }).pipe(Effect.orDie)
      yield* seed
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
      yield* seed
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
    })
  )
})

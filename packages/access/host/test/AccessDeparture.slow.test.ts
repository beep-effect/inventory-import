/**
 * A shared sign-in, a last membership, organization-specific keys, and the departure's own records after a D1
 * departure.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"
import { UnknownValue } from "@beep/schema/Wire"

import { accessDeparture } from "@inventory/access-host/AccessDeparture"
import { readOrganizationItems, verifyOrganizationKey } from "@inventory/access-host/ApiKeyItems"
import { organizationKeyConfigId, personalKeyConfigId } from "@inventory/access-host/OrganizationKeys"
import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import { DepartureRequest, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { database, signInAs, signInLayer, testConfig } from "./support/seededD1.ts"

const prairie = OrganizationId.make("org_prairie")
const north = OrganizationId.make("org_northline")
const dana = "dana@example-works.test"
const marcus = "marcus@example-works.test"
const request = DepartureRequest.make({ organizationId: prairie, slug: prairie })
/** The id of the activity line each organization holds. */
const line = "00000000-0000-4000-8000-000000000111"
const created = S.decodeUnknownEffect(S.Struct({ key: S.NonEmptyString }))
const issue = Effect.fnUntraced(function* ({
  headers,
  name,
  organizationId,
  configId
}: {
  readonly headers: Headers
  readonly name: string
  readonly organizationId: OrganizationId
  readonly configId: string
}): Effect.fn.Return<Response, never, BetterAuth> {
  const auth = yield* BetterAuth
  const body = yield* UnknownValue.FromJson.encodeEffect({
    name,
    organizationId,
    configId,
    metadata: { ceiling: "viewer" }
  }).pipe(Effect.orDie)
  const post = new Request("http://localhost/api/auth/api-key/create", { method: "POST", headers, body })
  post.headers.set("content-type", "application/json")
  return yield* auth.handle(post).pipe(Effect.orDie)
})

const adapters = Layer.mergeAll(OrganizationRecordsD1, Drizzle.layer, signInLayer).pipe(
  Layer.provideMerge(database),
  Layer.provide(testConfig)
)
layer(adapters, { timeout: "60 seconds" })("Organization departure", (it) => {
  it.effect(
    "keeps both sign-ins, the second membership, its usable key and an unidentifiable personal key",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      BetterAuth | OrganizationRecords | D1 | Drizzle | SqlClient.SqlClient
    > {
      const auth = yield* BetterAuth
      const sql = yield* SqlClient.SqlClient
      const records = yield* OrganizationRecords
      const sweep = yield* accessDeparture
      const headers = yield* signInAs(dana)
      yield* signInAs(marcus)
      for (const name of ["Prairie", "Legacy", "Unknown"]) {
        const response = yield* issue({ headers, configId: personalKeyConfigId, name, organizationId: prairie })
        expect(response.status).toBe(200)
      }
      const shared = yield* issue({
        headers,
        name: "Shared",
        organizationId: prairie,
        configId: organizationKeyConfigId
      })
      expect(shared.status).toBe(200)
      yield* sql`UPDATE apikey SET metadata=json_quote('{"organizationId":"org_prairie"}') WHERE name='Legacy'`.pipe(
        Effect.orDie
      )
      for (const [id, value] of [
        ["code", '{"type":"authorization_code","referenceId":"org_prairie"}'],
        ["other", '{"type":"authorization_code","referenceId":"org_northline"}'],
        ["unrelated", '{"type":"other","referenceId":"org_prairie"}'],
        ["bad", "malformed"]
      ] as const) {
        yield* sql`INSERT INTO verification (id,identifier,value,expiresAt,createdAt,updatedAt)
          VALUES (${id},${id},${value},'2026-12-25T00:00:00.000Z','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z')`.pipe(
          Effect.orDie
        )
      }
      yield* sql`UPDATE apikey SET metadata = 'invalid' WHERE name = 'Unknown'`.pipe(Effect.orDie)
      yield* sql`INSERT INTO operatorActivity (id, operatorId, operatorName, memberId, memberName, action, createdAt)
        VALUES ('action_one', 'usr_dana', 'Dana', 'usr_marcus', 'Marcus', 'ban', '2026-12-01T00:00:00.000Z')`.pipe(
        Effect.orDie
      )
      const now = "2026-12-24T00:00:00.000Z"
      const expires = "2026-12-25T00:00:00.000Z"
      // One line for each organization under the same id: only the organization tells them apart.
      yield* sql`INSERT INTO activity (id,organizationId,actorId,actorName,action,detail,createdAt)
      VALUES (${line},${prairie},'mem_dana','Dana','Changed people','',${now}),
        (${line},${north},'mem_dana_northline','Dana','Changed people','',${now})`.pipe(Effect.orDie)
      yield* sql`INSERT INTO oauthClient (id,clientId,redirectUris) VALUES ('shared','public','[]')`.pipe(Effect.orDie)
      for (const id of [prairie, north]) {
        yield* sql`INSERT INTO team (id,name,organizationId,createdAt) VALUES (${id},'Supply',${id},${now})`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO teamMember (id,teamId,userId,createdAt) VALUES (${id},${id},'usr_dana',${now})`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO organizationRole (id,organizationId,role,permission,base) VALUES (${id},${id},'lead','{}','admin')`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO invitation (id,organizationId,email,status,expiresAt,createdAt,inviterId) VALUES (${id},${id},'invite@example.test','pending',${expires},${now},'usr_dana')`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO subscription (id,plan,referenceId) VALUES (${id},'base',${id})`.pipe(Effect.orDie)
        yield* sql`INSERT INTO deviceCode (id,deviceCode,userCode,expiresAt,status) VALUES (${id},${id},${id},${expires},'approved')`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO verification (id,identifier,value,expiresAt,createdAt,updatedAt) VALUES (${id},${"device-org:" + id},${id},${expires},${now},${now})`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO oauthClient (id,clientId,redirectUris,referenceId) VALUES (${id},${id},'[]',${id})`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO oauthRefreshToken (id,token,clientId,userId,referenceId,expiresAt,createdAt,scopes) VALUES (${id},${id},'public','usr_dana',${id},${expires},${now},'[]')`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO oauthAccessToken (id,token,clientId,referenceId,expiresAt,createdAt,scopes) VALUES (${id},${id},'public',${id},${expires},${now},'[]')`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO oauthConsent (id,clientId,referenceId,scopes,createdAt,updatedAt) VALUES (${id},'public',${id},'[]',${now},${now})`.pipe(
          Effect.orDie
        )
      }
      yield* sql`UPDATE session SET activeOrganizationId=${prairie},activeTeamId=${prairie} WHERE userId='usr_marcus'`.pipe(
        Effect.orDie
      )
      const audit = sql`SELECT * FROM operatorActivity ORDER BY id`.pipe(Effect.orDie)
      const before = yield* audit
      expect(before.length).toBeGreaterThan(0)
      const lines = sql`SELECT * FROM activity WHERE id=${line} ORDER BY organizationId`.pipe(Effect.orDie)
      const linesBefore = yield* lines
      expect(A.map(linesBefore, ({ organizationId }) => organizationId)).toEqual([north, prairie])
      const premature = yield* sweep({ request, holder: "no-claim", children: [] }).pipe(Effect.flip, Effect.orDie)
      expect(premature.during).toBe("Write")
      const closed = yield* records.close(request)
      expect(closed).toBe(true)
      const denied = yield* issue({ headers, configId: personalKeyConfigId, name: "Late", organizationId: prairie })
      expect(denied.status).toBe(409)
      const other = yield* issue({ headers, configId: personalKeyConfigId, name: "North", organizationId: north })
      expect(other.status).toBe(200)
      const { key } = yield* Effect.tryPromise({
        try: () => other.json(),
        catch: BetterAuthError.fromOperationError("Handle")
      }).pipe(Effect.flatMap(created), Effect.orDie)
      const runner = yield* departureRun
      const unresolved = yield* runner({
        request,
        execute: ({ holder }) => sweep({ request, holder, children: [] })
      }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
      expect(unresolved).toBe(1)
      const after = yield* audit
      expect(after).toEqual(before)
      const codes =
        yield* sql`SELECT id FROM verification WHERE id IN ('code','other','bad','unrelated') ORDER BY id`.pipe(
          Effect.orDie
        )
      expect(codes).toEqual([{ id: "bad" }, { id: "other" }, { id: "unrelated" }])
      const selections =
        yield* sql`SELECT activeOrganizationId,activeTeamId FROM session WHERE userId='usr_marcus'`.pipe(Effect.orDie)
      expect(selections).toContainEqual({ activeOrganizationId: null, activeTeamId: null })
      const activity = yield* sql`SELECT id FROM activity WHERE organizationId=${prairie}`.pipe(Effect.orDie)
      expect(activity).toEqual([])
      const linesAfter = yield* lines
      expect(linesAfter).toEqual(A.filter(linesBefore, ({ organizationId }) => organizationId === north))
      for (const table of [
        "team",
        "teamMember",
        "organizationRole",
        "invitation",
        "subscription",
        "deviceCode",
        "verification",
        "oauthClient",
        "oauthRefreshToken",
        "oauthAccessToken",
        "oauthConsent"
      ]) {
        const remaining = yield* sql`SELECT id FROM ${sql(table)} WHERE id IN (${prairie},${north})`.pipe(Effect.orDie)
        expect(remaining, table).toEqual([{ id: north }])
      }
      const keys = yield* sql`SELECT name FROM apikey ORDER BY name`.pipe(Effect.orDie)
      expect(keys).toEqual([{ name: "North" }, { name: "Unknown" }])
      const memberships =
        yield* sql`SELECT userId, organizationId FROM member WHERE userId IN ('usr_dana', 'usr_marcus')`.pipe(
          Effect.orDie
        )
      expect(memberships).toEqual([{ userId: "usr_dana", organizationId: north }])
      yield* signInAs(marcus)
      yield* signInAs(dana)
      const visible = yield* readOrganizationItems({
        verify: verifyOrganizationKey(auth.api),
        key,
        organizationId: north,
        memberRemains: ({ userId, organizationId }) =>
          sql`SELECT id FROM member WHERE userId = ${userId} AND organizationId = ${organizationId}`.pipe(
            Effect.map((rows) => rows.length === 1),
            Effect.orDie
          ),
        list: (id) => Effect.succeed([id])
      }).pipe(Effect.orDie)
      expect(visible).toEqual([north])
    })
  )
})

/** The tables only a departure and the projections write, each row under its organization. */
const ownRecords = ["accessProjectionMarker", "organizationWriter", "organizationDeparture"] as const

const departures = Layer.mergeAll(OrganizationRecordsD1, Drizzle.layer).pipe(Layer.provideMerge(database))
layer(departures, { timeout: "60 seconds" })("The departure's own records", (it) => {
  it.effect(
    "clears the projection markers, writer tickets and confirmation of the organization that leaves, and keeps the other's",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      OrganizationRecords | D1 | Drizzle | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const records = yield* OrganizationRecords
      const sweep = yield* accessDeparture
      const runner = yield* departureRun
      const stored = Effect.forEach(
        ownRecords,
        (table) => sql`SELECT * FROM ${sql(table)} ORDER BY organizationId`.pipe(Effect.orDie),
        { concurrency: 1 }
      )
      for (const id of [prairie, north]) {
        yield* sql`INSERT INTO accessProjectionMarker (organizationId,projection,stream,seq)
          VALUES (${id},'MemberRows','Organization/shared',1)`.pipe(Effect.orDie)
        // A write admitted over an hour ago and never finished: it no longer holds the departure back.
        yield* sql`INSERT INTO organizationWriter (organizationId,ticket,admittedAt)
          VALUES (${id},'interrupted',unixepoch() - 3601)`.pipe(Effect.orDie)
        // Both are confirmed, so the other's confirmation is there to be kept.
        const closed = yield* records.close(DepartureRequest.make({ organizationId: id, slug: id }))
        expect(closed).toBe(true)
      }
      const before = yield* stored
      expect(A.map(before, (rows) => A.map(rows, ({ organizationId }) => organizationId))).toEqual(
        A.map(ownRecords, () => [north, prairie])
      )

      const unresolved = yield* runner({
        request,
        execute: ({ holder }) => sweep({ request, holder, children: [] })
      }).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
      expect(unresolved).toBe(0)
      const after = yield* stored
      expect(after).toEqual(A.map(before, (rows) => A.filter(rows, ({ organizationId }) => organizationId === north)))
    })
  )
})

/**
 * An operator confirms the PostgreSQL slug before either store can lose a row.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"

import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { trialDeparture } from "@inventory/access-host/TrialDeparture"
import { OrganizationId } from "@inventory/kernel/Ids"
import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"

import { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { TestDatabase } from "./support/app.ts"
import { applyTrialMigrations } from "./support/scim/migrations.ts"

const services = Layer.mergeAll(NodeFileSystem.layer, Drizzle.layer, OrganizationRecordsD1).pipe(
  Layer.provideMerge(TestDatabase)
)
const organizationId = OrganizationId.make("org_prairie")
const request = DepartureRequest.make({ organizationId, slug: "changed-slug" })
const stale = DepartureRequest.make({ organizationId, slug: organizationId })

layer(services, { timeout: "120 seconds" })("trial departure", (it) => {
  it.effect(
    "rolls back a late failure, keeps another organization and permits an exact retry after commit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof services> | Scope.Scope> {
      const pool = yield* temporaryPostgres
      yield* applyTrialMigrations(pool)
      const sql = (text: string) => Effect.promise(() => pool.query(text))
      yield* sql(`INSERT INTO organization (id, name, slug, "createdAt") VALUES
        ('org_prairie','First','changed-slug',now()), ('org_northline','Second','north',now())`)
      yield* sql(`INSERT INTO "user" (id, name, email, "createdAt", "updatedAt") VALUES
        ('u','Shared','shared@example.test',now(),now())`)
      yield* sql(`INSERT INTO member (id, "organizationId", "userId", "createdAt") VALUES
        ('a','org_prairie','u',now()), ('b','org_northline','u',now())`)
      yield* sql(`INSERT INTO apikey (id,"configId","referenceId",key,"createdAt","updatedAt",metadata) VALUES
        ('a','personal','u','a',now(),now(),'{"organizationId":"org_prairie"}'),
        ('b','personal','u','b',now(),now(),'{"organizationId":"org_northline"}'),
        ('c','personal','u','c',now(),now(),'malformed'),
        ('d','organization','org_prairie','d',now(),now(),NULL),
        ('e','personal','u','e',now(),now(),to_json('{"organizationId":"org_prairie"}'::text)::text)`)
      yield* sql(`INSERT INTO verification (id,identifier,value,"expiresAt","createdAt","updatedAt") VALUES
        ('code','first','{"type":"authorization_code","referenceId":"org_prairie"}',now(),now(),now()),
        ('other','second','{"type":"authorization_code","referenceId":"org_northline"}',now(),now(),now()),
        ('bad','bad','malformed',now(),now(),now())`)
      const trial = yield* trialDeparture(Effect.succeed(pool))
      const refused = yield* trial.close(stale)
      expect(refused).toBe(false)
      const confirmed = yield* trial.close(request)
      expect(confirmed).toBe(true)
      yield* sql("CREATE TABLE block_departure (id text REFERENCES organization(id))")
      yield* sql("INSERT INTO block_departure VALUES ('org_prairie')")
      const runner = yield* departureRun
      const sweep = runner({ request, execute: ({ renew }) => trial.sweep(request, renew) }).pipe(
        Effect.flatMap((value) => Effect.fromOption(value).pipe(Effect.orDie))
      )
      const rolledBack = yield* Effect.flip(sweep)
      expect(rolledBack.during).toBe("Write")
      const before = yield* sql("SELECT id FROM apikey ORDER BY id")
      expect(before.rows).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }])
      yield* sql("DELETE FROM block_departure")
      const missing = yield* sweep
      expect(missing).toBe(1)
      const replay = yield* trial.close(request)
      expect(replay).toBe(true)
      const repeated = yield* sweep
      expect(repeated).toBe(1)
      const remaining = yield* sql("SELECT id FROM apikey ORDER BY id")
      expect(remaining.rows).toEqual([{ id: "b" }, { id: "c" }])
      const codes = yield* sql("SELECT id FROM verification ORDER BY id")
      expect(codes.rows).toEqual([{ id: "bad" }, { id: "other" }])
      const members = yield* sql('SELECT id, "userId" FROM member')
      expect(members.rows).toEqual([{ id: "b", userId: "u" }])
      const accounts = yield* sql('SELECT id FROM "user"')
      expect(accounts.rows).toEqual([{ id: "u" }])
    }),
    120_000
  )
})

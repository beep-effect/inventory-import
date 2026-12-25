/**
 * An operator confirms the PostgreSQL slug before either store can lose a row.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as Cookies from "effect/http/Cookies"

import { vi } from "vitest"

import { Drizzle } from "@beep/d1/Drizzle"
import { UnknownValue } from "@beep/schema/Wire"

import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { trialDeparture } from "@inventory/access-host/TrialDeparture"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { SeededAccounts, TestDatabase, testOrigin } from "./support/app.ts"
import { applyTrialMigrations } from "./support/scim/migrations.ts"
import { callSite, loginWithOrg, openTrialApp } from "./support/trialApp.ts"

const services = Layer.mergeAll(NodeFileSystem.layer, Drizzle.layer, OrganizationRecordsD1).pipe(
  Layer.provideMerge(TestDatabase)
)
const organizationId = OrganizationId.make("org_prairie")
const request = DepartureRequest.make({ organizationId, slug: "changed-slug" })
const stale = DepartureRequest.make({ organizationId, slug: organizationId })

const registration = services.pipe(Layer.merge(SeededAccounts), Layer.fresh)
layer(registration, { timeout: "120 seconds" })("trial provider registration", (it) => {
  it.effect(
    "holds departure through OIDC discovery and sweeps the resulting provider and challenge",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof registration> | Scope.Scope> {
      const site = yield* openTrialApp({ pluginRoutes: false, settings: { BETTER_AUTH_URL: testOrigin } })
      const trial = yield* trialDeparture(Effect.succeed(site.pool))
      const jar = yield* loginWithOrg({ site, email: "reviewer@example-works.test", organizationId })
      const cookie = Cookies.toCookieHeader(jar)
      const providerId = "closing-oidc"
      const register = callSite({
        site,
        cookie,
        method: "POST",
        path: "/api/auth/sso/register",
        jsonBody: {
          providerId,
          organizationId,
          issuer: testOrigin,
          domain: "example-works.test",
          oidcConfig: { clientId: "trial-client", clientSecret: "trial-secret" }
        }
      })
      const document = yield* UnknownValue.FromJson.encodeEffect({
        issuer: testOrigin,
        authorization_endpoint: `${testOrigin}/authorize`,
        token_endpoint: `${testOrigin}/token`,
        jwks_uri: `${testOrigin}/keys`
      })
      const discovery = yield* Deferred.make<ReadableStreamDefaultController<Uint8Array>>()
      const stream = new ReadableStream<Uint8Array>(
        {
          pull: (controller) => {
            Deferred.doneUnsafe(discovery, Effect.succeed(controller))
          }
        },
        { highWaterMark: 0 }
      )
      const reply = new Response(stream, { headers: { "content-type": "application/json" } })
      const registered = yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          const original = globalThis.fetch.bind(globalThis)
          const discover = vi.fn<typeof globalThis.fetch>().mockResolvedValue(reply)
          return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
            const url = P.hasProperty(input, "url") ? input.url : String(input)
            return url === `${testOrigin}/.well-known/openid-configuration`
              ? discover(input, init)
              : original(input, init)
          })
        }),
        Effect.fnUntraced(function* (): Effect.fn.Return<Response, StorageUnavailable> {
          const registering = yield* register.pipe(Effect.forkChild)
          const reader = yield* Effect.raceFirst(
            Deferred.await(discovery),
            Fiber.join(registering).pipe(
              Effect.flatMap((response) =>
                Effect.die(Invariant.make({ message: `Registration returned ${response.status} before discovery` }))
              )
            )
          )
          const early = yield* trial.close(stale)
          reader.enqueue(new TextEncoder().encode(document))
          reader.close()
          expect(early).toBe(false)
          return yield* Fiber.join(registering)
        }),
        (spy) => Effect.sync(() => spy.mockRestore())
      )
      expect(registered.status).toBe(200)
      const providers = Effect.promise(() => site.pool.query('SELECT "providerId" FROM "ssoProvider"'))
      const before = yield* providers
      expect(before.rows).toEqual([{ providerId }])
      const closed = yield* trial.close(stale)
      expect(closed).toBe(true)
      const retried = yield* register
      expect(retried.status).toBe(409)
      const late = yield* callSite({
        site,
        cookie,
        method: "POST",
        path: "/api/auth/sso/request-domain-verification",
        jsonBody: { providerId }
      })
      expect(late.status).toBe(409)
      const runner = yield* departureRun
      const swept = yield* runner({ request: stale, execute: ({ renew }) => trial.sweep(stale, renew) })
      assertSome(swept, 0)
      const after = yield* providers
      expect(after.rows).toEqual([])
      const tokens = yield* Effect.promise(() =>
        site.pool.query("SELECT id FROM verification WHERE identifier='_better-auth-token-closing-oidc'")
      )
      expect(tokens.rows).toEqual([])
    }),
    120_000
  )
})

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
      yield* sql(`INSERT INTO team(id,name,"organizationId","createdAt") VALUES ('t','First','org_prairie',now());
        INSERT INTO "teamMember"(id,"teamId","userId","createdAt") VALUES ('tm','t','u',now());
        INSERT INTO "organizationRole"(id,"organizationId",role,permission,base) VALUES ('r','org_prairie','lead','{}','editor');
        INSERT INTO invitation(id,"organizationId",email,"expiresAt","createdAt","inviterId") VALUES ('i','org_prairie','invite@example.test',now(),now(),'u');
        INSERT INTO session(id,token,"expiresAt","createdAt","updatedAt","userId","activeOrganizationId","activeTeamId") VALUES
          ('active','active',now(),now(),now(),'u','org_prairie','t'),('other','other',now(),now(),now(),'u','org_northline','t');
        INSERT INTO subscription(id,plan,"referenceId") VALUES ('s','base','org_prairie');
        INSERT INTO "deviceCode"(id,"deviceCode","userCode","expiresAt",status) VALUES ('d','d','u',now(),'approved');
        INSERT INTO verification(id,identifier,value,"expiresAt","createdAt","updatedAt") VALUES ('device','device-org:d','org_prairie',now(),now(),now());
        INSERT INTO "oauthClient"(id,"clientId","redirectUris","referenceId") VALUES ('org','org','[]','org_prairie'),('public','public','[]',NULL);
        INSERT INTO "oauthRefreshToken"(id,token,"clientId","userId","referenceId","expiresAt","createdAt",scopes) VALUES ('refresh','r','public','u','org_prairie',now(),now(),'[]');
        INSERT INTO "oauthAccessToken"(id,token,"clientId","referenceId","expiresAt","createdAt",scopes) VALUES ('access','a','public','org_prairie',now(),now(),'[]');
        INSERT INTO "oauthConsent"(id,"clientId","referenceId",scopes,"createdAt","updatedAt") VALUES ('consent','public','org_prairie','[]',now(),now());
        INSERT INTO "ssoProvider"(id,issuer,"userId","providerId","organizationId",domain) VALUES ('provider','issuer','u','p','org_prairie','example.test');
        INSERT INTO verification(id,identifier,value,"expiresAt","createdAt","updatedAt") VALUES
          ('dns','_better-auth-token-p','challenge',now(),now(),now()),
          ('kept-dns','_better-auth-token-peer','unrelated',now(),now(),now());
        INSERT INTO "directoryLink"(id,"connectionId","organizationId","externalId","userId","memberId","actorId",revision,applied)
          VALUES ('link','c','org_prairie','person','u','a','a',1,1);
        INSERT INTO "heldDirectoryChange"("organizationId","linkId",revision,payload) VALUES ('org_prairie','link',1,'{}');
        INSERT INTO "scimConnectionBinding"(id,"connectionId","connectionKey","provisioningDomainId","createdAt") VALUES ('binding','c','key','org_prairie',now());
        INSERT INTO "scimUser"(id,"connectionId","provisioningDomainId","userId","connectionUserKey","userName","userNameKey","primaryEmail","workEmailValueIndex","emailValueIndex","displayName","formattedName","serializedEmails",active,"orderKey","createdAt","updatedAt")
          VALUES ('person','c','org_prairie','u','cu','Shared','shared','shared@example.test','','','Shared','Shared','[]',true,'first',now(),now());
        INSERT INTO "scimSubject"(id,"userId","profileSourceId",revision,"createdAt","updatedAt") VALUES ('subject','u','person',1,now(),now());
        INSERT INTO "scimGroup"(id,"connectionId","provisioningDomainId","displayName","displayNameKey","orderKey","createdAt","updatedAt")
          VALUES ('g','c','org_prairie','Group','group','first',now(),now());
        INSERT INTO "scimGroupMember"(id,"connectionId","groupId","scimUserId","membershipKey","createdAt") VALUES ('gm','c','g','person','gm',now());
        INSERT INTO "scimProjectionGrant"(id,"connectionId","provisioningDomainId","scimUserId","userId","sourceKind","sourceId",role,"grantKey","createdAt","updatedAt")
          VALUES ('grant','c','org_prairie','person','u','group','g','editor','key',now(),now());
        INSERT INTO "scimIdentityTombstone"(id,"connectionId","provisioningDomainId","externalId","externalIdKey","userId",profile,"deletedAt")
          VALUES ('gone','c','org_prairie','former','key','u','{}',now())`)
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
      expect(codes.rows).toEqual([{ id: "bad" }, { id: "kept-dns" }, { id: "other" }])
      const members = yield* sql('SELECT id, "userId" FROM member')
      expect(members.rows).toEqual([{ id: "b", userId: "u" }])
      for (const table of [
        "team",
        "teamMember",
        "organizationRole",
        "invitation",
        "subscription",
        "deviceCode",
        "oauthRefreshToken",
        "oauthAccessToken",
        "oauthConsent",
        "ssoProvider",
        "directoryLink",
        "heldDirectoryChange",
        "scimConnectionBinding",
        "scimGroupMember",
        "scimProjectionGrant",
        "scimUser",
        "scimGroup",
        "scimIdentityTombstone"
      ]) {
        const rows = yield* sql(`SELECT 1 FROM "${table}"`)
        expect(rows.rows, table).toEqual([])
      }
      const clients = yield* sql('SELECT id FROM "oauthClient"')
      expect(clients.rows).toEqual([{ id: "public" }])
      const subjects = yield* sql('SELECT "userId","profileSourceId" FROM "scimSubject"')
      expect(subjects.rows).toEqual([{ userId: "u", profileSourceId: null }])
      const sessions = yield* sql('SELECT id,"activeOrganizationId","activeTeamId" FROM session ORDER BY id')
      expect(sessions.rows).toEqual([
        { id: "active", activeOrganizationId: null, activeTeamId: null },
        { id: "other", activeOrganizationId: "org_northline", activeTeamId: null }
      ])
      const accounts = yield* sql('SELECT id FROM "user"')
      expect(accounts.rows).toEqual([{ id: "u" }])
    }),
    120_000
  )
})

import { fileURLToPath } from "node:url"

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { assert, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as TestConsole from "effect/testing/TestConsole"

import { Drizzle } from "@alchemy.run/better-auth/Drizzle"
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api-postgres"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import { D1, D1Binding } from "@beep/d1/D1"
import { UnknownValue } from "@beep/schema/Wire"

import { SignInCodeDelivery, SyntheticMailbox } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import {
  applyDirectoryIntent,
  directoryLink,
  directoryRecords,
  linkedDirectory,
  trialDirectory
} from "@inventory/access-host/DirectoryHandoff"
import { AccessAdaptersD1, AccessLive, accessServices } from "@inventory/access-host/Host"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { signIn } from "@inventory/access-host/SignIn"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import {
  directoryAdapterOptions,
  directorySessionView,
  trialAdapterOptions,
  trialBrowserDatabase,
  trialDatabase
} from "@inventory/access-host/TrialPostgres"
import * as schema from "@inventory/access-host/TrialSchema"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"
import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { HostedModel } from "@inventory/model-app/HostedModel"
import { authDatabaseOver } from "@inventory/model-app/SignIn"

import { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { AddressLimit } from "../../src/server/AddressLimit.service.ts"
import { makeApp, toServe } from "../../src/server/App.layer.ts"
import {
  ModelsInMemory,
  SeededAccounts,
  TestDatabase,
  logMark,
  noNetwork,
  settingsLayer,
  testOrigin,
  testSettings
} from "./support/app.ts"
import { checkBrowserHandoff } from "./support/scim/browserHandoff.ts"
import { pressed } from "./support/press.ts"
import { productRows, seedLegacyCatalog } from "./support/scim/legacy.ts"
import { modelTransport } from "./support/scim/model.ts"
import { trialOptions, trialSite } from "./support/scim/options.ts"
import { openReview } from "./support/scim/review.ts"
import { upgradeTrialAccounts } from "./support/scim/upgrade.ts"

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))("the two-store upgrade", (it) => {
  it.effect(
    "retains the existing cookie, stable actors and product history on a second migration",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | Effect.Error<typeof temporaryPostgres>,
      D1Binding | FileSystem.FileSystem | Scope.Scope
    > {
      const source = yield* D1Binding
      const pool = yield* temporaryPostgres
      const [empty, declared] = yield* Effect.all(
        [
          Effect.promise(() => generateDrizzleJson({})),
          Effect.promise(() => generateDrizzleJson({ ...schema, directoryLink }))
        ],
        { concurrency: 2 }
      )
      const ddl = yield* Effect.promise(() => generateMigration(empty, declared))
      const fs = yield* FileSystem.FileSystem
      const migration = yield* fs
        .readFileString(
          fileURLToPath(
            new URL(
              "../../../../packages/infra/auth-integration/postgres/20261204000000_trial/migration.sql",
              import.meta.url
            )
          )
        )
        .pipe(Effect.orDie)
      // Drizzle follows its loader's table order. Compare every statement including duplicates, then run
      // the checked-in file in deployment order against the empty PostgreSQL database.
      const statements = (parts: ReadonlyArray<string>) => A.sort(parts, Order.String)
      expect(statements(Str.split(Str.slice(0, -1)(migration), "\n--> statement-breakpoint\n"))).toEqual(
        statements([...ddl, directorySessionView + ";"])
      )
      yield* Effect.promise(() => pool.query(migration))
      const shared = {
        access: AccessLive,
        database: D1.layer({ db: source }),
        identity: SessionIdentityLive,
        sessions: SessionLookupLive,
        models: ModelsInMemory,
        production: false,
        docs: false,
        http: noNetwork,
        limit: AddressLimit.open
      }
      const config = { ...testSettings, BETTER_AUTH_URL: testOrigin, PWNED_PASSWORD_CHECK: "false" }
      const settings = settingsLayer(config)
      const oldSite = yield* Effect.acquireRelease(
        Effect.sync(() =>
          toServe(
            makeApp({
              ...shared,
              auth: signIn({
                database: source,
                production: false,
                backgroundTasks: O.none(),
                signInCodes: O.none(),
                rateLimit: false,
                configureReference: identity
              })
            }).pipe(Layer.provide(settings))
          )
        ),
        (site) => site.dispose
      )
      const signInAs = Effect.fnUntraced(function* ({
        email,
        site
      }: {
        readonly email: string
        readonly site: typeof oldSite
      }): Effect.fn.Return<string, S.SchemaError> {
        const signed = yield* site.serve(
          new Request(testOrigin + "/api/auth/sign-in/email", {
            method: "POST",
            headers: { "content-type": "application/json", origin: testOrigin, "sec-fetch-site": "same-origin" },
            body: yield* UnknownValue.FromJson.encodeEffect({
              email,
              password: testAccountPassword
            })
          })
        )
        expect(signed.status).toBe(200)
        return A.join(
          A.map(signed.headers.getSetCookie(), (line) => A.headNonEmpty(Str.split(line, ";"))),
          "; "
        )
      })
      const cookie = yield* signInAs({ email: "dana@example-works.test", site: oldSite })
      const northlineCookie = yield* signInAs({ email: "dana@example-works.test", site: oldSite })
      const editorCookie = yield* signInAs({ email: "marcus@example-works.test", site: oldSite })
      const selectNorthline = ({
        site,
        sessionCookie
      }: {
        readonly site: typeof oldSite
        readonly sessionCookie: string
      }) =>
        site.serve(
          new Request(testOrigin + "/api/auth/organization/set-active", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              origin: testOrigin,
              "sec-fetch-site": "same-origin",
              cookie: sessionCookie
            },
            body: '{"organizationId":"org_northline"}'
          })
        )
      const switched = yield* selectNorthline({ site: oldSite, sessionCookie: northlineCookie })
      expect(switched.status).toBe(200)
      const get = (route: string) => new Request(testOrigin + route, { headers: { cookie } })
      const before = yield* oldSite.serve(get("/api/v1/identity/me"))
      expect(before.status).toBe(200)
      const oldActor = yield* Effect.promise(() => before.json())
      expect(oldActor).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "admin" })

      yield* seedLegacyCatalog(source)
      const draftId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")
      const readHistory = (http: HttpClient.HttpClient) =>
        CatalogMemberApi.clientHttp("http://model" + HostedModel.memberPath("catalog") + "/mem_dana").pipe(
          Effect.provideService(HttpClient.HttpClient, http),
          Effect.flatMap((client) => client.MySteps({ importId: draftId }, { headers: { cookie }, atLeast: [] })),
          Effect.result
        )
      const oldTransport = yield* modelTransport({
        database: shared.database,
        settings,
        auth: authDatabaseOver(Effect.succeed(source)),
        directory: MemberDirectoryD1
      })
      const originalModel = yield* readHistory(oldTransport)
      const originalPage = yield* Effect.fromResult(originalModel).pipe(Effect.orDie)
      expect(originalPage.entries).toMatchObject([{ label: "Keep brackets", change: 3 }])
      const readPages = (site: typeof oldSite) =>
        Effect.forEach(
          ["/api/v1/people", "/api/v1/identity/session", "/api/v1/imports/open", "/api/v1/activity"],
          (path) =>
            site.serve(get(path)).pipe(
              Effect.flatMap((response) => {
                expect(response.status, path).toBe(200)
                return Effect.promise(() => response.json())
              })
            ),
          { concurrency: 1 }
        )
      const legacyPages = yield* readPages(oldSite)
      const history = yield* productRows(source)
      expect(A.map(history, (rows) => rows.length)).toEqual([8, 2, 1, 1, 1, 1, 1, 1])
      const first = yield* upgradeTrialAccounts(pool)
      expect(first).toEqual({ users: 5, accounts: 5, sessions: 3 })
      const repeat = yield* upgradeTrialAccounts(pool)
      expect(repeat).toEqual({ users: 0, accounts: 0, sessions: 0 })

      const db = trialDatabase(pool)
      const adapterOptions = trialAdapterOptions
      const adapter = trialBrowserDatabase({ pool, binding: source })
      const guarded = trialDirectory(Effect.succeed(pool))
      const credential = SecureRandom.uuidV4Unsafe()
      yield* Effect.promise(() =>
        db.insert(directoryLink).values({
          id: "prairie-staff-1",
          connectionId: "prairie-directory",
          organizationId: "org_prairie",
          externalId: "employee-1",
          userId: "usr_dana",
          memberId: "mem_dana",
          actorId: "mem_directory",
          desiredRole: "admin",
          revision: 0,
          applied: 0
        })
      )
      const secret = Redacted.make(testSettings.BETTER_AUTH_SECRET)
      // The SCIM instance sees only sessions attached to a disabled directory link. The browser and
      // model use the full session table, including for an explicit account-wide sign-out.
      const directoryDatabase = drizzleAdapter(db, directoryAdapterOptions)
      const authSettings = BetterAuthSettings.make({
        secret: O.some(secret),
        publicUrl: O.some(new URL(testOrigin)),
        production: false
      })
      const browserAuth = BetterAuth.layer(authSettings, (resolved) =>
        trialSite({ database: adapter, secret: resolved.secret, baseURL: resolved.baseURL })
      )
      const directoryAuth = BetterAuth.layer(authSettings, (resolved) => {
        const site = trialOptions({
          database: directoryDatabase,
          secret: resolved.secret,
          baseURL: resolved.baseURL,
          directory: {
            ...linkedDirectory,
            connections: [
              {
                id: "prairie-directory",
                provisioningDomainId: "org_prairie",
                credentials: [{ type: "bearer", id: "primary", token: credential }]
              }
            ]
          }
        })
        return { ...site, plugins: [...site.plugins, directoryRecords] }
      })
      const newAuth = Layer.effect(
        BetterAuth,
        Effect.gen(function* () {
          const browserContext = yield* Layer.build(browserAuth)
          const browser = Context.get(browserContext, BetterAuth)
          const directoryContext = yield* Layer.build(directoryAuth)
          const directory = Context.get(directoryContext, BetterAuth)
          const publicOrigin: BetterAuthShape["publicOrigin"] = browser.publicOrigin
          const session: BetterAuthShape["session"] = browser.session
          const driverFor = (request: Request) =>
            Str.startsWith("/api/auth/scim/v2/")(new URL(request.url).pathname) ? directory : browser
          const handle: BetterAuthShape["handle"] = Effect.fn("BetterAuth.handle")((request: Request) =>
            driverFor(request).handle(request)
          )
          const endpoint: BetterAuthShape["endpoint"] = (request) => driverFor(request).endpoint(request)
          return BetterAuth.of({ publicOrigin, session, handle, endpoint })
        })
      )
      const newSite = yield* Effect.acquireRelease(
        Effect.sync(() =>
          toServe(
            makeApp({
              ...shared,
              access: (build) => accessServices(build).pipe(Layer.provideMerge(Layer.merge(AccessAdaptersD1, guarded))),
              auth: newAuth
            }).pipe(Layer.provide(settings))
          )
        ),
        (site) => site.dispose
      )
      const after = yield* newSite.serve(get("/api/v1/identity/me"))
      expect(after.status).toBe(200)
      const actor = yield* Effect.promise(() => after.json())
      expect(actor).toEqual(oldActor)
      const restoredPages = yield* readPages(newSite)
      expect(restoredPages).toEqual(legacyPages)
      const afterUpgrade = yield* productRows(source)
      expect(afterUpgrade).toEqual(history)

      const newTransport = yield* modelTransport({
        database: shared.database,
        settings,
        auth: Drizzle(db, adapterOptions),
        directory: guarded
      })
      const modelRead = readHistory(newTransport)
      const initialModel = yield* modelRead
      expect(initialModel).toEqual(originalModel)
      const mail = yield* Layer.build(SignInCodeDelivery.synthetic)
      const console = yield* Console.Console
      const outcomeSettings = settingsLayer({ ...config, LOG_LEVEL: "Info", LOG_FORMAT: "structured" })
      const openSite = (emailCodes: boolean) =>
        Effect.acquireRelease(
          Effect.sync(() =>
            toServe(
              makeApp({
                ...shared,
                access: (build) =>
                  accessServices({ ...build, emailCode: emailCodes }).pipe(
                    Layer.provideMerge(Layer.merge(AccessAdaptersD1, guarded))
                  ),
                auth: trialSignIn({
                  challenge: O.none(),
                  d1: source,
                  connection: Effect.succeed(pool),
                  production: false,
                  credential: Redacted.make(credential),
                  delivery: emailCodes ? O.some(Context.get(mail, SignInCodeDelivery)) : O.none()
                })
              }).pipe(Layer.provide(outcomeSettings), Layer.provideMerge(Layer.succeed(Console.Console, console)))
            )
          ),
          (site) => site.dispose
        )
      const send = Effect.fnUntraced(function* (input: {
        readonly method: "POST" | "PATCH"
        readonly path: string
        readonly resource: unknown
        readonly site: typeof newSite
      }): Effect.fn.Return<Response, S.SchemaError> {
        const body = yield* UnknownValue.FromJson.encodeEffect(input.resource)
        return yield* input.site.serve(
          new Request(testOrigin + "/api/auth/scim/v2/" + input.path, {
            method: input.method,
            headers: { "content-type": "application/scim+json", authorization: "Bearer " + credential },
            body
          })
        )
      })
      const unbound = yield* send({
        site: newSite,
        method: "POST",
        path: "Users",
        resource: {
          schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
          externalId: "unbound-employee",
          userName: "dana@example-works.test",
          emails: [{ value: "dana@example-works.test", primary: true }]
        }
      })
      expect(unbound.status).toBe(403)
      const person = yield* send({
        site: newSite,
        method: "POST",
        path: "Users",
        resource: {
          schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
          externalId: "employee-1",
          userName: "directory-user@example.test",
          emails: [{ value: "directory-user@example.test", primary: true }]
        }
      })
      expect(person.status).toBe(201)
      const directoryUsers = yield* Effect.promise(() => db.select().from(schema.scimUser))
      expect(directoryUsers).toMatchObject([{ userId: "usr_dana", provisioningDomainId: "org_prairie" }])
      const [linked] = directoryUsers
      assert.isDefined(linked)
      const assignment = yield* send({
        site: newSite,
        method: "POST",
        path: "Groups",
        resource: {
          schemas: ["urn:ietf:params:scim:schemas:core:2.0:Group"],
          externalId: "inventory-viewers",
          displayName: "Inventory viewers",
          members: [{ value: linked.id }]
        }
      })
      expect(assignment.status).toBe(201)
      const pending = yield* newSite.serve(get("/api/v1/identity/me"))
      expect(pending.status).toBe(401)
      const northlineRequest = () =>
        new Request(testOrigin + "/api/v1/identity/me", { headers: { cookie: northlineCookie } })
      const northline = yield* newSite.serve(northlineRequest())
      expect(northline.status).toBe(200)
      const otherActor = yield* Effect.promise(() => northline.json())
      expect(otherActor).toMatchObject({ id: "mem_dana_northline", organizationId: "org_northline", role: "viewer" })
      expect((yield* newSite.serve(get("/api/v1/imports/open"))).status).toBe(401)
      const watermark = () =>
        Effect.promise(() =>
          pool.query<{ readonly revision: number; readonly applied: number }>(
            'SELECT revision, applied FROM "directoryLink" WHERE id=$1',
            ["prairie-staff-1"]
          )
        )
      const waiting = yield* watermark()
      const [intent] = waiting.rows
      assert.isDefined(intent)
      expect(intent.revision).toBeGreaterThan(intent.applied)
      const oldRole = yield* Effect.promise(() =>
        source.prepare("SELECT role FROM member WHERE id='mem_dana'").first<string>("role")
      )
      expect(oldRole).toBe("admin")
      const blocked = yield* modelRead
      expect(Result.isFailure(blocked) && NotSignedIn.is(blocked.failure)).toBe(true)
      const authority = yield* Layer.build(
        Layer.merge(AccessAdaptersD1.pipe(Layer.provide(shared.database)), SecureRandom.layerWebCrypto)
      )
      const reconcile = applyDirectoryIntent({ pool, bindingId: "prairie-staff-1" }).pipe(
        Effect.provideContext(authority),
        Effect.orDie
      )
      yield* reconcile
      yield* reconcile
      const complete = yield* watermark()
      expect(complete.rows).toEqual([{ revision: intent.revision, applied: intent.revision }])
      const resumed = yield* newSite.serve(get("/api/v1/identity/me"))
      expect(resumed.status).toBe(200)
      const changed = yield* Effect.promise(() => resumed.json())
      expect(changed).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "viewer" })
      const modelAfter = yield* modelRead
      expect(modelAfter).toEqual(initialModel)
      // Northline has an independent D1 membership and keeps its pre-existing browser session.
      expect((yield* newSite.serve(northlineRequest())).status).toBe(200)
      const deactivate = (site: typeof newSite) =>
        send({
          site,
          method: "PATCH",
          path: "Users/" + linked.id,
          resource: {
            schemas: ["urn:ietf:params:scim:api:messages:2.0:PatchOp"],
            Operations: [{ op: "replace", path: "active", value: false }]
          }
        })
      const review = yield* openReview({ http: newTransport, cookie, editor: editorCookie, importId: draftId })
      const draftPath = "/api/v1/imports/" + draftId
      const displayed = yield* newSite.serve(get(draftPath))
      expect(displayed.status).toBe(200)
      const displayedBody: unknown = yield* Effect.promise(() => displayed.json())
      const view = yield* ImportView.decodeUnknownEffect(displayedBody)
      expect(view.id).toBe(draftId)
      const confirm = yield* UnknownValue.FromJson.encodeEffect({
        ...pressed(view),
        revision: view.revision,
        madeOn: {},
        set: {},
        clear: []
      })
      const beforeRemoval = yield* productRows(source)
      const directoryResponse = yield* deactivate(newSite)
      expect(directoryResponse.status).toBe(200)
      const deactivated = yield* Effect.promise(() => directoryResponse.json())
      expect(deactivated).toMatchObject({ id: linked.id, active: false })
      expect((yield* newSite.serve(get("/api/v1/identity/me"))).status).toBe(401)
      const staleConfirm = yield* newSite.serve(
        new Request(testOrigin + draftPath + "/commit", {
          method: "POST",
          headers: { cookie, origin: testOrigin, "content-type": "application/json" },
          body: confirm
        })
      )
      expect(staleConfirm.status).toBe(401)
      const afterRefusal = yield* productRows(source)
      expect(afterRefusal).toEqual(beforeRemoval)
      yield* review.assertClosed
      const afterDeactivation = yield* modelRead
      expect(Result.isFailure(afterDeactivation) && NotSignedIn.is(afterDeactivation.failure)).toBe(true)
      expect((yield* newSite.serve(northlineRequest())).status).toBe(200)
      const remaining = yield* Effect.promise(() =>
        pool.query<{ readonly count: number }>('SELECT count(*)::int AS count FROM session WHERE "userId"=$1', [
          "usr_dana"
        ])
      )
      expect(remaining.rows).toEqual([{ count: 1 }])
      const membership = yield* Effect.promise(() =>
        source
          .prepare("SELECT userId, role, removedAt FROM member WHERE id=? AND organizationId=?")
          .bind("mem_dana_northline", "org_northline")
          .first()
      )
      expect(membership).toEqual({ userId: "usr_dana", role: "viewer", removedAt: null })
      // D1 commits the removal but PostgreSQL cannot acknowledge it. Retry from a fresh consumer.
      yield* Effect.promise(() =>
        pool.query(`CREATE FUNCTION interrupt_ack() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN RAISE EXCEPTION 'trial interrupted between D1 and PostgreSQL'; END $$;
          CREATE TRIGGER interrupt_ack BEFORE UPDATE OF applied ON "directoryLink"
          FOR EACH ROW EXECUTE FUNCTION interrupt_ack()`)
      )
      const interruptedSite = yield* openSite(false)
      const assertOutcome = Effect.fnUntraced(function* (input: {
        readonly request: Effect.Effect<Response, S.SchemaError>
        readonly method: string
        readonly endpoint: string
        readonly status: number
        readonly outcome: string
      }): Effect.fn.Return<Response, S.SchemaError> {
        const mark = yield* logMark
        const response = yield* input.request
        expect(response.status).toBe(input.status)
        const logs = yield* TestConsole.logLines
        const outcomes = A.filter(
          A.drop(logs, mark),
          (line) => P.hasProperty(line, "message") && line.message === "Auth request answered"
        )
        expect(outcomes).toHaveLength(1)
        expect(outcomes[0]).toMatchObject({
          level: "INFO",
          annotations: {
            "auth.endpoint": input.endpoint,
            "http.request.method": input.method,
            "http.response.status_code": input.status,
            "app.outcome": input.outcome
          }
        })
        const logged = Formatter.format(outcomes)
        expect(logged).not.toContain(linked.id)
        expect(logged).not.toContain("private-")
        return response
      })
      yield* assertOutcome({
        request: interruptedSite.serve(
          new Request(testOrigin + "/api/auth/private-unmounted-action?detail=private-query", {
            method: "POST",
            headers: { origin: testOrigin, "sec-fetch-site": "same-origin" }
          })
        ),
        method: "POST",
        endpoint: "unknown",
        status: 404,
        outcome: "Refused"
      })
      const interrupted = yield* assertOutcome({
        request: deactivate(interruptedSite),
        method: "PATCH",
        endpoint: "/scim/v2/Users/:userId",
        status: 503,
        outcome: "Defect"
      })
      expect(interrupted.headers.get("retry-after")).toBe("1")
      const [unacknowledged] = (yield* watermark()).rows
      assert.isDefined(unacknowledged)
      expect(unacknowledged.revision).toBeGreaterThan(unacknowledged.applied)
      const removed = () =>
        Effect.promise(() => source.prepare("SELECT userId, removedAt FROM member WHERE id=?").bind("mem_dana").first())
      const tombstone = yield* removed()
      expect(tombstone).toMatchObject({ userId: null, removedAt: expect.any(String) })
      yield* Effect.promise(() => pool.query('DROP TRIGGER interrupt_ack ON "directoryLink"'))
      const recoveredSite = yield* openSite(false)
      yield* assertOutcome({
        request: deactivate(recoveredSite),
        method: "PATCH",
        endpoint: "/scim/v2/Users/:userId",
        status: 200,
        outcome: "Ok"
      })
      const [settled] = (yield* watermark()).rows
      assert.isDefined(settled)
      expect(settled.revision).toBeGreaterThanOrEqual(unacknowledged.revision)
      expect(settled.applied).toBe(settled.revision)
      const removalAudit = yield* Effect.promise(() =>
        source.prepare("SELECT actorId FROM activity WHERE action='PersonRemoved'").all()
      )
      expect(removalAudit.results).toEqual([{ actorId: "mem_directory" }])
      const reviewer = yield* newSite.serve(
        new Request(testOrigin + "/api/v1/activity", { headers: { cookie: editorCookie } })
      )
      expect(reviewer.status).toBe(200)
      const retained = yield* productRows(source)
      expect(retained[4]).toEqual(beforeRemoval[4])
      expect(retained[5]).toEqual(beforeRemoval[5])
      const afterReplay = yield* removed()
      expect(afterReplay).toEqual(tombstone)
      // The old D1-backed site still consults the very same membership tombstone during rollback.
      expect((yield* oldSite.serve(get("/api/v1/identity/me"))).status).toBe(401)
      expect((yield* oldSite.serve(northlineRequest())).status).toBe(200)
      const revokeAll = (sessionCookie: string) =>
        recoveredSite.serve(
          new Request(testOrigin + "/api/auth/revoke-sessions", {
            method: "POST",
            headers: { cookie: sessionCookie, origin: testOrigin, "content-type": "application/json" },
            body: "{}"
          })
        )
      expect((yield* revokeAll(northlineCookie)).status).toBe(200)
      const third = yield* upgradeTrialAccounts(pool)
      expect(third).toEqual({ users: 0, accounts: 0, sessions: 0 })
      expect((yield* newSite.serve(northlineRequest())).status).toBe(401)
      // Account-wide sign-out is independent of Dana's directory removal. The reviewer starts with
      // one valid session in each organization, then uses the Prairie session to revoke both.
      yield* Effect.promise(() =>
        source
          .prepare(`INSERT INTO member(id,organizationId,userId,name,role,createdAt)
          SELECT 'mem_marcus_northline','org_northline',userId,name,'viewer',createdAt
          FROM member WHERE id='mem_marcus'`)
          .run()
      )
      const otherEditorCookie = yield* signInAs({ email: "marcus@example-works.test", site: recoveredSite })
      expect((yield* selectNorthline({ site: recoveredSite, sessionCookie: otherEditorCookie })).status).toBe(200)
      const who = (sessionCookie: string) =>
        recoveredSite.serve(new Request(testOrigin + "/api/v1/identity/me", { headers: { cookie: sessionCookie } }))
      const prairieEditor = yield* who(editorCookie)
      const northlineEditor = yield* who(otherEditorCookie)
      expect(prairieEditor.status).toBe(200)
      expect(northlineEditor.status).toBe(200)
      const prairieActor: unknown = yield* Effect.promise(() => prairieEditor.json())
      expect(prairieActor).toMatchObject({
        id: "mem_marcus",
        organizationId: "org_prairie"
      })
      const northlineActor: unknown = yield* Effect.promise(() => northlineEditor.json())
      expect(northlineActor).toMatchObject({
        id: "mem_marcus_northline",
        organizationId: "org_northline"
      })
      expect((yield* revokeAll(editorCookie)).status).toBe(200)
      expect((yield* who(editorCookie)).status).toBe(401)
      expect((yield* who(otherEditorCookie)).status).toBe(401)
      const audit = yield* Effect.promise(() =>
        source.prepare("SELECT actorId,actorName FROM activity WHERE action='RoleChanged'").all()
      )
      expect(audit.results).toEqual([{ actorId: "mem_directory", actorName: "Prairie directory" }])
      // The dedicated stage's browser handler reads credentials from PostgreSQL and chooses the user's
      // surviving D1 membership. The local recipient keeps the code redacted until the redemption request.
      const trial = yield* openSite(true)
      const accessTrial = yield* openSite(false)
      const post = Effect.fnUntraced(function* ({
        path,
        data,
        site
      }: {
        readonly site: typeof trial
        readonly path: string
        readonly data: unknown
      }): Effect.fn.Return<Response, S.SchemaError> {
        const body = yield* UnknownValue.FromJson.encodeEffect(data)
        return yield* site.serve(
          new Request(testOrigin + "/api/auth/" + path, {
            method: "POST",
            headers: { origin: testOrigin, "content-type": "application/json" },
            body
          })
        )
      })
      const address = "dana@example-works.test"
      const accessPassword = yield* post({
        site: accessTrial,
        path: "sign-in/email",
        data: { email: address, password: testAccountPassword }
      })
      expect(accessPassword.status).toBe(200)
      const accessCode = yield* post({
        site: accessTrial,
        path: "email-otp/send-verification-otp",
        data: { email: address, type: "sign-in" }
      })
      expect(accessCode.status).toBe(404)
      const asked = yield* post({
        site: trial,
        path: "email-otp/send-verification-otp",
        data: { email: address, type: "sign-in" }
      })
      expect(asked.status).toBe(200)
      const messages = yield* Context.get(mail, SyntheticMailbox).received
      expect(messages).toHaveLength(1)
      const [message] = messages
      assert.isDefined(message)
      const redeemed = yield* post({
        site: trial,
        path: "sign-in/email-otp",
        data: { email: address, otp: Redacted.value(message.code) }
      })
      expect(redeemed.status).toBe(200)
      const signedInCookie = A.join(
        A.map(redeemed.headers.getSetCookie(), (line) => A.headNonEmpty(Str.split(line, ";"))),
        "; "
      )
      const signedIn = yield* trial.serve(
        new Request(testOrigin + "/api/v1/identity/me", {
          headers: { cookie: signedInCookie }
        })
      )
      expect(signedIn.status).toBe(200)
      const current = yield* Effect.promise(() => signedIn.json())
      expect(current).toMatchObject({ id: "mem_dana_northline", organizationId: "org_northline", role: "viewer" })
      yield* checkBrowserHandoff({ site: trial, cookie: signedInCookie })
    }),
    60000
  )
})

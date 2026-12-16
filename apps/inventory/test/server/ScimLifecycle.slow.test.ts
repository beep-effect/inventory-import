import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { assert, expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"

import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import type { SCIMOptions } from "@better-auth/scim"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import { D1, D1Binding } from "@beep/d1/D1"
import { UnknownValue } from "@beep/schema/Wire"

import {
  directoryLink,
  directoryRecords,
  linkedDirectory,
  trialDirectory
} from "@inventory/access-host/DirectoryHandoff"
import { AccessAdaptersD1, AccessLive, accessServices } from "@inventory/access-host/Host"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import {
  postgresDatabaseOver,
  trialAdapterOptions,
  trialBrowserDatabase,
  trialDatabase
} from "@inventory/access-host/TrialPostgres"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { HostedModel } from "@inventory/model-app/HostedModel"

import { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { AddressLimit } from "../../src/server/AddressLimit.service.ts"
import { makeApp, toServe } from "../../src/server/App.layer.ts"
import {
  ModelsInMemory,
  SeededAccounts,
  TestDatabase,
  noNetwork,
  settingsLayer,
  testOrigin,
  testSettings
} from "./support/app.ts"
import { seedLegacyCatalog } from "./support/scim/legacy.ts"
import { applyTrialMigrations } from "./support/scim/migrations.ts"
import { modelTransport } from "./support/scim/model.ts"
import { trialOptions } from "./support/scim/options.ts"
import { upgradeTrialAccounts } from "./support/scim/upgrade.ts"

const coreUser = "urn:ietf:params:scim:schemas:core:2.0:User"
const coreGroup = "urn:ietf:params:scim:schemas:core:2.0:Group"
const patch = "urn:ietf:params:scim:api:messages:2.0:PatchOp"
const draftId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")

const cookieOf = (response: Response): string =>
  A.join(
    A.map(response.headers.getSetCookie(), (line) => A.headNonEmpty(Str.split(line, ";"))),
    "; "
  )

const sendScim = Effect.fnUntraced(function* (input: {
  readonly serve: (request: Request) => Effect.Effect<Response>
  readonly credential: string
  readonly method: "GET" | "POST" | "PATCH" | "DELETE"
  readonly path: string
  readonly resource: O.Option<unknown>
}): Effect.fn.Return<Response, S.SchemaError> {
  const encoded = yield* O.map(input.resource, UnknownValue.FromJson.encodeEffect).pipe(Effect.transposeOption)
  return yield* input.serve(
    new Request(testOrigin + "/api/auth/scim/v2/" + input.path, {
      method: input.method,
      headers: {
        authorization: "Bearer " + input.credential,
        accept: "application/scim+json",
        "content-type": "application/scim+json"
      },
      ...R.getSomes({ body: encoded })
    })
  )
})

class ScimResource extends S.Opaque<ScimResource, { readonly brand: unique symbol }>()(S.Struct({ id: S.String })) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const prairieMembership = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly userId: string | null; readonly role: string; readonly removedAt: string | null },
  never,
  D1Binding
> {
  const source = yield* D1Binding
  const row = yield* Effect.promise(() =>
    source
      .prepare("SELECT userId, role, removedAt FROM member WHERE id='mem_dana'")
      .first<{ readonly userId: string | null; readonly role: string; readonly removedAt: string | null }>()
  )
  assert.isNotNull(row)
  return row
})

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))(
  "the rest of the directory lifecycle",
  (it) => {
    it.effect(
      "reactivates, deletes and changes groups through the membership intent",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const source = yield* D1Binding
        const pool = yield* temporaryPostgres
        yield* applyTrialMigrations(pool)
        yield* upgradeTrialAccounts(pool)
        yield* seedLegacyCatalog(source)
        const credential = SecureRandom.uuidV4Unsafe()
        const db = trialDatabase(pool)
        yield* Effect.promise(() =>
          db.insert(directoryLink).values({
            id: "prairie-staff-1",
            connectionId: "prairie-directory",
            organizationId: "org_prairie",
            externalId: "employee-1",
            userId: "usr_dana",
            memberId: "mem_dana",
            actorId: "mem_directory",
            active: true,
            desiredRole: "admin",
            revision: 0,
            applied: 0
          })
        )
        const guarded = trialDirectory(Effect.succeed(pool))
        const settings = settingsLayer(testSettings)
        const site = yield* Effect.acquireRelease(
          Effect.sync(() =>
            toServe(
              makeApp({
                access: (build) =>
                  accessServices(build).pipe(Layer.provideMerge(Layer.merge(AccessAdaptersD1, guarded))),
                database: D1.layer({ db: source }),
                identity: SessionIdentityLive,
                sessions: SessionLookupLive,
                models: ModelsInMemory,
                production: false,
                docs: false,
                http: noNetwork,
                limit: AddressLimit.open,
                auth: trialSignIn({
                  pluginRoutes: false,
                  challenge: O.none(),
                  d1: source,
                  connection: Effect.succeed(pool),
                  production: false,
                  credential: Redacted.make(credential),
                  delivery: O.none()
                })
              }).pipe(Layer.provide(settings))
            )
          ),
          (server) => server.dispose
        )
        const authed = (request: {
          readonly path: string
          readonly cookie: string
          readonly method: "GET" | "POST"
          readonly body: O.Option<string>
        }) =>
          site.serve(
            new Request(testOrigin + request.path, {
              method: request.method,
              headers: {
                cookie: request.cookie,
                origin: testOrigin,
                "content-type": "application/json",
                "sec-fetch-site": "same-origin"
              },
              ...R.getSomes({ body: request.body })
            })
          )
        const danaCredentials = yield* UnknownValue.FromJson.encodeEffect({
          email: "dana@example-works.test",
          password: testAccountPassword
        })
        const signIn = () =>
          authed({ path: "/api/auth/sign-in/email", cookie: "", method: "POST", body: O.some(danaCredentials) })
        const identity = (cookie: string) =>
          authed({ path: "/api/v1/identity/me", cookie, method: "GET", body: O.none() })
        const signed = yield* signIn()
        expect(signed.status).toBe(200)
        const prairieCookie = cookieOf(signed)
        const northlineSigned = yield* signIn()
        expect(northlineSigned.status).toBe(200)
        const northlineCookie = cookieOf(northlineSigned)
        const switched = yield* authed({
          path: "/api/auth/organization/set-active",
          cookie: northlineCookie,
          method: "POST",
          body: O.some('{"organizationId":"org_northline"}')
        })
        expect(switched.status).toBe(200)
        const send = (request: {
          readonly method: "GET" | "POST" | "PATCH" | "DELETE"
          readonly path: string
          readonly resource: O.Option<unknown>
        }) =>
          sendScim({
            serve: site.serve,
            credential,
            method: request.method,
            path: request.path,
            resource: request.resource
          })
        const created = yield* send({
          method: "POST",
          path: "Users",
          resource: O.some({
            schemas: [coreUser],
            externalId: "employee-1",
            userName: "directory-user@example.test",
            emails: [{ value: "directory-user@example.test", primary: true }]
          })
        })
        expect(created.status).toBe(201)
        const createdBody: unknown = yield* Effect.promise(() => created.json())
        const person = yield* ScimResource.decodeUnknownEffect(createdBody)
        const userPath = "Users/" + person.id
        const held = yield* identity(prairieCookie)
        expect(held.status).toBe(401)
        const grouped = yield* send({
          method: "POST",
          path: "Groups",
          resource: O.some({
            schemas: [coreGroup],
            externalId: "inventory-viewers",
            displayName: "Inventory viewers",
            members: [{ value: person.id }]
          })
        })
        expect(grouped.status).toBe(201)
        const groupedBody: unknown = yield* Effect.promise(() => grouped.json())
        const group = yield* ScimResource.decodeUnknownEffect(groupedBody)
        const groupPath = "Groups/" + group.id
        const viewer = yield* identity(prairieCookie)
        expect(viewer.status).toBe(200)
        const viewerBody: unknown = yield* Effect.promise(() => viewer.json())
        expect(viewerBody).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "viewer" })
        const renamed = yield* send({
          method: "PATCH",
          path: groupPath,
          resource: O.some({
            schemas: [patch],
            Operations: [{ op: "replace", path: "displayName", value: "Prairie viewers" }]
          })
        })
        expect(renamed.status).toBe(200)
        const renamedBody: unknown = yield* Effect.promise(() => renamed.json())
        expect(renamedBody).toMatchObject({ id: group.id, displayName: "Prairie viewers" })
        const removedMember = yield* send({
          method: "PATCH",
          path: groupPath,
          resource: O.some({
            schemas: [patch],
            Operations: [{ op: "remove", path: "members", value: [{ value: person.id }] }]
          })
        })
        expect(removedMember.status).toBe(200)
        const me1 = yield* identity(prairieCookie)
        expect(me1.status).toBe(401)
        const membership1 = yield* prairieMembership()
        expect(membership1).toMatchObject({ userId: "usr_dana", role: "viewer", removedAt: null })
        const addedMember = yield* send({
          method: "PATCH",
          path: groupPath,
          resource: O.some({
            schemas: [patch],
            Operations: [{ op: "add", path: "members", value: [{ value: person.id }] }]
          })
        })
        expect(addedMember.status).toBe(200)
        const me2 = yield* identity(prairieCookie)
        expect(me2.status).toBe(200)
        const deletedGroup = yield* send({ method: "DELETE", path: groupPath, resource: O.none() })
        expect(deletedGroup.status).toBe(204)
        const me3 = yield* identity(prairieCookie)
        expect(me3.status).toBe(401)
        const restoredGroup = yield* send({
          method: "POST",
          path: "Groups",
          resource: O.some({
            schemas: [coreGroup],
            externalId: "inventory-viewers",
            displayName: "Inventory viewers",
            members: [{ value: person.id }]
          })
        })
        expect(restoredGroup.status).toBe(201)
        const me4 = yield* identity(prairieCookie)
        expect(me4.status).toBe(200)
        const deactivated = yield* send({
          method: "PATCH",
          path: userPath,
          resource: O.some({ schemas: [patch], Operations: [{ op: "replace", path: "active", value: false }] })
        })
        expect(deactivated.status).toBe(200)
        const me5 = yield* identity(prairieCookie)
        expect(me5.status).toBe(401)
        const me6 = yield* identity(northlineCookie)
        expect(me6.status).toBe(200)
        const membership2 = yield* prairieMembership()
        expect(membership2).toMatchObject({ userId: null, removedAt: expect.any(String) })
        const reactivated = yield* send({
          method: "PATCH",
          path: userPath,
          resource: O.some({ schemas: [patch], Operations: [{ op: "replace", path: "active", value: true }] })
        })
        expect(reactivated.status).toBe(200)
        const returned = yield* signIn()
        expect(returned.status).toBe(200)
        const returnedCookie = cookieOf(returned)
        const again = yield* identity(returnedCookie)
        expect(again.status).toBe(200)
        const againBody: unknown = yield* Effect.promise(() => again.json())
        expect(againBody).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "viewer" })
        const membership3 = yield* prairieMembership()
        expect(membership3).toMatchObject({ userId: "usr_dana", role: "viewer", removedAt: null })
        const transport = yield* modelTransport({
          database: D1.layer({ db: source }),
          settings,
          auth: postgresDatabaseOver(trialBrowserDatabase({ pool, binding: source })),
          directory: guarded
        })
        const readModel = CatalogMemberApi.clientHttp(
          "http://model" + HostedModel.memberPath("catalog") + "/mem_dana"
        ).pipe(
          Effect.provideService(HttpClient.HttpClient, transport),
          Effect.flatMap((client) =>
            client.MySteps({ importId: draftId }, { headers: R.singleton("cookie", returnedCookie), atLeast: [] })
          )
        )
        yield* Effect.orDie(readModel)
        const deleted = yield* send({ method: "DELETE", path: userPath, resource: O.none() })
        expect(deleted.status).toBe(204)
        const me7 = yield* identity(returnedCookie)
        expect(me7.status).toBe(401)
        const staleWrite = yield* authed({
          path: "/api/v1/imports/" + draftId + "/commit",
          cookie: returnedCookie,
          method: "POST",
          body: O.some("{}")
        })
        expect(staleWrite.status).toBe(401)
        const me8 = yield* identity(northlineCookie)
        expect(me8.status).toBe(200)
        const afterDeletion = yield* readModel.pipe(Effect.flip, Effect.orDie)
        assertTrue(NotSignedIn.is(afterDeletion))
        const northlineMembership = yield* Effect.promise(() =>
          source.prepare("SELECT userId, role, removedAt FROM member WHERE id='mem_dana_northline'").first()
        )
        expect(northlineMembership).toEqual({ userId: "usr_dana", role: "viewer", removedAt: null })
        const membership4 = yield* prairieMembership()
        expect(membership4).toMatchObject({ userId: null, removedAt: expect.any(String) })
      }, Effect.scoped),
      120000
    )

    it.effect(
      "refuses a second directory for the same organization and isolates another",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const pool = yield* temporaryPostgres
        yield* applyTrialMigrations(pool)
        yield* upgradeTrialAccounts(pool)
        const prairie = SecureRandom.uuidV4Unsafe()
        const second = SecureRandom.uuidV4Unsafe()
        const northline = SecureRandom.uuidV4Unsafe()
        const db = trialDatabase(pool)
        yield* Effect.promise(() =>
          db.insert(directoryLink).values({
            id: "prairie-staff-1",
            connectionId: "prairie-directory",
            organizationId: "org_prairie",
            externalId: "employee-1",
            userId: "usr_dana",
            memberId: "mem_dana",
            actorId: "mem_directory",
            active: true,
            desiredRole: "admin",
            revision: 0,
            applied: 0
          })
        )
        const directory: SCIMOptions = {
          ...linkedDirectory,
          connections: [
            {
              id: "prairie-directory",
              provisioningDomainId: "org_prairie",
              credentials: [{ type: "bearer", id: "primary", token: prairie }]
            },
            {
              id: "prairie-directory-2",
              provisioningDomainId: "org_prairie",
              credentials: [{ type: "bearer", id: "primary", token: second }]
            },
            {
              id: "northline-directory",
              provisioningDomainId: "org_northline",
              credentials: [{ type: "bearer", id: "primary", token: northline }]
            }
          ]
        }
        const secret = Redacted.make(testSettings.BETTER_AUTH_SECRET)
        const adapter = drizzleAdapter(db, trialAdapterOptions)
        const settings = settingsLayer(testSettings)
        const site = yield* Effect.acquireRelease(
          Effect.sync(() =>
            toServe(
              makeApp({
                access: AccessLive,
                database: TestDatabase,
                identity: SessionIdentityLive,
                sessions: SessionLookupLive,
                models: ModelsInMemory,
                production: false,
                docs: false,
                http: noNetwork,
                limit: AddressLimit.open,
                auth: BetterAuth.layer(
                  BetterAuthSettings.make({
                    secret: O.some(secret),
                    publicUrl: O.some(new URL(testOrigin)),
                    production: false
                  }),
                  (resolved) => {
                    const options = trialOptions({
                      database: adapter,
                      secret: resolved.secret,
                      baseURL: resolved.baseURL,
                      directory
                    })
                    return Struct.omit({ ...options, plugins: [...options.plugins, directoryRecords] }, [
                      "database",
                      "secret"
                    ])
                  }
                ).pipe(Layer.provide(postgresDatabaseOver(adapter)))
              }).pipe(Layer.provide(settings))
            )
          ),
          (server) => server.dispose
        )
        const user = {
          schemas: [coreUser],
          externalId: "employee-1",
          userName: "directory-user@example.test",
          emails: [{ value: "directory-user@example.test", primary: true }]
        }
        const refused = yield* sendScim({
          serve: site.serve,
          credential: second,
          method: "POST",
          path: "Users",
          resource: O.some(user)
        })
        expect(refused.status).toBe(403)
        const created = yield* sendScim({
          serve: site.serve,
          credential: prairie,
          method: "POST",
          path: "Users",
          resource: O.some(user)
        })
        expect(created.status).toBe(201)
        const createdBody: unknown = yield* Effect.promise(() => created.json())
        const person = yield* ScimResource.decodeUnknownEffect(createdBody)
        const hidden = yield* sendScim({
          serve: site.serve,
          credential: second,
          method: "GET",
          path: "Users/" + person.id,
          resource: O.none()
        })
        expect(hidden.status).toBe(404)
        const otherOrganization = yield* sendScim({
          serve: site.serve,
          credential: northline,
          method: "GET",
          path: "Users/" + person.id,
          resource: O.none()
        })
        expect(otherOrganization.status).toBe(404)
        const unknown = yield* sendScim({
          serve: site.serve,
          credential: "not-a-directory",
          method: "GET",
          path: "Users",
          resource: O.none()
        })
        expect(unknown.status).toBe(401)
      }, Effect.scoped),
      120000
    )
  }
)

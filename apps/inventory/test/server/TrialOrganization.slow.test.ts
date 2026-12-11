import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"

import { D1, D1Binding } from "@beep/d1/D1"
import { UnknownValue } from "@beep/schema/Wire"

import { trialDirectory } from "@inventory/access-host/DirectoryHandoff"
import { AccessAdaptersD1, accessServices } from "@inventory/access-host/Host"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"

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
import { applyTrialMigrations } from "./support/scim/migrations.ts"
import { upgradeTrialAccounts } from "./support/scim/upgrade.ts"

const OrgSummary = S.Struct({ id: S.String, name: S.String })
const OrgList = S.Array(OrgSummary)
const FullOrg = S.Struct({
  id: S.String,
  name: S.String,
  members: S.Array(S.Struct({ id: S.String, userId: S.String }))
})
const ReadySession = S.Struct({
  status: S.Literal("Ready"),
  actor: S.Struct({ organizationId: S.String, organizationName: S.String })
})
const RefusalBody = S.Struct({ code: S.String, message: S.String })

const decodeBody = <A, I>(schema: S.Codec<A, I>, response: Response) =>
  Effect.promise(() => response.json()).pipe(Effect.flatMap(S.decodeUnknownEffect(schema)))

const cookieHeader = (response: Response): string =>
  Cookies.toCookieHeader(Cookies.fromSetCookie(response.headers.getSetCookie()))

interface TrialServer {
  readonly serve: (request: Request) => Effect.Effect<Response>
}

const sendSite = Effect.fn("TrialOrganizationTest.sendSite")(function* (
  site: TrialServer,
  input: {
    readonly method: string
    readonly path: string
    readonly cookie: O.Option<string>
    readonly body: O.Option<unknown>
  }
): Effect.fn.Return<Response, S.SchemaError> {
  const body = yield* O.map(input.body, UnknownValue.FromJson.encodeEffect).pipe(Effect.transposeOption)
  return yield* site.serve(
    new Request(`${testOrigin}${input.path}`, {
      method: input.method,
      headers: {
        origin: testOrigin,
        "content-type": "application/json",
        "sec-fetch-site": "same-origin",
        ...R.getSomes({ cookie: input.cookie })
      },
      ...R.getSomes({ body })
    })
  )
})

const signInAs = Effect.fn("TrialOrganizationTest.signInAs")(function* (
  site: TrialServer,
  email: string
): Effect.fn.Return<string, S.SchemaError> {
  const response = yield* sendSite(site, {
    method: "POST",
    path: "/api/auth/sign-in/email",
    cookie: O.none(),
    body: O.some({ email, password: testAccountPassword })
  })
  expect(response.status).toBe(200)
  return cookieHeader(response)
})

const renameOrganization = Effect.fn("TrialOrganizationTest.renameOrganization")(function* (
  site: TrialServer,
  cookie: string,
  name: string
): Effect.fn.Return<Response, S.SchemaError> {
  return yield* sendSite(site, {
    method: "POST",
    path: "/api/auth/organization/update",
    cookie: O.some(cookie),
    body: O.some({ organizationId: "org_prairie", data: { name } })
  })
})

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))(
  "integration trial organization routes",
  (it) => {
    it.effect(
      "reopens organization/update across Better Auth and session reads while keeping delete closed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<typeof applyTrialMigrations> | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const source = yield* D1Binding
        const pool = yield* temporaryPostgres
        yield* applyTrialMigrations(pool)
        yield* upgradeTrialAccounts(pool)
        yield* Effect.promise(() =>
          source
            .prepare(
              "INSERT INTO member(id,organizationId,name,role,createdAt) VALUES ('mem_directory','org_prairie','Prairie directory','admin','2026-11-01T00:00:00.000Z')"
            )
            .run()
        )
        const guarded = trialDirectory(Effect.succeed(pool))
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
                  pluginRoutes: true,
                  challenge: O.none(),
                  d1: source,
                  connection: Effect.succeed(pool),
                  production: false,
                  credential: Redacted.make(SecureRandom.uuidV4Unsafe()),
                  delivery: O.none()
                })
              }).pipe(Layer.provide(settingsLayer({ ...testSettings, PWNED_PASSWORD_CHECK: "false" })))
            )
          ),
          (server) => server.dispose
        )

        const danaCookie = yield* signInAs(site, "dana@example-works.test")
        const selected = yield* sendSite(site, {
          method: "POST",
          path: "/api/auth/organization/set-active",
          cookie: O.some(danaCookie),
          body: O.some({ organizationId: "org_prairie" })
        })
        expect(selected.status).toBe(200)

        const renamed = yield* renameOrganization(site, danaCookie, "Example Works Renamed")
        expect(renamed.status).toBe(200)
        expect(yield* decodeBody(OrgSummary, renamed)).toEqual({ id: "org_prairie", name: "Example Works Renamed" })

        const fullResponse = yield* sendSite(site, {
          method: "GET",
          path: "/api/auth/organization/get-full-organization?organizationId=org_prairie",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(fullResponse.status).toBe(200)
        const full = yield* decodeBody(FullOrg, fullResponse)
        expect(full.id).toBe("org_prairie")
        expect(full.name).toBe("Example Works Renamed")
        expect(A.some(full.members, (member) => member.userId === "usr_dana")).toBe(true)
        expect(A.some(full.members, (member) => member.userId === "usr_marcus")).toBe(true)
        expect(A.some(full.members, (member) => member.id === "mem_directory")).toBe(false)

        const listResponse = yield* sendSite(site, {
          method: "GET",
          path: "/api/auth/organization/list",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(listResponse.status).toBe(200)
        const listed = yield* decodeBody(OrgList, listResponse)
        expect(A.some(listed, (org) => org.id === "org_prairie" && org.name === "Example Works Renamed")).toBe(true)

        const sessionResponse = yield* sendSite(site, {
          method: "GET",
          path: "/api/v1/identity/session",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(sessionResponse.status).toBe(200)
        const session = yield* decodeBody(ReadySession, sessionResponse)
        expect(session.actor.organizationId).toBe("org_prairie")
        expect(session.actor.organizationName).toBe("Example Works Renamed")

        const stored = yield* Effect.promise(() => pool.query("SELECT name FROM organization WHERE id = 'org_prairie'"))
        expect(stored.rows).toEqual([{ name: "Example Works Renamed" }])

        const marcusCookie = yield* signInAs(site, "marcus@example-works.test")
        const marcusRefused = yield* renameOrganization(site, marcusCookie, "Should Refuse")
        expect(marcusRefused.status).toBe(403)
        expect((yield* decodeBody(RefusalBody, marcusRefused)).code).toBe(
          "YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION"
        )

        const deleteResponse = yield* sendSite(site, {
          method: "POST",
          path: "/api/auth/organization/delete",
          cookie: O.some(danaCookie),
          body: O.some({ organizationId: "org_prairie" })
        })
        expect(deleteResponse.status).toBe(404)

        const restored = yield* renameOrganization(site, danaCookie, "Example Works (test)")
        expect(restored.status).toBe(200)
        const restoredSessionResponse = yield* sendSite(site, {
          method: "GET",
          path: "/api/v1/identity/session",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(restoredSessionResponse.status).toBe(200)
        expect((yield* decodeBody(ReadySession, restoredSessionResponse)).actor.organizationName).toBe(
          "Example Works (test)"
        )
      })
    )
  }
)

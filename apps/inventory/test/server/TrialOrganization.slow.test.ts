import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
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
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"

import { D1, D1Binding } from "@beep/d1/D1"
import { UnknownValue } from "@beep/schema/Wire"

import { trialDirectory } from "@inventory/access-host/DirectoryHandoff"
import { AccessAdaptersD1, accessServices } from "@inventory/access-host/Host"
import { organizationKeyConfigId } from "@inventory/access-host/OrganizationKeys"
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
import type { TrialApp } from "./support/trialApp.ts"
import { callSite, loginWithOrg, openTrialApp, readJson } from "./support/trialApp.ts"

class OrgSummary extends S.Opaque<OrgSummary, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, name: S.String })
) {}
const OrgList = S.Array(OrgSummary)
class FullOrg extends S.Opaque<FullOrg, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String,
    members: S.Array(S.Struct({ id: S.String, userId: S.String }))
  })
) {}
class ReadySession extends S.Opaque<ReadySession, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal("Ready"),
    actor: S.Struct({ organizationId: S.String, organizationName: S.String })
  })
) {}
class RefusalBody extends S.Opaque<RefusalBody, { readonly brand: unique symbol }>()(
  S.Struct({ code: S.String, message: S.String })
) {}

const decodeBody = <A, I>(input: { readonly schema: S.Codec<A, I>; readonly response: Response }) =>
  Effect.promise(() => input.response.json()).pipe(Effect.flatMap(S.decodeUnknownEffect(input.schema)))

const cookieHeader = (response: Response): string =>
  Cookies.toCookieHeader(Cookies.fromSetCookie(response.headers.getSetCookie()))

interface TrialServer {
  readonly serve: (request: Request) => Effect.Effect<Response>
}

const sendSite = Effect.fn("TrialOrganizationTest.sendSite")(function* (input: {
  readonly site: TrialServer
  readonly method: string
  readonly path: string
  readonly cookie: O.Option<string>
  readonly body: O.Option<unknown>
}): Effect.fn.Return<Response, S.SchemaError> {
  const body = yield* O.map(input.body, UnknownValue.FromJson.encodeEffect).pipe(Effect.transposeOption)
  return yield* input.site.serve(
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

const signInAs = Effect.fn("TrialOrganizationTest.signInAs")(function* (input: {
  readonly site: TrialServer
  readonly email: string
}): Effect.fn.Return<string, S.SchemaError> {
  const response = yield* sendSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/sign-in/email",
    cookie: O.none(),
    body: O.some({ email: input.email, password: testAccountPassword })
  })
  expect(response.status).toBe(200)
  return cookieHeader(response)
})

const renameOrganization = Effect.fn("TrialOrganizationTest.renameOrganization")(function* (input: {
  readonly site: TrialServer
  readonly cookie: string
  readonly name: string
}): Effect.fn.Return<Response, S.SchemaError> {
  return yield* sendSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/organization/update",
    cookie: O.some(input.cookie),
    body: O.some({ organizationId: "org_prairie", data: { name: input.name } })
  })
})

layer(Layer.fresh(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer)))(
  "integration trial Stripe routes",
  (it) => {
    it.effect(
      "routes Stripe trial requests to the membership and webhook signature checks",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const site = yield* openTrialApp({
          pluginRoutes: true,
          settings: {
            STRIPE_SECRET_KEY: "sk_test_configured",
            STRIPE_WEBHOOK_SECRET: "whsec_configured",
            AUTH_INTEGRATION_STRIPE_PRICE: "price_trial"
          }
        })
        const jar = yield* loginWithOrg({ site, email: "mcp-member@example-works.test", organizationId: "org_prairie" })
        const cookie = Cookies.toCookieHeader(jar)
        const upgrade = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/subscription/upgrade",
          cookie,
          jsonBody: {
            plan: "integration-trial",
            customerType: "organization",
            referenceId: "org_prairie",
            successUrl: "/",
            cancelUrl: "/"
          }
        })
        expect(upgrade.status).toBe(401)
        const list = yield* callSite({
          site,
          method: "GET",
          path: "/api/auth/subscription/list?customerType=organization&referenceId=org_prairie",
          cookie
        })
        expect(list.status).toBe(401)
        const unsigned = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/stripe/webhook",
          jsonBody: { type: "checkout.session.completed" }
        })
        expect(unsigned.status).toBe(400)
      })
    )
  }
)

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))(
  "integration trial organization routes",
  (it) => {
    it.effect(
      "reopens organization/update across Better Auth and session reads while keeping delete closed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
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

        const danaCookie = yield* signInAs({ site, email: "dana@example-works.test" })
        const selected = yield* sendSite({
          site,
          method: "POST",
          path: "/api/auth/organization/set-active",
          cookie: O.some(danaCookie),
          body: O.some({ organizationId: "org_prairie" })
        })
        expect(selected.status).toBe(200)

        const renamed = yield* renameOrganization({ site, cookie: danaCookie, name: "Example Works Renamed" })
        expect(renamed.status).toBe(200)
        const renamedOrg = yield* decodeBody({ schema: OrgSummary, response: renamed })
        expect(renamedOrg.id).toBe("org_prairie")
        expect(renamedOrg.name).toBe("Example Works Renamed")

        const fullResponse = yield* sendSite({
          site,
          method: "GET",
          path: "/api/auth/organization/get-full-organization?organizationId=org_prairie",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(fullResponse.status).toBe(200)
        const full = yield* decodeBody({ schema: FullOrg, response: fullResponse })
        expect(full.id).toBe("org_prairie")
        expect(full.name).toBe("Example Works Renamed")
        expect(A.some(full.members, (member) => member.userId === "usr_dana")).toBe(true)
        expect(A.some(full.members, (member) => member.userId === "usr_marcus")).toBe(true)
        expect(A.some(full.members, (member) => member.id === "mem_directory")).toBe(false)

        const listResponse = yield* sendSite({
          site,
          method: "GET",
          path: "/api/auth/organization/list",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(listResponse.status).toBe(200)
        const listed = yield* decodeBody({ schema: OrgList, response: listResponse })
        expect(A.some(listed, (org) => org.id === "org_prairie" && org.name === "Example Works Renamed")).toBe(true)

        const sessionResponse = yield* sendSite({
          site,
          method: "GET",
          path: "/api/v1/identity/session",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(sessionResponse.status).toBe(200)
        const session = yield* decodeBody({ schema: ReadySession, response: sessionResponse })
        expect(session.actor.organizationId).toBe("org_prairie")
        expect(session.actor.organizationName).toBe("Example Works Renamed")

        const stored = yield* Effect.promise(() => pool.query("SELECT name FROM organization WHERE id = 'org_prairie'"))
        expect(stored.rows).toEqual([{ name: "Example Works Renamed" }])

        const marcusCookie = yield* signInAs({ site, email: "marcus@example-works.test" })
        const marcusRefused = yield* renameOrganization({ site, cookie: marcusCookie, name: "Should Refuse" })
        expect(marcusRefused.status).toBe(403)
        const refusal = yield* decodeBody({ schema: RefusalBody, response: marcusRefused })
        expect(refusal.code).toBe("YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION")

        const deleteResponse = yield* sendSite({
          site,
          method: "POST",
          path: "/api/auth/organization/delete",
          cookie: O.some(danaCookie),
          body: O.some({ organizationId: "org_prairie" })
        })
        expect(deleteResponse.status).toBe(404)

        const restored = yield* renameOrganization({ site, cookie: danaCookie, name: "Example Works (test)" })
        expect(restored.status).toBe(200)
        const restoredSessionResponse = yield* sendSite({
          site,
          method: "GET",
          path: "/api/v1/identity/session",
          cookie: O.some(danaCookie),
          body: O.none()
        })
        expect(restoredSessionResponse.status).toBe(200)
        const restoredSession = yield* decodeBody({ schema: ReadySession, response: restoredSessionResponse })
        expect(restoredSession.actor.organizationName).toBe("Example Works (test)")
      })
    )
  }
)

class PersonSummary extends S.Opaque<PersonSummary, { readonly brand: unique symbol }>()(
  S.Struct({ memberId: S.String, role: S.String })
) {}
class PersonAddedOutcome extends S.Opaque<PersonAddedOutcome, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Success", { success: PersonSummary })
) {}
const PersonList = S.Array(PersonSummary)
class CreatedTeam extends S.Opaque<CreatedTeam, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, name: S.String })
) {}
class IssuedKey extends S.Opaque<IssuedKey, { readonly brand: unique symbol }>()(S.Struct({ id: S.String })) {}

const assertPeopleRoundtrip = Effect.fn("TrialOrganizationTest.assertPeopleRoundtrip")(function* (input: {
  readonly site: TrialApp
  readonly cookie: string
  readonly source: D1Binding["Service"]
}): Effect.fn.Return<void, S.SchemaError> {
  const addedRes = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/v1/people",
    cookie: input.cookie,
    jsonBody: { email: "elena@sample-supply.test", role: "viewer" }
  })
  expect(addedRes.status).toBe(200)
  const { success: added } = yield* readJson({ schema: PersonAddedOutcome, response: addedRes })
  expect(added.role).toBe("viewer")

  const d1Added = yield* Effect.promise(() =>
    input.source.prepare("SELECT id, userId, role, removedAt FROM member WHERE id = ?").bind(added.memberId).first()
  )
  expect(d1Added).toEqual({ id: added.memberId, userId: "usr_elena", role: "viewer", removedAt: null })

  const promotedRes = yield* callSite({
    site: input.site,
    method: "POST",
    path: `/api/v1/people/${added.memberId}/role`,
    cookie: input.cookie,
    jsonBody: { role: "editor" }
  })
  expect(promotedRes.status).toBe(200)
  const promoted = yield* readJson({ schema: PersonSummary, response: promotedRes })
  expect(promoted.role).toBe("editor")

  const peopleRes = yield* callSite({
    site: input.site,
    method: "GET",
    path: "/api/v1/people",
    cookie: input.cookie
  })
  expect(peopleRes.status).toBe(200)
  const people = yield* readJson({ schema: PersonList, response: peopleRes })
  expect(people).toContainEqual({ memberId: added.memberId, role: "editor" })

  const removedRes = yield* callSite({
    site: input.site,
    method: "DELETE",
    path: `/api/v1/people/${added.memberId}`,
    cookie: input.cookie
  })
  expect(removedRes.status).toBe(204)

  const d1Removed = yield* Effect.promise(() =>
    input.source.prepare("SELECT id, userId, removedAt FROM member WHERE id = ?").bind(added.memberId).first()
  )
  expect(d1Removed).toMatchObject({ id: added.memberId, userId: null, removedAt: expect.any(String) })

  const auditRows = yield* Effect.promise(() =>
    input.source
      .prepare("SELECT action FROM activity WHERE organizationId = 'org_prairie' ORDER BY rowid ASC")
      .all<{ readonly action: string }>()
  )
  expect(A.map(auditRows.results, (row) => row.action)).toEqual(["PersonAdded", "RoleChanged", "PersonRemoved"])
})

const assertNonCreatingStagingRoutes = Effect.fn("TrialOrganizationTest.assertNonCreatingStagingRoutes")(
  function* (input: { readonly site: TrialApp; readonly cookie: string }): Effect.fn.Return<void, S.SchemaError> {
    const renamed = yield* callSite({
      site: input.site,
      method: "POST",
      path: "/api/auth/organization/update",
      cookie: input.cookie,
      jsonBody: { organizationId: "org_prairie", data: { name: "Staging Org Check" } }
    })
    expect(renamed.status).toBe(200)
    const renamedOrg = yield* readJson({ schema: OrgSummary, response: renamed })
    expect(renamedOrg.name).toBe("Staging Org Check")

    const listed = yield* callSite({
      site: input.site,
      method: "GET",
      path: "/api/auth/organization/list",
      cookie: input.cookie
    })
    expect(listed.status).toBe(200)
    const listedOrgs = yield* readJson({ schema: OrgList, response: listed })
    expect(listedOrgs).toContainEqual({
      id: "org_prairie",
      name: "Staging Org Check"
    })

    const full = yield* callSite({
      site: input.site,
      method: "GET",
      path: "/api/auth/organization/get-full-organization?organizationId=org_prairie",
      cookie: input.cookie
    })
    expect(full.status).toBe(200)
    const fullOrg = yield* readJson({ schema: FullOrg, response: full })
    expect(fullOrg.name).toBe("Staging Org Check")

    const restored = yield* callSite({
      site: input.site,
      method: "POST",
      path: "/api/auth/organization/update",
      cookie: input.cookie,
      jsonBody: { organizationId: "org_prairie", data: { name: "Example Works (test)" } }
    })
    expect(restored.status).toBe(200)

    const teamCreated = yield* callSite({
      site: input.site,
      method: "POST",
      path: "/api/auth/organization/create-team",
      cookie: input.cookie,
      jsonBody: { organizationId: "org_prairie", name: "Staging check team" }
    })
    expect(teamCreated.status).toBe(200)
    const team = yield* readJson({ schema: CreatedTeam, response: teamCreated })
    expect(team.name).toBe("Staging check team")

    const teamRemoved = yield* callSite({
      site: input.site,
      method: "POST",
      path: "/api/auth/organization/remove-team",
      cookie: input.cookie,
      jsonBody: { organizationId: "org_prairie", teamId: team.id }
    })
    expect(teamRemoved.status).toBe(200)

    const keyCreated = yield* callSite({
      site: input.site,
      method: "POST",
      path: "/api/auth/api-key/create",
      cookie: input.cookie,
      jsonBody: {
        configId: organizationKeyConfigId,
        organizationId: "org_prairie",
        name: "Staging check key",
        metadata: { ceiling: "viewer" }
      }
    })
    expect(keyCreated.status).toBe(200)
    const issued = yield* readJson({ schema: IssuedKey, response: keyCreated })

    const keyDeleted = yield* callSite({
      site: input.site,
      method: "POST",
      path: "/api/auth/api-key/delete",
      cookie: input.cookie,
      jsonBody: { configId: organizationKeyConfigId, keyId: issued.id }
    })
    expect(keyDeleted.status).toBe(200)

    const passwordChange = yield* callSite({
      site: input.site,
      method: "POST",
      path: "/api/auth/change-password",
      cookie: input.cookie,
      jsonBody: {
        currentPassword: "not-the-current-password",
        newPassword: "StagingChangedPassw0rd!",
        revokeOtherSessions: false
      }
    })
    expect(passwordChange.status).toBe(400)
  }
)

const closedStagingRequests: ReadonlyArray<{
  readonly method: "GET" | "POST"
  readonly path: string
  readonly jsonBody?: unknown
}> = [
  { method: "POST", path: "/api/auth/organization/create", jsonBody: { name: "Blocked org", slug: "blocked-org" } },
  { method: "POST", path: "/api/auth/organization/delete", jsonBody: { organizationId: "org_prairie" } },
  {
    method: "POST",
    path: "/api/auth/sign-up/email",
    jsonBody: { name: "Blocked", email: "blocked@example.test", password: "ValidPassword123!" }
  },
  { method: "POST", path: "/api/auth/subscription/upgrade", jsonBody: {} },
  { method: "GET", path: "/api/auth/subscription/list" },
  { method: "POST", path: "/api/auth/stripe/webhook", jsonBody: {} },
  { method: "GET", path: "/api/auth/open-api/generate-schema" }
]

const assertClosedStagingRoutes = Effect.fn("TrialOrganizationTest.assertClosedStagingRoutes")(function* (input: {
  readonly site: TrialApp
  readonly cookie: string
}): Effect.fn.Return<void> {
  yield* Effect.forEach(
    closedStagingRequests,
    (request) =>
      callSite({ site: input.site, cookie: input.cookie, ...request }).pipe(
        Effect.map((response) => {
          expect(response.status, `${request.method} ${request.path}`).toBe(404)
        })
      ),
    { concurrency: 1, discard: true }
  )
})

layer(Layer.fresh(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer)))(
  "staging pluginRoutes:false member authority and non-creating routes",
  (it) => {
    it.effect(
      "keeps member writes and reads on D1, serves non-creating routes, and keeps creating/delete/open-api closed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const site = yield* openTrialApp({ pluginRoutes: false })
        const source = yield* D1Binding
        const jar = yield* loginWithOrg({
          site,
          email: "dana@example-works.test",
          organizationId: "org_prairie"
        })
        const cookie = Cookies.toCookieHeader(jar)
        yield* assertPeopleRoundtrip({ site, cookie, source })
        yield* assertNonCreatingStagingRoutes({ site, cookie })
        yield* assertClosedStagingRoutes({ site, cookie })
        const response = yield* callSite({ site, cookie, method: "GET", path: "/api/v1/identity/session" })
        expect(response.status).toBe(200)
        const features = yield* decodeBody({
          response,
          schema: S.Struct({ features: S.Struct({ canCreateOrganization: S.Boolean }) })
        })
        expect(features.features.canCreateOrganization).toBe(false)
      })
    )
  }
)

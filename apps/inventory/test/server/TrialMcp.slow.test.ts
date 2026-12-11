/**
 * PostgreSQL-backed integration trial routes for OAuth PKCE, read-only `/mcp`, consent revocation, member removal and
 * OAuth device authorization, plus keeping `/mcp` and `/api/auth/device/*` closed when `pluginRoutes` is off.
 *
 * @packageDocumentation
 */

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
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"

import { loopbackIssuer } from "@beep/better-auth/BetterAuth"
import { D1, D1Binding } from "@beep/d1/D1"
import { UnknownValue } from "@beep/schema/Wire"

import { deviceGrantType } from "@inventory/access-host/DeviceGrant"
import { trialDirectory } from "@inventory/access-host/DirectoryHandoff"
import { AccessAdaptersD1, accessServices } from "@inventory/access-host/Host"
import { itemsReadScope, mcpResourceOf } from "@inventory/access-host/McpIssuer"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"
import { Invariant } from "@inventory/kernel/Invariant"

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

class ClientAnswer extends S.Opaque<ClientAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ client_id: S.String })
) {}

class RedirectAnswer extends S.Opaque<RedirectAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ url: S.String })
) {}

class TokenAnswer extends S.Opaque<TokenAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ access_token: S.String })
) {}

class DeviceCodeAnswer extends S.Opaque<DeviceCodeAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ device_code: S.String, user_code: S.String })
) {}

class TokenErrorAnswer extends S.Opaque<TokenErrorAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ error: S.String })
) {}

class ConsentEntry extends S.Opaque<ConsentEntry, { readonly brand: unique symbol }>()(S.Struct({ id: S.String })) {}

class McpListAnswer extends S.Opaque<McpListAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Struct({
      content: S.Array(
        S.Struct({
          // literal-case: MCP content block type is lowercase "text"
          type: S.Literal("text"),
          text: S.String
        })
      )
    })
  })
) {}

class McpErrorAnswer extends S.Opaque<McpErrorAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.Struct({ code: S.Finite, message: S.String })
  })
) {}

interface AppServer {
  readonly serve: (request: Request) => Effect.Effect<Response>
}

const issuer = loopbackIssuer
const resource = mcpResourceOf(issuer)
const redirectUri = "http://127.0.0.1/callback"
const verifier = Str.repeat(48)("a")

const readJson = <A, I>(input: { readonly schema: S.Codec<A, I>; readonly response: Response }) =>
  Effect.promise(() => input.response.json()).pipe(Effect.flatMap(S.decodeUnknownEffect(input.schema)))

const challengeFor = Effect.tryPromise({
  try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  catch: () => Invariant.make({ message: "Could not hash PKCE verifier" })
}).pipe(
  Effect.orDie,
  Effect.map((digest) => Buffer.from(digest).toString("base64url"))
)

const openTrialApp = Effect.fn("TrialMcpTest.openTrialApp")(function* (input: {
  readonly pluginRoutes: boolean
}): Effect.fn.Return<
  AppServer,
  PlatformError.PlatformError | Effect.Error<typeof temporaryPostgres>,
  D1Binding | FileSystem.FileSystem | Scope.Scope
> {
  const source = yield* D1Binding
  const pool = yield* temporaryPostgres
  yield* applyTrialMigrations(pool)
  yield* Effect.promise(() =>
    source.batch([
      source.prepare(
        "INSERT OR IGNORE INTO \"user\" (id, name, email, emailVerified, createdAt, updatedAt) VALUES ('usr_mcp_member', 'MCP Member', 'mcp-member@example-works.test', 1, '2026-11-13T00:00:00.000Z', '2026-11-13T00:00:00.000Z')"
      ),
      source.prepare(
        "INSERT OR IGNORE INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) SELECT 'acc_mcp_member', 'usr_mcp_member', 'credential', 'usr_mcp_member', password, '2026-11-13T00:00:00.000Z', '2026-11-13T00:00:00.000Z' FROM account WHERE id = 'acc_dana'"
      ),
      source.prepare(
        "INSERT OR IGNORE INTO member (id, organizationId, name, role, userId, createdAt) VALUES ('mem_mcp_prairie', 'org_prairie', 'MCP Member', 'viewer', 'usr_mcp_member', '2026-11-01T00:00:00.000Z'), ('mem_mcp_northline', 'org_northline', 'MCP Member', 'viewer', 'usr_mcp_member', '2026-11-01T00:00:00.001Z')"
      ),
      source.prepare(
        "INSERT OR IGNORE INTO member (id, organizationId, name, role, createdAt) VALUES ('mem_directory', 'org_prairie', 'Prairie directory', 'admin', '2026-11-01T00:00:00.000Z')"
      )
    ])
  )
  yield* upgradeTrialAccounts(pool)
  const guarded = trialDirectory(Effect.succeed(pool))
  return yield* Effect.acquireRelease(
    Effect.sync(() =>
      toServe(
        makeApp({
          access: (build) => accessServices(build).pipe(Layer.provideMerge(Layer.merge(AccessAdaptersD1, guarded))),
          database: D1.layer({ db: source }),
          identity: SessionIdentityLive,
          sessions: SessionLookupLive,
          models: ModelsInMemory,
          production: false,
          docs: false,
          http: noNetwork,
          limit: AddressLimit.open,
          auth: trialSignIn({
            pluginRoutes: input.pluginRoutes,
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
})

const callSite = Effect.fn("TrialMcpTest.callSite")(function* (input: {
  readonly site: AppServer
  readonly method: "GET" | "POST" | "DELETE"
  readonly path: string
  readonly cookie?: string
  readonly bearer?: string
  readonly jsonBody?: unknown
  readonly formBody?: Readonly<Record<string, string>>
}): Effect.fn.Return<Response> {
  const cookie = O.fromUndefinedOr(input.cookie).pipe(O.filter(Str.isNonEmpty))
  const formBody = O.fromUndefinedOr(input.formBody)
  const jsonBody = O.fromUndefinedOr(input.jsonBody)
  const contentType = O.match(formBody, {
    onSome: () => O.some("application/x-www-form-urlencoded"),
    onNone: () => O.as(jsonBody, "application/json")
  })
  const encodedBody = yield* O.match(formBody, {
    onSome: (form) => Effect.succeed(O.some(new URLSearchParams(form).toString())),
    onNone: () =>
      jsonBody.pipe(
        O.map((value) => UnknownValue.FromJson.encodeEffect(value).pipe(Effect.orDie)),
        Effect.transposeOption
      )
  })
  const headers: Record<string, string> = {
    origin: testOrigin,
    "sec-fetch-site": "same-origin",
    ...R.getSomes({
      cookie,
      authorization: O.map(O.fromUndefinedOr(input.bearer), (token) => `Bearer ${token}`),
      "content-type": contentType
    })
  }
  return yield* input.site.serve(
    new Request(`${testOrigin}${input.path}`, {
      method: input.method,
      headers,
      ...R.getSomes({ body: encodedBody })
    })
  )
})

const mergeCookies = (input: { readonly held: Cookies.Cookies; readonly response: Response }): Cookies.Cookies =>
  Cookies.merge(input.held, Cookies.fromSetCookie(input.response.headers.getSetCookie()))

const loginWithOrg = Effect.fn("TrialMcpTest.loginWithOrg")(function* (input: {
  readonly site: AppServer
  readonly email: string
  readonly organizationId: string
}): Effect.fn.Return<Cookies.Cookies> {
  const signed = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/sign-in/email",
    jsonBody: { email: input.email, password: testAccountPassword }
  })
  expect(signed.status).toBe(200)
  const jar = mergeCookies({ held: Cookies.empty, response: signed })
  const activated = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/organization/set-active",
    cookie: Cookies.toCookieHeader(jar),
    jsonBody: { organizationId: input.organizationId }
  })
  expect(activated.status).toBe(200)
  return mergeCookies({ held: jar, response: activated })
})

const pkceTokenFor = Effect.fn("TrialMcpTest.pkceTokenFor")(function* (input: {
  readonly site: AppServer
  readonly jar: Cookies.Cookies
  readonly clientId: string
  readonly challenge: string
  readonly state: string
}): Effect.fn.Return<string, S.SchemaError> {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: input.clientId,
    redirect_uri: redirectUri,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    scope: itemsReadScope,
    resource,
    state: input.state
  })
  const authz = yield* callSite({
    site: input.site,
    method: "GET",
    path: `/api/auth/oauth2/authorize?${params.toString()}`,
    cookie: Cookies.toCookieHeader(input.jar)
  })
  expect(authz.status).toBe(302)
  const location = O.fromNullishOr(authz.headers.get("location"))
  if (O.isNone(location)) return yield* Effect.die(Invariant.make({ message: "Missing authorize redirect location" }))
  const jar = mergeCookies({ held: input.jar, response: authz })
  const query = new URL(location.value, testOrigin).searchParams.toString()
  const consented = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/oauth2/consent",
    cookie: Cookies.toCookieHeader(jar),
    jsonBody: { accept: true, oauth_query: query }
  })
  expect(consented.status).toBe(200)
  const redirect = yield* readJson({ schema: RedirectAnswer, response: consented })
  const code = O.fromNullishOr(new URL(redirect.url).searchParams.get("code"))
  if (O.isNone(code)) return yield* Effect.die(Invariant.make({ message: "Missing authorization code" }))
  const traded = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/oauth2/token",
    formBody: {
      grant_type: "authorization_code",
      code: code.value,
      redirect_uri: redirectUri,
      client_id: input.clientId,
      code_verifier: verifier,
      resource
    }
  })
  expect(traded.status).toBe(200)
  const token = yield* readJson({ schema: TokenAnswer, response: traded })
  return token.access_token
})

const listItemsCall = ({
  site,
  bearer,
  id
}: {
  readonly site: AppServer
  readonly bearer: string
  readonly id: string
}) =>
  callSite({
    site,
    method: "POST",
    path: "/mcp",
    bearer,
    jsonBody: { jsonrpc: "2.0", id, method: "tools/call", params: { name: "list_items" } }
  })

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))(
  "integration trial MCP and device routes",
  (it) => {
    it.effect(
      "keeps /mcp and /api/auth/device/* closed when pluginRoutes is false",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const site = yield* openTrialApp({ pluginRoutes: false })
        const mcpResponse = yield* listItemsCall({ site, bearer: "unused", id: "closed" })
        expect(mcpResponse.status).toBe(404)
        const deviceResponse = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/device/code",
          jsonBody: { client_id: "unused", scope: itemsReadScope, resource }
        })
        expect(deviceResponse.status).toBe(404)
        const metadataResponse = yield* callSite({
          site,
          method: "GET",
          path: "/.well-known/oauth-authorization-server"
        })
        expect(metadataResponse.status).toBe(404)
      })
    )

    it.effect(
      "serves PKCE /mcp reads, revocation, member removal and device authorization when pluginRoutes is true",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const site = yield* openTrialApp({ pluginRoutes: true })
        const challenge = yield* challengeFor
        const danaPrairie = yield* loginWithOrg({
          site,
          email: "dana@example-works.test",
          organizationId: "org_prairie"
        })

        const created = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/oauth2/create-client",
          cookie: Cookies.toCookieHeader(danaPrairie),
          jsonBody: {
            client_name: "Trial MCP and Device Client",
            redirect_uris: [redirectUri],
            token_endpoint_auth_method: "none",
            grant_types: ["authorization_code", deviceGrantType],
            response_types: ["code"],
            application_type: "native",
            require_pkce: true,
            scope: itemsReadScope
          }
        })
        expect(created.status).toBe(201)
        const client = yield* readJson({ schema: ClientAnswer, response: created })

        const danaToken = yield* pkceTokenFor({
          site,
          jar: danaPrairie,
          clientId: client.client_id,
          challenge,
          state: "dana-prairie"
        })
        const danaList = yield* listItemsCall({ site, bearer: danaToken, id: "dana-1" })
        expect(danaList.status).toBe(200)
        const danaPayload = yield* readJson({ schema: McpListAnswer, response: danaList })
        expect(danaPayload.result.content[0]?.text).toBe("[]")

        const consents = yield* callSite({
          site,
          method: "GET",
          path: "/api/auth/oauth2/get-consents",
          cookie: Cookies.toCookieHeader(danaPrairie)
        })
        expect(consents.status).toBe(200)
        const consentRows = yield* readJson({ schema: S.Array(ConsentEntry), response: consents })
        const firstConsent = A.head(consentRows)
        if (O.isNone(firstConsent)) return yield* Effect.die(Invariant.make({ message: "Missing stored consent" }))
        const deletedConsent = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/oauth2/delete-consent",
          cookie: Cookies.toCookieHeader(danaPrairie),
          jsonBody: { id: firstConsent.value.id }
        })
        expect(deletedConsent.status).toBe(200)
        const revoked = yield* listItemsCall({ site, bearer: danaToken, id: "dana-revoked" })
        expect(revoked.status).toBe(403)
        const revokedBody = yield* readJson({ schema: McpErrorAnswer, response: revoked })
        expect(revokedBody.error.message).toBe("This client's access was revoked.")

        const memberPrairie = yield* loginWithOrg({
          site,
          email: "mcp-member@example-works.test",
          organizationId: "org_prairie"
        })
        const prairieToken = yield* pkceTokenFor({
          site,
          jar: memberPrairie,
          clientId: client.client_id,
          challenge,
          state: "member-prairie"
        })
        const prairieOk = yield* listItemsCall({ site, bearer: prairieToken, id: "m-p-1" })
        expect(prairieOk.status).toBe(200)

        const switchedNorthline = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/organization/set-active",
          cookie: Cookies.toCookieHeader(memberPrairie),
          jsonBody: { organizationId: "org_northline" }
        })
        expect(switchedNorthline.status).toBe(200)
        const northlineJar = mergeCookies({ held: memberPrairie, response: switchedNorthline })
        const northlineToken = yield* pkceTokenFor({
          site,
          jar: northlineJar,
          clientId: client.client_id,
          challenge,
          state: "member-northline"
        })
        const northlineOk = yield* listItemsCall({ site, bearer: northlineToken, id: "m-n-1" })
        expect(northlineOk.status).toBe(200)

        const removed = yield* callSite({
          site,
          method: "DELETE",
          path: "/api/v1/people/mem_mcp_prairie",
          cookie: Cookies.toCookieHeader(danaPrairie)
        })
        expect(removed.status).toBe(204)
        const removedMcp = yield* listItemsCall({ site, bearer: prairieToken, id: "m-p-2" })
        expect(removedMcp.status).toBe(403)
        const removedBody = yield* readJson({ schema: McpErrorAnswer, response: removedMcp })
        expect(removedBody.error.message).toBe("You are no longer a member of this organization.")
        const northlineKept = yield* listItemsCall({ site, bearer: northlineToken, id: "m-n-2" })
        expect(northlineKept.status).toBe(200)

        const deviceCodeRes = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/device/code",
          jsonBody: { client_id: client.client_id, scope: itemsReadScope, resource }
        })
        expect(deviceCodeRes.status).toBe(200)
        const deviceCode = yield* readJson({ schema: DeviceCodeAnswer, response: deviceCodeRes })
        const claimed = yield* callSite({
          site,
          method: "GET",
          path: `/api/auth/device?user_code=${encodeURIComponent(deviceCode.user_code)}`,
          cookie: Cookies.toCookieHeader(danaPrairie)
        })
        expect(claimed.status).toBe(200)
        const approved = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/device/approve",
          cookie: Cookies.toCookieHeader(danaPrairie),
          jsonBody: { userCode: deviceCode.user_code }
        })
        expect(approved.status).toBe(200)
        const sessionExchangeClosed = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/device/token",
          cookie: Cookies.toCookieHeader(danaPrairie),
          jsonBody: { grant_type: deviceGrantType, device_code: deviceCode.device_code, client_id: client.client_id }
        })
        expect(sessionExchangeClosed.status).toBe(404)
        const polled = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/oauth2/token",
          formBody: {
            grant_type: deviceGrantType,
            device_code: deviceCode.device_code,
            client_id: client.client_id,
            resource
          }
        })
        expect(polled.status).toBe(200)
        const deviceToken = yield* readJson({ schema: TokenAnswer, response: polled })
        const deviceMcp = yield* listItemsCall({ site, bearer: deviceToken.access_token, id: "device-1" })
        expect(deviceMcp.status).toBe(200)
        const reused = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/oauth2/token",
          formBody: {
            grant_type: deviceGrantType,
            device_code: deviceCode.device_code,
            client_id: client.client_id,
            resource
          }
        })
        expect(reused.status).toBe(400)
        const reuseErr = yield* readJson({ schema: TokenErrorAnswer, response: reused })
        expect(reuseErr.error).toBe("invalid_grant")
      })
    )
  }
)

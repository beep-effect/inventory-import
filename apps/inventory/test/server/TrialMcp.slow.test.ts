/**
 * PostgreSQL-backed integration trial routes for OAuth PKCE, read-only `/mcp`, consent revocation, member removal and
 * OAuth device authorization, plus, when `pluginRoutes` is off as on staging, serving the routes an agent is granted a
 * token by and verifying its token on `/mcp` while the integration-only routes stay closed.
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
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"
import type * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { loopbackIssuer } from "@beep/better-auth/BetterAuth"
import { D1Binding } from "@beep/d1/D1"
import { JsonValue } from "@beep/schema/Wire"

import { deviceGrantType } from "@inventory/access-host/DeviceGrant"
import { itemsReadScope, mcpResourceOf } from "@inventory/access-host/McpIssuer"
import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import { Invariant } from "@inventory/kernel/Invariant"

import type { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { SeededAccounts, TestDatabase, testOrigin } from "./support/app.ts"
import { itemRowStored } from "./support/itemRows.ts"
import type { TrialApp } from "./support/trialApp.ts"
import { callSite, foundTrialPrairie, loginWithOrg, mergeCookies, openTrialApp, readJson } from "./support/trialApp.ts"
import {
  JsonArray,
  McpErrorResponse,
  McpListResult,
  call,
  checkTool,
  diagnostic,
  discovery,
  inventory,
  refusals,
  rows,
  trials
} from "./supported/mcp.ts"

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

const issuer = loopbackIssuer
const resource = mcpResourceOf(issuer)
const redirectUri = "http://127.0.0.1/callback"
const verifier = Str.repeat(48)("a")

const challengeFor = Effect.tryPromise({
  try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  catch: () => Invariant.make({ message: "Could not hash PKCE verifier" })
}).pipe(
  Effect.orDie,
  Effect.map((digest) => Buffer.from(digest).toString("base64url"))
)

const pkceTokenFor = Effect.fn("TrialMcpTest.pkceTokenFor")(function* (input: {
  readonly site: TrialApp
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
  const location = yield* O.fromNullishOr(authz.headers.get("location")).pipe(Effect.fromOption, Effect.orDie)
  const jar = mergeCookies({ held: input.jar, response: authz })
  const query = new URL(location, testOrigin).searchParams.toString()
  const consented = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/oauth2/consent",
    cookie: Cookies.toCookieHeader(jar),
    jsonBody: { accept: true, oauth_query: query }
  })
  expect(consented.status).toBe(200)
  const redirect = yield* readJson({ schema: RedirectAnswer, response: consented })
  const code = yield* O.fromNullishOr(new URL(redirect.url).searchParams.get("code")).pipe(
    Effect.fromOption,
    Effect.orDie
  )
  const traded = yield* callSite({
    site: input.site,
    method: "POST",
    path: "/api/auth/oauth2/token",
    formBody: {
      grant_type: "authorization_code",
      code,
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

const readFacets = Effect.fn("TrialMcpTest.readFacets")(function* (input: {
  readonly site: TrialApp
  readonly bearer?: string
}): Effect.fn.Return<Response> {
  const name = "CatalogMemberApi_ItemFacets_ask"
  const version = "2026-07-28"
  const body = yield* JsonValue.FromJson.encodeEffect({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: {
      name,
      arguments: { input: {} },
      _meta: {
        "io.modelcontextprotocol/protocolVersion": version,
        "io.modelcontextprotocol/clientCapabilities": {},
        "io.modelcontextprotocol/clientInfo": { name: "trial", version: "1.0.0" }
      }
    }
  }).pipe(Effect.orDie)
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": version,
    "Mcp-Method": "tools/call",
    "Mcp-Name": name
  })
  O.map(O.fromUndefinedOr(input.bearer), (token) => headers.set("Authorization", `Bearer ${token}`))
  return yield* input.site.serve(new Request(`${testOrigin}/mcp`, { method: "POST", headers, body }))
})

const listItemsCall = ({
  site,
  bearer,
  id
}: {
  readonly site: TrialApp
  readonly bearer: string
  readonly id: string
}) =>
  callSite({
    site,
    method: inventory.method,
    path: inventory.path,
    bearer,
    jsonBody: call(id)
  })

// The caller reads an id it was given and never makes one. The saved reply holds the ids the item table drew; the
// candidate names the same item by an id made from its organization and SKU, so only the ids are laid over it.
const listed = (tenant: keyof typeof rows) =>
  A.map(rows[tenant], (row) => ({ ...row, id: itemIdOf(`org_${tenant}/${row.sku}`) }))

const checkList = ({
  body,
  fixture,
  label
}: {
  readonly body: unknown
  readonly fixture: "empty" | keyof typeof rows
  readonly label: string
}) => {
  const expected = fixture === "empty" ? [] : listed(fixture)
  const items = McpListResult.decode(body).pipe(
    O.flatMap((reply) => A.head(reply.result.content)),
    O.flatMap((block) => JsonArray.decodeOption(block.text))
  )
  expect(items, label).toMatchObject(O.some(expected))
  expect(O.map(items, A.length), label).toEqual(O.some(expected.length))
}

const checkReply = Effect.fnUntraced(function* ({
  response,
  id,
  fixture
}: {
  readonly response: Response
  readonly id: string
  readonly fixture: "empty" | keyof typeof rows | keyof typeof refusals
}): Effect.fn.Return<void, S.SchemaError> {
  const denied = fixture === "revoked" || fixture === "removed"
  for (const trial of trials) {
    expect(response.status, diagnostic({ revision: trial.revision, fixture })).toBe(denied ? 403 : 200)
  }
  const body = yield* readJson({ schema: S.Unknown, response })
  for (const trial of trials) {
    const label = diagnostic({ revision: trial.revision, fixture })
    expect(body, label).toMatchObject({ jsonrpc: "2.0", id })
    if (denied) expect(McpErrorResponse.decode(body), label).toEqual(O.some({ error: refusals[fixture] }))
    else checkList({ body, fixture, label })
  }
})

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))(
  "integration trial MCP and device routes",
  (it) => {
    it.effect(
      "serves the agent grant routes and verifies /mcp tokens when pluginRoutes is false",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const site = yield* openTrialApp({ pluginRoutes: false })
        const mcpResponse = yield* listItemsCall({ site, bearer: "unused", id: "closed" })
        expect(mcpResponse.status).toBe(401)
        const deviceResponse = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/device/code",
          jsonBody: { client_id: "unused", scope: itemsReadScope, resource }
        })
        expect(deviceResponse.status).not.toBe(404)
        const metadataResponse = yield* callSite({
          site,
          method: "GET",
          path: "/.well-known/oauth-authorization-server"
        })
        expect(metadataResponse.status).toBe(200)
        const adminResponse = yield* callSite({ site, method: "GET", path: "/api/auth/admin/list-users" })
        expect(adminResponse.status).toBe(404)
      })
    )

    it.effect(
      "serves PKCE /mcp reads, revocation, member removal and device authorization when pluginRoutes is true",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | SqlError.SqlError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope | SqlClient.SqlClient
      > {
        const site = yield* openTrialApp({ pluginRoutes: true })
        yield* foundTrialPrairie(site)
        const challenge = yield* challengeFor
        const danaPrairie = yield* loginWithOrg({
          site,
          email: "dana@example-works.test",
          organizationId: "org_prairie"
        })
        // The model removes a person it knows: this one joins it by email and keeps their membership.
        const joined = yield* callSite({
          site,
          method: "POST",
          path: "/api/v1/people",
          cookie: Cookies.toCookieHeader(danaPrairie),
          jsonBody: { email: "mcp-member@example-works.test", role: "viewer" }
        })
        expect(joined.status).toBe(200)
        yield* site.settled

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
        const unsigned = yield* readFacets({ site })
        expect(unsigned.status).toBe(401)
        const facets = yield* readFacets({ site, bearer: danaToken })
        expect(facets.status).toBe(200)
        const reply = yield* readJson({ schema: S.Unknown, response: facets })
        expect(reply).toMatchObject({ result: { isError: false, structuredContent: { value: { total: 0 } } } })
        const danaList = yield* listItemsCall({ site, bearer: danaToken, id: "dana-1" })
        yield* checkReply({ response: danaList, id: "dana-1", fixture: "empty" })
        for (const request of discovery) {
          const response = yield* callSite({
            site,
            method: inventory.method,
            path: inventory.path,
            bearer: danaToken,
            jsonBody: request
          })
          expect(response.status, diagnostic({ revision: trials[0].revision, fixture: request.method })).toBe(200)
          const body = yield* readJson({ schema: S.Unknown, response })
          for (const trial of trials) {
            const label = diagnostic({ revision: trial.revision, fixture: request.method })
            expect(response.status, label).toBe(200)
            expect(body, label).toMatchObject({ jsonrpc: "2.0", id: request.id })
            if (request.method === "initialize") expect(body, label).toMatchObject({ result: inventory.initialize })
            else checkTool({ body, label })
          }
        }
        for (const tenant of ["prairie", "northline"] as const) {
          const [{ sku, name, unitCost, createdAt }] = rows[tenant]
          yield* itemRowStored({
            organizationId: `org_${tenant}`,
            importId: `imp_${tenant}`,
            member: tenant === "prairie" ? "mem_dana" : "mem_dana_northline",
            sku,
            name,
            category: "Supplies",
            unitCost,
            version: "v1",
            sourcePart: 0,
            at: createdAt
          })
        }

        const consents = yield* callSite({
          site,
          method: "GET",
          path: "/api/auth/oauth2/get-consents",
          cookie: Cookies.toCookieHeader(danaPrairie)
        })
        expect(consents.status).toBe(200)
        const consentRows = yield* readJson({ schema: S.Array(ConsentEntry), response: consents })
        const firstConsent = yield* A.head(consentRows).pipe(Effect.fromOption, Effect.orDie)
        const deletedConsent = yield* callSite({
          site,
          method: "POST",
          path: "/api/auth/oauth2/delete-consent",
          cookie: Cookies.toCookieHeader(danaPrairie),
          jsonBody: { id: firstConsent.id }
        })
        expect(deletedConsent.status).toBe(200)
        const revokedRead = yield* readFacets({ site, bearer: danaToken })
        expect(revokedRead.status).toBe(403)
        const revoked = yield* listItemsCall({ site, bearer: danaToken, id: "dana-revoked" })
        yield* checkReply({ response: revoked, id: "dana-revoked", fixture: "revoked" })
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
        yield* checkReply({ response: prairieOk, id: "m-p-1", fixture: "prairie" })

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
        yield* checkReply({ response: northlineOk, id: "m-n-1", fixture: "northline" })

        const removed = yield* callSite({
          site,
          method: "DELETE",
          path: "/api/v1/people/mem_mcp_prairie",
          cookie: Cookies.toCookieHeader(danaPrairie)
        })
        expect(removed.status).toBe(204)
        yield* site.settled
        const removedRead = yield* readFacets({ site, bearer: prairieToken })
        expect(removedRead.status).toBe(403)
        const removedMcp = yield* listItemsCall({ site, bearer: prairieToken, id: "m-p-2" })
        yield* checkReply({ response: removedMcp, id: "m-p-2", fixture: "removed" })
        const northlineKept = yield* listItemsCall({ site, bearer: northlineToken, id: "m-n-2" })
        yield* checkReply({ response: northlineKept, id: "m-n-2", fixture: "northline" })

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

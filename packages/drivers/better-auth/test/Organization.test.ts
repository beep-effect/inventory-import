/**
 * Exercise the native Better Auth client with a controlled fetch at the HTTP boundary.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import { vi } from "vitest"

import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { makeOrganizationClient } from "@beep/better-auth/Organization"

import { makeBrowserClient } from "../src/internal/browserClient.ts"
import { origin } from "./support/browser.ts"

const clientFor = (customFetchImpl: typeof fetch) => {
  const client = makeBrowserClient({ baseURL: origin, fetchOptions: { customFetchImpl } })
  return makeOrganizationClient(Effect.succeed(({ path, options }) => client.$fetch(path, options)))
}
const organizationId = "active"
const providerId = "example"
const domain = "example.org"
const issuer = "https://login.example.org"
const provider = { providerId, domain, organizationId, domainVerified: false }

it.effect(
  "scopes changes and the provider list to the active organization and accepts a 204 DNS check",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ name: "New name" }))
      .mockResolvedValueOnce(Response.json({ ...provider, oidcConfig: { clientSecret: "fixture" } }))
      .mockResolvedValueOnce(
        Response.json({
          providers: [provider, { ...provider, organizationId: null }, { ...provider, organizationId: "other" }]
        })
      )
      .mockResolvedValueOnce(Response.json({ domainVerificationToken: "dns-value" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    const client = clientFor(request)
    yield* client.rename({ organizationId, name: "New name" })
    const endpoints = {
      clientId: "client",
      authorizationEndpoint: issuer + "/authorize",
      tokenEndpoint: issuer + "/token",
      jwksEndpoint: issuer + "/keys",
      userInfoEndpoint: issuer + "/userinfo"
    }
    const registered = yield* client.register({
      organizationId,
      registration: { providerId, domain, issuer, ...endpoints, clientSecret: Redacted.make("fixture") }
    })
    expect(registered).toBeUndefined()
    const connections = yield* client.list(organizationId)
    expect(A.map(connections, (c) => c.providerId)).toEqual([providerId])
    const proof = yield* client.proof(providerId)
    expect(Redacted.value(proof)).toBe("dns-value")
    yield* client.verify(providerId)
    const requests = A.map(request.mock.calls, (call) => new Request(...call))
    expect(A.map(requests, (r) => new URL(r.url).pathname)).toEqual([
      "/api/auth/organization/update",
      "/api/auth/sso/register",
      "/api/auth/sso/providers",
      "/api/auth/sso/request-domain-verification",
      "/api/auth/sso/verify-domain"
    ])
    const [rename, register, , ask, verify] = requests
    assertDefined(rename)
    assertDefined(register)
    assertDefined(ask)
    assertDefined(verify)
    const renameBody = yield* Effect.promise(() => rename.json())
    expect(renameBody).toEqual({ organizationId, data: { name: "New name" } })
    const registerBody = yield* Effect.promise(() => register.json())
    expect(registerBody).toEqual({
      organizationId,
      domain,
      providerId,
      issuer,
      oidcConfig: { ...endpoints, skipDiscovery: true, pkce: true, clientSecret: "fixture" }
    })
    for (const action of [ask, verify]) {
      const body = yield* Effect.promise(() => action.json())
      expect(body).toEqual({ providerId })
    }
  })
)

it.effect(
  "refuses a missing TXT value and a failed DNS lookup",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Redacted.Redacted<string> | void> {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ code: "DOMAIN_VERIFICATION_FAILED" }, { status: 502 }))
    const client = clientFor(request)
    const proof = yield* Effect.flip(client.proof(providerId))
    assertNone(proof.status)
    const verify = yield* Effect.flip(client.verify(providerId))
    assertSome(verify.status, 502)
  }, Effect.orDie)
)

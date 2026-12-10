/**
 * The mounted MCP route serves the OAuth authorization server and protected resource metadata documents at the site
 * root's `/.well-known/*` paths.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpRouter from "effect/http/HttpRouter"

import { memoryAdapter } from "better-auth/adapters/memory"

import { BetterAuth, loopbackIssuer } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"

import { accessMemory } from "@inventory/access-domain/Access.memory"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { mcpResourceOf } from "@inventory/access-host/McpIssuer"
import type { McpItemSourceShape } from "@inventory/access-host/McpItems"
import { McpItemSource, McpRoute } from "@inventory/access-host/McpItems"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

class AuthorizationMetadata extends S.Opaque<AuthorizationMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    issuer: S.String.pipe(S.annotateKey({ description: "The authorization server issuer" })),
    token_endpoint: S.String.pipe(S.annotateKey({ description: "The OAuth token endpoint" }))
  }).pipe($I.annotate("AuthorizationMetadata", { description: "OAuth authorization server metadata" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class ResourceMetadata extends S.Opaque<ResourceMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    resource: S.String.pipe(S.annotateKey({ description: "The protected MCP resource identifier" }))
  }).pipe($I.annotate("ResourceMetadata", { description: "OAuth protected resource metadata" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

it.effect(
  "serves OAuth authorization server and MCP protected resource metadata through McpRoute",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | S.SchemaError> {
    const publicUrl = yield* S.decodeEffect(PublicUrl)(new URL(loopbackIssuer))
    const auth = BetterAuth.layer(
      BetterAuthSettings.make({ production: false, secret: O.some(secret), publicUrl: O.some(publicUrl) }),
      ({ baseURL, issuer, secret: resolvedSecret }) =>
        composeAuth({
          rules: authOptions({
            ...choices,
            baseURL,
            database: memoryAdapter({
              user: [],
              account: [],
              session: [],
              verification: [],
              organization: [],
              member: [],
              jwks: [],
              oauthClient: [],
              oauthResource: [],
              oauthClientResource: [],
              oauthClientAssertion: [],
              oauthConsent: [],
              oauthAccessToken: [],
              oauthRefreshToken: [],
              deviceCode: []
            }),
            secret: resolvedSecret,
            rateLimit: false
          }),
          store: AuthStore.Enum.D1,
          declared: authPlugins({
            challenge: O.none(),
            usernames: O.none(),
            signInCodes: O.none(),
            directory: O.none(),
            passkeySite: O.none(),
            issuer
          })
        })
    )
    const items = Layer.sync(McpItemSource, () => {
      const list: McpItemSourceShape["list"] = Effect.fn("McpItemSource.list")(() => Effect.succeed([]))
      return McpItemSource.of({ list })
    })
    const mounted = McpRoute.pipe(
      Layer.provide(auth),
      Layer.provide(accessMemory({ accounts: [], memberships: [] })),
      Layer.provide(items)
    )
    yield* Effect.acquireUseRelease(
      Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
      Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<void, AuthCallFailed | S.SchemaError> {
        const authorizationResponse = yield* Effect.tryPromise({
          try: () =>
            handler(
              new Request(`${loopbackIssuer}/.well-known/oauth-authorization-server`, {
                headers: { origin: loopbackIssuer }
              })
            ),
          catch: rejectedAuthCall
        })
        expect(authorizationResponse.status).toBe(200)
        const authorizationRaw = yield* Effect.tryPromise({
          try: () => authorizationResponse.json(),
          catch: rejectedAuthCall
        })
        const authorization = yield* AuthorizationMetadata.decodeUnknownEffect(authorizationRaw)
        expect(authorization.issuer).toBe(loopbackIssuer)
        expect(authorization.token_endpoint).toBe(`${loopbackIssuer}/api/auth/oauth2/token`)

        for (const path of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
          const response = yield* Effect.tryPromise({
            try: () => handler(new Request(`${loopbackIssuer}${path}`, { headers: { origin: loopbackIssuer } })),
            catch: rejectedAuthCall
          })
          expect(response.status).toBe(200)
          const raw = yield* Effect.tryPromise({
            try: () => response.json(),
            catch: rejectedAuthCall
          })
          const metadata = yield* ResourceMetadata.decodeUnknownEffect(raw)
          expect(metadata.resource).toBe(mcpResourceOf(loopbackIssuer))
        }
      }),
      ({ dispose }) => Effect.promise(() => dispose())
    )
  })
)

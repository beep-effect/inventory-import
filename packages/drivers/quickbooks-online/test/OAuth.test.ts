/**
 * OAuth 2.0 lifecycle tests: consent, denial, state mismatch and replay, code exchange, expiry, concurrent refresh with rotation, revoke, reconnect, two-tenant two-environment isolation and credential redaction.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as TestClock from "effect/testing/TestClock"

import type { ResolvedCredentials } from "@beep/quickbooks-online/Config"
import {
  ConnectionKey,
  PRODUCTION_API_BASE_URL,
  QUICKBOOKS_ACCOUNTING_SCOPE,
  QuickBooksConnection,
  QuickBooksEnvironment,
  QuickBooksOAuthConfig,
  RealmId,
  SANDBOX_API_BASE_URL,
  TenantId
} from "@beep/quickbooks-online/Config"
import { QuickBooksConnectionStore, QuickBooksConnectionStoreMemory } from "@beep/quickbooks-online/Credentials"
import type { QuickBooksApiError, QuickBooksOAuthError } from "@beep/quickbooks-online/Errors"
import {
  OAuthFailureKind,
  QuickBooksAuthError,
  QuickBooksReconnectRequired,
  ReconnectReason
} from "@beep/quickbooks-online/Errors"
import type { QuickBooksEntityEnvelope } from "@beep/quickbooks-online/Model"
import type { VerifiedCallback } from "@beep/quickbooks-online/OAuth"
import {
  OAuthCallbackParams,
  QuickBooksCredentialsFromOAuth,
  QuickBooksOAuth,
  QuickBooksOAuthLive,
  QuickBooksOAuthStateStoreMemory,
  parseCallbackUrl
} from "@beep/quickbooks-online/OAuth"
import { readCompanyInfo } from "@beep/quickbooks-online/Operations"
import { QuickBooksProtocolLive } from "@beep/quickbooks-online/Protocol"
import { QuickBooksRetryNone } from "@beep/quickbooks-online/Retry"
import { fakeHttpClientLayer } from "@beep/quickbooks-online/TestLayer"
import { UnknownValue } from "@beep/schema/Wire"

import { jsonResponse, jsonStatusResponse, withLayer } from "./support/testHelpers.ts"

const SEEDED_CLIENT_ID = "SEEDED-CLIENT-ID-9911"
const SEEDED_CLIENT_SECRET = "SEEDED-CLIENT-SECRET-8822"
const SEEDED_AUTH_CODE = "SEEDED-AUTH-CODE-7733"
const SEEDED_ACCESS_1 = "SEEDED-ACCESS-TOKEN-1111"
const SEEDED_REFRESH_1 = "SEEDED-REFRESH-TOKEN-2222"
const SEEDED_ACCESS_2 = "SEEDED-ACCESS-TOKEN-3333"
const SEEDED_REFRESH_2 = "SEEDED-REFRESH-TOKEN-4444"

const makeOAuthConfig = (environment: QuickBooksEnvironment): QuickBooksOAuthConfig =>
  QuickBooksOAuthConfig.make({
    environment,
    clientId: Redacted.make(SEEDED_CLIENT_ID),
    clientSecret: Redacted.make(SEEDED_CLIENT_SECRET),
    redirectUri: "https://app.example.test/oauth/qbo/callback"
  })

describe("QuickBooks Online OAuth 2.0 lifecycle", () => {
  it.effect(
    "covers consent URL, denial, state mismatch, expiry, replay, invalid realmId and code exchange",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | QuickBooksOAuthError | OAuthCallbackParams | VerifiedCallback
    > {
      const tokenCalls: Array<{ readonly url: string; readonly auth: O.Option<string> }> = []
      const httpLayer = fakeHttpClientLayer((request) => {
        tokenCalls.push({
          url: request.url,
          auth: O.fromNullishOr(request.headers.authorization)
        })
        return jsonResponse({
          body: {
            token_type: "bearer",
            access_token: SEEDED_ACCESS_1,
            refresh_token: SEEDED_REFRESH_1,
            expires_in: 3600,
            x_refresh_token_expires_in: 8726400
          },
          headers: R.singleton("intuit_tid", "tid-exchange-1")
        })
      })

      const config = makeOAuthConfig(QuickBooksEnvironment.Enum.Sandbox)
      const layer = QuickBooksOAuthLive(config).pipe(
        Layer.provideMerge(Layer.mergeAll(httpLayer, QuickBooksConnectionStoreMemory, QuickBooksOAuthStateStoreMemory))
      )

      yield* withLayer(
        Effect.gen(function* () {
          const oauth = yield* QuickBooksOAuth
          const tenant = TenantId.make("tenant-alpha")

          const started = yield* oauth.startAuthorization({ tenantId: tenant, ttlSeconds: 300 })
          const authUrl = new URL(started.authorizationUrl)
          expect(`${authUrl.origin}${authUrl.pathname}`).toBe("https://appcenter.intuit.com/connect/oauth2")
          expect(authUrl.searchParams.get("scope")).toBe(QUICKBOOKS_ACCOUNTING_SCOPE)
          expect(authUrl.searchParams.get("state")).toBe(started.state)
          expect(authUrl.searchParams.get("redirect_uri")).toBe(config.redirectUri)

          const deniedStart = yield* oauth.startAuthorization({ tenantId: tenant })
          const deniedErr = yield* oauth
            .handleCallback({
              tenantId: tenant,
              redirectUri: config.redirectUri,
              params: OAuthCallbackParams.make({
                state: O.some(deniedStart.state),
                error: O.some("access_denied"),
                errorDescription: O.some("User clicked cancel")
              })
            })
            .pipe(Effect.flip)
          expect(deniedErr.kind).toBe(OAuthFailureKind.Enum.AccessDenied)

          const mismatchErr = yield* oauth
            .handleCallback({
              tenantId: tenant,
              redirectUri: config.redirectUri,
              params: OAuthCallbackParams.make({
                state: O.some("unknown-state"),
                code: O.some(Redacted.make(SEEDED_AUTH_CODE)),
                realmId: O.some("1234567890")
              })
            })
            .pipe(Effect.flip)
          expect(mismatchErr.kind).toBe(OAuthFailureKind.Enum.StateMismatch)

          const wrongTenantStart = yield* oauth.startAuthorization({ tenantId: tenant })
          const wrongTenantErr = yield* oauth
            .handleCallback({
              tenantId: TenantId.make("tenant-other"),
              redirectUri: config.redirectUri,
              params: OAuthCallbackParams.make({
                state: O.some(wrongTenantStart.state),
                code: O.some(Redacted.make(SEEDED_AUTH_CODE)),
                realmId: O.some("1234567890")
              })
            })
            .pipe(Effect.flip)
          expect(wrongTenantErr.kind).toBe(OAuthFailureKind.Enum.StateMismatch)

          const expStart = yield* oauth.startAuthorization({ tenantId: tenant, ttlSeconds: 60 })
          yield* TestClock.adjust(Duration.seconds(61))
          const expErr = yield* oauth
            .handleCallback({
              tenantId: tenant,
              redirectUri: config.redirectUri,
              params: OAuthCallbackParams.make({
                state: O.some(expStart.state),
                code: O.some(Redacted.make(SEEDED_AUTH_CODE)),
                realmId: O.some("1234567890")
              })
            })
            .pipe(Effect.flip)
          expect(expErr.kind).toBe(OAuthFailureKind.Enum.StateExpired)

          const badRealmStart = yield* oauth.startAuthorization({ tenantId: tenant })
          const badRealmErr = yield* oauth
            .handleCallback({
              tenantId: tenant,
              redirectUri: config.redirectUri,
              params: OAuthCallbackParams.make({
                state: O.some(badRealmStart.state),
                code: O.some(Redacted.make(SEEDED_AUTH_CODE)),
                realmId: O.some("not-numeric")
              })
            })
            .pipe(Effect.flip)
          expect(badRealmErr.kind).toBe(OAuthFailureKind.Enum.InvalidRealmId)

          const validStart = yield* oauth.startAuthorization({ tenantId: tenant })
          const parsedParams = yield* Effect.fromOption(
            parseCallbackUrl(
              `https://app.example.test/oauth/qbo/callback?code=${SEEDED_AUTH_CODE}&state=${validStart.state}&realmId=9130350000001234`
            )
          )
          const verified = yield* oauth.handleCallback({
            tenantId: tenant,
            redirectUri: config.redirectUri,
            params: parsedParams
          })
          expect(verified.realmId).toBe(RealmId.make("9130350000001234"))

          const replayErr = yield* oauth
            .handleCallback({
              tenantId: tenant,
              redirectUri: config.redirectUri,
              params: parsedParams
            })
            .pipe(Effect.flip)
          expect(replayErr.kind).toBe(OAuthFailureKind.Enum.StateReplayed)

          const connection = yield* oauth.exchangeCode(verified)
          expect(tokenCalls.length).toBe(1)
          const firstCall = yield* Effect.fromOption(A.head(tokenCalls))
          const firstAuth = yield* Effect.fromOption(firstCall.auth)
          expect(firstCall.url).toBe("https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer")
          expect(Str.startsWith("Basic ")(firstAuth)).toBe(true)
          expect(Redacted.value(connection.accessToken)).toBe(SEEDED_ACCESS_1)
          expect(Redacted.value(connection.refreshToken)).toBe(SEEDED_REFRESH_1)
          expect(connection.version).toBe(1)
        }),
        layer
      )
    })
  )

  it.effect(
    "coalesces concurrent refreshes with atomic token rotation and surfaces revoked grants as reconnect required",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | QuickBooksOAuthError | QuickBooksReconnectRequired | ResolvedCredentials
    > {
      const refreshCounter = yield* Ref.make(0)
      const revokedRef = yield* Ref.make(false)

      const httpLayer = fakeHttpClientLayer(
        Effect.fnUntraced(function* (request): Effect.fn.Return<Response> {
          if (Str.includes("/tokens/revoke")(request.url)) {
            return new Response("", { status: 200, headers: R.singleton("intuit_tid", "tid-revoke") })
          }
          const isRevoked = yield* Ref.get(revokedRef)
          if (isRevoked) {
            return yield* jsonStatusResponse({
              body: { error: "invalid_grant", error_description: "Refresh token revoked" },
              status: 400,
              headers: R.singleton("intuit_tid", "tid-revoked")
            })
          }
          yield* Ref.update(refreshCounter, Num.increment)
          return yield* jsonResponse({
            body: {
              token_type: "bearer",
              access_token: SEEDED_ACCESS_2,
              refresh_token: SEEDED_REFRESH_2,
              expires_in: 3600,
              x_refresh_token_expires_in: 8726400
            },
            headers: R.singleton("intuit_tid", "tid-refresh-1")
          })
        })
      )

      const config = makeOAuthConfig(QuickBooksEnvironment.Enum.Sandbox)
      const layer = QuickBooksOAuthLive(config).pipe(
        Layer.provideMerge(Layer.mergeAll(httpLayer, QuickBooksConnectionStoreMemory, QuickBooksOAuthStateStoreMemory))
      )

      yield* withLayer(
        Effect.gen(function* () {
          const oauth = yield* QuickBooksOAuth
          const store = yield* QuickBooksConnectionStore
          const nowMillis = yield* Clock.currentTimeMillis
          const now = DateTime.makeUnsafe(nowMillis)
          const key = ConnectionKey.make({
            environment: QuickBooksEnvironment.Enum.Sandbox,
            tenantId: TenantId.make("tenant-concurrent"),
            realmId: RealmId.make("9130350000005555")
          })
          yield* store.put(
            QuickBooksConnection.make({
              key,
              accessToken: Redacted.make(SEEDED_ACCESS_1),
              refreshToken: Redacted.make(SEEDED_REFRESH_1),
              accessTokenExpiresAt: DateTime.subtract(now, { seconds: 10 }),
              refreshTokenExpiresAt: DateTime.add(now, { days: 30 })
            })
          )

          const results = yield* Effect.all(A.replicate(oauth.resolveValidCredentials(key), 8), {
            concurrency: "unbounded"
          })
          const refreshes = yield* Ref.get(refreshCounter)
          expect(refreshes).toBe(1)
          for (const creds of results) {
            expect(Redacted.value(creds.accessToken)).toBe(SEEDED_ACCESS_2)
          }
          const storedOption = yield* store.get(key)
          const storedAfter = yield* Effect.fromOption(storedOption)
          expect(Redacted.value(storedAfter.refreshToken)).toBe(SEEDED_REFRESH_2)
          expect(storedAfter.version).toBe(2)

          yield* TestClock.adjust(Duration.seconds(3700))
          yield* Ref.set(revokedRef, true)
          const reconnectErr = yield* oauth.resolveValidCredentials(key).pipe(Effect.flip)
          assertTrue(QuickBooksReconnectRequired.is(reconnectErr))
          expect(reconnectErr.reason).toBe(ReconnectReason.Enum.RefreshTokenRevoked)

          const secondErr = yield* oauth.resolveValidCredentials(key).pipe(Effect.flip)
          assertTrue(QuickBooksReconnectRequired.is(secondErr))
          expect(secondErr.reason).toBe(ReconnectReason.Enum.ConnectionRevoked)

          yield* oauth.revokeConnection(key)
          const afterRevoke = yield* store.get(key)
          assertNone(afterRevoke)
        }),
        layer
      )
    })
  )

  it.effect(
    "isolates two tenants across Sandbox and Production environments and keeps credentials out of spans and errors",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | QuickBooksApiError | QuickBooksEntityEnvelope
    > {
      const observedRequests: Array<{ readonly url: string; readonly auth: O.Option<string> }> = []
      const capturedSpans: Array<Tracer.Span> = []

      const recordingTracer = Tracer.make({
        span: (options) => {
          const span = Tracer.nativeTracer.span(options)
          capturedSpans.push(span)
          return span
        }
      })

      const httpLayer = fakeHttpClientLayer((request) => {
        observedRequests.push({
          url: request.url,
          auth: O.fromNullishOr(request.headers.authorization)
        })
        if (Str.includes("9130350000009999")(request.url)) {
          return jsonStatusResponse({
            body: {
              Fault: {
                type: "AuthenticationFault",
                Error: [{ code: "100", Message: "General Authentication Error" }]
              }
            },
            status: 401,
            headers: R.singleton("intuit_tid", "tid-auth-401")
          })
        }
        return jsonResponse({
          body: {
            CompanyInfo: { Id: "1", SyncToken: "0", CompanyName: "Isolated Co" },
            time: "2026-12-09T00:00:00Z"
          },
          headers: R.singleton("intuit_tid", "tid-iso")
        })
      })

      const storeLayer = QuickBooksConnectionStoreMemory
      const stateLayer = QuickBooksOAuthStateStoreMemory

      const sandboxOAuthLayer = QuickBooksOAuthLive(makeOAuthConfig(QuickBooksEnvironment.Enum.Sandbox)).pipe(
        Layer.provide(Layer.mergeAll(httpLayer, storeLayer, stateLayer))
      )
      const prodOAuthLayer = QuickBooksOAuthLive(makeOAuthConfig(QuickBooksEnvironment.Enum.Production)).pipe(
        Layer.provide(Layer.mergeAll(httpLayer, storeLayer, stateLayer))
      )

      const nowMillis = yield* Clock.currentTimeMillis
      const now = DateTime.makeUnsafe(nowMillis)
      const keyT1Sandbox = ConnectionKey.make({
        environment: QuickBooksEnvironment.Enum.Sandbox,
        tenantId: TenantId.make("tenant-one"),
        realmId: RealmId.make("9130350000001001")
      })
      const keyT1Prod = ConnectionKey.make({
        environment: QuickBooksEnvironment.Enum.Production,
        tenantId: TenantId.make("tenant-one"),
        realmId: RealmId.make("9130350000001001")
      })
      const keyT2Sandbox = ConnectionKey.make({
        environment: QuickBooksEnvironment.Enum.Sandbox,
        tenantId: TenantId.make("tenant-two"),
        realmId: RealmId.make("9130350000009999")
      })

      const tokenT1Sandbox = "SECRET-T1-SANDBOX-TOKEN"
      const tokenT1Prod = "SECRET-T1-PROD-TOKEN"
      const tokenT2Sandbox = "SECRET-T2-SANDBOX-TOKEN"

      const program = Effect.gen(function* () {
        const store = yield* QuickBooksConnectionStore
        yield* store.put(
          QuickBooksConnection.make({
            key: keyT1Sandbox,
            accessToken: Redacted.make(tokenT1Sandbox),
            refreshToken: Redacted.make("SECRET-REFRESH-A"),
            accessTokenExpiresAt: DateTime.add(now, { hours: 1 }),
            refreshTokenExpiresAt: DateTime.add(now, { days: 30 })
          })
        )
        yield* store.put(
          QuickBooksConnection.make({
            key: keyT1Prod,
            accessToken: Redacted.make(tokenT1Prod),
            refreshToken: Redacted.make("SECRET-REFRESH-B"),
            accessTokenExpiresAt: DateTime.add(now, { hours: 1 }),
            refreshTokenExpiresAt: DateTime.add(now, { days: 30 })
          })
        )
        yield* store.put(
          QuickBooksConnection.make({
            key: keyT2Sandbox,
            accessToken: Redacted.make(tokenT2Sandbox),
            refreshToken: Redacted.make("SECRET-REFRESH-C"),
            accessTokenExpiresAt: DateTime.add(now, { hours: 1 }),
            refreshTokenExpiresAt: DateTime.add(now, { days: 30 })
          })
        )

        const callWith = (input: {
          readonly key: ConnectionKey
          readonly oauthLayer: Layer.Layer<QuickBooksOAuth>
        }) => {
          const credsLayer = QuickBooksCredentialsFromOAuth(input.key).pipe(Layer.provide(input.oauthLayer))
          const protoLayer = QuickBooksProtocolLive.pipe(
            Layer.provide(Layer.mergeAll(httpLayer, credsLayer, QuickBooksRetryNone))
          )
          return withLayer(readCompanyInfo(), protoLayer)
        }

        const r1 = yield* callWith({ key: keyT1Sandbox, oauthLayer: sandboxOAuthLayer })
        const r2 = yield* callWith({ key: keyT1Prod, oauthLayer: prodOAuthLayer })
        const err3 = yield* callWith({ key: keyT2Sandbox, oauthLayer: sandboxOAuthLayer }).pipe(Effect.flip)

        expect(r1.envelopeKey).toBe("CompanyInfo")
        expect(r2.envelopeKey).toBe("CompanyInfo")
        assertTrue(QuickBooksAuthError.is(err3))

        const req0 = yield* Effect.fromOption(A.get(observedRequests, 0))
        const req1 = yield* Effect.fromOption(A.get(observedRequests, 1))
        const req2 = yield* Effect.fromOption(A.get(observedRequests, 2))
        const auth0 = yield* Effect.fromOption(req0.auth)
        const auth1 = yield* Effect.fromOption(req1.auth)
        const auth2 = yield* Effect.fromOption(req2.auth)
        expect(Str.startsWith(`${SANDBOX_API_BASE_URL}/v3/company/9130350000001001`)(req0.url)).toBe(true)
        expect(auth0).toBe(`Bearer ${tokenT1Sandbox}`)
        expect(Str.startsWith(`${PRODUCTION_API_BASE_URL}/v3/company/9130350000001001`)(req1.url)).toBe(true)
        expect(auth1).toBe(`Bearer ${tokenT1Prod}`)
        expect(Str.startsWith(`${SANDBOX_API_BASE_URL}/v3/company/9130350000009999`)(req2.url)).toBe(true)
        expect(auth2).toBe(`Bearer ${tokenT2Sandbox}`)

        const spanDump = A.map(capturedSpans, (span) => ({
          name: span.name,
          attributes: R.fromEntries(span.attributes.entries())
        }))
        const serializedSpans = yield* UnknownValue.FromJson.encodeEffect(spanDump).pipe(Effect.orElseSucceed(() => ""))
        const serializedError = yield* UnknownValue.FromJson.encodeEffect(err3).pipe(Effect.orElseSucceed(() => ""))
        const seededSecrets = [
          SEEDED_CLIENT_ID,
          SEEDED_CLIENT_SECRET,
          SEEDED_AUTH_CODE,
          tokenT1Sandbox,
          tokenT1Prod,
          tokenT2Sandbox,
          "SECRET-REFRESH-A",
          "SECRET-REFRESH-B",
          "SECRET-REFRESH-C"
        ]
        for (const secret of seededSecrets) {
          expect(serializedSpans).not.toContain(secret)
          expect(serializedError).not.toContain(secret)
        }
      })

      yield* withLayer(program, storeLayer).pipe(Effect.withTracer(recordingTracer))
    })
  )
})

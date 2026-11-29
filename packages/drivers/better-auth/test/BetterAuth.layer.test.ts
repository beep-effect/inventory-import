/**
 * The driver's built options, diagnostic failure boundary, and the attributes on its real request spans.
 *
 * @packageDocumentation
 */
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"
import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Tracer from "effect/Tracer"
import * as HttpRouter from "effect/http/HttpRouter"
import { authServer, authServerOptions, origin } from "./support/browser.ts"

const spans: Array<Tracer.NativeSpan> = []
const recording = Layer.succeed(
  Tracer.Tracer,
  Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })
)

const warnings: Array<unknown> = []
const warningLog = Logger.layer([
  Logger.make(({ logLevel, message }) => {
    if (logLevel === "Warn") warnings.push(message)
  })
])

const generatedKeys: Array<Redacted.Redacted<string>> = []
const development = BetterAuth.layer(BetterAuthSettings.make({ production: false }), ({ secret }) => {
  generatedKeys.push(Redacted.make(secret))
  return { ...authServerOptions(), secret }
})

const handleSpans = () => A.filter(spans, (span) => span.name === "BetterAuth.handle")

layer(development.pipe(Layer.provideMerge(Layer.merge(recording, warningLog))))("development auth", (it) => {
  it.effect("generates one 32-byte signing key and warns once, across repeated requests", () =>
    Effect.gen(function* () {
      const auth = yield* BetterAuth
      yield* auth.handle(new Request(`${origin}/api/auth/ok`))
      yield* auth.handle(new Request(`${origin}/api/auth/ok`))
      expect(warnings).toEqual([
        ["BETTER_AUTH_SECRET is not set: using a random one, so sessions end when the server restarts."]
      ])
      expect(generatedKeys).toHaveLength(1)
      const key = A.head(generatedKeys).pipe(O.getOrThrow, Redacted.value)
      const bytes = yield* S.decodeEffect(S.Uint8ArrayFromBase64)(key)
      expect(bytes).toHaveLength(32)
      const generation = A.filter(spans, (span) => span.name === "BetterAuth.ephemeralSecret")
      expect(generation).toHaveLength(1)
      expect(Formatter.format(A.map(generation, (span) => [...span.attributes]))).not.toContain(key)
    })
  )

  it.effect("records only known route templates without changing the handler responses", () =>
    Effect.gen(function* () {
      const auth = yield* BetterAuth
      const direct = authServer()
      const queryMarker = "synthetic-query-marker"
      const cookieMarker = "synthetic-cookie-marker"
      const bodyMarker = "synthetic-body-marker"
      const tokenMarker = "synthetic-reset-token"
      const unknownMarker = "synthetic-unmatched-path"
      const body = yield* S.encodeEffect(S.fromJsonString(S.Json))({
        email: `${bodyMarker}@example.test`,
        password: "synthetic-password"
      })
      const samples = [
        {
          endpoint: "/sign-in/email",
          request: new Request(`${origin}/api/auth/sign-in/email?probe=${queryMarker}`, {
            method: "POST",
            headers: { "content-type": "application/json", cookie: `probe=${cookieMarker}` },
            body
          })
        },
        {
          endpoint: "/reset-password/:token",
          request: new Request(`${origin}/api/auth/reset-password/${tokenMarker}?callbackURL=${origin}/reset`)
        },
        { endpoint: "unknown", request: new Request(`${origin}/api/auth/${unknownMarker}`) }
      ]
      for (const { endpoint, request } of samples) {
        const baseline = yield* Effect.tryPromise({
          try: () => direct.handler(request.clone()),
          catch: (cause) => BetterAuthError.make({ operation: "handle", cause })
        })
        const response = yield* auth.handle(request)
        expect(response.status).toBe(baseline.status)
        expect(response.headers.get("location")).toBe(baseline.headers.get("location"))
        const payload = yield* Effect.tryPromise({
          try: () => response.text(),
          catch: (cause) => BetterAuthError.make({ operation: "handle", cause })
        })
        const directPayload = yield* Effect.tryPromise({
          try: () => baseline.text(),
          catch: (cause) => BetterAuthError.make({ operation: "handle", cause })
        })
        expect(payload).toBe(directPayload)
        const span = A.last(handleSpans()).pipe(O.getOrThrow)
        expect(span.attributes.get("auth.endpoint")).toBe(endpoint)
        expect(span.attributes.get("http.method")).toBe(request.method)
        expect(span.attributes.get("http.status")).toBe(response.status)
        const attributes = Formatter.format([...span.attributes])
        for (const marker of [
          queryMarker,
          cookieMarker,
          bodyMarker,
          tokenMarker,
          unknownMarker,
          "synthetic-password"
        ]) {
          expect(attributes).not.toContain(marker)
        }
      }
    })
  )
})

const configured = Redacted.make("a-configured-test-key-for-better-auth")
const settings = BetterAuthSettings.make({
  production: true,
  publicUrl: PublicUrl.makeOption(new URL(origin)),
  secret: O.some(configured)
})
const production = BetterAuth.layer(settings, ({ baseURL, secureCookies, secret }) => {
  assertSome(baseURL, origin)
  expect(secureCookies).toBe(false)
  expect(secret).toBe(Redacted.value(configured))
  return { ...authServerOptions(), baseURL: baseURL.value, secret, advanced: { useSecureCookies: secureCookies } }
})

layer(production)("production auth on an explicit HTTP origin", (it) => {
  it.effect("passes the configured origin and key through and disables Secure cookies", () =>
    Effect.gen(function* () {
      const auth = yield* BetterAuth
      assertSome(auth.publicOrigin, origin)
    })
  )
})

const syntheticFailure = new Error("synthetic-auth-diagnostic")
const failingAuth = BetterAuth.layer(settings, ({ secret }) => {
  const options = authServerOptions()
  return {
    ...options,
    secret,
    plugins: [
      ...options.plugins,
      {
        id: "failing-request",
        onRequest: () => {
          throw syntheticFailure
        }
      }
    ]
  }
})

layer(failingAuth)("auth failures", (it) => {
  it.effect("preserves the original failure and its stack in diagnostics", () =>
    Effect.gen(function* () {
      const auth = yield* BetterAuth
      const error = yield* Effect.flip(auth.handle(new Request(`${origin}/api/auth/ok`)))
      expect(error.operation).toBe("handle")
      expect(error.cause).toBe(syntheticFailure)
      const encoded = yield* S.encodeEffect(BetterAuthError)(error)
      expect(encoded.cause).toMatchObject({ stack: syntheticFailure.stack })
    })
  )
})

describe("the mounted auth route", () => {
  const mounted = BetterAuth.route({ basePath: "/api/auth", guard: () => Effect.succeedNone }).pipe(
    Layer.provide(failingAuth)
  )
  it.effect("answers a server failure with a generic 500", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
      ({ handler }) =>
        Effect.gen(function* () {
          const response = yield* Effect.tryPromise({
            try: () => handler(new Request(`${origin}/api/auth/ok`)),
            catch: (cause) => BetterAuthError.make({ operation: "handle", cause })
          })
          expect(response.status).toBe(500)
          const body = yield* Effect.tryPromise({
            try: () => response.text(),
            catch: (cause) => BetterAuthError.make({ operation: "handle", cause })
          })
          expect(body).toBe("")
        }),
      ({ dispose }) => Effect.promise(() => dispose())
    )
  )
})

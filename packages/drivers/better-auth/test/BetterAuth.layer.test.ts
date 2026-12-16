/**
 * The driver's built options, diagnostic failure boundary, and the attributes on its real request spans.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as HttpRouter from "effect/http/HttpRouter"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestConsole from "effect/testing/TestConsole"

import type { DatabaseService as DatabaseShape } from "@alchemy.run/better-auth/Database"
import { Database } from "@alchemy.run/better-auth/Database"
import { Memory } from "@alchemy.run/better-auth/Memory"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { betterAuth } from "better-auth"
import { createAuthEndpoint } from "better-auth/api"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"
import { BetterAuthApiError, BetterAuthConfigError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import {
  AuthOrganizationId,
  AuthSession,
  AuthSessionAnswer,
  AuthUserId,
  authSessionOf
} from "@beep/better-auth/BetterAuthSession"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"
import { Credentials } from "@beep/better-auth/ClientSchema"
import { hook } from "@beep/better-auth/Hooks"
import { UnknownValue } from "@beep/schema/Wire"
import { throwInTest } from "@beep/test-throw"

import { $I } from "../src/internal/identity.ts"
import { minimumSecretLength } from "../src/internal/signingSecret.ts"
import { authLayerOptions, authServerOptions, origin } from "./support/browser.ts"

const spans: Array<Tracer.NativeSpan> = []
const recording = (target: Array<Tracer.NativeSpan>) =>
  Layer.succeed(
    Tracer.Tracer,
    Tracer.make({
      span: (options) => {
        const span = new Tracer.NativeSpan(options)
        target.push(span)
        return span
      }
    })
  )

/** A warning as `Logger.consoleStructured` writes it to the console: one object, its message as data. */
class LoggedWarning extends S.Opaque<LoggedWarning, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Better Auth log level.
    level: S.Literal("WARN").pipe(S.annotateKey({ description: "The level the structured logger names" })),
    message: S.Unknown.pipe(S.annotateKey({ description: "What was logged" }))
  }).pipe($I.annotate("LoggedWarning", { description: "A warning the structured logger wrote" }))
) {
  static readonly is = S.is(this)
}

/** The structured logger in place of the default one, writing to the test's console (`TestConsole`). */
const structuredLogs = Logger.layer([Logger.consoleStructured, Logger.tracerLogger])

/** What each warning the test's console holds said, in order: the layer's own included, since it is built there. */
const warned = Effect.map(TestConsole.logLines, (lines) =>
  A.map(A.filter(lines, LoggedWarning.is), (warning) => warning.message)
)

const generatedKeys: Array<Redacted.Redacted<string>> = []
const oversizedTemplate = `/synthetic-${Str.repeat(191)("x")}`
const developmentOptions = () => {
  const options = authServerOptions()
  return {
    ...options,
    plugins: [
      ...options.plugins,
      {
        id: "trace-routes",
        endpoints: {
          serverFailure: createAuthEndpoint("/synthetic-server-failure", { method: "GET" }, ({ json, setStatus }) => {
            setStatus(500)
            return json({ ok: false })
          }),
          longRoute: createAuthEndpoint(oversizedTemplate, { method: "GET" }, ({ json }) => json({ ok: true })),
          serverOnly: createAuthEndpoint(
            "/synthetic-server-only",
            { method: "GET", metadata: { SERVER_ONLY: true } },
            ({ json }) => json({ ok: true })
          )
        }
      }
    ]
  }
}
const development = BetterAuth.layer(BetterAuthSettings.make({ production: false }), ({ secret }) => {
  expect(Formatter.format({ secret })).toContain("<redacted>")
  generatedKeys.push(secret)
  return Struct.omit(developmentOptions(), ["database", "secret"])
}).pipe(Layer.provide(Memory()))

const namedSpans: {
  (name: string): (recorded: ReadonlyArray<Tracer.NativeSpan>) => Array<Tracer.NativeSpan>
  (recorded: ReadonlyArray<Tracer.NativeSpan>, name: string): Array<Tracer.NativeSpan>
} = dual(2, (recorded: ReadonlyArray<Tracer.NativeSpan>, name: string) =>
  A.filter(recorded, (span) => span.name === name)
)

const extensionMethod = "PROPFIND"

const assertRequestTrace = Effect.fnUntraced(function* ({
  auth,
  direct,
  recorded,
  endpoint,
  request,
  markers
}: {
  readonly auth: BetterAuthShape
  readonly direct: Pick<ReturnType<typeof betterAuth>, "handler">
  readonly recorded: ReadonlyArray<Tracer.NativeSpan>
  readonly endpoint: string
  readonly request: Request
  readonly markers: ReadonlyArray<string>
}): Effect.fn.Return<number, BetterAuthError> {
  const count = A.length(namedSpans(recorded, "BetterAuth.handle"))
  const baseline = yield* Effect.tryPromise({
    try: () => direct.handler(request.clone()),
    catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
  })
  const response = yield* auth.handle(request)
  expect(response.status).toBe(baseline.status)
  expect(response.headers.get("location")).toBe(baseline.headers.get("location"))
  const payload = yield* Effect.tryPromise({
    try: () => response.text(),
    catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
  })
  const directPayload = yield* Effect.tryPromise({
    try: () => baseline.text(),
    catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
  })
  expect(payload).toBe(directPayload)
  const span = A.get(namedSpans(recorded, "BetterAuth.handle"), count)
  assertTrue(O.isSome(span), `Expected a handler span for ${request.method} ${new URL(request.url).pathname}`)
  const method = request.method === extensionMethod ? "OTHER" : request.method
  expect(span.value.attributes.get("auth.endpoint")).toBe(endpoint)
  expect(span.value.attributes.get("http.request.method")).toBe(method)
  expect(span.value.attributes.get("http.response.status_code")).toBe(response.status)
  const outcome = response.status >= 500 ? "Defect" : response.status >= 400 ? "Refused" : "Ok"
  expect(span.value.attributes.get("app.outcome")).toBe(outcome)
  // A write (a sign-in, a sign-up, a sign-out) is said once, by the endpoint's template and the status; a read
  // writes no line.
  const lines = A.map(span.value.events, ([words, , annotations]) => [words, annotations])
  if (request.method === "GET") expect(lines).toEqual([])
  else
    expect(lines).toMatchObject([
      [
        "Auth request answered",
        {
          "auth.endpoint": endpoint,
          "http.request.method": method,
          "http.response.status_code": response.status,
          "app.outcome": outcome
        }
      ]
    ])
  const attributes = Formatter.format([[...span.value.attributes], lines])
  for (const marker of markers) expect(attributes).not.toContain(marker)
  return response.status
})

layer(development.pipe(Layer.provideMerge(Layer.merge(recording(spans), structuredLogs))))("development auth", (it) => {
  it.effect(
    "generates one 32-byte signing key and warns once, across repeated requests",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | S.SchemaError, BetterAuth> {
      const auth = yield* BetterAuth
      yield* auth.handle(new Request(`${origin}/api/auth/ok`))
      yield* auth.handle(new Request(`${origin}/api/auth/ok`))
      const warnings = yield* warned
      expect(warnings).toEqual([
        "BETTER_AUTH_SECRET is not set: using a random one, so sessions end when the server restarts."
      ])
      expect(generatedKeys).toHaveLength(1)
      const generated = A.head(generatedKeys)
      assertTrue(O.isSome(generated), "Development auth should generate a signing key")
      const key = Redacted.value(generated.value)
      const bytes = yield* S.decodeEffect(S.Uint8ArrayFromBase64)(key)
      expect(bytes).toHaveLength(32)
      expect(namedSpans(spans, "BetterAuth.layer")).toHaveLength(1)
      const generation = namedSpans(spans, "BetterAuth.ephemeralSecret")
      expect(generation).toHaveLength(1)
      expect(Formatter.format(A.map(generation, (span) => [...span.attributes]))).not.toContain(key)
    })
  )

  it.effect(
    "records only known route templates without changing the handler responses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | S.SchemaError, BetterAuth> {
      const auth = yield* BetterAuth
      const direct = betterAuth(developmentOptions())
      const queryMarker = "synthetic-query-marker"
      const cookieMarker = "synthetic-cookie-marker"
      const bodyMarker = "synthetic-body-marker"
      const tokenMarker = "synthetic-reset-token"
      const unknownMarker = "synthetic-unmatched-path"
      const credentials = yield* Credentials.decodeEffect({
        email: `${bodyMarker}@example.test`,
        password: "synthetic-password"
      })
      const body = yield* S.encodeEffect(S.fromJsonString(Credentials))(credentials)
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
        { endpoint: "unknown", request: new Request(`${origin}/api/auth/${unknownMarker}`) },
        { endpoint: "unknown", request: new Request(`${origin}/api/auth`) }
      ]
      for (const { endpoint, request } of samples) {
        yield* assertRequestTrace({
          auth,
          direct,
          recorded: spans,
          endpoint,
          request,
          markers: [queryMarker, cookieMarker, bodyMarker, tokenMarker, unknownMarker, "synthetic-password"]
        })
      }

      for (const path of ["/sign-in/email", "/ok/", "/synthetic-server-only"]) {
        const status = yield* assertRequestTrace({
          auth,
          direct,
          recorded: spans,
          endpoint: "unknown",
          request: new Request(`${origin}/api/auth${path}`),
          markers: []
        })
        expect(status).toBe(404)
      }

      const status = yield* assertRequestTrace({
        auth,
        direct,
        recorded: spans,
        endpoint: "unknown",
        request: new Request(`${origin}/api/auth${oversizedTemplate}`),
        markers: [oversizedTemplate]
      })
      expect(status).toBe(200)
      yield* assertRequestTrace({
        auth,
        direct,
        recorded: spans,
        endpoint: "unknown",
        request: new Request(`${origin}/api/auth/sign-in/email`, { method: extensionMethod }),
        markers: [extensionMethod]
      })
    })
  )
})

layer(development.pipe(Layer.provideMerge(recording(spans))))("a handled 500", (it) => {
  it.effect(
    "marks the Better Auth response as a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
      const auth = yield* BetterAuth
      const request = new Request(`${origin}/api/auth/synthetic-server-failure`)
      const start = A.length(namedSpans(spans, "BetterAuth.handle"))
      const response = yield* auth.handle(request)
      expect(response.status).toBe(500)
      const trace = A.get(namedSpans(spans, "BetterAuth.handle"), start)
      assertSome(
        O.map(trace, (span) => [span.attributes.get("app.outcome"), span.attributes.get("error.type")]),
        ["Defect", "BetterAuthError"]
      )
    })
  )
})

const configured = Redacted.make("a-configured-test-key-for-better-auth")
const settings = BetterAuthSettings.make({
  production: true,
  publicUrl: PublicUrl.makeOption(new URL(origin)),
  secret: O.some(configured)
})
const productionSpans: Array<Tracer.NativeSpan> = []
const relativeBasePath = "accounts"
const trailingSlashes = { skipTrailingSlashes: true }
const production = BetterAuth.layer(settings, ({ baseURL, secureCookies, secret }) => {
  assertSome(baseURL, origin)
  expect(secureCookies).toBe(false)
  expect(Eq.equals(secret, configured)).toBe(true)
  expect(Formatter.format({ secret })).toContain("<redacted>")
  return {
    ...authLayerOptions(),
    baseURL: baseURL.value,
    basePath: relativeBasePath,
    advanced: { ...trailingSlashes, useSecureCookies: secureCookies }
  }
}).pipe(Layer.provide(Memory()))

layer(production.pipe(Layer.provideMerge(recording(productionSpans))))(
  "production auth on an explicit HTTP origin",
  (it) => {
    it.effect(
      "passes the configured origin and key through and disables Secure cookies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, BetterAuth> {
        const auth = yield* BetterAuth
        assertSome(auth.publicOrigin, origin)
        expect(namedSpans(productionSpans, "BetterAuth.layer")).toHaveLength(1)
      })
    )

    it.effect(
      "traces the SDK endpoint under a relative base path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
        const auth = yield* BetterAuth
        const direct = betterAuth({ ...authServerOptions(), basePath: relativeBasePath, advanced: trailingSlashes })
        const marker = "synthetic-relative-query"
        const request = new Request(`${origin}/accounts/ok?probe=${marker}`)
        const status = yield* assertRequestTrace({
          auth,
          direct,
          recorded: productionSpans,
          endpoint: "/ok",
          request,
          markers: [marker]
        })
        expect(status).toBe(200)
        const trailingStatus = yield* assertRequestTrace({
          auth,
          direct,
          recorded: productionSpans,
          endpoint: "/ok",
          request: new Request(`${origin}/accounts/ok/`),
          markers: []
        })
        expect(trailingStatus).toBe(200)
      })
    )
  }
)

const customPrefixSpans: Array<Tracer.NativeSpan> = []
const customPrefixOptions = () => ({ ...authServerOptions(), baseURL: `${origin}/custom`, basePath: "/api/auth" })
const customPrefix = BetterAuth.layer(settings, () => ({
  ...authLayerOptions(),
  baseURL: `${origin}/custom`,
  basePath: "/api/auth"
})).pipe(Layer.provide(Memory()))

layer(customPrefix.pipe(Layer.provideMerge(recording(customPrefixSpans))))("auth with a static URL path", (it) => {
  it.effect(
    "traces the endpoint only under the SDK's static URL path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
      const auth = yield* BetterAuth
      const direct = betterAuth(customPrefixOptions())
      for (const { path, endpoint, expectedStatus } of [
        { path: "/custom/ok", endpoint: "/ok", expectedStatus: 200 },
        { path: "/api/auth/ok", endpoint: "unknown", expectedStatus: 404 }
      ]) {
        const status = yield* assertRequestTrace({
          auth,
          direct,
          recorded: customPrefixSpans,
          endpoint,
          request: new Request(`${origin}${path}`),
          markers: []
        })
        expect(status).toBe(expectedStatus)
      }
    })
  )
})

it.effect(
  "rejects a short production key before asking the host for options",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    let askedForOptions = false
    const shortSecret = BetterAuth.layer(
      BetterAuthSettings.make({
        production: true,
        secret: O.some(Redacted.make(Str.repeat(minimumSecretLength - 1)("x")))
      }),
      () => {
        askedForOptions = true
        return authLayerOptions()
      }
    ).pipe(Layer.provide(Memory()))
    const built = yield* Layer.build(shortSecret).pipe(Effect.scoped, Effect.result)
    assertTrue(!askedForOptions, "A short production secret must stop startup before the host options callback")
    assertTrue(Result.isFailure(built), "The layer must refuse a short production secret")
    expect(built.failure).toBeInstanceOf(BetterAuthConfigError)
    expect(built.failure).toMatchObject({ problem: "ShortSecret" })
  })
)

it.effect(
  "refuses to start when Better Auth cannot start its database adapter",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const brokenAdapter = new Error("synthetic-adapter-failure")
    const brokenDatabase = Layer.sync(Database, () => {
      const provider: DatabaseShape["provider"] = "sqlite"
      const runtime: DatabaseShape["runtime"] = Effect.succeed(() => throwInTest(brokenAdapter))
      return Database.of({ provider, runtime })
    })
    const broken = BetterAuth.layer(settings, () => authLayerOptions()).pipe(Layer.provide(brokenDatabase))
    // A setup Better Auth cannot start stops the layer: it is not reported built.
    const built = yield* Layer.build(broken).pipe(Effect.scoped, Effect.result)
    assertFailure(built, BetterAuthError.make({ operation: "Start", cause: brokenAdapter }))
  })
)

const syntheticFailure = new Error("synthetic-auth-diagnostic")
const failingAuth = BetterAuth.layer(settings, () => {
  const options = authLayerOptions()
  return {
    ...options,
    plugins: [
      ...options.plugins,
      {
        id: "failing-request",
        onRequest: () => throwInTest(syntheticFailure)
      }
    ]
  }
}).pipe(Layer.provide(Memory()))

layer(failingAuth)("auth failures", (it) => {
  it.effect(
    "preserves the original failure and its stack in diagnostics",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Response | S.SchemaError, BetterAuth> {
      const auth = yield* BetterAuth
      const error = yield* Effect.flip(auth.handle(new Request(`${origin}/api/auth/ok`)))
      expect(error.operation).toBe("Handle")
      expect(error.cause).toBe(syntheticFailure)
      const encoded = yield* BetterAuthError.encodeEffect(error)
      expect(encoded.cause).toMatchObject({ stack: syntheticFailure.stack })
    })
  )
})

const malformedSession = { session: { userId: "u1" }, user: { email: "a@b.test" } }
const expectedSession = AuthSession.make({
  userId: AuthUserId.make("u1"),
  email: Result.getOrThrow(S.decodeResult(AuthSession.fields.email)("dana@example-works.test")),
  activeOrganizationId: AuthOrganizationId.makeOption("org_prairie"),
  expiresAt: DateTime.makeUnsafe("2026-12-04T09:30:00.000Z")
})
const sessionLookup = BetterAuth.layer(settings, () => {
  const options = authLayerOptions()
  const validSession = AuthSessionAnswer.encodeResult(O.some(expectedSession))
  assertTrue(Result.isSuccess(validSession), "The controlled session should encode")
  return {
    ...options,
    plugins: [
      ...options.plugins,
      {
        id: "controlled-session",
        endpoints: {
          getSession: createAuthEndpoint(
            "/get-session",
            { method: "GET", requireHeaders: true },
            ({ headers, json }) => {
              if (headers.has("x-test-reject-session")) return throwInTest(syntheticFailure)
              if (headers.has("x-test-valid-session")) return json(validSession.success)
              if (headers.has("x-test-no-session")) return json(null)
              return json(malformedSession)
            }
          )
        }
      }
    ]
  }
}).pipe(Layer.provide(Memory()))

const sessionSpans: Array<Tracer.NativeSpan> = []
layer(sessionLookup.pipe(Layer.provideMerge(recording(sessionSpans))))("session lookup", (it) => {
  it.effect(
    "projects a valid session and marks only that lookup as signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
      const auth = yield* BetterAuth
      const before = A.length(namedSpans(sessionSpans, "BetterAuth.session"))
      const cookieMarker = "synthetic-session-cookie-marker"
      const cookie = `probe=${cookieMarker}`
      const signedIn = yield* auth.session(new Headers({ "x-test-valid-session": "true", cookie }))
      const nobody = yield* auth.session(new Headers({ "x-test-no-session": "true", cookie }))
      assertSome(signedIn, expectedSession)
      assertNone(nobody)
      const traces = A.drop(namedSpans(sessionSpans, "BetterAuth.session"), before)
      expect(A.map(traces, (span) => span.attributes.get("auth.signed_in"))).toEqual([true, false])
      for (const span of traces) {
        const attributes = Formatter.format([...span.attributes])
        expect(attributes).not.toContain(cookieMarker)
        expect(attributes).not.toContain(expectedSession.email)
      }
    })
  )

  it.effect(
    "keeps the SDK rejection as the session failure's cause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, O.Option<AuthSession>, BetterAuth> {
      const auth = yield* BetterAuth
      const error = yield* Effect.flip(auth.session(new Headers({ "x-test-reject-session": "true" })))
      expect(error).toBeInstanceOf(BetterAuthError)
      expect(error.operation).toBe("Session")
      expect(error.cause).toBe(syntheticFailure)
    })
  )

  it.effect(
    "keeps the schema issue as the session failure's cause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, O.Option<AuthSession>, BetterAuth> {
      const auth = yield* BetterAuth
      const error = yield* Effect.flip(auth.session(new Headers()))
      const expected = yield* Effect.flip(authSessionOf(malformedSession))
      expect(error).toBeInstanceOf(BetterAuthError)
      expect(error.operation).toBe("Session")
      assertTrue(S.isSchemaError(error.cause), "A malformed session answer should leave its schema error")
      expect(error.cause.issue).toEqual(expected.issue)
    })
  )
})

describe("the mounted auth route", () => {
  const mountedSpans: Array<Tracer.NativeSpan> = []
  const mounted = BetterAuth.route({
    basePath: "/api/auth",
    guard: dual(
      2,
      (
        request: HttpServerRequest.HttpServerRequest,
        _publicOrigin: O.Option<string>
      ): Effect.Effect<O.Option<HttpServerResponse.HttpServerResponse>> =>
        request.method === extensionMethod
          ? Effect.succeedSome(HttpServerResponse.empty({ status: 403 }))
          : Effect.succeedNone
    )
  }).pipe(Layer.provide(failingAuth), Layer.provideMerge(recording(mountedSpans)))
  it.effect(
    "answers a failed POST with an empty 503, defect spans and one bounded outcome log",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError> {
      const console = yield* Console.Console
      const previousLogs = yield* TestConsole.logLines
      const before = A.length(previousLogs)
      const mountedBefore = A.length(namedSpans(mountedSpans, "BetterAuth.mountRoute"))
      yield* Effect.acquireUseRelease(
        Effect.sync(() =>
          HttpRouter.toWebHandler(Layer.mergeAll(mounted, structuredLogs, Layer.succeed(Console.Console, console)), {
            disableLogger: true
          })
        ),
        Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<void, BetterAuthError> {
          const response = yield* Effect.tryPromise({
            try: () =>
              handler(
                new Request(`${origin}/api/auth/sign-in/email?marker=private-query`, {
                  method: "POST",
                  body: "private-body",
                  headers: R.singleton("cookie", "secret=private-cookie")
                })
              ),
            catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
          })
          expect(namedSpans(mountedSpans, "BetterAuth.mountRoute")).toHaveLength(mountedBefore + 1)
          expect(response.status).toBe(503)
          for (const name of ["BetterAuth.route", "BetterAuth.handle"]) {
            const trace = A.head(namedSpans(mountedSpans, name))
            assertSome(
              O.map(trace, (span) => span.attributes.get("app.outcome")),
              "Defect"
            )
          }
          assertSome(
            O.map(A.head(namedSpans(mountedSpans, "BetterAuth.route")), (span) =>
              span.attributes.get("http.response.status_code")
            ),
            503
          )
          const body = yield* Effect.tryPromise({
            try: () => response.text(),
            catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
          })
          expect(body).toBe("")
          const recordedLogs = yield* TestConsole.logLines
          const logs = A.drop(recordedLogs, before)
          const diagnostics = A.filter(
            logs,
            (line) =>
              P.hasProperty(line, "message") && line.message === "Better Auth could not answer an /api/auth request"
          )
          expect(diagnostics).toHaveLength(1)
          expect(diagnostics[0]).toMatchObject({
            level: "ERROR",
            annotations: { "error.type": "BetterAuthError" }
          })
          const outcomes = A.filter(
            logs,
            (line) => P.hasProperty(line, "message") && line.message === "Auth request answered"
          )
          expect(outcomes).toHaveLength(1)
          expect(outcomes[0]).toMatchObject({
            level: "INFO",
            annotations: {
              "auth.endpoint": "/sign-in/email",
              "http.request.method": "POST",
              "http.response.status_code": 503,
              "app.outcome": "Defect",
              "error.type": "BetterAuthError"
            }
          })
          const serialized = Formatter.format(logs)
          expect(serialized).not.toContain("synthetic-auth-diagnostic")
          expect(serialized).not.toContain("private-")
        }),
        ({ dispose }) => Effect.promise(() => dispose())
      )
    })
  )

  it.effect(
    "bounds an extension method in the mounted guard's refusal log",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError> {
      const console = yield* Console.Console
      const previousLogs = yield* TestConsole.logLines
      const before = A.length(previousLogs)
      const handledBefore = A.length(namedSpans(mountedSpans, "BetterAuth.handle"))
      yield* Effect.acquireUseRelease(
        Effect.sync(() =>
          HttpRouter.toWebHandler(Layer.mergeAll(mounted, structuredLogs, Layer.succeed(Console.Console, console)), {
            disableLogger: true
          })
        ),
        Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<void, BetterAuthError> {
          const response = yield* Effect.tryPromise({
            try: () => handler(new Request(`${origin}/api/auth/sign-in/email`, { method: extensionMethod })),
            catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
          })
          expect(response.status).toBe(403)
          expect(namedSpans(mountedSpans, "BetterAuth.handle")).toHaveLength(handledBefore)
          const recordedLogs = yield* TestConsole.logLines
          const logs = A.drop(recordedLogs, before)
          const outcomes = A.filter(
            logs,
            (line) => P.hasProperty(line, "message") && line.message === "Auth request answered"
          )
          expect(outcomes).toHaveLength(1)
          expect(outcomes[0]).toMatchObject({
            level: "INFO",
            annotations: {
              "auth.endpoint": "unknown",
              "http.request.method": "OTHER",
              "http.response.status_code": 403,
              "app.outcome": "Refused"
            }
          })
          expect(Formatter.format(outcomes)).not.toContain(extensionMethod)
        }),
        ({ dispose }) => Effect.promise(() => dispose())
      )
    })
  )
})

const adaSignup = { name: "Ada Park", email: "ada@example.test", password: "a valid local password" }
const adaBadLogin = { email: "ada@example.test", password: "wrong password value" }

layer(
  Layer.merge(
    BetterAuth.layer(settings, () => authLayerOptions()).pipe(Layer.provide(Memory())),
    RuntimeContext.phantom
  )
)("server api", (it) => {
  it.effect(
    "runs endpoints through Alchemy and maps API errors to BetterAuthApiError",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      void | Cause.NoSuchElementError | BetterAuthError | BetterAuthApiError,
      BetterAuth | RuntimeContext
    > {
      const auth = yield* BetterAuth
      const created = yield* auth.api.signUpEmail({ body: adaSignup }).pipe(Effect.scoped)
      expect(created.user.email).toBe("ada@example.test")
      const foundOne = yield* auth.adapter.findOne({
        model: "user",
        where: [{ field: "id", value: created.user.id }]
      })
      const foundUser = yield* Effect.fromOption(foundOne)
      expect(foundUser).toMatchObject({ id: created.user.id, email: "ada@example.test" })
      const caseSensitiveMiss = yield* auth.adapter.findOne({
        model: "user",
        where: [{ field: "email", value: "ADA@EXAMPLE.TEST" }]
      })
      assertNone(caseSensitiveMiss)
      const foundInsensitive = yield* auth.adapter.findOne({
        model: "user",
        where: [{ field: "email", value: "ADA@EXAMPLE.TEST", mode: "insensitive" }]
      })
      const foundInsensitiveUser = yield* Effect.fromOption(foundInsensitive)
      expect(foundInsensitiveUser).toMatchObject({ id: created.user.id, email: "ada@example.test" })
      const foundMany = yield* auth.adapter.findMany({
        model: "user",
        where: [{ field: "email", value: "ada@example.test" }]
      })
      expect(foundMany).toHaveLength(1)
      const total = yield* auth.adapter.count({
        model: "user",
        where: [{ field: "id", value: created.user.id }]
      })
      expect(total).toBe(1)
      const missing = yield* auth.adapter.findOne({
        model: "user",
        where: [{ field: "id", value: "usr_missing" }]
      })
      assertNone(missing)
      const failed = yield* auth.api.signInEmail({ body: adaBadLogin }).pipe(Effect.scoped, Effect.asVoid, Effect.flip)
      expect(failed).toBeInstanceOf(BetterAuthApiError)
      expect(failed.statusCode).toBe(401)
    })
  )

  it.effect(
    "adds a row under the id it is given once, and leaves a row already stored as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth | RuntimeContext> {
      const auth = yield* BetterAuth
      const founded = DateTime.toDateUtc(DateTime.makeUnsafe(0))
      const row = { id: "org_founded", name: "Founded Goods", slug: "org_founded", createdAt: founded }
      const first = yield* auth.adapter.createOne({ model: "organization", data: row })
      const again = yield* auth.adapter.createOne({ model: "organization", data: { ...row, name: "Renamed" } })
      const stored = yield* auth.adapter.findMany({ model: "organization", where: [{ field: "id", value: row.id }] })
      expect([first, again]).toEqual([true, false])
      expect(stored).toEqual([expect.objectContaining({ id: row.id, name: "Founded Goods" })])
    })
  )
})

layer(Layer.merge(BetterAuthTest.signedOut, RuntimeContext.phantom))("sessionsOnly test stand-in", (it) => {
  it.effect(
    "provides a working api over Alchemy's Memory database",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      void | BetterAuthError | BetterAuthApiError,
      BetterAuth | RuntimeContext
    > {
      const auth = yield* BetterAuth
      const created = yield* auth.api.signUpEmail({ body: adaSignup }).pipe(Effect.scoped)
      expect(created.user.email).toBe("ada@example.test")
      const total = yield* auth.adapter.count({
        model: "user",
        where: [{ field: "id", value: created.user.id }]
      })
      expect(total).toBe(1)
      const { verifyApiKey, addMember } = auth.api
      assertDefined(verifyApiKey)
      assertDefined(addMember)
      const verified = yield* verifyApiKey({ body: { key: "not-a-valid-api-key" } }).pipe(Effect.scoped)
      expect(verified.valid).toBe(false)
      const memberFailed = yield* addMember({
        body: { userId: created.user.id, role: "member", organizationId: "missing_org" }
      }).pipe(Effect.scoped, Effect.asVoid, Effect.flip)
      expect(memberFailed).toBeInstanceOf(BetterAuthApiError)
      expect(memberFailed.statusCode).toBe(400)
    })
  )
})

interface HookGreetingShape {
  readonly banner: string
}

class HookGreeting extends Context.Service<HookGreeting, HookGreetingShape>()($I.id("HookGreeting")) {}

const hookGreetingLayer = Layer.sync(HookGreeting, () => {
  const banner: HookGreetingShape["banner"] = "isolate-greeting"
  return HookGreeting.of({ banner })
})

interface HookObservation {
  readonly banner: O.Option<string>
  readonly setting: string
  readonly provider: string
  readonly resolvedDatabase: unknown
}

const hookSpans: Array<Tracer.NativeSpan> = []
const hookObservations: Array<HookObservation> = []
const graceSignup = { name: "Grace Hopper", email: "grace@example.test", password: "a valid local password" }
const hookLayer = BetterAuth.layer(
  BetterAuthSettings.make({
    production: false,
    secret: O.some(Redacted.make("a-hook-test-secret-long-enough-1234"))
  }),
  () => ({
    ...authLayerOptions(),
    databaseHooks: {
      user: {
        create: {
          before: () =>
            hook(
              Effect.gen(function* () {
                const setting = yield* Config.String("HOOK_SETTING").pipe(Effect.orDie)
                const greeting = yield* Effect.serviceOption(HookGreeting)
                const database = yield* Database
                const resolvedDatabase = yield* Layer.build(RuntimeContext.phantom).pipe(
                  Effect.flatMap((runtimeContext) => database.runtime.pipe(Effect.provideContext(runtimeContext))),
                  Effect.scoped
                )
                yield* Effect.logInfo("Better Auth hook observed request")
                hookObservations.push({
                  banner: O.map(greeting, ({ banner }) => banner),
                  setting,
                  provider: database.provider,
                  resolvedDatabase
                })
              }).pipe(Effect.withSpan("BetterAuth.testHook"))
            )
        }
      }
    }
  })
).pipe(
  Layer.provide(Memory()),
  Layer.provideMerge(
    Layer.mergeAll(
      recording(hookSpans),
      structuredLogs,
      ConfigProvider.layer(ConfigProvider.fromUnknown({ HOOK_SETTING: "from-isolate" })),
      hookGreetingLayer,
      RuntimeContext.phantom
    )
  )
)

layer(hookLayer)("hook runtime across BetterAuth.handle and BetterAuth.api", (it) => {
  it.effect(
    "provides isolate settings, services, request Database, and request parent spans to hooks",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      BetterAuthError | BetterAuthApiError,
      BetterAuth | RuntimeContext
    > {
      const auth = yield* BetterAuth
      const observedBefore = A.length(hookObservations)
      const spansBefore = A.length(namedSpans(hookSpans, "BetterAuth.testHook"))
      const payload = yield* Effect.orDie(UnknownValue.FromJson.encodeEffect(adaSignup))
      const response = yield* auth.handle(
        new Request(`${origin}/api/auth/sign-up/email`, {
          method: "POST",
          headers: R.singleton("content-type", "application/json"),
          body: payload
        })
      )
      expect(response.status).toBe(200)
      const created = yield* auth.api
        .signUpEmail({ body: graceSignup })
        .pipe(Effect.withSpan("outer.apiSignUp"), Effect.scoped)
      expect(created.user.email).toBe("grace@example.test")
      const observed = A.drop(hookObservations, observedBefore)
      expect(observed).toHaveLength(2)
      for (const entry of observed) {
        assertSome(entry.banner, "isolate-greeting")
        expect(entry.setting).toBe("from-isolate")
        expect(entry.provider).toBe("sqlite")
        assertDefined(entry.resolvedDatabase)
      }
      const recorded = A.drop(namedSpans(hookSpans, "BetterAuth.testHook"), spansBefore)
      expect(recorded).toHaveLength(2)
      const firstSpan = yield* A.get(recorded, 0).pipe(Effect.fromOption, Effect.orDie)
      const secondSpan = yield* A.get(recorded, 1).pipe(Effect.fromOption, Effect.orDie)
      const firstParent = yield* firstSpan.parent.pipe(Effect.fromOption, Effect.orDie)
      const secondParent = yield* secondSpan.parent.pipe(Effect.fromOption, Effect.orDie)
      assertTrue(P.hasProperty(firstParent, "name"))
      expect(firstParent.name).toBe("BetterAuth.handle")
      assertTrue(P.hasProperty(secondParent, "name"))
      expect(secondParent.name).toBe("outer.apiSignUp")
    })
  )
})

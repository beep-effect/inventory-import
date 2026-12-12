/** The model's Alchemy adapter reads a site-issued session, including an operator's name, until sign-out. */
import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Cookies from "effect/http/Cookies"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as TestClock from "effect/testing/TestClock"

import type { D1Database } from "@cloudflare/workers-types"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthConfigError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { D1Binding } from "@beep/d1/D1"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { UnknownValue } from "@beep/schema/Wire"

import { signIn } from "@inventory/access-host/SignIn"

import { ModelSignIn, authDatabaseOver } from "../src/SignIn.layer.ts"
import { siteSecret, withWorkerSettings } from "./support/signIn.ts"

const database = D1Test.layer(
  D1TestOptions.make({ migrations: new URL("../../inventory/migrations/", import.meta.url) })
)

const cookieOf = (response: Response): string =>
  Cookies.toCookieHeader(Cookies.fromSetCookie(response.headers.getSetCookie()))

const openSharedAuth = Effect.fnUntraced(function* (
  binding: D1Database
): Effect.fn.Return<
  { readonly siteAuth: BetterAuthShape; readonly modelAuth: BetterAuthShape },
  BetterAuthError | BetterAuthConfigError | Config.ConfigError,
  Scope.Scope
> {
  const site = signIn({
    database: binding,
    production: false,
    rateLimit: false,
    backgroundTasks: O.none(),
    signInCodes: O.none(),
    configureReference: identity
  })
  const model = ModelSignIn({ secureCookies: false }).pipe(Layer.provide(authDatabaseOver(Effect.succeed(binding))))
  const siteContext = yield* Layer.build(site)
  const modelContext = yield* Layer.build(model)
  return {
    siteAuth: Context.get(siteContext, BetterAuth),
    modelAuth: Context.get(modelContext, BetterAuth)
  }
})

const postSiteJson = Effect.fnUntraced(function* ({
  siteAuth,
  path,
  payload,
  cookie
}: {
  readonly siteAuth: BetterAuthShape
  readonly path: string
  readonly payload: unknown
  readonly cookie: O.Option<string>
}): Effect.fn.Return<Response, BetterAuthError> {
  const body = yield* Effect.orDie(UnknownValue.FromJson.encodeEffect(payload))
  const headers = new Headers({ "content-type": "application/json", origin: "http://localhost" })
  if (O.isSome(cookie)) headers.set("cookie", cookie.value)
  const response = yield* siteAuth.handle(new Request(`http://localhost${path}`, { method: "POST", headers, body }))
  expect(response.status).toBe(200)
  return response
})

layer(database, { timeout: "60 seconds" })("shared auth database", (it) => {
  it.effect(
    "reads the site's cookie until sign-out",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<
        void,
        BetterAuthError | BetterAuthConfigError | Config.ConfigError | Cause.NoSuchElementError,
        D1Binding | Scope.Scope
      > {
        const binding = yield* D1Binding
        const { siteAuth, modelAuth } = yield* openSharedAuth(binding)
        const signed = yield* postSiteJson({
          siteAuth,
          path: "/api/auth/sign-up/email",
          payload: { name: "Ada Park", email: "ada@example.test", password: "a local example password" },
          cookie: O.none()
        })
        const cookie = cookieOf(signed)
        const read = modelAuth.session(new Headers({ cookie })).pipe(Effect.scoped)
        const signedIn = yield* read
        assertSome(
          O.map(signedIn, (session): string => Redacted.value(session.email)),
          "ada@example.test"
        )
        const out = yield* siteAuth.handle(
          new Request("http://localhost/api/auth/sign-out", {
            method: "POST",
            headers: { cookie, origin: "http://localhost" }
          })
        )
        expect(out.status).toBe(200)
        const signedOut = yield* read
        assertNone(signedOut)
      },
      Effect.scoped,
      withWorkerSettings(O.some(siteSecret))
    )
  )

  it.effect(
    "reads an impersonated session's operator name from the shared auth database",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<
        void,
        BetterAuthError | BetterAuthConfigError | Config.ConfigError | Cause.NoSuchElementError | SqlError.SqlError,
        D1Binding | Scope.Scope | SqlClient.SqlClient
      > {
        const binding = yield* D1Binding
        const sql = yield* SqlClient.SqlClient
        yield* DateTime.nowUnsafe().pipe(DateTime.toEpochMillis, TestClock.setTime)
        const { siteAuth, modelAuth } = yield* openSharedAuth(binding)
        const password = "a local example password"
        const casey = yield* postSiteJson({
          siteAuth,
          path: "/api/auth/sign-up/email",
          payload: { name: "Casey Operator", email: "casey@example.test", password },
          cookie: O.none()
        })
        const dana = yield* postSiteJson({
          siteAuth,
          path: "/api/auth/sign-up/email",
          payload: { name: "Dana Park", email: "dana@example.test", password },
          cookie: O.none()
        })
        yield* sql`UPDATE user SET emailVerified = 1 WHERE email = ${"casey@example.test"}`
        const danaSession = yield* siteAuth.session(new Headers({ cookie: cookieOf(dana) })).pipe(Effect.scoped)
        const danaSigned = yield* Effect.fromOption(danaSession)
        const impersonatedResponse = yield* postSiteJson({
          siteAuth,
          path: "/api/auth/admin/impersonate-user",
          payload: { userId: danaSigned.userId },
          cookie: O.some(cookieOf(casey))
        })
        const impersonated = yield* modelAuth
          .session(new Headers({ cookie: cookieOf(impersonatedResponse) }))
          .pipe(Effect.scoped)
        assertSome(
          O.map(impersonated, (session): string => Redacted.value(session.email)),
          "dana@example.test"
        )
        assertSome(
          O.flatMap(impersonated, (session) => session.impersonatorName),
          "Casey Operator"
        )
      },
      Effect.scoped,
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromUnknown({ BETTER_AUTH_SECRET: siteSecret, AUTH_OPERATOR_EMAILS: "casey@example.test" })
      )
    )
  )
})

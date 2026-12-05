/** The model's Alchemy adapter reads a site-issued session until the site revokes it on a migrated D1 database. */
import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import type * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthConfigError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { D1Binding } from "@beep/d1/D1"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { signIn } from "@inventory/access-host/SignIn"

import { ModelSignIn, authDatabaseOver } from "../src/SignIn.layer.ts"
import { siteSecret, withWorkerSettings } from "./support/signIn.ts"

const database = D1Test.layer(
  D1TestOptions.make({ migrations: new URL("../../inventory/migrations/", import.meta.url) })
)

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
        const site = signIn({
          database: binding,
          production: false,
          rateLimit: false,
          backgroundTasks: O.none(),
          signInCodes: O.none(),
          configureReference: identity
        })
        const model = ModelSignIn({ secureCookies: false }).pipe(
          Layer.provide(authDatabaseOver(Effect.succeed(binding)))
        )
        const siteContext = yield* Layer.build(site)
        const siteAuth = Context.get(siteContext, BetterAuth)
        const modelContext = yield* Layer.build(model)
        const modelAuth = Context.get(modelContext, BetterAuth)
        const signed = yield* siteAuth.handle(
          new Request("http://localhost/api/auth/sign-up/email", {
            method: "POST",
            headers: { "content-type": "application/json", origin: "http://localhost" },
            body: '{"name":"Ada Park","email":"ada@example.test","password":"a local example password"}'
          })
        )
        expect(signed.status).toBe(200)
        const setCookie = yield* Effect.fromOption(O.fromNullOr(signed.headers.get("set-cookie")))
        const cookie = Str.split(setCookie, ";")[0]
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
})

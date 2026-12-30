/**
 * The application's D1, migrated and seeded with its organizations and accounts, with Better Auth signed in over it:
 * what the access host's slow tests run their D1 stores on.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Cookies from "effect/http/Cookies"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { D1Binding } from "@beep/d1/D1"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { UnknownValue } from "@beep/schema/Wire"

import { signIn } from "@inventory/access-host/SignIn"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"

/**
 * Uses {@link D1Test.layer} to apply the application's migrations to a fresh D1 and seed its organizations and
 * accounts.
 *
 * @category layers
 */
export const database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("../../../../../apps/inventory/migrations/", import.meta.url),
    seeds: [
      new URL("../../../../../apps/inventory/seeds/organizations.sql", import.meta.url),
      new URL("../../../../../apps/inventory/seeds/accounts.sql", import.meta.url),
      new URL("../../../../../apps/inventory/seeds/local-memberships.sql", import.meta.url)
    ]
  })
)

/**
 * Builds {@link signIn} over the current {@link D1Binding} outside production, with no background tasks, rate
 * limit or sign-in codes.
 *
 * @category layers
 */
export const signInLayer = Layer.unwrap(
  Effect.gen(function* () {
    const db = yield* D1Binding
    return signIn({
      database: db,
      production: false,
      backgroundTasks: O.none(),
      rateLimit: false,
      signInCodes: O.none(),
      configureReference: identity
    })
  })
)

/**
 * Provides the test signing secret for {@link signIn} when {@link signInLayer} starts Better Auth.
 *
 * @category layers
 */
export const testConfig = ConfigProvider.layer(
  ConfigProvider.fromUnknown({ BETTER_AUTH_SECRET: "a-test-secret-that-is-at-least-32-characters" })
)

/**
 * Sign in with one of the seeded accounts and return its browser headers.
 *
 * @category helpers
 */
export const signInAs = Effect.fnUntraced(function* (
  email: string
): Effect.fn.Return<globalThis.Headers, never, BetterAuth> {
  const auth = yield* BetterAuth
  const origin = "http://localhost"
  const response = yield* UnknownValue.FromJson.encodeEffect({ email, password: testAccountPassword }).pipe(
    Effect.flatMap((body) =>
      auth.handle(
        new Request(new URL("/api/auth/sign-in/email", origin), {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body
        })
      )
    ),
    Effect.orDie
  )
  expect(response.status).toBe(200)
  const cookie = Cookies.toCookieHeader(Cookies.fromSetCookie(response.headers.getSetCookie()))
  return new globalThis.Headers({ cookie, origin })
})

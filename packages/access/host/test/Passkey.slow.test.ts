/**
 * Exercise the WebAuthn options the Inventory authentication handler sends to the browser.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"

import { choices, secret } from "./support/authOptions.ts"

const origin = new URL("https://inventory-trial.example.test")
const optionsPath = "/api/auth/passkey/generate-authenticate-options"
const handler = (store: AuthStore) =>
  betterAuth(
    composeAuth({
      rules: authOptions({
        ...choices,
        secret,
        baseURL: O.some(origin.origin),
        rateLimit: false,
        database: memoryAdapter({ verification: [], passkey: [], session: [], user: [], account: [] })
      }),
      store,
      declared: authPlugins({
        passkeySite: O.some(origin),
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.none(),
        directory: O.none()
      })
    })
  ).handler

it.effect(
  "the trial issues a user-verified passkey challenge only for its own relying-party ID",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const trial = handler(AuthStore.Enum.Postgres)
    const answer = yield* Effect.promise(() => trial(new Request(new URL(optionsPath, origin))))
    expect(answer.status).toBe(200)
    const options = yield* Effect.promise(() => answer.json())
    expect(options).toMatchObject({
      rpId: origin.hostname,
      userVerification: "required",
      challenge: expect.any(String)
    })
    const registration = yield* Effect.promise(() =>
      trial(new Request(new URL("/api/auth/passkey/generate-register-options", origin)))
    )
    expect(registration.status).toBe(401)
    const ordinary = handler(AuthStore.Enum.D1)
    const absent = yield* Effect.promise(() => ordinary(new Request(new URL(optionsPath, origin))))
    expect(absent.status).toBe(404)
  })
)

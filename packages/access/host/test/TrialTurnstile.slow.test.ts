/**
 * Exercise the CAPTCHA plugin {@link trialTurnstile} through Better Auth's handler before a sign-in, account or
 * email request takes effect.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { quietDelivery } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { trialTurnstile } from "@inventory/access-host/TrialTurnstile"
import { Invariant } from "@inventory/kernel/Invariant"

import { choices, secret } from "./support/authOptions.ts"

const baseURL = "https://inventory.example.test"
const binding = {
  baseURL,
  testKeys: false,
  sitekey: "trial-public-key",
  secret: O.some(Redacted.make("trial-widget-secret"))
}

it("refuses partial widget bindings and an insecure or missing verification origin", () => {
  assertSuccess(trialTurnstile({ baseURL: undefined, testKeys: false, sitekey: undefined, secret: O.none() }), O.none())
  for (const invalid of [
    { sitekey: "" },
    { sitekey: undefined },
    { secret: O.none() },
    { baseURL: undefined },
    { baseURL: "http://inventory.example.test" }
  ]) {
    assertFailure(
      trialTurnstile({ ...binding, ...invalid }),
      "The trial widget requires both keys and the deployed HTTPS origin."
    )
  }
})

it.effect(
  "requires a challenge on password, signup and email code requests while leaving the session readable",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const challenge = Result.getOrThrow(trialTurnstile(binding))
    const rules = authOptions({
      ...choices,
      database: memoryAdapter({ rateLimit: [], session: [], user: [], account: [], verification: [] }),
      secret,
      baseURL: O.some(baseURL)
    })
    const auth = betterAuth(
      composeAuth({
        rules,
        store: AuthStore.Enum.Postgres,
        declared: authPlugins({
          passkeySite: O.none(),
          usernames: O.some(
            Invariant.make({ message: "A missing challenge must stop username lookup." }).pipe(Effect.die)
          ),
          challenge,
          signInCodes: O.some(quietDelivery),
          directory: O.none()
        })
      })
    )
    for (const path of [
      "/sign-in/email",
      "/sign-in/username",
      "/sign-in/email-otp",
      "/sign-up/email",
      "/email-otp/send-verification-otp",
      "/request-password-reset"
    ]) {
      const request = new Request(`${baseURL}/api/auth${path}`, {
        method: "POST",
        headers: { origin: baseURL, "content-type": "application/json" },
        body: "{}"
      })
      const answer = yield* Effect.promise(() => auth.handler(request))
      expect(answer.status).toBe(400)
      const body = yield* Effect.promise(() => answer.text())
      expect(body).toContain("MISSING_RESPONSE")
    }
    const session = yield* Effect.promise(() => auth.handler(new Request(`${baseURL}/api/auth/get-session`)))
    expect(session.status).toBe(200)
  })
)

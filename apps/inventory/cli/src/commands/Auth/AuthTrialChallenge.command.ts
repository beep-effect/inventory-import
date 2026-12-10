/**
 * Verify the challenge, the closed account routes and Have I Been Pwned on the deployed integration stage.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { example } from "../../Door.data.ts"
import { holds, refusalOf, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

const protectedRoutes = ["sign-in/email", "sign-in/username", "email-otp/send-verification-otp", "sign-in/email-otp"]

/** A password Have I Been Pwned has seen millions of times: only its hash's first five characters leave the Worker. */
/** Twelve characters, the stage's minimum, so the length check passes and Have I Been Pwned decides: a breached one. */
const breachedPassword = "password1234"

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  for (const route of protectedRoutes) {
    const response = yield* send({
      origin,
      method: "POST",
      path: `/api/auth/${route}`,
      status: 400,
      body: {},
      what: `${route} without a challenge`
    })
    const refusal = yield* refusalOf({ response, what: route })
    yield* holds({ ok: refusal.code === "MISSING_RESPONSE", message: `${route} did not refuse the missing challenge.` })
    yield* Console.log(`${route} refused the missing challenge (HTTP 400 MISSING_RESPONSE).`)
  }
  // Under the always-pass test secret the challenge passes and the route itself answers: an unknown account is refused.
  const passed = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/sign-in/email",
    status: 401,
    challenge: true,
    body: { email: "nobody@inventory-trial.invalid", password: "not-the-password-of-anyone" },
    what: "sign-in/email with a passed challenge"
  })
  const unknown = yield* refusalOf({ response: passed, what: "sign-in/email with a passed challenge" })
  yield* holds({
    ok: unknown.code === "INVALID_EMAIL_OR_PASSWORD",
    message: "sign-in/email did not reach the route after the challenge passed."
  })
  yield* Console.log("sign-in/email passed the challenge and refused the unknown account (HTTP 401).")
  for (const route of ["sign-up/email", "request-password-reset"]) {
    yield* send({ origin, method: "POST", path: `/api/auth/${route}`, status: 404, body: {}, what: route })
    yield* Console.log(`${route} is closed on this trial (HTTP 404).`)
  }
  const cookies = yield* signIn({ origin, email: reviewer, password, what: "The reviewer's sign-in" })
  const breached = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/change-password",
    status: 400,
    cookies,
    body: { currentPassword: Redacted.value(password), newPassword: breachedPassword, revokeOtherSessions: false },
    what: "A change to a breached password"
  })
  const pwned = yield* refusalOf({ response: breached, what: "A change to a breached password" })
  yield* holds({ ok: pwned.code === "PASSWORD_COMPROMISED", message: "The breached password was not refused." })
  // The password is unchanged: the reviewer still signs in with it.
  yield* signIn({ origin, email: reviewer, password, what: "The reviewer's sign-in after the refused change" })
  yield* Console.log("change-password refused a breached password (HTTP 400 PASSWORD_COMPROMISED); it is unchanged.")
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Check the four protected routes without a challenge, one with the passed test challenge, the two closed account
 * routes, and Have I Been Pwned on a signed-in password change.
 *
 * @category commands
 */
export const authTrialChallengeCommand = Command.make("trial-challenge", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription(
    "Verify the Turnstile challenge, the closed account routes and HIBP on the integration stage"
  ),
  example({ does: "Checks the Worker's challenge and password refusals on the dedicated integration stage" })
)

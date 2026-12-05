/**
 * Verify challenge refusals and closed account routes on the deployed authentication trial.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

const protectedRoutes = ["sign-in/email", "sign-in/username", "email-otp/send-verification-otp", "sign-in/email-otp"]
const trialHost = S.String.check(
  S.isPattern(/^inventory-website-auth-integration-[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/)
)
// literal-case: Better Auth's CAPTCHA response codes.
const refusalBody = (code: "MISSING_RESPONSE" | "VERIFICATION_FAILED") =>
  HttpClientResponse.schemaBodyJson(S.Struct({ code: S.Literal(code) }))

const verify = Effect.gen(function* () {
  const host = yield* Config.schema(trialHost, "AUTH_INTEGRATION_TURNSTILE_HOST")
  const site = `https://${host}`
  const post = (route: string) =>
    HttpClientRequest.post(`${site}/api/auth/${route}`, { headers: { origin: site } }).pipe(
      HttpClientRequest.bodyText("{}", "application/json")
    )
  for (const route of protectedRoutes) {
    yield* post(route).pipe(
      HttpClient.execute,
      Effect.flatMap(HttpClientResponse.filterStatus((status) => status === 400)),
      Effect.flatMap(refusalBody("MISSING_RESPONSE")),
      Effect.timeout("20 seconds"),
      Effect.mapError(() => CommandFailed.make({ message: `${route} did not return HTTP 400 MISSING_RESPONSE.` }))
    )
    yield* Console.log(`${route} refused the missing challenge (HTTP 400 MISSING_RESPONSE).`)
  }
  yield* post("sign-in/email").pipe(
    HttpClientRequest.setHeader("x-captcha-response", "inventory-intentionally-invalid"),
    HttpClient.execute,
    Effect.flatMap(HttpClientResponse.filterStatus((status) => status === 403)),
    Effect.flatMap(refusalBody("VERIFICATION_FAILED")),
    Effect.timeout("20 seconds"),
    Effect.mapError(() =>
      CommandFailed.make({ message: "The invalid response did not return HTTP 403 VERIFICATION_FAILED." })
    )
  )
  yield* Console.log("sign-in/email refused an invalid challenge (HTTP 403 VERIFICATION_FAILED).")
  for (const route of ["sign-up/email", "request-password-reset"]) {
    yield* post(route).pipe(
      HttpClient.execute,
      Effect.flatMap(HttpClientResponse.filterStatus((status) => status === 404)),
      Effect.timeout("20 seconds"),
      Effect.mapError(() =>
        CommandFailed.make({ message: `${route} must be closed on the existing-account trial (HTTP 404).` })
      )
    )
    yield* Console.log(`${route} is closed on this trial (HTTP 404).`)
  }
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Check the public trial's four protected routes, one rejected response and its two closed account routes.
 *
 * @category commands
 */
export const authTrialChallengeCommand = Command.make("trial-challenge", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Verify missing and invalid Turnstile responses and the trial’s closed account routes"),
  example({ does: "Checks the Worker’s sign-in refusals on the dedicated authentication trial" })
)

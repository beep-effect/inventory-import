/**
 * Verify that the hosted trial requires Turnstile for password and email-code sign-in.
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

const routes = ["sign-in/email", "email-otp/send-verification-otp", "sign-in/email-otp"]
const trialHost = S.String.check(
  S.isPattern(/^inventory-website-auth-integration-[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/)
)
const missingChallenge = HttpClientResponse.schemaBodyJson(
  S.Struct({
    // literal-case: Better Auth returns this code when Turnstile has no challenge response.
    code: S.Literal("MISSING_RESPONSE")
  })
)

const verify = Effect.gen(function* () {
  const host = yield* Config.schema(trialHost, "AUTH_INTEGRATION_TURNSTILE_HOST")
  const site = `https://${host}`
  for (const route of routes) {
    const refused = CommandFailed.make({
      message: `The hosted route ${route} did not return the expected missing challenge refusal.`
    })
    const request = HttpClientRequest.post(`${site}/api/auth/${route}`, { headers: { origin: site } }).pipe(
      HttpClientRequest.bodyText("{}", "application/json")
    )
    yield* HttpClient.execute(request).pipe(
      Effect.flatMap(HttpClientResponse.filterStatus((status) => status === 400)),
      Effect.flatMap(missingChallenge),
      Effect.timeout("20 seconds"),
      Effect.mapError(() => refused)
    )
    yield* Console.log(`${route} refused the missing challenge.`)
  }
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Submit an empty JSON object to each of the trial's three protected sign-in routes.
 *
 * @category commands
 */
export const authTrialChallengeCommand = Command.make("trial-challenge", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check that the hosted trial refuses sign-in requests without a Turnstile response"),
  example({ does: "Verifies the missing challenge response on the dedicated authentication trial" })
)

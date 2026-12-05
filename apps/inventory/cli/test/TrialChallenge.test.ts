/**
 * The hosted trial accepts only the expected status and refusal from the deployed Worker.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { vi } from "vitest"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialChallengeCommand } from "../src/commands/Auth/AuthTrialChallenge.command.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const host = "inventory-website-auth-integration-proof.account.workers.dev"
const exercise = (fetch: typeof globalThis.fetch) =>
  ranIn({
    tree: {},
    env: { AUTH_INTEGRATION_TURNSTILE_HOST: host },
    run: cliOf(authTrialChallengeCommand)(["trial-challenge"]).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch))
  })

const missingResponses = () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
  for (let index = 0; index < 4; index++) {
    fetch.mockResolvedValueOnce(Response.json({ code: "MISSING_RESPONSE" }, { status: 400 }))
  }
  return fetch
}

it.effect(
  "checks all seven outcomes on the trial origin and sends the invalid challenge only once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = missingResponses()
      .mockResolvedValueOnce(Response.json({ code: "VERIFICATION_FAILED" }, { status: 403 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
    const ran = yield* exercise(fetch)
    assertSuccess(ran.result, undefined)
    const calls = A.map(fetch.mock.calls, ([url, init]) => {
      const request = new Request(url, init)
      expect(request.method).toBe("POST")
      expect(request.redirect).toBe("manual")
      expect(request.headers.get("origin")).toBe("https://" + host)
      const address = new URL(request.url)
      expect(address.origin).toBe("https://" + host)
      return [address.pathname, request.headers.has("x-captcha-response")]
    })
    expect(calls).toEqual([
      ["/api/auth/sign-in/email", false],
      ["/api/auth/sign-in/username", false],
      ["/api/auth/email-otp/send-verification-otp", false],
      ["/api/auth/sign-in/email-otp", false],
      ["/api/auth/sign-in/email", true],
      ["/api/auth/sign-up/email", false],
      ["/api/auth/request-password-reset", false]
    ])
  })
)

it.effect(
  "refuses an unrelated HTTP 403 even when all four missing challenges were rejected",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = missingResponses().mockResolvedValueOnce(Response.json({ code: "FORBIDDEN" }, { status: 403 }))
    const ran = yield* exercise(fetch)
    assertFailure(
      ran.result,
      CommandFailed.make({
        message: "The invalid response did not return HTTP 403 VERIFICATION_FAILED."
      })
    )
    expect(fetch).toHaveBeenCalledTimes(5)
  })
)

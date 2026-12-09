/**
 * The hosted challenge check accepts only the expected statuses and refusals from the deployed Worker.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { vi } from "vitest"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialChallengeCommand } from "../src/commands/Auth/AuthTrialChallenge.command.ts"
import { ranAgainst } from "./support/folder.ts"

const host = "inventory-website-auth-integration.account.workers.dev"
const exercise = (fetch: typeof globalThis.fetch) =>
  ranAgainst({
    command: authTrialChallengeCommand,
    words: ["trial-challenge"],
    env: { AUTH_INTEGRATION_TURNSTILE_HOST: host, AUTH_INTEGRATION_REVIEWER_PASSWORD: "reviewer-password-for-tests" },
    fetch
  })

const session = () =>
  new Response("{}", {
    status: 200,
    headers: { "set-cookie": "__Secure-inventory.session_token=signed; Path=/; HttpOnly; Secure" }
  })

/** The deployed site as the check expects it, with one answer replaceable by its step's index. */
const hosted = (overrides: Readonly<Record<number, () => Response>> = {}) => {
  const answers: ReadonlyArray<() => Response> = [
    ...A.replicate(() => Response.json({ code: "MISSING_RESPONSE", message: "Missing" }, { status: 400 }), 4),
    () => Response.json({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid" }, { status: 401 }),
    () => new Response(null, { status: 404 }),
    () => new Response(null, { status: 404 }),
    session,
    () => Response.json({ code: "PASSWORD_COMPROMISED", message: "Compromised" }, { status: 400 }),
    session
  ]
  const fetch = vi.fn<typeof globalThis.fetch>()
  A.forEach(answers, (answer, index) => {
    fetch.mockResolvedValueOnce((overrides[index] ?? answer)())
  })
  return fetch
}

it.effect(
  "checks the challenge, the closed routes and HIBP on the pinned origin",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = hosted()
    const ran = yield* exercise(fetch)
    assertSuccess(ran.result, undefined)
    const calls = A.map(fetch.mock.calls, ([url, init]) => {
      const request = new Request(url, init)
      expect(request.redirect).toBe("manual")
      expect(request.headers.get("origin")).toBe("https://" + host)
      return [new URL(request.url).pathname, request.headers.get("x-captcha-response"), request.headers.get("cookie")]
    })
    const token = "XXXX.DUMMY.TOKEN.XXXX"
    const cookie = "__Secure-inventory.session_token=signed"
    expect(calls).toEqual([
      ["/api/auth/sign-in/email", null, null],
      ["/api/auth/sign-in/username", null, null],
      ["/api/auth/email-otp/send-verification-otp", null, null],
      ["/api/auth/sign-in/email-otp", null, null],
      ["/api/auth/sign-in/email", token, null],
      ["/api/auth/sign-up/email", null, null],
      ["/api/auth/request-password-reset", null, null],
      ["/api/auth/sign-in/email", token, null],
      ["/api/auth/change-password", null, cookie],
      ["/api/auth/sign-in/email", token, null]
    ])
  })
)

it.effect(
  "fails when a passed challenge is still refused",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ran = yield* exercise(
      hosted({ 4: () => Response.json({ code: "VERIFICATION_FAILED", message: "Failed" }, { status: 403 }) })
    )
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "sign-in/email with a passed challenge did not return HTTP 401." })
    )
  })
)

it.effect(
  "fails when the breached password is accepted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ran = yield* exercise(hosted({ 8: () => Response.json({ status: true }) }))
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "A change to a breached password did not return HTTP 400." })
    )
  })
)

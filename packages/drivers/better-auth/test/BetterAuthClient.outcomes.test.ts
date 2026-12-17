/**
 * The driver's outcomes beside its refusals: a second factor asked, a fresh sign-in needed, a prompt the person closed,
 * and the seconds a refusal for too many attempts says to wait.
 *
 * decision: 2026-12-16-the-driver-adds-outcomes-beside-its-refusals
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"

import { vi } from "vitest"

import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { PasskeyCalls } from "@beep/better-auth/Client"
import { makeBetterAuthClient, makeMemberPasskeys } from "@beep/better-auth/Client"
import {
  BetterAuthRefused,
  Credentials,
  FreshSignInNeeded,
  PromptCancelled,
  SignInOutcome
} from "@beep/better-auth/ClientSchema"

import { makeBrowserClient } from "../src/internal/browserClient.ts"
import { origin } from "./support/browser.ts"

const clientWithFetch = (customFetchImpl: typeof fetch) =>
  makeBetterAuthClient(Effect.sync(() => makeBrowserClient({ baseURL: origin, fetchOptions: { customFetchImpl } })))

const credentials = Result.getOrThrow(
  Credentials.decodeResult({ email: "dana@example-works.test", password: "a-long-password" })
)

const sentBody = (call: Parameters<typeof fetch>) =>
  Effect.tryPromise({
    try: () => new Request(...call).json(),
    catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
  })

describe("a sign-in's outcome", () => {
  it.effect(
    "is signed in when Better Auth answers with a session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
      const requestFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ token: "t", user: { id: "u" } }))
      const outcome = yield* clientWithFetch(requestFetch).signIn(credentials)
      expect(SignInOutcome.guards.SignedIn(outcome)).toBe(true)
    })
  )

  it.effect(
    "is a second factor asked, with the methods the page can show, and the page stays",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
      const requestFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ twoFactorRedirect: true, twoFactorMethods: ["totp", "sms"] }))
      const outcome = yield* clientWithFetch(requestFetch).signIn(credentials)
      expect(outcome).toStrictEqual(SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] }))
    })
  )

  it.effect(
    "preserves a pending authenticator challenge after emailed-code redemption",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
      const requestFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ twoFactorRedirect: true, twoFactorMethods: ["totp"] }))
      const outcome = yield* clientWithFetch(requestFetch).redeemCode({
        email: credentials.email,
        code: Redacted.make("123456")
      })
      expect(outcome).toStrictEqual(SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] }))
    })
  )

  it.effect(
    "is the same for a username",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
      const requestFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ twoFactorRedirect: true, twoFactorMethods: ["totp"] }))
      const outcome = yield* clientWithFetch(requestFetch).signInUsername({
        username: Redacted.make("dana"),
        password: credentials.password
      })
      expect(SignInOutcome.guards.SecondFactorAsked(outcome)).toBe(true)
    })
  )
})

describe("the second factor", () => {
  it.effect.each([
    { proof: "Authenticator" as const, path: "/two-factor/verify-totp", trusted: true },
    { proof: "RecoveryCode" as const, path: "/two-factor/verify-backup-code", trusted: false }
  ])(
    "sends the $proof to $path, trusting the browser only for an authenticator's code",
    Effect.fnUntraced(function* ({
      proof,
      path,
      trusted
    }): Effect.fn.Return<void, BetterAuthRefused | BetterAuthError> {
      const requestFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ token: "t" }))
      yield* clientWithFetch(requestFetch).verifySecondFactor({
        proof,
        code: Redacted.make("123456"),
        trustBrowser: true
      })
      const [call] = requestFetch.mock.calls
      assertDefined(call)
      expect(new URL(new Request(...call).url).pathname).toBe(`/api/auth${path}`)
      const body = yield* sentBody(call)
      expect(body).toStrictEqual({ code: "123456", trustDevice: trusted })
    })
  )

  it.effect(
    "keeps a wrong code a refusal with its code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const requestFetch = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ code: "INVALID_CODE", message: "Invalid code" }, { status: 401 }))
      const refused = yield* Effect.flip(
        clientWithFetch(requestFetch).verifySecondFactor({
          proof: "Authenticator",
          code: Redacted.make("000000"),
          trustBrowser: false
        })
      )
      assertSome(refused.code, "INVALID_CODE")
    })
  )
})

describe("a refusal for too many attempts", () => {
  const tooMany = (headers: Record<string, string>) =>
    vi.fn<typeof fetch>().mockResolvedValue(Response.json({ message: "Too many requests" }, { status: 429, headers }))

  it.effect(
    "carries Better Auth's X-Retry-After when a code is asked again too soon",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const refused = yield* Effect.flip(
        clientWithFetch(tooMany({ "X-Retry-After": "42" })).requestCode(credentials.email)
      )
      assertSome(refused.status, 429)
      assertSome(refused.retryAfter, 42)
    })
  )

  it.effect(
    "carries it for a password reset's code too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const refused = yield* Effect.flip(
        clientWithFetch(tooMany({ "X-Retry-After": "7" })).requestPasswordReset(credentials.email)
      )
      assertSome(refused.retryAfter, 7)
    })
  )

  it.effect(
    "has none when the header is missing or not whole seconds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const missing = yield* Effect.flip(clientWithFetch(tooMany({})).requestCode(credentials.email))
      assertNone(missing.retryAfter)
      const garbled = yield* Effect.flip(
        clientWithFetch(tooMany({ "X-Retry-After": "soon" })).requestCode(credentials.email)
      )
      assertNone(garbled.retryAfter)
    })
  )
})

describe("a passkey's outcomes", () => {
  const answering = (error: { readonly status: number; readonly code: string }): PasskeyCalls => {
    const refused = vi.fn<PasskeyCalls["signIn"]>().mockResolvedValue({ data: null, error })
    return {
      add: refused,
      signIn: refused,
      remove: () => refused(),
      list: vi.fn<PasskeyCalls["list"]>().mockResolvedValue({ data: [] })
    }
  }

  it.effect(
    "preserves the challenge returned after passkey verification",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused | PromptCancelled | FreshSignInNeeded> {
      const passkeys = makeMemberPasskeys(
        Effect.succeed({
          ...answering({ status: 400, code: "PASSKEY_NOT_FOUND" }),
          signIn: vi
            .fn<PasskeyCalls["signIn"]>()
            .mockResolvedValue({ data: { twoFactorRedirect: true, twoFactorMethods: ["totp"] }, error: null })
        })
      )
      const outcome = yield* passkeys.signIn
      expect(outcome).toStrictEqual(SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] }))
    })
  )

  it.effect(
    "says a sign-in more than a day old as a fresh sign-in needed, not a refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const passkeys = makeMemberPasskeys(Effect.succeed(answering({ status: 403, code: "SESSION_NOT_FRESH" })))
      const failure = yield* Effect.flip(passkeys.add("Work laptop"))
      expect(FreshSignInNeeded.is(failure)).toBe(true)
    })
  )

  it.effect(
    "says a closed prompt as cancelled, not a refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const passkeys = makeMemberPasskeys(Effect.succeed(answering({ status: 400, code: "AUTH_CANCELLED" })))
      const closedSignIn = yield* Effect.flip(passkeys.signIn)
      expect(PromptCancelled.is(closedSignIn)).toBe(true)
      const closedAdd = yield* Effect.flip(passkeys.add("Work laptop"))
      expect(PromptCancelled.is(closedAdd)).toBe(true)
    })
  )

  it.effect(
    "keeps any other code a refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const passkeys = makeMemberPasskeys(Effect.succeed(answering({ status: 400, code: "PASSKEY_NOT_FOUND" })))
      const failure = yield* Effect.flip(passkeys.signIn)
      expect(BetterAuthRefused.is(failure)).toBe(true)
    })
  )
})

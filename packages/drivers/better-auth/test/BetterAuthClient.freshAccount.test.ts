/**
 * Account binding at Better Auth's fetch boundary, including both requests around a WebAuthn prompt.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { afterEach, vi } from "vitest"

import { makeBetterAuthClient, makeMemberPasskeys, withFreshAccount } from "@beep/better-auth/Client"
import type { BetterAuthRefused, FreshSignInNeeded, PromptCancelled } from "@beep/better-auth/ClientSchema"
import { ChallengeResponse, Credentials, SignInOutcome } from "@beep/better-auth/ClientSchema"

import { makeBrowserClient, makePasskeyCalls } from "../src/internal/browserClient.ts"
import { replyingFetch } from "./support/Fetch.fixture.ts"
import { origin } from "./support/browser.ts"

afterEach(() => vi.unstubAllGlobals())

const stubAuthenticator = () => {
  const bytes = new Uint8Array([1]).buffer
  const credential = {
    id: "credential",
    rawId: bytes,
    response: {
      authenticatorData: bytes,
      attestationObject: bytes,
      clientDataJSON: bytes,
      signature: bytes
    },
    type: "public-key",
    getClientExtensionResults: () => ({})
  }
  vi.stubGlobal("PublicKeyCredential", class {})
  vi.stubGlobal("navigator", {
    credentials: {
      get: vi.fn().mockResolvedValue(credential),
      create: vi.fn().mockResolvedValue(credential)
    }
  })
}

const credentials = Result.getOrThrow(
  Credentials.decodeResult({ email: "dana@example-works.test", password: "a-long-password" })
)
const accountHeader = "x-inventory-fresh-account"

const callsOf = (requestFetch: ReturnType<typeof vi.fn<typeof fetch>>) =>
  A.map(requestFetch.mock.calls, (call) => {
    const request = new Request(...call)
    return {
      path: new URL(request.url).pathname,
      account: request.headers.get(accountHeader),
      challenge: request.headers.get("x-captcha-response")
    }
  })

describe("fresh account binding", () => {
  it.effect(
    "binds password proof, second factors and organization restoration to their own fibers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
      const started = yield* Deferred.make<void>()
      const finish = yield* Deferred.make<void>()
      const requestFetch = vi.fn<typeof fetch>(
        replyingFetch((request) => {
          const reply = Effect.sync(() => Response.json({ token: "t" }))
          return request.headers.get(accountHeader) === "original" && Str.endsWith(request.url, "/sign-in/email")
            ? Deferred.succeed(started, undefined).pipe(Effect.andThen(Deferred.await(finish)), Effect.andThen(reply))
            : reply
        })
      )
      const client = makeBetterAuthClient(
        Effect.succeed(makeBrowserClient({ baseURL: origin, fetchOptions: { customFetchImpl: requestFetch } }))
      )
      const password = yield* client
        .signIn(credentials)
        .pipe(
          Effect.provideService(ChallengeResponse, O.some(Redacted.make("turnstile-proof"))),
          withFreshAccount("original"),
          Effect.forkChild
        )
      yield* Deferred.await(started)
      yield* client.signIn(credentials)
      yield* client
        .signInUsername({ username: Redacted.make("dana"), password: credentials.password })
        .pipe(withFreshAccount("other"))
      yield* Deferred.succeed(finish, undefined)
      yield* Fiber.join(password)

      yield* Effect.gen(function* () {
        yield* client.verifySecondFactor({ proof: "Authenticator", code: Redacted.make("123456"), trustBrowser: true })
        yield* client.verifySecondFactor({ proof: "RecoveryCode", code: Redacted.make("recovery"), trustBrowser: true })
        yield* client.setActiveOrganization("working-org")
        yield* client.signOut
      }).pipe(withFreshAccount("original"))
      yield* client.setActiveOrganization("another-org")
      yield* Effect.gen(function* () {
        yield* client.requestCode(credentials.email)
        yield* client.redeemCode({ email: credentials.email, code: Redacted.make("123456") })
      }).pipe(
        Effect.provideService(ChallengeResponse, O.some(Redacted.make("email-proof"))),
        withFreshAccount("original")
      )

      expect(callsOf(requestFetch)).toStrictEqual([
        { path: "/api/auth/sign-in/email", account: "original", challenge: "turnstile-proof" },
        { path: "/api/auth/sign-in/email", account: null, challenge: null },
        { path: "/api/auth/sign-in/username", account: "other", challenge: null },
        { path: "/api/auth/two-factor/verify-totp", account: "original", challenge: null },
        { path: "/api/auth/two-factor/verify-backup-code", account: "original", challenge: null },
        { path: "/api/auth/organization/set-active", account: "original", challenge: null },
        { path: "/api/auth/sign-out", account: null, challenge: null },
        { path: "/api/auth/organization/set-active", account: null, challenge: null },
        { path: "/api/auth/email-otp/send-verification-otp", account: "original", challenge: "email-proof" },
        { path: "/api/auth/sign-in/email-otp", account: "original", challenge: "email-proof" }
      ])
    })
  )

  it.effect(
    "binds both plugin requests for authentication and registration, and only the scoped list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused | FreshSignInNeeded | PromptCancelled> {
      stubAuthenticator()
      const requestFetch = vi.fn<typeof fetch>(
        replyingFetch((request) => {
          const { pathname } = new URL(request.url)
          if (
            Str.endsWith(pathname, "/generate-authenticate-options") ||
            Str.endsWith(pathname, "/generate-register-options")
          ) {
            return Effect.succeed(Response.json({ challenge: "AQ", user: { id: "AQ" } }))
          }
          return Effect.succeed(
            Str.endsWith(pathname, "/list-user-passkeys")
              ? Response.json([])
              : Response.json({ twoFactorRedirect: true, twoFactorMethods: ["totp"] })
          )
        })
      )
      const options = { baseURL: origin, fetchOptions: { customFetchImpl: requestFetch } }
      const passkeys = makeMemberPasskeys(
        Effect.succeed(makePasskeyCalls({ client: makeBrowserClient(options), options }))
      )
      const outcome = yield* passkeys.signIn.pipe(withFreshAccount("original"))
      expect(outcome).toStrictEqual(SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] }))
      yield* passkeys.add("Work laptop").pipe(withFreshAccount("original"))
      yield* passkeys.list.pipe(withFreshAccount("original"))
      yield* passkeys.add("Home laptop")
      yield* passkeys.list
      yield* passkeys.remove("credential").pipe(withFreshAccount("original"))

      expect(callsOf(requestFetch)).toStrictEqual([
        { path: "/api/auth/passkey/generate-authenticate-options", account: "original", challenge: null },
        { path: "/api/auth/passkey/verify-authentication", account: "original", challenge: null },
        { path: "/api/auth/passkey/generate-register-options", account: "original", challenge: null },
        { path: "/api/auth/passkey/verify-registration", account: "original", challenge: null },
        { path: "/api/auth/passkey/list-user-passkeys", account: "original", challenge: null },
        { path: "/api/auth/passkey/generate-register-options", account: null, challenge: null },
        { path: "/api/auth/passkey/verify-registration", account: null, challenge: null },
        { path: "/api/auth/passkey/list-user-passkeys", account: null, challenge: null },
        { path: "/api/auth/passkey/delete-passkey", account: null, challenge: null }
      ])
    })
  )
})

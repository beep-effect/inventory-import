/**
 * Account settings through the installed Better Auth browser client and its fetch boundary.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { vi } from "vitest"

import { makeAccountSettings, withFreshAccount } from "@beep/better-auth/Client"
import { BetterAuthRefused, ChallengeResponse, FreshSignInNeeded } from "@beep/better-auth/ClientSchema"

import { makeBrowserClient, makeSettingsCalls } from "../src/internal/browserClient.ts"
import { origin } from "./support/browser.ts"

const makeClient = (customFetchImpl: typeof fetch) =>
  makeAccountSettings(
    Effect.succeed(makeSettingsCalls(makeBrowserClient({ baseURL: origin, fetchOptions: { customFetchImpl } })))
  )

const accountHeader = "x-inventory-fresh-account"
const challengeHeader = "x-captcha-response"
const authenticatorHeader = "x-inventory-authenticator"
const originalUser = "original-account"
const bound = withFreshAccount(originalUser)
const when = "2026-12-16T12:00:00.000Z"

describe("account settings", () => {
  it.effect(
    "marks the current session, retains its device description and revokes only the chosen session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused | FreshSignInNeeded> {
      const requestFetch = vi.fn<typeof fetch>()
      requestFetch
        .mockResolvedValueOnce(Response.json({ session: { id: "current-id" } }))
        .mockResolvedValueOnce(
          Response.json([
            { id: "other-id", token: "other-token", userAgent: "A browser", updatedAt: when, expiresAt: when },
            { id: "current-id", token: "current-token", userAgent: null, updatedAt: when, expiresAt: when }
          ])
        )
        .mockResolvedValueOnce(Response.json({ status: true }))
      const client = makeClient(requestFetch)
      const [other, current] = yield* client.listSessions.pipe(bound)
      assertDefined(other)
      assertDefined(current)
      expect(other.current).toBe(false)
      expect(current.current).toBe(true)
      expect(DateTime.formatIso(current.updatedAt)).toBe(when)
      assertSome(other.device, "A browser")
      assertNone(current.device)
      expect(Redacted.isRedacted(other.token)).toBe(true)
      yield* client.revokeSession(other.token).pipe(bound)

      const requests = A.map(requestFetch.mock.calls, (call) => new Request(...call))
      expect(A.map(requests, (request) => new URL(request.url).pathname)).toEqual([
        "/api/auth/get-session",
        "/api/auth/list-sessions",
        "/api/auth/revoke-session"
      ])
      expect(A.map(requests, (request) => request.headers.get(accountHeader))).toEqual(A.replicate(originalUser, 3))
      const [read, , revoke] = requests
      assertDefined(read)
      assertDefined(revoke)
      expect(new URL(read.url).searchParams.get("disableCookieCache")).toBe("true")
      expect(new URL(read.url).searchParams.get("disableRefresh")).toBe("true")
      const revokeBody = yield* Effect.promise(() => revoke.json())
      expect(revokeBody).toEqual({ token: "other-token" })
    })
  )

  it.effect(
    "reports a refusal when the server says the target session remains active",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const requestFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: false }))
      const refusal = yield* makeClient(requestFetch)
        .revokeSession(Redacted.make("still-active"))
        .pipe(bound, Effect.flip, Effect.orDie)
      expect(BetterAuthRefused.is(refusal)).toBe(true)
    })
  )

  it.effect(
    "binds the Discord link request to the displayed account and returns to Security",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused | FreshSignInNeeded> {
      const requestFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ redirect: false }))
      yield* makeClient(requestFetch).connectDiscord.pipe(bound)
      expect(requestFetch).toHaveBeenCalledTimes(1)
      const [call] = requestFetch.mock.calls
      assertDefined(call)
      const request = new Request(...call)
      expect(new URL(request.url).pathname).toBe("/api/auth/link-social")
      expect(request.headers.get(accountHeader)).toBe(originalUser)
      const body = yield* Effect.promise(() => request.json())
      expect(body).toEqual({
        provider: "discord",
        callbackURL: "/settings/security",
        errorCallbackURL: "/settings/security?link=discord"
      })
    })
  )

  it.effect(
    "shows only the linked social providers and keeps each consent separately revocable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused | FreshSignInNeeded> {
      const requestFetch = vi.fn<typeof fetch>()
      requestFetch
        .mockResolvedValueOnce(
          Response.json([
            { providerId: "google" },
            { providerId: "credential" },
            { providerId: "discord" },
            { providerId: "microsoft" },
            { providerId: "google" }
          ])
        )
        .mockResolvedValueOnce(
          Response.json([
            { id: "consent-1", clientId: "client-a", referenceId: "org-1", scopes: ["items:read"] },
            { id: "consent-2", clientId: "client-b", referenceId: null, scopes: ["items:read"] }
          ])
        )
        .mockResolvedValueOnce(Response.json({ client_name: "A named app" }))
        .mockResolvedValueOnce(Response.json({ error: "not_found" }, { status: 404 }))
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
      const client = makeClient(requestFetch)
      const linked = yield* client.listLinkedLogins.pipe(bound)
      expect(linked).toEqual(["google", "discord", "microsoft"])
      const [first, second] = yield* client.listConsentedApps.pipe(bound)
      assertDefined(first)
      assertDefined(second)
      assertSome(first.name, "A named app")
      assertSome(first.referenceId, "org-1")
      assertNone(second.name)
      assertNone(second.referenceId)
      yield* client.revokeConsent(second.id).pipe(bound)

      const requests = A.map(requestFetch.mock.calls, (call) => new Request(...call))
      expect(A.map(requests, (request) => new URL(request.url).pathname)).toEqual([
        "/api/auth/list-accounts",
        "/api/auth/oauth2/get-consents",
        "/api/auth/oauth2/public-client",
        "/api/auth/oauth2/public-client",
        "/api/auth/oauth2/delete-consent"
      ])
      expect(A.map(requests, (request) => request.headers.get(accountHeader))).toEqual(A.replicate(originalUser, 5))
      const [, , appA, appB, revoke] = requests
      assertDefined(appA)
      assertDefined(appB)
      assertDefined(revoke)
      expect(new URL(appA.url).searchParams.get("client_id")).toBe("client-a")
      expect(new URL(appB.url).searchParams.get("client_id")).toBe("client-b")
      const revokeBody = yield* Effect.promise(() => revoke.json())
      expect(revokeBody).toEqual({ id: "consent-2" })
    })
  )

  it.effect(
    "sends the password change with the bound account and distinguishes freshness from credential refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const requestFetch = vi.fn<typeof fetch>()
      requestFetch
        .mockResolvedValueOnce(Response.json({ code: "SESSION_NOT_FRESH" }, { status: 403 }))
        .mockResolvedValueOnce(Response.json({ code: "INVALID_PASSWORD" }, { status: 400 }))
        .mockResolvedValueOnce(Response.json({ code: "FRESH_ACCOUNT_CHANGED" }, { status: 409 }))
      const client = makeClient(requestFetch)
      const change = client
        .changePassword({
          currentPassword: Redacted.make("current-password"),
          newPassword: Redacted.make("new-password")
        })
        .pipe(bound, Effect.flip, Effect.orDie)
      const freshness = yield* change
      expect(FreshSignInNeeded.is(freshness)).toBe(true)
      const invalid = yield* change
      expect(BetterAuthRefused.is(invalid)).toBe(true)
      expect(invalid).toMatchObject({ code: O.some("INVALID_PASSWORD") })
      const changed = yield* change
      expect(BetterAuthRefused.is(changed)).toBe(true)
      expect(changed).toMatchObject({ code: O.some("FRESH_ACCOUNT_CHANGED") })
      const [call] = requestFetch.mock.calls
      assertDefined(call)
      const request = new Request(...call)
      expect(new URL(request.url).pathname).toBe("/api/auth/change-password")
      expect(request.headers.get(accountHeader)).toBe(originalUser)
      const requestBody = yield* Effect.promise(() => request.json())
      expect(requestBody).toEqual({
        currentPassword: "current-password",
        newPassword: "new-password"
      })
    })
  )

  it.effect(
    "preserves authenticator proof and Turnstile headers while redacting the provisioning and replacement material",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused | FreshSignInNeeded> {
      const requestFetch = vi.fn<typeof fetch>()
      requestFetch
        .mockResolvedValueOnce(
          Response.json({ enabled: false, hasPassword: false, email: "dana@example.test", userId: originalUser })
        )
        .mockResolvedValueOnce(Response.json({ success: true }))
        .mockResolvedValueOnce(Response.json({ token: "new-session" }))
        .mockResolvedValueOnce(
          Response.json({ totpURI: "otpauth://totp/Example?secret=EXAMPLE", backupCodes: ["first"] })
        )
        .mockResolvedValueOnce(Response.json({ status: true }))
        .mockResolvedValueOnce(Response.json({ status: true, backupCodes: ["replacement"] }))
      const client = makeClient(requestFetch)
      yield* Effect.gen(function* () {
        const status = yield* client.authenticatorStatus
        expect(status.enabled).toBe(false)
        expect(status.userId).toBe(originalUser)
        expect(Redacted.isRedacted(status.email)).toBe(true)
        yield* client.requestAuthenticatorEnrollmentCode(status.email)
        yield* client.redeemAuthenticatorEnrollmentCode({ email: status.email, code: Redacted.make("123456") })
        const material = yield* client.enrollAuthenticator(O.none())
        expect(Redacted.isRedacted(material.totpURI)).toBe(true)
        expect(Redacted.isRedacted(material.backupCodes[0])).toBe(true)
        yield* client.verifyAuthenticator(Redacted.make("012345"))
        const codes = yield* client.regenerateBackupCodes(O.some(Redacted.make("current-password")))
        expect(Redacted.isRedacted(codes[0])).toBe(true)
      }).pipe(bound, Effect.provideService(ChallengeResponse, O.some(Redacted.make("turnstile-proof"))))

      const requests = A.map(requestFetch.mock.calls, (call) => new Request(...call))
      expect(A.map(requests, (request) => new URL(request.url).pathname)).toEqual([
        "/api/auth/authenticator/settings",
        "/api/auth/email-otp/send-verification-otp",
        "/api/auth/sign-in/email-otp",
        "/api/auth/two-factor/enable",
        "/api/auth/two-factor/verify-totp",
        "/api/auth/two-factor/generate-backup-codes"
      ])
      expect(A.map(requests, (request) => request.headers.get(accountHeader))).toEqual(A.replicate(originalUser, 6))
      expect(A.map(requests, (request) => request.headers.get(authenticatorHeader))).toEqual([
        null,
        "enroll",
        "enroll",
        null,
        "enroll",
        null
      ])
      expect(A.map(requests, (request) => request.headers.get(challengeHeader))).toEqual([
        null,
        "turnstile-proof",
        "turnstile-proof",
        null,
        null,
        null
      ])
      const [, send, redeem, enroll, verify, regenerate] = requests
      assertDefined(send)
      assertDefined(redeem)
      assertDefined(enroll)
      assertDefined(verify)
      assertDefined(regenerate)
      const sendBody = yield* Effect.promise(() => send.json())
      expect(sendBody).toEqual({ email: "dana@example.test", type: "sign-in" })
      const redeemBody = yield* Effect.promise(() => redeem.json())
      expect(redeemBody).toEqual({ email: "dana@example.test", otp: "123456" })
      const enrollBody = yield* Effect.promise(() => enroll.json())
      expect(enrollBody).toEqual({})
      const verifyBody = yield* Effect.promise(() => verify.json())
      expect(verifyBody).toEqual({ code: "012345" })
      const regenerateBody = yield* Effect.promise(() => regenerate.json())
      expect(regenerateBody).toEqual({ password: "current-password" })
    })
  )
})

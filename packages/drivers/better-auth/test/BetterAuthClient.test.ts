/**
 * Browser adapter requests and refusals through the SDK's fetch boundary.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { vi } from "vitest"

import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { BetterAuthClient } from "@beep/better-auth/Client"
import { makeBetterAuthClient } from "@beep/better-auth/Client"
import {
  BetterAuthRefused,
  ChallengeResponse,
  ClientAnswer,
  Credentials,
  NewAccount
} from "@beep/better-auth/ClientSchema"
import { throwInTest } from "@beep/test-throw"

import { makeBrowserClient } from "../src/internal/browserClient.ts"
import { unansweredFetch } from "./support/Fetch.fixture.ts"
import { authServer, browser, origin } from "./support/browser.ts"

const clientWithFetch = (customFetchImpl: typeof fetch) =>
  makeBetterAuthClient(Effect.sync(() => makeBrowserClient({ baseURL: origin, fetchOptions: { customFetchImpl } })))

const clientWithResponse = (response: Response) => clientWithFetch(vi.fn<typeof fetch>().mockResolvedValue(response))

describe("Better Auth's browser client requests", () => {
  const credentials = Result.getOrThrow(
    Credentials.decodeResult({ email: "dana@example-works.test", password: "  a-long-password  " })
  )
  const account = NewAccount.make(Struct.assign(credentials, { name: "Dana" }))

  it.effect.each([
    {
      operation: "sign-in",
      path: "/sign-in/email",
      send: (client: BetterAuthClient<never>) => client.signIn(credentials),
      decode: Credentials.FromJson.decodeEffect
    },
    {
      operation: "sign-up",
      path: "/sign-up/email",
      send: (client: BetterAuthClient<never>) => client.signUp(account),
      decode: NewAccount.FromJson.decodeEffect
    }
  ])(
    "sends the $operation password exactly as typed",
    Effect.fnUntraced(function* ({
      path,
      send,
      decode
    }): Effect.fn.Return<void, BetterAuthError | S.SchemaError | BetterAuthRefused> {
      const requestFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}))
      yield* send(clientWithFetch(requestFetch))
      expect(requestFetch).toHaveBeenCalledTimes(1)
      const [call] = requestFetch.mock.calls
      assertDefined(call)
      const request = new Request(...call)
      expect(request.headers.has("x-captcha-response")).toBe(false)
      expect(request.method).toBe("POST")
      expect(new URL(request.url).pathname).toBe(`/api/auth${path}`)
      const body = yield* Effect.tryPromise({
        try: () => request.text(),
        catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
      })
      const sent = yield* decode(body)
      expect(Redacted.value(sent.password)).toBe("  a-long-password  ")
      expect(Formatter.format(sent)).toContain("<redacted>")
      expect(Formatter.format(sent)).not.toContain("a-long-password")
    })
  )
  const token = Redacted.make("fixture-challenge-response")
  it.effect.each([
    { path: "/sign-in/email", send: (client: BetterAuthClient<never>) => client.signIn(credentials) },
    {
      path: "/sign-in/username",
      send: (client: BetterAuthClient<never>) =>
        client.signInUsername({ username: Redacted.make("dana"), password: credentials.password })
    },
    { path: "/sign-up/email", send: (client: BetterAuthClient<never>) => client.signUp(account) },
    {
      path: "/email-otp/send-verification-otp",
      send: (client: BetterAuthClient<never>) => client.requestCode(credentials.email)
    },
    {
      path: "/sign-in/email-otp",
      send: (client: BetterAuthClient<never>) =>
        client.redeemCode({ email: credentials.email, code: Redacted.make("123456") })
    }
  ])(
    "sends the challenge in the header of $path",
    Effect.fnUntraced(function* ({ path, send }): Effect.fn.Return<void, BetterAuthRefused | BetterAuthError> {
      const requestFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}))
      yield* send(clientWithFetch(requestFetch)).pipe(Effect.provideService(ChallengeResponse, O.some(token)))
      expect(requestFetch).toHaveBeenCalledTimes(1)
      const [call] = requestFetch.mock.calls
      assertDefined(call)
      const request = new Request(...call)
      expect(new URL(request.url).pathname).toBe(`/api/auth${path}`)
      expect(request.headers.get("x-captcha-response")).toBe(Redacted.value(token))
      const body = yield* Effect.tryPromise({
        try: () => request.text(),
        catch: (cause) => BetterAuthError.make({ operation: "Handle", cause })
      })
      expect(body).not.toContain(Redacted.value(token))
    })
  )
})

describe("the organization calls a browser is given", () => {
  it("offers choosing an organization, and none that writes an organization or a member", () => {
    const { client } = browser(authServer())
    expect(A.filter(R.keys(client), (name) => /organization|member|invit/i.test(name))).toEqual([
      "setActiveOrganization"
    ])
  })
})

describe("an organization switch", () => {
  it.effect(
    "abandoned while under way, aborts its request instead of letting it complete",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const started = yield* Deferred.make<O.Option<AbortSignal>>()
      const waiting = unansweredFetch({ sent: (signal) => Deferred.doneUnsafe(started, Exit.succeed(signal)) })
      const fiber = yield* clientWithFetch(waiting).setActiveOrganization("org_north").pipe(Effect.forkChild)
      const sent = yield* started.pipe(Deferred.await)
      expect(O.map(sent, (signal) => signal.aborted)).toEqual(O.some(false))
      yield* Fiber.interrupt(fiber)
      expect(O.map(sent, (signal) => signal.aborted)).toEqual(O.some(true))
    })
  )
})

describe("Better Auth's browser client refusals", () => {
  it.effect(
    "fails what needs a session when the browser sends none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const { client } = browser(authServer())
      const chosen = yield* Effect.flip(client.setActiveOrganization("org_prairie"))
      assertSome(chosen.status, 401)
    })
  )

  it.effect(
    "fails with no status when no answer comes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const client = clientWithFetch(() => throwInTest(new TypeError("Failed to fetch")))
      const refused = yield* Effect.flip(client.signOut)
      assertNone(refused.status)
      assertNone(refused.code)
      assertNone(refused.sentence)
    })
  )

  it.effect(
    "fails without a status or sentence when the answer is malformed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const client = clientWithResponse(Response.json({ message: null }, { status: 400 }))
      const refused = yield* Effect.flip(client.signOut)
      assertNone(refused.status)
      assertNone(refused.sentence)
    })
  )

  it.effect(
    "retains a rate-limit status when the server gives no sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const client = clientWithResponse(Response.json({}, { status: 429 }))
      const refused = yield* Effect.flip(client.signOut)
      assertSome(refused.status, 429)
      assertNone(refused.code)
      assertNone(refused.sentence)
    })
  )

  it.effect(
    "keeps the status and sentence when the SDK's code is malformed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const client = clientWithResponse(Response.json({ code: null, message: "Try again." }, { status: 400 }))
      const refused = yield* Effect.flip(client.signOut)
      assertSome(refused.status, 400)
      assertSome(refused.sentence, "Try again.")
      assertNone(refused.code)
    })
  )

  it.effect.each(["USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "PASSWORD_COMPROMISED", "FUTURE_REFUSAL"])(
    "retains the SDK's %s code alongside the status and message",
    Effect.fnUntraced(function* (code: string): Effect.fn.Return<void, void> {
      const message = "The account could not be made."
      const client = clientWithResponse(Response.json({ code, message }, { status: 400 }))
      const refused = yield* Effect.flip(
        client.signUp(
          Result.getOrThrow(
            NewAccount.decodeResult({ name: "Dana", email: "dana@example-works.test", password: "a-long-password" })
          )
        )
      )
      assertSome(refused.status, 400)
      assertSome(refused.code, code)
      assertSome(refused.sentence, message)
    })
  )
})

describe("the SDK's message field", () => {
  const decode = ClientAnswer.decodeUnknownEffect

  it.effect(
    "accepts omission and explicit undefined, and encodes None as omission",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const omitted = yield* decode({ error: { status: 429 } })
      const explicit = yield* decode({ error: { status: 429, code: undefined, message: undefined } })
      assertSome(omitted.error, BetterAuthRefused.make({ status: O.some(429), code: O.none(), sentence: O.none() }))
      assertSome(explicit.error, omitted.error.value)
      const encoded = yield* ClientAnswer.encodeEffect(explicit)
      expect(encoded).toStrictEqual({ error: { status: 429 } })
    })
  )

  it.effect(
    "retains both empty and non-empty strings and rejects null",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ClientAnswer> {
      const empty = yield* decode({ error: { status: 429, message: "" } })
      const text = yield* decode({ error: { status: 429, message: "Try again." } })
      assertSome(empty.error, BetterAuthRefused.make({ status: O.some(429), code: O.none(), sentence: O.some("") }))
      assertSome(
        text.error,
        BetterAuthRefused.make({ status: O.some(429), code: O.none(), sentence: O.some("Try again.") })
      )
      const issue = yield* Effect.flip(decode({ error: { status: 429, message: null } }))
      expect(issue.message).toContain('["error"]["message"]')
    })
  )
})

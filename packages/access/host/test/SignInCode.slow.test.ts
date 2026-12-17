/**
 * Sign-in by emailed code through routes enabled by {@link withSignInCodes}, using {@link SyntheticMailbox} from
 * {@link SignInCodeDelivery.synthetic}: an existing account signs in once with its code and lands in its earliest
 * organization; an expired, a used or an unknown address's code is refused and makes no account; and no response, log
 * line or kept message holds the address or the code in the clear.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer, vi } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import {
  SignInCodeDelivery,
  SignInCodeUndelivered,
  SyntheticMailbox,
  quietDelivery
} from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { authOptions, signInCodeClosedPaths, withSignInCodes } from "@inventory/access-host/AuthOptions"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const origin = "http://inventory.localhost"
const approved = { id: "user_ana", email: "ana@example.test", password: "ana-long-password" }
const unknown = "nobody@example.test"
const at = (millis: number) => DateTime.makeUnsafe(millis).pipe(DateTime.toDateUtc)

type Store = Parameters<typeof memoryAdapter>[0]

/** One approved account, as the seed writes it (address verified), a member of two organizations. */
const makeStore = Effect.fnUntraced(function* (): Effect.fn.Return<Store, AuthCallFailed> {
  const hash = yield* Effect.tryPromise({ try: () => hashPassword(approved.password), catch: rejectedAuthCall })
  return {
    user: [
      { id: approved.id, name: "Ana", email: approved.email, emailVerified: true, createdAt: at(0), updatedAt: at(0) }
    ],
    account: [
      {
        id: "acct_ana",
        userId: approved.id,
        accountId: approved.id,
        providerId: "credential",
        password: hash,
        createdAt: at(0),
        updatedAt: at(0)
      }
    ],
    session: [],
    verification: [],
    member: [
      { id: "mem_late", userId: approved.id, organizationId: "org_late", role: "viewer", createdAt: at(2000) },
      { id: "mem_first", userId: approved.id, organizationId: "org_first", role: "editor", createdAt: at(1000) }
    ],
    organization: []
  }
})

/** What one call of a Better Auth route answered. */
interface Answer {
  readonly status: number
  readonly body: string
  readonly cookie: O.Option<string>
}

const RequestBody = S.fromJsonString(S.Record(S.String, S.String)).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

/** One POST to a Better Auth route, as the browser sends it from the site's own origin. */
const post = (auth: Pick<ReturnType<typeof betterAuth>, "handler">) =>
  Effect.fnUntraced(function* ({
    path,
    body
  }: {
    readonly path: string
    readonly body: Record<string, string>
  }): Effect.fn.Return<Answer, AuthCallFailed> {
    const json = yield* RequestBody.encodeEffect(body).pipe(Effect.mapError(rejectedAuthCall))
    const request = new Request(`${origin}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: json
    })
    const response = yield* Effect.tryPromise({ try: () => auth.handler(request), catch: rejectedAuthCall })
    const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
    return { status: response.status, body: text, cookie: O.fromNullOr(response.headers.get("set-cookie")) }
  })

/** Better Auth with sign-in by code over `store`, delivering through `delivery`, answering one POST at a time. */
const codeRoutes = ({ store, delivery }: { readonly store: Store; readonly delivery: SignInCodeDeliveryShape }) =>
  post(
    betterAuth(
      withSignInCodes(authOptions({ ...choices, database: memoryAdapter(store), secret, rateLimit: false }), delivery)
    )
  )

/** The store and routes backed by the mailbox from {@link SignInCodeDelivery.synthetic}. */
const synthetic = Effect.gen(function* () {
  const store = yield* makeStore()
  const delivery = yield* SignInCodeDelivery
  return { store, call: codeRoutes({ store, delivery }) }
})

/** Open the newest code in {@link SyntheticMailbox} as the person would type it. An empty mailbox fails the test. */
const newestCode = Effect.gen(function* () {
  const mailbox = yield* SyntheticMailbox
  const received = yield* mailbox.received
  const newest = yield* Effect.fromOption(A.last(received)).pipe(Effect.mapError(rejectedAuthCall))
  return Redacted.value(newest.code)
})

/** Every console line written while `effect` ran, as text: Better Auth's logger and the hooks' logs both land here. */
const consoleLines = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => A.map(["log", "info", "warn", "error", "debug"] as const, (level) => vi.spyOn(console, level))),
    (spies) =>
      Effect.map(effect, (value) => ({
        value,
        lines: A.flatMap(spies, (spy) => A.map(spy.mock.calls, (call) => A.join(A.map(call, String), " ")))
      })),
    (spies) => Effect.sync(() => A.forEach(spies, (spy) => spy.mockRestore()))
  )

/** Better Auth reads Date directly: move it on by `by` for `effect`, and put it back however it ends. */
const later: {
  (by: Duration.Duration): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, by: Duration.Duration): Effect.Effect<A, E, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, by: Duration.Duration): Effect.Effect<A, E, R> =>
  Effect.acquireUseRelease(
    Effect.sync(() => vi.useFakeTimers({ toFake: ["Date"], now: vi.getRealSystemTime() + Duration.toMillis(by) })),
    () => effect,
    () => Effect.sync(() => vi.useRealTimers())
  )
)

describe("sign-in by emailed code, its routes", () => {
  it("offers only asking for a code and signing in with it", () => {
    const delivery: SignInCodeDeliveryShape = quietDelivery
    const built = withSignInCodes(authOptions({ ...choices, database: memoryAdapter({}), secret }), delivery)
    expect(built.disabledPaths).toEqual(expect.arrayContaining([...signInCodeClosedPaths, "/update-user"]))
    expect(built.disabledPaths).not.toContain("/sign-in/email-otp")
    expect(built.disabledPaths).not.toContain("/email-otp/send-verification-otp")
    expect(built.disabledPaths).not.toContain("/email-otp/verify-email")
    expect(built.disabledPaths).not.toContain("/email-otp/request-password-reset")
    expect(built.disabledPaths).not.toContain("/email-otp/reset-password")
    expect(built.disabledPaths).not.toContain("/email-otp/request-email-change")
    expect(built.disabledPaths).not.toContain("/email-otp/change-email")
  })

  it.effect(
    "answers a provider refusal as any other request and logs it naming neither the address nor the code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const store = yield* makeStore()
      const undelivered = Effect.fail(SignInCodeUndelivered.make({ provider: "synthetic-refusal" }))
      const refusing: SignInCodeDeliveryShape = { deliver: () => undelivered, deliverInvitation: () => undelivered }
      const call = codeRoutes({ store, delivery: refusing })
      const { value: refused, lines } = yield* consoleLines(
        call({ path: "/email-otp/send-verification-otp", body: { email: approved.email, type: "sign-in" } })
      )
      // The same answer as for an unknown address: a refusal tells nobody whether the account exists.
      expect(refused.status).toBe(200)
      expect(refused.body).not.toContain(approved.email)
      expect(A.join(lines, "\n")).toContain("SignInCodeUndelivered")
      for (const line of lines) expect(line).not.toContain(approved.email)
    })
  )
})

layer(SignInCodeDelivery.synthetic, { buildPerTest: true })("sign-in by emailed code, synthetic mailbox", (it) => {
  it.effect(
    "signs an approved account in once with its code, into its earliest organization, and refuses the code again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      const sent = yield* call({
        path: "/email-otp/send-verification-otp",
        body: { email: "Ana@Example.test", type: "sign-in" }
      })
      expect(sent.status).toBe(200)
      const code = yield* newestCode
      expect(code).toMatch(/^\d{6}$/)
      // Stored hashed: the verification row does not hold the digits.
      const rows = store["verification"]
      assertDefined(rows)
      const stored = A.map(rows, (row) => String(row["value"]))
      expect(stored).toHaveLength(1)
      for (const value of stored) expect(value).not.toContain(code)

      const signedIn = yield* call({ path: "/sign-in/email-otp", body: { email: approved.email, otp: code } })
      expect(signedIn.status).toBe(200)
      const cookie = yield* Effect.fromOption(signedIn.cookie).pipe(Effect.mapError(rejectedAuthCall))
      expect(cookie).toContain("inventory.session_token")
      expect(store["session"]).toEqual([
        expect.objectContaining({ userId: approved.id, activeOrganizationId: "org_first" })
      ])
      // The approved account keeps its password and gains no second user.
      expect(store["user"]).toHaveLength(1)
      expect(store["account"]).toEqual([expect.objectContaining({ id: "acct_ana", providerId: "credential" })])

      const again = yield* call({ path: "/sign-in/email-otp", body: { email: approved.email, otp: code } })
      expect(again.status).toBe(400)
      expect(again.body).toContain("INVALID_OTP")
      expect(store["session"]).toHaveLength(1)
    })
  )

  it.effect(
    "refuses a code after five minutes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      yield* call({ path: "/email-otp/send-verification-otp", body: { email: approved.email, type: "sign-in" } })
      const code = yield* newestCode
      const expired = yield* later(
        call({ path: "/sign-in/email-otp", body: { email: approved.email, otp: code } }),
        Duration.sum(Duration.minutes(5), Duration.seconds(1))
      )
      expect(expired.status).toBe(400)
      expect(expired.body).toContain("OTP_EXPIRED")
      expect(store["session"]).toEqual([])
    })
  )

  it.effect(
    "sends nothing to an unknown address, answers it as any other, and makes no account from any code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      const known = yield* call({
        path: "/email-otp/send-verification-otp",
        body: { email: approved.email, type: "sign-in" }
      })
      const asked = yield* call({ path: "/email-otp/send-verification-otp", body: { email: unknown, type: "sign-in" } })
      expect(asked).toEqual(known)
      const mailbox = yield* SyntheticMailbox
      const received = yield* mailbox.received
      expect(received).toHaveLength(1)
      const knownCode = yield* newestCode
      const borrowed = yield* call({ path: "/sign-in/email-otp", body: { email: unknown, otp: knownCode } })
      expect(borrowed.status).toBe(400)
      const guessed = yield* call({ path: "/sign-in/email-otp", body: { email: unknown, otp: "000000" } })
      expect(guessed.status).toBe(400)
      expect(store["user"]).toHaveLength(1)
      expect(store["session"]).toEqual([])
    })
  )

  it.effect(
    "serves none of the closed email-code routes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { call } = yield* synthetic
      const checked = yield* call({
        path: "/email-otp/check-verification-otp",
        body: { email: approved.email, otp: "000000", type: "sign-in" }
      })
      const deprecated = yield* call({
        path: "/forget-password/email-otp",
        body: { email: approved.email }
      })
      expect(checked.status).toBe(404)
      expect(deprecated.status).toBe(404)
    })
  )

  it.effect(
    "sends an unverified account no code, refuses even its right code as an unknown address's, and keeps its password",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      // An account made by sign-up: its address was never proven, unlike the seeded accounts'.
      const users = store["user"]
      assertDefined(users)
      store["user"] = A.map(users, (row) => ({ ...row, emailVerified: false }))
      store["session"] = [
        { id: "ses_old", userId: approved.id, token: "old", expiresAt: at(4e12), createdAt: at(0), updatedAt: at(0) }
      ]
      const asked = yield* call({
        path: "/email-otp/send-verification-otp",
        body: { email: approved.email, type: "sign-in" }
      })
      const askedUnknown = yield* call({
        path: "/email-otp/send-verification-otp",
        body: { email: unknown, type: "sign-in" }
      })
      expect(asked).toEqual(askedUnknown)
      const mailbox = yield* SyntheticMailbox
      const received = yield* mailbox.received
      expect(received).toEqual([])
      // Better Auth stored a code it never handed over. Put a known one in its place, hashed as Better Auth hashes
      // it, so the refusal below is of the right code, not a wrong one.
      const digest = yield* Effect.tryPromise({
        try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode("123456")),
        catch: rejectedAuthCall
      })
      const hashed = Base64Url.encode(new Uint8Array(digest))
      const verification = store["verification"]
      assertDefined(verification)
      expect(verification).toHaveLength(1)
      store["verification"] = A.map(verification, (row) => ({ ...row, value: `${hashed}:0` }))
      const refused = yield* call({ path: "/sign-in/email-otp", body: { email: approved.email, otp: "123456" } })
      const refusedUnknown = yield* call({ path: "/sign-in/email-otp", body: { email: unknown, otp: "123456" } })
      expect(refused).toEqual(refusedUnknown)
      expect(refused.status).toBe(400)
      expect(refused.body).toContain("INVALID_OTP")
      // Its password, its session and its unverified address are all as they were.
      expect(store["account"]).toEqual([expect.objectContaining({ id: "acct_ana", providerId: "credential" })])
      expect(store["session"]).toEqual([expect.objectContaining({ id: "ses_old" })])
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, emailVerified: false })])
    })
  )

  it.effect(
    "keeps the address and the code out of responses, logs and the kept message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { call } = yield* synthetic
      const { value: answers, lines } = yield* consoleLines(
        Effect.gen(function* () {
          const sent = yield* call({
            path: "/email-otp/send-verification-otp",
            body: { email: approved.email, type: "sign-in" }
          })
          const wrong = yield* call({ path: "/sign-in/email-otp", body: { email: approved.email, otp: "999999" } })
          const code = yield* newestCode
          const signedIn = yield* call({ path: "/sign-in/email-otp", body: { email: approved.email, otp: code } })
          return { sent, wrong, signedIn, code }
        })
      )
      expect(answers.wrong.status).toBe(400)
      expect(answers.signedIn.status).toBe(200)
      for (const answer of [answers.sent, answers.wrong, answers.signedIn]) {
        expect(answer.body).not.toContain(answers.code)
      }
      for (const line of lines) {
        expect(line).not.toContain(answers.code)
        expect(line).not.toContain(approved.email)
      }
      const mailbox = yield* SyntheticMailbox
      const received = yield* mailbox.received
      const kept = A.map(received, (message) => `${Formatter.formatJson(message)} ${Formatter.format(message)}`)
      expect(kept).toHaveLength(1)
      for (const shown of kept) {
        expect(shown).not.toContain(answers.code)
        expect(shown).not.toContain(approved.email)
      }
    })
  )
})

/**
 * Address verification, password reset by code, an address change and an organization invitation, through the same
 * delivery. A reused, expired or wrong code is refused, a reset refuses a breached password, and an address change
 * refuses an address another account already uses.
 *
 * @packageDocumentation
 */

import { expect, layer, vi } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeDelivery, SyntheticMailbox } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { authOptions, withSignInCodes } from "@inventory/access-host/AuthOptions"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const origin = "http://inventory.localhost"
const approved = { id: "user_ana", email: "ana@example.test", password: "ana-long-password" }
const replacement = "replacement-password"
const breached = "password1234"
const fresh = "fresh@example.test"
const at = (millis: number) => DateTime.makeUnsafe(millis).pipe(DateTime.toDateUtc)

type Store = Parameters<typeof memoryAdapter>[0]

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
    member: [],
    organization: [],
    invitation: []
  }
})

interface Answer {
  readonly status: number
  readonly body: string
  readonly cookies: ReadonlyArray<string>
}

const RequestBody = S.fromJsonString(S.Record(S.String, S.String))

const post = (auth: Pick<ReturnType<typeof betterAuth>, "handler">) =>
  Effect.fnUntraced(function* ({
    path,
    body,
    cookie
  }: {
    readonly path: string
    readonly body: Record<string, string>
    readonly cookie?: string
  }): Effect.fn.Return<Answer, AuthCallFailed> {
    const json = yield* S.encodeEffect(RequestBody)(body).pipe(Effect.mapError(rejectedAuthCall))
    const request = new Request(`${origin}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        ...O.match(O.fromNullishOr(cookie), { onNone: () => ({}), onSome: (value) => ({ cookie: value }) })
      },
      body: json
    })
    const response = yield* Effect.tryPromise({ try: () => auth.handler(request), catch: rejectedAuthCall })
    const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
    return { status: response.status, body: text, cookies: response.headers.getSetCookie() }
  })

const codeRoutes = ({
  store,
  delivery,
  pwned
}: {
  readonly store: Store
  readonly delivery: SignInCodeDeliveryShape
  readonly pwned?: boolean
}) =>
  post(
    betterAuth(
      withSignInCodes(
        authOptions({
          ...choices,
          database: memoryAdapter(store),
          secret,
          rateLimit: false,
          pwnedPasswordCheck: pwned === true,
          outbound: O.some(delivery)
        }),
        delivery
      )
    )
  )

const synthetic = Effect.gen(function* () {
  const store = yield* makeStore()
  const delivery = yield* SignInCodeDelivery
  return { store, call: codeRoutes({ store, delivery }) }
})

const newestCode = Effect.gen(function* () {
  const mailbox = yield* SyntheticMailbox
  const received = yield* mailbox.received
  const newest = yield* Effect.fromOption(A.last(received)).pipe(Effect.mapError(rejectedAuthCall))
  return Redacted.value(newest.code)
})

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

const cookiePair = (line: string) => O.match(A.head(line.split(";")), { onNone: () => line, onSome: (pair) => pair })

const sessionFrom = (cookies: ReadonlyArray<string>) =>
  A.findFirst(cookies, (line) => line.includes("inventory.session_token=")).pipe(O.map(cookiePair))

const passwordOf = (store: Store) => {
  const accounts = store["account"]
  assertDefined(accounts)
  const row = accounts[0]
  assertDefined(row)
  return String(row["password"])
}

const markUnverified = (store: Store) => {
  const users = store["user"]
  assertDefined(users)
  store["user"] = A.map(users, (row) => ({ ...row, emailVerified: false }))
}

const claimAddress = (store: Store, email: string) => {
  const users = store["user"]
  assertDefined(users)
  store["user"] = [
    ...users,
    { id: "user_other", name: "Other", email, emailVerified: true, createdAt: at(0), updatedAt: at(0) }
  ]
}

const sha1 = (text: string) =>
  Effect.tryPromise({
    try: async () => {
      const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text))
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
    },
    catch: rejectedAuthCall
  })

const watchingBreach = <A, E, R>(effect: Effect.Effect<A, E, R>, hash: string) =>
  Effect.acquireUseRelease(
    Effect.sync(() =>
      vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
        const url = input instanceof Request ? input.url : String(input)
        const prefix = url.slice(url.lastIndexOf("/") + 1).toUpperCase()
        const suffix = hash.slice(5)
        const line = hash.startsWith(prefix) ? `${suffix}:4` : "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0"
        return Promise.resolve(new Response(`${line}\n`))
      })
    ),
    () => effect,
    (spy) => Effect.sync(() => spy.mockRestore())
  )

const fiveMinutes = Duration.sum(Duration.minutes(5), Duration.seconds(1))

const plantCode = (store: Store, code: string) =>
  Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)),
    catch: rejectedAuthCall
  }).pipe(
    Effect.map((digest) => {
      const hashed = Base64Url.encode(new Uint8Array(digest))
      const verification = store["verification"]
      assertDefined(verification)
      store["verification"] = A.map(verification, (row) => ({ ...row, value: `${hashed}:0` }))
    })
  )

const changeSession = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly store: Store
    readonly call: ReturnType<typeof codeRoutes>
    readonly cookie: string
    readonly current: string
  },
  AuthCallFailed,
  SignInCodeDelivery | SyntheticMailbox
> {
  const { store, call } = yield* synthetic
  const signedIn = yield* call({
    path: "/sign-in/email",
    body: { email: approved.email, password: approved.password }
  })
  const cookie = yield* Effect.fromOption(sessionFrom(signedIn.cookies)).pipe(Effect.mapError(rejectedAuthCall))
  yield* call({
    path: "/email-otp/send-verification-otp",
    body: { email: approved.email, type: "email-verification" }
  })
  const current = yield* newestCode
  return { store, call, cookie, current }
})

layer(SignInCodeDelivery.synthetic, { buildPerTest: true })("email code flows", (it) => {
  it.effect(
    "refuses a wrong verification code and leaves the address unverified",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      markUnverified(store)
      const sent = yield* call({
        path: "/email-otp/send-verification-otp",
        body: { email: approved.email, type: "email-verification" }
      })
      expect(sent.status).toBe(200)
      const wrong = yield* call({ path: "/email-otp/verify-email", body: { email: approved.email, otp: "000000" } })
      expect(wrong.status).toBe(400)
      expect(wrong.body).toContain("INVALID_OTP")
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, emailVerified: false })])
    })
  )

  it.effect(
    "refuses an expired verification code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { call } = yield* synthetic
      yield* call({
        path: "/email-otp/send-verification-otp",
        body: { email: approved.email, type: "email-verification" }
      })
      const code = yield* newestCode
      const expired = yield* later(
        call({ path: "/email-otp/verify-email", body: { email: approved.email, otp: code } }),
        fiveMinutes
      )
      expect(expired.status).toBe(400)
      expect(expired.body).toContain("OTP_EXPIRED")
    })
  )

  it.effect(
    "verifies an address once and refuses the code again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      markUnverified(store)
      yield* call({
        path: "/email-otp/send-verification-otp",
        body: { email: approved.email, type: "email-verification" }
      })
      const code = yield* newestCode
      const verified = yield* call({ path: "/email-otp/verify-email", body: { email: approved.email, otp: code } })
      expect(verified.status).toBe(200)
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, emailVerified: true })])
      const again = yield* call({ path: "/email-otp/verify-email", body: { email: approved.email, otp: code } })
      expect(again.status).toBe(400)
      expect(again.body).toContain("INVALID_OTP")
    })
  )

  it.effect(
    "refuses a wrong reset code and keeps the password",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      const before = passwordOf(store)
      yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      const wrong = yield* call({
        path: "/email-otp/reset-password",
        body: { email: approved.email, otp: "000000", password: replacement }
      })
      expect(wrong.status).toBe(400)
      expect(wrong.body).toContain("INVALID_OTP")
      expect(passwordOf(store)).toBe(before)
    })
  )

  it.effect(
    "refuses an expired reset code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { call } = yield* synthetic
      yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      const code = yield* newestCode
      const expired = yield* later(
        call({
          path: "/email-otp/reset-password",
          body: { email: approved.email, otp: code, password: replacement }
        }),
        fiveMinutes
      )
      expect(expired.status).toBe(400)
      expect(expired.body).toContain("OTP_EXPIRED")
    })
  )

  it.effect(
    "resets a password once and refuses the code again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      const before = passwordOf(store)
      yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      const code = yield* newestCode
      const reset = yield* call({
        path: "/email-otp/reset-password",
        body: { email: approved.email, otp: code, password: replacement }
      })
      expect(reset.status).toBe(200)
      expect(passwordOf(store)).not.toBe(before)
      const again = yield* call({
        path: "/email-otp/reset-password",
        body: { email: approved.email, otp: code, password: "another-long-password" }
      })
      expect(again.status).toBe(400)
      expect(again.body).toContain("INVALID_OTP")
    })
  )

  it.effect(
    "refuses a breached password on reset and keeps the old one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const store = yield* makeStore()
      const delivery = yield* SignInCodeDelivery
      const call = codeRoutes({ store, delivery, pwned: true })
      const before = passwordOf(store)
      yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      const code = yield* newestCode
      const hash = yield* sha1(breached)
      const reset = yield* watchingBreach(
        call({
          path: "/email-otp/reset-password",
          body: { email: approved.email, otp: code, password: breached }
        }),
        hash
      )
      expect(reset.status).toBe(400)
      expect(reset.body).toContain("PASSWORD_COMPROMISED")
      expect(passwordOf(store)).toBe(before)
    })
  )

  it.effect(
    "sends a verified account a reset code and an unverified account the same answer with no code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      const before = passwordOf(store)
      const verifiedAsk = yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      const mailbox = yield* SyntheticMailbox
      expect(yield* mailbox.received).toHaveLength(1)
      markUnverified(store)
      const unverifiedAsk = yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      expect(unverifiedAsk.status).toBe(verifiedAsk.status)
      expect(unverifiedAsk.body).toBe(verifiedAsk.body)
      expect(yield* mailbox.received).toHaveLength(1)
      expect(passwordOf(store)).toBe(before)
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, emailVerified: false })])
    })
  )

  it.effect(
    "refuses a reset for an unverified account and keeps its password",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      const before = passwordOf(store)
      markUnverified(store)
      yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      yield* plantCode(store, "123456")
      const refused = yield* call({
        path: "/email-otp/reset-password",
        body: { email: approved.email, otp: "123456", password: replacement }
      })
      expect(refused.status).toBe(400)
      expect(refused.body).toContain("INVALID_OTP")
      expect(passwordOf(store)).toBe(before)
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, emailVerified: false })])
    })
  )

  it.effect(
    "refuses a wrong code for an address change and keeps the address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call, cookie, current } = yield* changeSession()
      yield* call({ path: "/email-otp/request-email-change", body: { newEmail: fresh, otp: current }, cookie })
      const wrong = yield* call({ path: "/email-otp/change-email", body: { newEmail: fresh, otp: "000000" }, cookie })
      expect(wrong.status).toBe(400)
      expect(wrong.body).toContain("INVALID_OTP")
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, email: approved.email })])
    })
  )

  it.effect(
    "refuses an expired code for an address change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { call, cookie, current } = yield* changeSession()
      yield* call({ path: "/email-otp/request-email-change", body: { newEmail: fresh, otp: current }, cookie })
      const code = yield* newestCode
      const expired = yield* later(
        call({ path: "/email-otp/change-email", body: { newEmail: fresh, otp: code }, cookie }),
        fiveMinutes
      )
      expect(expired.status).toBe(400)
      expect(expired.body).toContain("OTP_EXPIRED")
    })
  )

  it.effect(
    "changes an address after the current address's code and the new address's code, then refuses the second code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call, cookie, current } = yield* changeSession()
      yield* call({ path: "/email-otp/request-email-change", body: { newEmail: fresh, otp: current }, cookie })
      const code = yield* newestCode
      const changed = yield* call({ path: "/email-otp/change-email", body: { newEmail: fresh, otp: code }, cookie })
      expect(changed.status).toBe(200)
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, email: fresh, emailVerified: true })])
      const again = yield* call({ path: "/email-otp/change-email", body: { newEmail: fresh, otp: code }, cookie })
      expect(again.status).toBe(400)
      expect(again.body).toContain("INVALID_OTP")
    })
  )

  it.effect(
    "refuses an address change that does not include the current address's code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call, cookie } = yield* changeSession()
      const refused = yield* call({ path: "/email-otp/request-email-change", body: { newEmail: fresh }, cookie })
      expect(refused.status).toBe(400)
      expect(refused.body).toContain("OTP is required to verify current email")
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, email: approved.email })])
    })
  )

  it.effect(
    "refuses a wrong code from the current address and keeps the address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call, cookie } = yield* changeSession()
      const refused = yield* call({
        path: "/email-otp/request-email-change",
        body: { newEmail: fresh, otp: "000000" },
        cookie
      })
      expect(refused.status).toBe(400)
      expect(refused.body).toContain("INVALID_OTP")
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, email: approved.email })])
      const mailbox = yield* SyntheticMailbox
      expect(yield* mailbox.received).toHaveLength(1)
    })
  )

  it.effect(
    "refuses an address change to an address another account already uses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call, cookie, current } = yield* changeSession()
      yield* call({ path: "/email-otp/request-email-change", body: { newEmail: fresh, otp: current }, cookie })
      const code = yield* newestCode
      claimAddress(store, fresh)
      const refused = yield* call({ path: "/email-otp/change-email", body: { newEmail: fresh, otp: code }, cookie })
      expect(refused.status).toBe(400)
      expect(refused.body).toContain("Email already in use")
      expect(store["user"]).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: approved.id, email: approved.email })])
      )
    })
  )

  it.effect(
    "sends an organization invitation through the same delivery",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { call } = yield* synthetic
      const signedIn = yield* call({
        path: "/sign-in/email",
        body: { email: approved.email, password: approved.password }
      })
      const cookie = yield* Effect.fromOption(sessionFrom(signedIn.cookies)).pipe(Effect.mapError(rejectedAuthCall))
      const created = yield* call({
        path: "/organization/create",
        body: { name: "Sample Supply", slug: "sample-supply" },
        cookie
      })
      expect(created.status).toBe(200)
      const invited = yield* call({
        path: "/organization/invite-member",
        body: { email: "guest@example.test", role: "viewer" },
        cookie
      })
      expect(invited.status).toBe(200)
      const mailbox = yield* SyntheticMailbox
      const invitations = yield* mailbox.invitations
      expect(invitations).toHaveLength(1)
      const invitation = yield* Effect.fromOption(A.head(invitations)).pipe(Effect.mapError(rejectedAuthCall))
      expect(invitation.organization).toBe("Sample Supply")
    })
  )
})

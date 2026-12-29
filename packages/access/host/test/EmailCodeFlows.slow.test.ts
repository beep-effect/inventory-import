/**
 * Address verification, password reset by code, an address change and an organization invitation, through the same
 * {@link SignInCodeDelivery}. A reused, expired or wrong code is refused, a reset refuses a breached password, and an address change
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
import * as Str from "effect/String"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Hex from "effect/encoding/Hex"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { withStatics } from "@beep/schema/SchemaUtils"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeDelivery, SyntheticMailbox } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { withDeclared } from "@inventory/access-host/AuthComposition"
import { authOptions, withSignInCodes } from "@inventory/access-host/AuthOptions"

import { profileVerification } from "../src/internal/profileVerification.ts"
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
    invitation: [],
    organizationRole: [],
    team: [],
    teamMember: []
  }
})

interface Answer {
  readonly status: number
  readonly body: string
  readonly cookies: ReadonlyArray<string>
}

const RequestBody = S.fromJsonString(S.Record(S.String, S.String)).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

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
    const json = yield* RequestBody.encodeEffect(body).pipe(Effect.mapError(rejectedAuthCall))
    const headers = new Headers({ "content-type": "application/json", origin })
    O.fromNullishOr(cookie).pipe(
      O.toArray,
      A.forEach((value) => headers.set("cookie", value))
    )
    const request = new Request(`${origin}/api/auth${path}`, { method: "POST", headers, body: json })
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

const cookiePair = (line: string) => A.headNonEmpty(Str.split(line, ";"))

const sessionFrom = (cookies: ReadonlyArray<string>) =>
  A.findFirst(cookies, Str.includes("inventory.session_token=")).pipe(O.map(cookiePair))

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

/** Another account that holds `email`. */
const claimAddress: {
  (email: string): (store: Store) => void
  (store: Store, email: string): void
} = dual(2, (store: Store, email: string): void => {
  const users = store["user"]
  assertDefined(users)
  store["user"] = A.append(users, {
    id: "user_other",
    name: "Other",
    email,
    emailVerified: true,
    createdAt: at(0),
    updatedAt: at(0)
  })
})

/** The SHA-1 of `text` in hexadecimal, as the breach service indexes it (it compares without regard to case). */
const sha1 = (text: string) =>
  Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-1", new TextEncoder().encode(text)),
    catch: rejectedAuthCall
  }).pipe(Effect.map((digest) => Hex.encode(new Uint8Array(digest))))

/** The effect's result, and the URL of every request it sent. */
interface Watched<A> {
  readonly result: A
  readonly calls: ReadonlyArray<string>
}

/**
 * Simulates four sightings of the password whose {@link sha1} digest is `hash`.
 * The returned {@link Watched} value records the result and every request URL.
 */
const watchingBreach: {
  (hash: string): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<Watched<A>, E, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, hash: string): Effect.Effect<Watched<A>, E, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, hash: string): Effect.Effect<Watched<A>, E, R> =>
  Effect.acquireUseRelease(
    Effect.sync(() => vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(`${Str.slice(hash, 5)}:4\n`))),
    (spy) =>
      Effect.map(effect, (result) => ({
        result,
        calls: A.map(spy.mock.calls, ([input]) => (input instanceof Request ? input.url : String(input)))
      })),
    (spy) => Effect.sync(() => spy.mockRestore())
  )
)

const fiveMinutes = Duration.sum(Duration.minutes(5), Duration.seconds(1))

/** Every stored code becomes `code`, as Better Auth stores it hashed. */
const plantCode: {
  (code: string): (store: Store) => Effect.Effect<void, AuthCallFailed>
  (store: Store, code: string): Effect.Effect<void, AuthCallFailed>
} = dual(2, (store: Store, code: string): Effect.Effect<void, AuthCallFailed> =>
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
    "requires the named account's fresh password session and only exposes verification",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const store = yield* makeStore()
      markUnverified(store)
      const { deliver } = yield* SignInCodeDelivery
      const recipient = yield* AccountEmail.decodeEffect(approved.email).pipe(Effect.mapError(rejectedAuthCall))
      const rules = authOptions({ ...choices, database: memoryAdapter(store), secret, rateLimit: false })
      const call = post(
        betterAuth(withDeclared({ rules, declared: [profileVerification({ origin, recipient, deliver })] }))
      )
      const path = "/email-otp/send-verification-otp"
      const body = { email: approved.email, type: "email-verification" }
      expect((yield* call({ path, body })).status).toBe(403)
      const login = yield* call({
        path: "/sign-in/email",
        body: { email: approved.email, password: approved.password }
      })
      expect(login.status).toBe(200)
      const cookie = A.join(A.map(login.cookies, cookiePair), "; ")
      const session = yield* Effect.fromOption(sessionFrom(login.cookies)).pipe(Effect.mapError(rejectedAuthCall))
      expect((yield* call({ path, body, cookie: session })).status).toBe(403)
      expect((yield* later(call({ path, body, cookie }), Duration.minutes(11))).status).toBe(403)
      expect((yield* call({ path, body: { ...body, email: fresh }, cookie })).status).toBe(403)
      expect((yield* call({ path, body: { ...body, type: "sign-in" }, cookie })).status).toBe(403)
      expect((yield* call({ path: "/email-otp/request-password-reset", body, cookie })).status).toBe(404)
      expect((yield* call({ path: "/sign-in/email-otp", body, cookie })).status).toBe(404)
      const mailbox = yield* SyntheticMailbox
      const beforeVerification = yield* mailbox.received
      expect(beforeVerification).toHaveLength(0)
      expect((yield* call({ path, body, cookie })).status).toBe(200)
      const expired = yield* newestCode
      expect(
        (yield* later(
          call({ path: "/email-otp/verify-email", body: { email: approved.email, otp: expired }, cookie }),
          fiveMinutes
        )).status
      ).toBe(400)
      expect((yield* call({ path, body, cookie })).status).toBe(200)
      const otp = yield* newestCode
      const verify = { path: "/email-otp/verify-email", body: { email: approved.email, otp }, cookie }
      expect((yield* call({ ...verify, cookie: session })).status).toBe(403)
      expect((yield* call({ ...verify, body: { email: approved.email, otp: "invalid" } })).status).toBe(400)
      expect((yield* call(verify)).status).toBe(200)
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, emailVerified: true })])
      expect((yield* call(verify)).status).toBe(403)
      expect((yield* call({ path, body, cookie })).status).toBe(403)
      const afterVerification = yield* mailbox.received
      expect(afterVerification).toHaveLength(2)
    })
  )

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
      const { result: reset, calls } = yield* watchingBreach(
        call({
          path: "/email-otp/reset-password",
          body: { email: approved.email, otp: code, password: breached }
        }),
        hash
      )
      // Only the first five characters of the hash go out: never the password.
      expect(calls).toEqual([expect.stringMatching(new RegExp(`/range/${Str.takeLeft(hash, 5)}$`, "i"))])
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
      const first = yield* mailbox.received
      expect(first).toHaveLength(1)
      markUnverified(store)
      const unverifiedAsk = yield* call({ path: "/email-otp/request-password-reset", body: { email: approved.email } })
      expect(unverifiedAsk.status).toBe(verifiedAsk.status)
      expect(unverifiedAsk.body).toBe(verifiedAsk.body)
      const after = yield* mailbox.received
      expect(after).toHaveLength(1)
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
      const mailbox = yield* SyntheticMailbox
      const received = yield* mailbox.received
      expect(A.map(received, (message) => message.purpose)).toEqual(["email-verification", "change-email"])
      const changed = yield* call({ path: "/email-otp/change-email", body: { newEmail: fresh, otp: code }, cookie })
      expect(changed.status).toBe(200)
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, email: fresh, emailVerified: true })])
      // The change spent the code: nothing is left stored to check a second use against.
      expect(store["verification"]).toEqual([])
      const again = yield* call({ path: "/email-otp/change-email", body: { newEmail: fresh, otp: code }, cookie })
      expect(again.status).toBe(400)
      expect(store["user"]).toEqual([expect.objectContaining({ id: approved.id, email: fresh, emailVerified: true })])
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
      const received = yield* mailbox.received
      expect(received).toHaveLength(1)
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
    "sends no organization invitation: Better Auth's invitation route is closed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const { store, call } = yield* synthetic
      const createdAt = at(1000)
      store["organization"] = [{ id: "org_sample", name: "Sample Supply", slug: "sample-supply", createdAt }]
      store["member"] = [
        { id: "mem_approved", organizationId: "org_sample", userId: approved.id, role: "admin", createdAt }
      ]
      const signedIn = yield* call({
        path: "/sign-in/email",
        body: { email: approved.email, password: approved.password }
      })
      const cookie = yield* Effect.fromOption(sessionFrom(signedIn.cookies)).pipe(Effect.mapError(rejectedAuthCall))
      expect(store["session"]).toContainEqual(expect.objectContaining({ activeOrganizationId: "org_sample" }))
      const invited = yield* call({
        path: "/organization/invite-member",
        body: { email: "guest@example.test", role: "viewer" },
        cookie
      })
      expect(invited.status).toBe(404)
      const mailbox = yield* SyntheticMailbox
      const invitations = yield* mailbox.invitations
      expect(invitations).toEqual([])
    })
  )
})

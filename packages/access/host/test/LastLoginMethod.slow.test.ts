/**
 * Better Auth records the last {@link LoginMethod} in the page-readable cookie named by
 * {@link lastLoginMethodCookie}. Password sign-in sets `email` and code sign-in sets `email-otp`. The cookie
 * uses the app's prefix and session cookie scope. A refused sign-in leaves the previous method intact.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { LoginMethod, lastLoginMethodCookie } from "@beep/better-auth/ClientSchema"
import { readerTags } from "@beep/locale/LocaleTag"
import { withStatics } from "@beep/schema/SchemaUtils"

import { SignInCodeDelivery, SyntheticMailbox } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { authOptions, withSignInCodes } from "@inventory/access-host/AuthOptions"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const origin = "http://inventory.localhost"
const approved = { id: "user_ana", email: "ana@example.test", password: "ana-long-password" }
const at = (millis: number) => DateTime.makeUnsafe(millis).pipe(DateTime.toDateUtc)

type Store = Parameters<typeof memoryAdapter>[0]

/** One approved account with a password and a verified address, a member of one organization. */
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
    member: [{ id: "mem_ana", userId: approved.id, organizationId: "org_ana", role: "editor", createdAt: at(0) }],
    organization: []
  }
})

const RequestBody = S.fromJsonString(S.Record(S.String, S.String)).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

/** One POST: the route under /api/auth and its JSON body. */
interface Sent {
  readonly headers?: R.ReadonlyRecord<string, string>
  readonly path: string
  readonly body: Record<string, string>
}

/** What one POST answered: its status and the cookies it set. */
interface Answer {
  readonly response: Response
  readonly status: number
  readonly set: Cookies.Cookies
}

/**
 * A same-origin browser over {@link authOptions} with code sign-in enabled by {@link withSignInCodes}. It posts
 * each {@link Sent} request, keeps the cookies each answer sets and exposes its cookie jar.
 */
const makeBrowser = Effect.fnUntraced(function* (input: { readonly secureCookies: boolean }): Effect.fn.Return<
  {
    readonly post: (sent: Sent) => Effect.Effect<Answer, AuthCallFailed>
    readonly jar: () => Cookies.Cookies
  },
  AuthCallFailed,
  SignInCodeDelivery
> {
  const store = yield* makeStore()
  const delivery = yield* SignInCodeDelivery
  const auth = betterAuth(
    withSignInCodes(
      authOptions({
        ...choices,
        secureCookies: input.secureCookies,
        database: memoryAdapter(store),
        secret,
        rateLimit: false
      }),
      delivery
    )
  )
  let jar = Cookies.empty
  const post = Effect.fnUntraced(function* ({
    path,
    body,
    headers: extra
  }: Sent): Effect.fn.Return<Answer, AuthCallFailed> {
    const json = yield* RequestBody.encodeEffect(body).pipe(Effect.mapError(rejectedAuthCall))
    const headers = new Headers({ ...extra, "content-type": "application/json", origin })
    const cookie = Cookies.toCookieHeader(jar)
    if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
    const request = new Request(`${origin}/api/auth${path}`, { method: "POST", headers, body: json })
    const response = yield* Effect.tryPromise({ try: () => auth.handler(request), catch: rejectedAuthCall })
    const set = Cookies.fromSetCookie(response.headers.getSetCookie())
    jar = Cookies.merge(jar, set)
    return { status: response.status, set, response }
  })
  return { post, jar: () => jar }
})

/** Opens the newest sign-in code in the {@link SyntheticMailbox}. */
const newestCode = Effect.gen(function* () {
  const mailbox = yield* SyntheticMailbox
  const received = yield* mailbox.received
  const newest = yield* Effect.fromOption(A.last(received)).pipe(Effect.mapError(rejectedAuthCall))
  return Redacted.value(newest.code)
})

/**
 * Reads {@link lastLoginMethodCookie} from the browser's cookies and decodes it with {@link LoginMethod} as the
 * page does.
 */
const markedIn = (cookies: Cookies.Cookies): O.Option<LoginMethod> =>
  cookies.pipe(
    Cookies.get(lastLoginMethodCookie),
    O.flatMap((cookie) => LoginMethod.decodeUnknownOption(cookie.value))
  )

const thirtyDays = Duration.toSeconds(Duration.days(30))

describe("the last sign-in method's cookie name", () => {
  it("is under the session cookie's prefix", () => {
    expect(Str.startsWith("inventory.")(lastLoginMethodCookie)).toBe(true)
  })
})

layer(SignInCodeDelivery.synthetic, { buildPerTest: true })("the last sign-in method", (it) => {
  it.effect(
    "translates a refusal in Spanish and falls back to English for an unsupported language",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery> {
      const browser = yield* makeBrowser({ secureCookies: false })
      for (const [language, message] of [
        [readerTags.spanish, "Correo electrónico o contraseña no válidos"],
        [readerTags.mexicanSpanish, "Correo electrónico o contraseña no válidos"],
        ["fr", "Invalid email or password"]
      ] as const) {
        const answer = yield* browser.post({
          path: "/sign-in/email",
          body: { email: approved.email, password: "a-wrong-long-password" },
          headers: R.singleton("accept-language", language)
        })
        const body = yield* Effect.tryPromise({ try: () => answer.response.json(), catch: rejectedAuthCall })
        expect(answer.status).toBe(401)
        expect(body).toMatchObject({ code: "INVALID_EMAIL_OR_PASSWORD", message })
      }
    })
  )

  it.effect(
    "marks a password sign-in as email, in a cookie scoped as the session cookie and readable by the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery> {
      const browser = yield* makeBrowser({ secureCookies: false })
      const signedIn = yield* browser.post({
        path: "/sign-in/email",
        body: { email: approved.email, password: approved.password }
      })
      expect(signedIn.status).toBe(200)
      assertSome(markedIn(signedIn.set), LoginMethod.Enum.email)
      const session = yield* signedIn.set.pipe(
        Cookies.get("inventory.session_token"),
        Effect.fromOption,
        Effect.mapError(rejectedAuthCall)
      )
      const mark = yield* signedIn.set.pipe(
        Cookies.get(lastLoginMethodCookie),
        Effect.fromOption,
        Effect.mapError(rejectedAuthCall)
      )
      const sessionOptions = session.options
      const hintOptions = mark.options
      assertDefined(sessionOptions)
      assertDefined(hintOptions)
      expect(sessionOptions.httpOnly).toBe(true)
      expect(hintOptions.httpOnly).not.toBe(true)
      expect(hintOptions.path).toBe(sessionOptions.path)
      expect(hintOptions.sameSite).toBe(sessionOptions.sameSite)
      expect(hintOptions.secure).toBe(sessionOptions.secure)
      expect(
        O.map(O.fromUndefinedOr(hintOptions.maxAge), (age) => Duration.toSeconds(Duration.fromInputUnsafe(age)))
      ).toEqual(O.some(thirtyDays))
    })
  )

  it.effect(
    "is Secure where the session cookie is, and keeps its own name beside the __Secure- session cookie",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery> {
      const browser = yield* makeBrowser({ secureCookies: true })
      const signedIn = yield* browser.post({
        path: "/sign-in/email",
        body: { email: approved.email, password: approved.password }
      })
      expect(signedIn.status).toBe(200)
      const session = yield* signedIn.set.pipe(
        Cookies.get("__Secure-inventory.session_token"),
        Effect.fromOption,
        Effect.mapError(rejectedAuthCall)
      )
      const mark = yield* signedIn.set.pipe(
        Cookies.get(lastLoginMethodCookie),
        Effect.fromOption,
        Effect.mapError(rejectedAuthCall)
      )
      expect(session.options?.secure).toBe(true)
      expect(mark.options?.secure).toBe(true)
      expect(mark.options?.sameSite).toBe(session.options?.sameSite)
      expect(mark.value).toBe(LoginMethod.Enum.email)
    })
  )

  it.effect(
    "marks a sign-in by code as email-otp, and a refused sign-in after it leaves that mark",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery | SyntheticMailbox> {
      const browser = yield* makeBrowser({ secureCookies: false })
      const asked = yield* browser.post({
        path: "/email-otp/send-verification-otp",
        body: { email: approved.email, type: "sign-in" }
      })
      expect(asked.status).toBe(200)
      // Asking for a code opens no session, so it marks nothing.
      expect(markedIn(asked.set)).toEqual(O.none())
      const code = yield* newestCode
      const signedIn = yield* browser.post({ path: "/sign-in/email-otp", body: { email: approved.email, otp: code } })
      expect(signedIn.status).toBe(200)
      assertSome(markedIn(browser.jar()), LoginMethod.Enum["email-otp"])

      const refused = yield* browser.post({
        path: "/sign-in/email",
        body: {
          email: approved.email,
          password: "a-wrong-long-password"
        }
      })
      expect(refused.status).toBe(401)
      expect(Cookies.get(refused.set, lastLoginMethodCookie)).toEqual(O.none())
      assertSome(markedIn(browser.jar()), LoginMethod.Enum["email-otp"])
    })
  )

  it.effect(
    "writes nothing for a refused first sign-in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed, SignInCodeDelivery> {
      const browser = yield* makeBrowser({ secureCookies: false })
      const refused = yield* browser.post({
        path: "/sign-in/email",
        body: {
          email: approved.email,
          password: "a-wrong-long-password"
        }
      })
      expect(refused.status).toBe(401)
      expect(markedIn(browser.jar())).toEqual(O.none())
    })
  )
})

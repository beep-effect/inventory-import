/**
 * Better Auth's optional configuration stays compatible at its boundary, including the callback hooks.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { signUpClosedMessage, signUpEmailRefusedMessage } from "@inventory/access-domain/Session/SignUp.rules"
import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
import { AuthCallRejected, InvalidAuthBaseUrl, authOptions } from "@inventory/access-host/AuthOptions"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const database = () =>
  memoryAdapter({ user: [], session: [], account: [], verification: [], member: [], organization: [] })
const user = {
  id: "user",
  name: "Ada",
  email: "ada@example.test",
  emailVerified: false,
  createdAt: DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc),
  updatedAt: DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)
}
/**
 * Asks the sign-up hook of `options` to make `candidate`, and reads the refusal it must answer with: Better Auth's
 * status and the sentence the person reads.
 */
const refusalOf =
  (candidate: typeof user) =>
  (
    options: ReturnType<typeof authOptions>
  ): Effect.Effect<{ readonly status: string; readonly message: string }, AuthCallFailed | void> =>
    Effect.tryPromise({ try: () => options.databaseHooks.user.create.before(candidate), catch: rejectedAuthCall }).pipe(
      Effect.asVoid,
      Effect.flip,
      Effect.flatMap((refused) =>
        S.decodeUnknownEffect(S.Struct({ status: S.String, message: S.String }))(refused.cause).pipe(
          Effect.mapError(() => refused)
        )
      )
    )
const sessionFixture = () => ({
  id: "session",
  userId: "user",
  token: "token",
  expiresAt: DateTime.makeUnsafe(1000).pipe(DateTime.toDateUtc),
  createdAt: DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc),
  updatedAt: DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc),
  extra: "preserved"
})

describe("Better Auth configuration boundary", () => {
  it("omits third-party optional keys for explicit None choices", () => {
    const options = authOptions({ ...choices, database: database(), secret })
    expect(options).not.toHaveProperty("baseURL")
    expect(options.trustedOrigins).toEqual([])
    expect(options.session.expiresIn).toBe(604800)
    expect(options.session.updateAge).toBe(86400)
    expect(options.rateLimit.enabled).toBe(true)
    expect(options.rateLimit.storage).toBe("database")
    expect(options.rateLimit.window).toBe(60)
    expect(options.rateLimit.customRules["/sign-in/email"].window).toBe(60)
    expect(options.rateLimit.customRules["/sign-up/email"]).toEqual({ window: 60, max: 5 })
    expect(options.advanced.useSecureCookies).toBe(false)
    expect(options.advanced).not.toHaveProperty("backgroundTasks")
    expect(options.emailAndPassword).not.toHaveProperty("password")
  })

  it("forwards rate-limit and secure-cookie flags, the configured URL and the background handler", () => {
    const handler = () => {}
    const configured = authOptions({
      ...choices,
      database: database(),
      secret,
      baseURL: O.some("https://INVENTORY.example.test:443/"),
      secureCookies: true,
      rateLimit: false,
      backgroundTasks: O.some(handler)
    })
    expect(configured.baseURL).toBe("https://INVENTORY.example.test:443/")
    expect(configured.trustedOrigins).toEqual(["https://inventory.example.test"])
    expect(configured.rateLimit.enabled).toBe(false)
    expect(configured.advanced.useSecureCookies).toBe(true)
    expect(configured.advanced.backgroundTasks?.handler).toBe(handler)
  })

  it("disables direct organization removal, leaving and deletion", () => {
    const options = authOptions({ ...choices, database: database(), secret })
    expect(options.disabledPaths).toEqual(
      expect.arrayContaining(["/organization/remove-member", "/organization/leave", "/organization/delete"])
    )
  })

  it.effect(
    "rejects a malformed supplied URL with a tagged configuration error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const built = Result.try({
        try: () => authOptions({ ...choices, database: database(), secret, baseURL: O.some("invalid") }),
        catch: rejectedAuthCall
      })
      const failure = yield* Effect.fromResult(built).pipe(Effect.asVoid, Effect.flip)
      const cause = failure.cause
      assertTrue(S.is(InvalidAuthBaseUrl)(cause))
      expect(cause.message).toBe("BETTER_AUTH_URL is not a valid URL.")
    })
  )

  it.effect(
    "permits an absent signup predicate, consults a supplied predicate and rejects refused accounts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | void | S.SchemaError> {
      const open = authOptions({ ...choices, database: database(), secret })
      yield* Effect.tryPromise({ try: () => open.databaseHooks.user.create.before(user), catch: rejectedAuthCall })
      const named = yield* S.decodeEffect(SignUpEmail)(user.email)
      const invited = authOptions({
        ...choices,
        database: database(),
        secret,
        mayCreateAccount: O.some((email) => Eq.equals(email, named))
      })
      yield* Effect.tryPromise({ try: () => invited.databaseHooks.user.create.before(user), catch: rejectedAuthCall })
      // The email Better Auth hands the hook is read by the kit's rule: capitals and edges do not matter.
      yield* Effect.tryPromise({
        try: () => invited.databaseHooks.user.create.before({ ...user, email: " ADA@Example.test " }),
        catch: rejectedAuthCall
      })
      const rejection = yield* refusalOf({ ...user, email: "other@example.test" })(invited)
      expect(rejection).toEqual({ status: "FORBIDDEN", message: signUpClosedMessage })
    })
  )

  it.effect.each(["dana@ab-.test", "dana@localhost", "", "not an email"])(
    "refuses to make an account for %j, an email the kit does not read, whether sign-up is open or invited",
    Effect.fnUntraced(function* (email: string): Effect.fn.Return<void, AuthCallFailed | void> {
      const open = authOptions({ ...choices, database: database(), secret })
      const invited = authOptions({ ...choices, database: database(), secret, mayCreateAccount: O.some(() => true) })
      for (const options of [open, invited]) {
        const rejection = yield* refusalOf({ ...user, email })(options)
        expect(rejection).toEqual({ status: "FORBIDDEN", message: signUpEmailRefusedMessage })
      }
    })
  )

  it.effect(
    "refuses an absent selected password and verifies the selected value against the stored hash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const hash = yield* Effect.tryPromise({ try: () => hashPassword("held-password"), catch: rejectedAuthCall })
      const options = authOptions({
        ...choices,
        database: database(),
        secret,
        passwordToVerify: O.some((typed) => (typed === "stage-password" ? O.some("held-password") : O.none()))
      })
      const password = options.emailAndPassword.password
      assertDefined(password)
      const verify = password.verify
      assertDefined(verify)
      const accepted = yield* Effect.tryPromise({
        try: () => verify({ hash, password: "stage-password" }),
        catch: rejectedAuthCall
      })
      expect(accepted).toBe(true)
      const otherHash = yield* Effect.tryPromise({
        try: () => hashPassword("different-password"),
        catch: rejectedAuthCall
      })
      const mismatched = yield* Effect.tryPromise({
        try: () => verify({ hash: otherHash, password: "stage-password" }),
        catch: rejectedAuthCall
      })
      expect(mismatched).toBe(false)
      const refused = yield* Effect.tryPromise({
        try: () => verify({ hash, password: "held-password" }),
        catch: rejectedAuthCall
      })
      expect(refused).toBe(false)
    })
  )

  it.effect(
    "a password check that rejects dies naming the call, with neither the password nor the rejection",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, boolean> {
      const options = authOptions({
        ...choices,
        database: database(),
        secret,
        passwordToVerify: O.some(() => O.some("held-password"))
      })
      const password = options.emailAndPassword.password
      assertDefined(password)
      const verify = password.verify
      assertDefined(verify)
      const died = yield* Effect.promise(() => verify({ hash: "not-a-stored-hash", password: "typed-password" })).pipe(
        Effect.sandbox,
        Effect.flip
      )
      assertSuccess(Cause.findDefect(died), AuthCallRejected.make({ call: "BetterAuth.verifyPassword" }))
    })
  )

  it.effect(
    "leaves a session untouched when Better Auth supplies no context",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const options = authOptions({ ...choices, database: database(), secret })
      const session = sessionFixture()
      const original = sessionFixture()
      const answer = yield* Effect.tryPromise({
        try: () => options.databaseHooks.session.create.before(session, null),
        catch: rejectedAuthCall
      })
      expect(answer).toBeUndefined()
      expect(session).toEqual(original)
    })
  )
})

/**
 * The configuration built by {@link authOptions} stays compatible with Better Auth's optional settings,
 * including the callback hooks.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import type { AuthBackgroundTasks } from "@beep/better-auth/Hooks"
import { UnknownValue } from "@beep/schema/Wire"

import { AuthCallRejected, InvalidAuthBaseUrl, authOptions, withSignInCodes } from "@inventory/access-host/AuthOptions"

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

  it.effect(
    "forwards rate-limit and secure-cookie flags, the configured URL and wraps the background handler",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
      const deferred = yield* Deferred.make<boolean>()
      const testContext = yield* Effect.context<never>()
      const defer: AuthBackgroundTasks = (work) => {
        Effect.runForkWith(testContext)(
          Effect.promise(() => work).pipe(Effect.andThen(Deferred.succeed(deferred, true)))
        )
      }
      const configured = authOptions({
        ...choices,
        database: memoryAdapter({
          user: [{ ...user, emailVerified: true }],
          session: [],
          account: [],
          verification: [],
          member: [],
          organization: []
        }),
        secret,
        baseURL: O.some("https://INVENTORY.example.test:443/"),
        secureCookies: true,
        rateLimit: false,
        backgroundTasks: O.some(defer)
      })
      expect(configured.baseURL).toBe("https://INVENTORY.example.test:443/")
      expect(configured.trustedOrigins).toEqual(["https://inventory.example.test"])
      expect(configured.rateLimit.enabled).toBe(false)
      expect(configured.advanced.useSecureCookies).toBe(true)
      const background = configured.advanced.backgroundTasks
      assertDefined(background)
      assertDefined(background.handler)
      const auth = betterAuth(
        withSignInCodes(configured, {
          deliver: () => Effect.void,
          deliverInvitation: () => Effect.void
        })
      )
      const body = yield* Effect.orDie(UnknownValue.FromJson.encodeEffect({ email: user.email, type: "sign-in" }))
      const response = yield* Effect.tryPromise({
        try: () =>
          auth.handler(
            new Request("https://inventory.example.test/api/auth/email-otp/send-verification-otp", {
              method: "POST",
              headers: { "content-type": "application/json", origin: "https://inventory.example.test" },
              body
            })
          ),
        catch: rejectedAuthCall
      })
      expect(response.status).toBe(200)
      const settled = yield* Deferred.await(deferred)
      expect(settled).toBe(true)
    })
  )

  it("disables direct organization removal, leaving and deletion", () => {
    const options = authOptions({ ...choices, database: database(), secret })
    expect(options.disabledPaths).toEqual(
      expect.arrayContaining(["/organization/remove-member", "/organization/leave", "/organization/delete"])
    )
  })

  it("closes the relative create path on an operator-led host and keeps organization selection open", () => {
    const options = authOptions({ ...choices, database: database(), secret, canCreateOrganization: false })
    expect(options.disabledPaths).toContain("/organization/create")
    expect(options.disabledPaths).not.toContain("/organization/set-active")
    expect(options.disabledPaths).not.toContain("/organization/update")
  })

  it("closes every route that writes a member or an invitation, and keeps teams, roles and the update open", () => {
    const options = authOptions({ ...choices, database: database(), secret })
    expect(options.disabledPaths).toEqual(
      expect.arrayContaining([
        "/organization/invite-member",
        "/organization/accept-invitation",
        "/organization/reject-invitation",
        "/organization/cancel-invitation",
        "/organization/update-member-role",
        "/organization/remove-member",
        "/organization/leave"
      ])
    )
    const stayOpen = [
      "/organization/create",
      "/organization/update",
      "/organization/create-team",
      "/organization/add-team-member",
      "/organization/create-role",
      "/organization/set-active"
    ]
    expect(A.filter(stayOpen, (path) => A.contains(options.disabledPaths, path))).toEqual([])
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
      assertTrue(InvalidAuthBaseUrl.is(cause))
      expect(cause.message).toBe("BETTER_AUTH_URL is not a valid URL.")
    })
  )

  it.effect(
    "permits an absent signup predicate, consults a supplied predicate and rejects refused accounts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | void> {
      const open = authOptions({ ...choices, database: database(), secret })
      yield* Effect.tryPromise({ try: () => open.databaseHooks.user.create.before(user), catch: rejectedAuthCall })
      const invited = authOptions({
        ...choices,
        database: database(),
        secret,
        mayCreateAccount: O.some((email) => Redacted.value(email) === user.email)
      })
      yield* Effect.tryPromise({ try: () => invited.databaseHooks.user.create.before(user), catch: rejectedAuthCall })
      const refused = yield* Effect.flip(
        Effect.tryPromise({
          try: () => invited.databaseHooks.user.create.before({ ...user, email: "other@example.test" }),
          catch: rejectedAuthCall
        }).pipe(Effect.asVoid)
      )
      const rejection = yield* S.decodeUnknownEffect(S.Struct({ status: S.String }))(refused.cause).pipe(
        Effect.mapError(() => refused)
      )
      expect(rejection.status).toBe("FORBIDDEN")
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

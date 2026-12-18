/**
 * Real Better Auth calls configured by {@link authOptions} cover session initialization and organization creation. The
 * tests also inspect the policy returned by {@link authRules}.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import { Memory } from "@alchemy.run/better-auth/Memory"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import type { BetterAuthConfigError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { UnknownValue } from "@beep/schema/Wire"

import { withTestUtils } from "@inventory/access-host/AccessTest"
import { authOptions, authRules } from "@inventory/access-host/AuthOptions"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

const makeStore = (): Record<string, Array<Record<string, unknown>>> => ({
  user: [],
  session: [],
  account: [],
  verification: [],
  member: [],
  invitation: [],
  organization: [],
  organizationRole: [],
  team: [],
  teamMember: []
})

it.effect(
  "selects the earliest membership on real sign-in and retains Better Auth's session fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const store = makeStore()
    const auth = betterAuth(authOptions({ ...choices, database: memoryAdapter(store), secret, rateLimit: false }))
    const signedUp = yield* Effect.tryPromise({
      try: () =>
        auth.api.signUpEmail({ body: { name: "Ada", email: "ada@example.test", password: "my-long-password" } }),
      catch: rejectedAuthCall
    })
    expect(store["session"]).toEqual([expect.not.objectContaining({ activeOrganizationId: expect.anything() })])
    store["member"] = [
      {
        id: "late",
        userId: signedUp.user.id,
        organizationId: "org_late",
        role: "viewer",
        createdAt: DateTime.makeUnsafe(2000).pipe(DateTime.toDateUtc)
      },
      {
        id: "first",
        userId: signedUp.user.id,
        organizationId: "org_first",
        role: "admin",
        createdAt: DateTime.makeUnsafe(1000).pipe(DateTime.toDateUtc)
      }
    ]
    const signedIn = yield* Effect.tryPromise({
      try: () =>
        auth.api.signInEmail({
          body: { email: "ada@example.test", password: "my-long-password" },
          headers: new Headers({ "user-agent": "session-parity-test" })
        }),
      catch: rejectedAuthCall
    })
    expect(store["session"]).toContainEqual(
      expect.objectContaining({
        userId: signedUp.user.id,
        token: signedIn.token,
        activeOrganizationId: "org_first",
        id: expect.any(String),
        expiresAt: expect.any(Date),
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
        userAgent: "session-parity-test"
      })
    )
  })
)

it.effect(
  "signs in with no organization when the earliest membership's organization does not decode",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const store = makeStore()
    const auth = betterAuth(authOptions({ ...choices, database: memoryAdapter(store), secret, rateLimit: false }))
    const signedUp = yield* Effect.tryPromise({
      try: () =>
        auth.api.signUpEmail({ body: { name: "Ada", email: "ada@example.test", password: "my-long-password" } }),
      catch: rejectedAuthCall
    })
    store["member"] = [
      {
        id: "unreadable",
        userId: signedUp.user.id,
        // Not an id the app reads: a space and a slash.
        organizationId: "org north/1",
        role: "admin",
        createdAt: DateTime.makeUnsafe(1000).pipe(DateTime.toDateUtc)
      }
    ]
    const signedIn = yield* Effect.tryPromise({
      try: () => auth.api.signInEmail({ body: { email: "ada@example.test", password: "my-long-password" } }),
      catch: rejectedAuthCall
    })
    const sessions = store["session"]
    assertDefined(sessions)
    const opened = A.findFirst(sessions, (session) => session["token"] === signedIn.token)
    expect(opened).toEqual(O.some(expect.not.objectContaining({ activeOrganizationId: expect.anything() })))
  })
)

it.effect(
  "refuses direct organization creation even with a system user id on an operator-led host",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | void> {
    const store = makeStore()
    const auth = betterAuth(
      withTestUtils(
        authOptions({
          ...choices,
          database: memoryAdapter(store),
          secret,
          rateLimit: false,
          canCreateOrganization: false
        })
      )
    )
    const { test } = yield* Effect.promise(() => auth.$context)
    const ada = yield* Effect.tryPromise({
      try: () => test.saveUser(test.createUser({ name: "Ada", email: "ada@example.test" })),
      catch: rejectedAuthCall
    })
    const headers = yield* Effect.tryPromise({
      try: () => test.getAuthHeaders({ userId: ada.id }),
      catch: rejectedAuthCall
    })
    const body = { name: "Closed Works", slug: "closed-works" }
    const attempts = [
      Effect.tryPromise({ try: () => auth.api.createOrganization({ headers, body }), catch: rejectedAuthCall }),
      Effect.tryPromise({
        try: () => auth.api.createOrganization({ body: { ...body, userId: ada.id } }),
        catch: rejectedAuthCall
      })
    ]
    yield* Effect.forEach(
      attempts,
      (attempt) =>
        attempt.pipe(
          Effect.asVoid,
          Effect.flip,
          Effect.tap((failure) => Effect.sync(() => expect(failure.cause).toMatchObject({ status: "FORBIDDEN" })))
        ),
      { concurrency: 1, discard: true }
    )
    expect(store["organization"]).toEqual([])
    expect(store["member"]).toEqual([])
  })
)

it.effect(
  "lets an account create its fifth organization and refuses the sixth",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | void> {
    const store = makeStore()
    // Test Utils makes the account and its session: no password, no sign-up route, no cookie read back by hand.
    const auth = betterAuth(
      withTestUtils(authOptions({ ...choices, database: memoryAdapter(store), secret, rateLimit: false }))
    )
    const { test } = yield* Effect.promise(() => auth.$context)
    const ada = yield* Effect.tryPromise({
      try: () => test.saveUser(test.createUser({ name: "Ada", email: "ada@example.test" })),
      catch: rejectedAuthCall
    })
    const headers = yield* Effect.tryPromise({
      try: () => test.getAuthHeaders({ userId: ada.id }),
      catch: rejectedAuthCall
    })
    for (const number of [1, 2, 3, 4]) {
      yield* Effect.tryPromise({
        try: () => auth.api.createOrganization({ headers, body: { name: `Org ${number}`, slug: `org-${number}` } }),
        catch: rejectedAuthCall
      })
    }
    expect(store["member"]).toHaveLength(4)

    const fifth = yield* Effect.tryPromise({
      try: () => auth.api.createOrganization({ headers, body: { name: "Org 5", slug: "org-5" } }),
      catch: rejectedAuthCall
    })
    expect(fifth).toMatchObject({ slug: "org-5" })

    const sixth = yield* Effect.tryPromise({
      try: () => auth.api.createOrganization({ headers, body: { name: "Org 6", slug: "org-6" } }),
      catch: rejectedAuthCall
    }).pipe(Effect.asVoid, Effect.flip)
    expect(sixth.cause).toMatchObject({
      status: "FORBIDDEN",
      body: { code: "YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS" }
    })
    expect(store["member"]).toHaveLength(5)
  })
)

it.effect(
  "keeps the severity and discards SDK text on failed sign-in and duplicate sign-up",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthConfigError | BetterAuthError, Scope.Scope> {
    const lines = A.empty<readonly [string, unknown]>()
    const logger = Logger.make(({ logLevel, message }) => {
      lines.push([logLevel, message])
    })
    const email = "private-identity@example.test"
    const password = "synthetic-long-password"
    const body = { name: "Fixture", email, password }
    const signingUp = yield* Effect.orDie(UnknownValue.FromJson.encodeEffect(body))
    const signingIn = yield* Effect.orDie(
      UnknownValue.FromJson.encodeEffect({ email, password: "incorrect-synthetic-password" })
    )
    const authLayer = BetterAuth.layer(BetterAuthSettings.make({ production: false, secret: O.some(secret) }), () => {
      const rules = authRules({ ...choices, rateLimit: false })
      expect(rules.logger.level).toBe("warn")
      return { ...rules, logger: { ...rules.logger, level: "info" } }
    }).pipe(Layer.provide(Memory()), Layer.provideMerge(Logger.layer([logger])))
    const authContext = yield* Layer.build(authLayer)
    yield* Effect.gen(function* () {
      const auth = yield* BetterAuth
      const first = yield* auth.handle(
        new Request("http://localhost/api/auth/sign-up/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost" },
          body: signingUp
        })
      )
      expect(first.status).toBe(200)
      const duplicate = yield* auth.handle(
        new Request("http://localhost/api/auth/sign-up/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost" },
          body: signingUp
        })
      )
      const refused = yield* auth.handle(
        new Request("http://localhost/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost" },
          body: signingIn
        })
      )
      expect(duplicate.status).toBeGreaterThanOrEqual(400)
      expect(refused.status).toBe(401)
      expect(lines).toContainEqual(["Info", ["Better Auth reported a diagnostic"]])
      expect(lines).toContainEqual(["Warn", ["Better Auth reported a diagnostic"]])
      const logged = yield* Effect.orDie(UnknownValue.FromJson.encodeEffect(lines))
      expect(logged).not.toContain(email)
      expect(logged).not.toContain(password)
    }).pipe(Effect.provideContext(authContext))
  }, Effect.scoped)
)

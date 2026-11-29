/**
 * The secret policy (a guessable key never signs sessions in production), the session answer as Better Auth gives it,
 * and what a span may carry.
 *
 * @packageDocumentation
 */
import { assertSome, assertFailure, assertNone } from "@effect/vitest/utils"
import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import { BetterAuthConfigError } from "@beep/better-auth/BetterAuthError"
import {
  AuthDriverOptions,
  AuthEmail,
  AuthEndpoint,
  authEndpointOf,
  AuthOrganizationId,
  AuthSession,
  AuthSessionAnswer,
  authSessionOf,
  AuthUserId,
  resolveAuthSecret
} from "@beep/better-auth/BetterAuthSession"

describe("resolveAuthSecret", () => {
  it("says how to set a missing secret in production", () => {
    const missing = resolveAuthSecret({ secret: O.none(), production: true })
    assertFailure(missing, BetterAuthConfigError.make({ problem: "missingSecret" }))
    expect(missing.failure.message).toContain(
      "BETTER_AUTH_SECRET is not set. Set it with `wrangler secret put BETTER_AUTH_SECRET`"
    )
  })
})

describe("driver options", () => {
  it.effect("reads the usual base path only when absent, and preserves a custom path", () =>
    Effect.gen(function* () {
      const usual = yield* S.decodeEffect(AuthDriverOptions)({})
      const custom = yield* S.decodeEffect(AuthDriverOptions)({ basePath: "/accounts" })
      const nullPath = yield* S.decodeEffect(AuthDriverOptions)({ basePath: null })
      const undefinedPath = yield* S.decodeEffect(AuthDriverOptions)({ basePath: undefined })
      const emptyPath = yield* S.decodeEffect(AuthDriverOptions)({ basePath: "" })
      expect(usual).toEqual({ basePath: "/api/auth" })
      expect(custom).toEqual({ basePath: "/accounts" })
      expect(nullPath).toEqual(usual)
      expect(undefinedPath).toEqual(usual)
      expect(AuthDriverOptions.make({})).toEqual(usual)
      expect(emptyPath).toEqual({ basePath: "" })
    })
  )
})

describe("the session answer", () => {
  const decode = S.decodeUnknownEffect(AuthSessionAnswer)
  /** The end Better Auth gives a session, as a `Date`, and the same moment as the driver reads it. */
  const endsAt = DateTime.makeUnsafe("2026-12-04T09:30:00.000Z")
  const ends = endsAt.pipe(DateTime.toDateUtc)
  const session = (fields: Record<string, unknown>) => ({
    session: { userId: "u1", expiresAt: ends, ...fields },
    user: { email: "dana@example-works.test" }
  })
  it.effect("reads nobody, an account in no organization, and one with an organization", () =>
    Effect.gen(function* () {
      const nobody = yield* decode(null)
      assertNone(nobody)
      const none = yield* decode(session({}))
      assertSome(none, {
        session: { userId: AuthUserId.make("u1"), activeOrganizationId: O.none(), expiresAt: endsAt },
        user: { email: "dana@example-works.test" }
      })
      const cleared = yield* decode(session({ activeOrganizationId: null }))
      assertSome(cleared, {
        session: { userId: AuthUserId.make("u1"), activeOrganizationId: O.none(), expiresAt: endsAt },
        user: { email: "dana@example-works.test" }
      })
      const explicitUndefined = yield* decode(session({ activeOrganizationId: undefined }))
      assertSome(explicitUndefined, none.value)
      const organization = AuthOrganizationId.makeOption("org_prairie")
      assertSome(organization, AuthOrganizationId.make("org_prairie"))
      const chosen = yield* decode(session({ activeOrganizationId: "org_prairie" }))
      assertSome(chosen, {
        session: {
          userId: AuthUserId.make("u1"),
          activeOrganizationId: organization,
          expiresAt: endsAt
        },
        user: { email: "dana@example-works.test" }
      })
    })
  )

  it.effect("hands its host the session with when it ends, and nobody as none", () =>
    Effect.gen(function* () {
      const organization = AuthOrganizationId.makeOption("org_prairie")
      assertSome(organization, AuthOrganizationId.make("org_prairie"))
      const signedIn = yield* authSessionOf(session({ activeOrganizationId: "org_prairie" }))
      assertSome(
        signedIn,
        AuthSession.make({
          userId: AuthUserId.make("u1"),
          email: AuthEmail.make("dana@example-works.test"),
          activeOrganizationId: organization,
          expiresAt: endsAt
        })
      )
      const nobody = yield* authSessionOf(null)
      assertNone(nobody)
    })
  )

  it.effect("refuses an invalid organization ID at the nested field", () =>
    Effect.gen(function* () {
      const refused = yield* Effect.flip(decode(session({ activeOrganizationId: "" })))
      expect(refused.message).toContain('["session"]["activeOrganizationId"]')
    })
  )

  it.effect("refuses an answer whose session has no end", () =>
    Effect.gen(function* () {
      const refused = yield* Effect.flip(authSessionOf({ session: { userId: "u1" }, user: { email: "a@b.test" } }))
      expect(refused).toBeInstanceOf(S.SchemaError)
    })
  )
})

describe("a span's endpoint", () => {
  it("is the path under the base path, never the query", () => {
    expect(authEndpointOf({ url: "https://app.example/api/auth/sign-in/email?email=x", basePath: "/api/auth" })).toBe(
      "/sign-in/email"
    )
  })
  it("uses a slash at the base path and bounds long paths at 200 characters", () => {
    const basePath = "/api/auth"
    const root = authEndpointOf({ url: `https://app.example${basePath}`, basePath })
    const long = authEndpointOf({ url: `https://app.example${basePath}/${Str.repeat(220)("x")}#ignored`, basePath })
    expect(root).toBe("/")
    expect(long).toBe(`/${Str.repeat(199)("x")}`)
    expect(S.is(AuthEndpoint)(root)).toBe(true)
    expect(S.is(AuthEndpoint)(long)).toBe(true)
  })
})

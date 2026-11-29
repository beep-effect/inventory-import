/**
 * The driver options and the session answer as Better Auth gives it.
 *
 * @packageDocumentation
 */
import { assertSome, assertNone, assertTrue } from "@effect/vitest/utils"
import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import {
  AuthDriverOptions,
  AuthEmail,
  AuthOrganizationId,
  AuthSession,
  AuthSessionAnswer,
  authSessionOf,
  AuthUserId
} from "@beep/better-auth/BetterAuthSession"

describe("driver options", () => {
  const decode = S.decodeEffect(AuthDriverOptions)
  const encode = S.encodeEffect(AuthDriverOptions)

  it.effect.each([
    [{}, "/api/auth"],
    [{ basePath: null }, "/api/auth"],
    [{ basePath: undefined }, "/api/auth"],
    [{ basePath: "/accounts" }, "/accounts"],
    [{ basePath: "accounts" }, "/accounts"],
    [{ basePath: "/accounts///" }, "/accounts"],
    [{ basePath: "/" }, ""],
    [{ basePath: "" }, ""]
  ] satisfies ReadonlyArray<readonly [AuthDriverOptions.Encoded, string]>)(
    "decodes %j to prefix %j and encodes it",
    ([input, basePath]) =>
      Effect.gen(function* () {
        const options = yield* decode(input)
        const encoded = yield* encode(options)
        expect(options).toEqual({ basePath })
        expect(encoded).toEqual({ basePath })
      })
  )

  it.effect("defaults at construction and refuses a non-string base path", () =>
    Effect.gen(function* () {
      expect(AuthDriverOptions.make({})).toEqual({ basePath: "/api/auth" })
      const refused = yield* Effect.flip(S.decodeUnknownEffect(AuthDriverOptions)({ basePath: 42 }))
      expect(refused.message).toContain('["basePath"]')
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

  it.effect.each([
    { field: '["user"]["email"]', input: { ...session({}), user: { email: "missing-at-sign.test" } } },
    { field: '["session"]["userId"]', input: session({ userId: "user.with.dot" }) },
    { field: '["session"]["activeOrganizationId"]', input: session({ activeOrganizationId: Str.repeat(65)("x") }) }
  ])("refuses an invalid value at $field", ({ field, input }) =>
    Effect.gen(function* () {
      const decoded = yield* decode(input).pipe(Effect.result)
      assertTrue(Result.isFailure(decoded), `Expected the session codec to reject ${field}`)
      expect(decoded.failure.message).toContain(field)
    })
  )

  it.effect("accepts an ID at the 64-character limit", () =>
    Effect.gen(function* () {
      const userId = Str.repeat(64)("x")
      const answer = yield* decode(session({ userId }))
      assertSome(answer, {
        session: { userId: AuthUserId.make(userId), activeOrganizationId: O.none(), expiresAt: endsAt },
        user: { email: "dana@example-works.test" }
      })
    })
  )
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

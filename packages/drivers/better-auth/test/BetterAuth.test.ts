/**
 * The driver options and the session answer as Better Auth gives it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import {
  AuthDriverOptions,
  AuthEmail,
  AuthOrganizationId,
  AuthSession,
  AuthSessionAnswer,
  AuthUserId,
  authSessionOf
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
    Effect.fnUntraced(function* ([input, basePath]): Effect.fn.Return<void, S.SchemaError> {
      const options = yield* decode(input)
      const encoded = yield* encode(options)
      expect(options).toEqual({ basePath, skipTrailingSlashes: false })
      expect(encoded).toEqual({ basePath })
    })
  )

  it.effect(
    "defaults at construction and refuses a non-string base path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthDriverOptions> {
      expect(AuthDriverOptions.make({})).toEqual({ basePath: "/api/auth", skipTrailingSlashes: false })
      const refused = yield* Effect.flip(S.decodeUnknownEffect(AuthDriverOptions)({ basePath: 42 }))
      expect(refused.message).toContain('["basePath"]')
    })
  )

  it.each(["relative", "/trailing/"])("refuses %j at construction", (basePath) => {
    expect(() => AuthDriverOptions.make({ basePath })).toThrow()
  })

  it.effect.each([
    [{}, false],
    [{ advanced: {} }, false],
    [{ advanced: { skipTrailingSlashes: false } }, false],
    [{ advanced: { skipTrailingSlashes: true } }, true]
  ] satisfies ReadonlyArray<readonly [AuthDriverOptions.Encoded, boolean]>)(
    "decodes %j with skipTrailingSlashes set to %j",
    Effect.fnUntraced(function* ([input, skipTrailingSlashes]): Effect.fn.Return<void, S.SchemaError> {
      const options = yield* decode(input)
      expect(options.skipTrailingSlashes).toBe(skipTrailingSlashes)
      const encoded = yield* encode(options)
      const decoded = yield* decode(encoded)
      expect(decoded).toEqual(options)
    })
  )
})

describe("the session answer", () => {
  const decode = S.decodeUnknownEffect(AuthSessionAnswer)
  const session = AuthSession.make({
    userId: AuthUserId.make("u1"),
    email: Result.getOrThrow(S.decodeResult(AuthEmail)("dana@example-works.test")),
    activeOrganizationId: O.none(),
    expiresAt: DateTime.makeUnsafe("2026-12-04T09:30:00.000Z")
  })
  const wire = S.encodeEffect(AuthSessionAnswer)(O.some(session)).pipe(
    Effect.map((encoded) => {
      const present = O.fromNullishOr(encoded)
      assertTrue(O.isSome(present), "A signed-in session encodes to an answer")
      return present.value
    })
  )
  const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1({ leafHook: SchemaIssue.defaultLeafHook })
  const emailAtLimit = `${Str.repeat(241)("x")}@example.test`

  const invalidAnswers: ReadonlyArray<{
    readonly path: ReadonlyArray<string>
    readonly input: (baseline: NonNullable<AuthSessionAnswer.Encoded>) => AuthSessionAnswer.Encoded
  }> = [
    { path: ["user", "email"], input: (baseline) => ({ ...baseline, user: { email: "missing-at-sign.test" } }) },
    {
      path: ["session", "userId"],
      input: (baseline) => ({ ...baseline, session: { ...baseline.session, userId: "user.with.dot" } })
    },
    {
      path: ["session", "activeOrganizationId"],
      input: (baseline) => ({
        ...baseline,
        session: { ...baseline.session, activeOrganizationId: Str.repeat(65)("x") }
      })
    }
  ]
  it.effect.each(invalidAnswers)(
    "refuses an invalid value at $path",
    Effect.fnUntraced(function* ({
      path,
      input
    }): Effect.fn.Return<void, Effect.Success<ReturnType<typeof decode>> | S.SchemaError> {
      const baseline = yield* wire
      const refused = yield* Effect.flip(decode(input(baseline)))
      expect(formatIssue(refused.issue).issues).toMatchObject([{ path }])
    })
  )

  it.effect(
    "accepts a 254-character email unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      expect(emailAtLimit).toHaveLength(254)
      const baseline = yield* wire
      const decoded = yield* decode({ ...baseline, user: { email: emailAtLimit } })
      assertSome(
        decoded,
        AuthSession.make(Struct.assign(session, { email: Result.getOrThrow(S.decodeResult(AuthEmail)(emailAtLimit)) }))
      )
    })
  )

  it.effect(
    "refuses a 255-character email at user.email",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Success<ReturnType<typeof decode>> | S.SchemaError> {
      const email = `x${emailAtLimit}`
      expect(email).toHaveLength(255)
      const baseline = yield* wire
      const refused = yield* Effect.flip(decode({ ...baseline, user: { email } }))
      expect(formatIssue(refused.issue).issues).toMatchObject([{ path: ["user", "email"] }])
    })
  )

  it.effect(
    "accepts an ID at the 64-character limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const userId = Str.repeat(64)("x")
      const baseline = yield* wire
      const decoded = yield* decode({ ...baseline, session: { ...baseline.session, userId } })
      assertSome(decoded, AuthSession.make(Struct.assign(session, { userId: AuthUserId.make(userId) })))
    })
  )
  it.effect(
    "reads nobody, an account in no organization, and one with an organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const nobody = yield* decode(null)
      assertNone(nobody)
      const baseline = yield* wire
      const decoded = yield* decode(baseline)
      assertSome(decoded, session)
      for (const activeOrganizationId of [null, undefined]) {
        const decoded = yield* decode({ ...baseline, session: { ...baseline.session, activeOrganizationId } })
        assertSome(decoded, session)
      }
      const activeOrganizationId = "org_prairie"
      const chosen = yield* decode({ ...baseline, session: { ...baseline.session, activeOrganizationId } })
      assertSome(
        chosen,
        AuthSession.make(
          Struct.assign(session, { activeOrganizationId: AuthOrganizationId.makeOption(activeOrganizationId) })
        )
      )
    })
  )

  it.effect(
    "hands its host the session with when it ends, and nobody as none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const baseline = yield* wire
      const activeOrganizationId = "org_prairie"
      const signedIn = yield* authSessionOf({ ...baseline, session: { ...baseline.session, activeOrganizationId } })
      assertSome(
        signedIn,
        AuthSession.make(
          Struct.assign(session, {
            activeOrganizationId: AuthOrganizationId.makeOption(activeOrganizationId)
          })
        )
      )
      const nobody = yield* authSessionOf(null)
      assertNone(nobody)
    })
  )

  it.effect(
    "refuses an invalid organization ID at the nested field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Success<ReturnType<typeof decode>> | S.SchemaError> {
      const baseline = yield* wire
      const refused = yield* Effect.flip(
        decode({ ...baseline, session: { ...baseline.session, activeOrganizationId: "" } })
      )
      expect(refused.message).toContain('["session"]["activeOrganizationId"]')
    })
  )

  it.effect(
    "refuses an answer whose session has no end",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, O.Option<AuthSession> | S.SchemaError> {
      const baseline = yield* wire
      const refused = yield* Effect.flip(
        authSessionOf({ ...baseline, session: Struct.omit(baseline.session, ["expiresAt"]) })
      )
      expect(formatIssue(refused.issue).issues).toMatchObject([{ path: ["session", "expiresAt"] }])
    })
  )
})

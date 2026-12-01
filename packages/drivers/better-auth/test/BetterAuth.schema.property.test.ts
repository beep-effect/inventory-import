/**
 * Arbitrary generation for the BetterAuthSession schemas.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import {
  AuthDriverOptions,
  AuthEmail,
  AuthEndpoint,
  AuthOrganizationId,
  AuthSecret,
  AuthSession,
  AuthSessionAnswer,
  AuthUserId,
  RoutePath
} from "@beep/better-auth/BetterAuthSession"

import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

it.effect.prop(
  "generated driver options have canonical prefixes that round trip",
  [Arbitrary.schema(AuthDriverOptions)],
  Effect.fnUntraced(function* ([options]): Effect.fn.Return<void, S.SchemaError> {
    expect(S.is(AuthDriverOptions)(options)).toBe(true)
    const { basePath } = options
    expect(Str.isEmpty(basePath) || (Str.startsWith("/")(basePath) && !Str.endsWith("/")(basePath))).toBe(true)
    const encoded = yield* S.encodeEffect(AuthDriverOptions)(options)
    expect(encoded.basePath).toBe(basePath)
    const decoded = yield* S.decodeEffect(AuthDriverOptions)(encoded)
    expect(decoded).toEqual(options)
  })
)
generatesOnlyValid(AuthUserId)("AuthUserId")
generatesOnlyValid(AuthOrganizationId)("AuthOrganizationId")
generatesOnlyValid(AuthEmail)("AuthEmail")
generatesOnlyValid(AuthEndpoint)("AuthEndpoint")
generatesOnlyValid(AuthSession)("AuthSession")
generatesOnlyValid(AuthSessionAnswer)("AuthSessionAnswer")
generatesOnlyValid(AuthSecret)("AuthSecret")
generatesOnlyValid(RoutePath)("RoutePath")

it.effect(
  "reads a route's path without its trailing slashes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const decoding = new TestSchema.Asserts(RoutePath).decoding()
    yield* decoding.succeedEffect("/api/auth//", "/api/auth")
    yield* decoding.succeedEffect("/sign-in/email", "/sign-in/email")
    yield* decoding.succeedEffect("/", "")
  })
)

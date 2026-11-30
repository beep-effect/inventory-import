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

import {
  AuthDriverOptions,
  AuthEmail,
  AuthEndpoint,
  AuthOrganizationId,
  AuthSecret,
  AuthSession,
  AuthSessionAnswer,
  AuthUserId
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

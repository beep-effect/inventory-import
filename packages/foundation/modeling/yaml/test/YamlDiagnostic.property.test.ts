import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const roundTrips: {
  <T, E>(schema: S.Codec<T, E>): (name: string) => void
  <T, E>(name: string, schema: S.Codec<T, E>): void
} = dual(2, <T, E>(name: string, schema: S.Codec<T, E>): void => {
  it.effect.prop(
    name,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(schema)(value)
      const decoded = yield* S.decodeEffect(schema)(encoded)
      assert.isTrue(S.toEquivalence(schema)(decoded, value))
      const value1 = yield* S.encodeEffect(schema)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

import {
  YamlComposerErrorCode,
  YamlDiagnostic,
  YamlErrorCode,
  YamlLexErrorCode,
  YamlModifyErrorCode,
  YamlParseErrorCode,
  YamlStringifyErrorCode
} from "@beep/yaml/YamlDiagnostic"

describe("diagnostic schema round trips", () => {
  roundTrips("lex codes", YamlLexErrorCode)
  roundTrips("parse codes", YamlParseErrorCode)
  roundTrips("composer codes", YamlComposerErrorCode)
  roundTrips("stringify codes", YamlStringifyErrorCode)
  roundTrips("modify codes", YamlModifyErrorCode)
  roundTrips("all codes", YamlErrorCode)
  roundTrips("diagnostics", YamlDiagnostic)
})

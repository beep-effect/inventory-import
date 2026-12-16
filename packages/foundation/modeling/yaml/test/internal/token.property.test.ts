import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { YamlToken, YamlTokenKind } from "../../src/internal/token.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("internal YAML token schema property floor", () => {
  it.effect.prop(
    "YamlTokenKind: decoding an encoded kind succeeds and preserves the kind",
    [Arbitrary.schema(YamlTokenKind)],
    Effect.fnUntraced(function* ([kind]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(YamlTokenKind)(kind)
      const decoded = yield* S.decodeEffect(YamlTokenKind)(encoded)
      assertTrue(S.toEquivalence(YamlTokenKind)(decoded, kind))
      assert.strictEqual(encoded, kind)
      const value = yield* S.encodeEffect(YamlTokenKind)(decoded)
      assert.strictEqual(value, encoded)
    }),
    runs
  )

  it.effect.prop(
    "YamlToken: decoding an encoded token succeeds and preserves its payload and coordinates",
    [Arbitrary.schema(YamlToken)],
    Effect.fnUntraced(function* ([token]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(YamlToken)(token)
      const decoded = yield* S.decodeEffect(YamlToken)(encoded)
      assertTrue(S.toEquivalence(YamlToken)(decoded, token))
      assert.deepStrictEqual(encoded, token)
      const value1 = yield* S.encodeEffect(YamlToken)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ScalarRole, nonNegativeIntegerOption, positiveIntegerOption } from "../../../src/internal/rules/util.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("util schema properties", () => {
  it.effect.prop(
    "nonNegativeIntegerOption: encoding decodes successfully to the original value",
    [Arbitrary.schema(nonNegativeIntegerOption)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(nonNegativeIntegerOption)(value)
      const decoded = yield* S.decodeEffect(nonNegativeIntegerOption)(encoded)
      assert.isTrue(S.toEquivalence(nonNegativeIntegerOption)(decoded, value))
      const value1 = yield* S.encodeEffect(nonNegativeIntegerOption)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
  it.effect.prop(
    "positiveIntegerOption: encoding decodes successfully to the original value",
    [Arbitrary.schema(positiveIntegerOption)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(positiveIntegerOption)(value)
      const decoded = yield* S.decodeEffect(positiveIntegerOption)(encoded)
      assert.isTrue(S.toEquivalence(positiveIntegerOption)(decoded, value))
      const value2 = yield* S.encodeEffect(positiveIntegerOption)(decoded)
      assert.deepStrictEqual(value2, encoded)
    }),
    runs
  )
  it.effect.prop(
    "ScalarRole: encoding decodes successfully to the original value",
    [Arbitrary.schema(ScalarRole)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(ScalarRole)(value)
      const decoded = yield* S.decodeEffect(ScalarRole)(encoded)
      assert.isTrue(S.toEquivalence(ScalarRole)(decoded, value))
      const value3 = yield* S.encodeEffect(ScalarRole)(decoded)
      assert.deepStrictEqual(value3, encoded)
    }),
    runs
  )
})

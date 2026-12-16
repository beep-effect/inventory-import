import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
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
    `${name}: encode/decode preserves values and never fails`,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(schema)(value)
      const decoded = yield* S.decodeEffect(schema)(encoded)
      assertTrue(S.toEquivalence(schema)(decoded, value))
      const value1 = yield* S.encodeEffect(schema)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

import * as Str from "effect/String"

import { ListKeyword } from "@beep/github-references/ClosingList"
import { KeywordFamily, keywordFamily } from "@beep/github-references/KeywordFamily"

describe("KeywordFamily property floor", () => {
  roundTrips("KeywordFamily", KeywordFamily)
  it.effect.prop(
    "family projection is idempotent and preserves the keyword stem",
    [Arbitrary.schema(ListKeyword)],
    ([keyword]) =>
      Effect.sync(() => {
        const family = keywordFamily(keyword)
        assert.strictEqual(keywordFamily(family), family)
        assertTrue(Str.startsWith(family)(keyword))
      }),
    runs
  )
})

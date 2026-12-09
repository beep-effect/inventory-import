import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import {
  AliasExpansionBudgetExceeded,
  CollectionStyle,
  QuoteCompat,
  QuoteStyle,
  ScalarChomp,
  ScalarStyle,
  YamlAlias,
  YamlMap,
  YamlNode,
  YamlPair,
  YamlScalar,
  YamlSeq
} from "@beep/yaml/YamlNode"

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

describe("YamlNode schema round trips", () => {
  roundTrips("ScalarStyle", ScalarStyle)
  roundTrips("CollectionStyle", CollectionStyle)
  roundTrips("QuoteStyle", QuoteStyle)
  roundTrips("QuoteCompat", QuoteCompat)
  roundTrips("ScalarChomp", ScalarChomp)
  roundTrips("YamlScalar", YamlScalar)
  roundTrips("YamlAlias", YamlAlias)
  roundTrips("YamlPair", YamlPair)
  roundTrips("YamlMap", YamlMap)
  roundTrips("YamlSeq", YamlSeq)
  roundTrips("YamlNode", YamlNode)
  roundTrips("AliasExpansionBudgetExceeded", AliasExpansionBudgetExceeded)
})

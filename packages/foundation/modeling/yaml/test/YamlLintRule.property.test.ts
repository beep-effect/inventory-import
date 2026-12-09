import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { LintLine, StyleFloor, StyleVote, YamlLintDiagnostic, YamlLintSeverity } from "@beep/yaml/YamlLintRule"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const roundTrips: {
  <T, E>(schema: S.Codec<T, E>): (name: string) => void
  <T, E>(name: string, schema: S.Codec<T, E>): void
} = dual(2, <T, E>(name: string, schema: S.Codec<T, E>): void => {
  it.effect.prop(
    `${name}: decode(encode(x)) equals x and decoding never fails`,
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

describe("YamlLintRule schema property floor", () => {
  roundTrips("LintLine", LintLine)
  roundTrips("YamlLintSeverity", YamlLintSeverity)
  roundTrips("YamlLintDiagnostic", YamlLintDiagnostic)
  roundTrips("StyleVote", StyleVote)
  roundTrips("StyleFloor", StyleFloor)
})

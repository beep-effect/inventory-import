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

import { YamlEdit, YamlRange } from "@beep/yaml/YamlEdit"

describe("edit schema round trips", () => {
  roundTrips("edits", YamlEdit)
  roundTrips("ranges", YamlRange)
  it.effect.prop(
    "replacement preserves both surrounding spans and does not mutate edits",
    [Arbitrary.schema(S.String), Arbitrary.schema(S.String), Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
    ([before, old, after, next]) =>
      Effect.sync(() => {
        const edit = YamlEdit.make({ offset: before.length, length: old.length, content: next })
        const edits = [edit]
        assert.strictEqual(YamlEdit.applyAll(before + old + after, edits), before + next + after)
        assert.deepStrictEqual(edits, [edit])
      }),
    runs
  )
})

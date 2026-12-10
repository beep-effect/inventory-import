import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { emptyLinesOptions } from "../../../src/internal/rules/emptyLines.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

it.effect.prop(
  "emptyLinesOptions: decode(encode(x)) equals x and decoding never fails",
  [Arbitrary.schema(emptyLinesOptions)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(emptyLinesOptions)(value)
    const decoded = yield* S.decodeEffect(emptyLinesOptions)(encoded)
    assert.isTrue(S.toEquivalence(emptyLinesOptions)(decoded, value))
    const value1 = yield* S.encodeEffect(emptyLinesOptions)(decoded)
    assert.deepStrictEqual(value1, encoded)
  }),
  runs
)

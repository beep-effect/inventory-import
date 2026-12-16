import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { eofNewlineOptions } from "../../../src/internal/rules/eofNewline.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

it.effect.prop(
  "eofNewlineOptions: decode(encode(x)) equals x and decoding never fails",
  [Arbitrary.schema(eofNewlineOptions)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(eofNewlineOptions)(value)
    const decoded = yield* S.decodeEffect(eofNewlineOptions)(encoded)
    assert.isTrue(S.toEquivalence(eofNewlineOptions)(decoded, value))
    const value1 = yield* S.encodeEffect(eofNewlineOptions)(decoded)
    assert.deepStrictEqual(value1, encoded)
  }),
  runs
)

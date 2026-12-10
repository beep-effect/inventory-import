import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { lineLengthOptions } from "../../../src/internal/rules/lineLength.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("line-length schema properties", () => {
  it.effect.prop(
    "lineLengthOptions: encoding decodes successfully to the original value",
    [Arbitrary.schema(lineLengthOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(lineLengthOptions)(value)
      const decoded = yield* S.decodeEffect(lineLengthOptions)(encoded)
      assert.isTrue(S.toEquivalence(lineLengthOptions)(decoded, value))
      const value1 = yield* S.encodeEffect(lineLengthOptions)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

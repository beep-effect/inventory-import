import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { hyphenSpacingOptions } from "../../../src/internal/rules/hyphenSpacing.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("hyphen-spacing schema properties", () => {
  it.effect.prop(
    "hyphenSpacingOptions: encoding decodes successfully to the original value",
    [Arbitrary.schema(hyphenSpacingOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(hyphenSpacingOptions)(value)
      const decoded = yield* S.decodeEffect(hyphenSpacingOptions)(encoded)
      assert.isTrue(S.toEquivalence(hyphenSpacingOptions)(decoded, value))
      const value1 = yield* S.encodeEffect(hyphenSpacingOptions)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

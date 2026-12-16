import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { trailingSpacesOptions } from "../../../src/internal/rules/trailingSpaces.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("trailing-spaces schema properties", () => {
  it.effect.prop(
    "trailingSpacesOptions: encoding decodes successfully to the original value",
    [Arbitrary.schema(trailingSpacesOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(trailingSpacesOptions)(value)
      const decoded = yield* S.decodeEffect(trailingSpacesOptions)(encoded)
      assert.isTrue(S.toEquivalence(trailingSpacesOptions)(decoded, value))
      const value1 = yield* S.encodeEffect(trailingSpacesOptions)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

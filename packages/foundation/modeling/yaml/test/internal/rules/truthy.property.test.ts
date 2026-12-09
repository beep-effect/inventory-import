import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { truthyOptions } from "../../../src/internal/rules/truthy.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("truthy schema properties", () => {
  it.effect.prop(
    "truthyOptions: encoding decodes successfully to the original value",
    [Arbitrary.schema(truthyOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(truthyOptions)(value)
      const decoded = yield* S.decodeEffect(truthyOptions)(encoded)
      assert.isTrue(S.toEquivalence(truthyOptions)(decoded, value))
      const value1 = yield* S.encodeEffect(truthyOptions)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

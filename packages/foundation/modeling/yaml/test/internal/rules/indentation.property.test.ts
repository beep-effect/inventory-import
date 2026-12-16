import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { indentationOptions } from "../../../src/internal/rules/indentation.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("indentation schema properties", () => {
  it.effect.prop(
    "indentationOptions: encoding decodes successfully to the original value",
    [Arbitrary.schema(indentationOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(indentationOptions)(value)
      const decoded = yield* S.decodeEffect(indentationOptions)(encoded)
      assert.isTrue(S.toEquivalence(indentationOptions)(decoded, value))
      const value1 = yield* S.encodeEffect(indentationOptions)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

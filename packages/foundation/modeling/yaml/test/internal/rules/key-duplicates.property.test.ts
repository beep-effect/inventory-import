import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { keyDuplicatesOptions } from "../../../src/internal/rules/keyDuplicates.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("key-duplicates schema properties", () => {
  it.effect.prop(
    "keyDuplicatesOptions: encoding decodes successfully to the original value",
    [Arbitrary.schema(keyDuplicatesOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(keyDuplicatesOptions)(value)
      const decoded = yield* S.decodeEffect(keyDuplicatesOptions)(encoded)
      assert.isTrue(S.toEquivalence(keyDuplicatesOptions)(decoded, value))
      const value1 = yield* S.encodeEffect(keyDuplicatesOptions)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

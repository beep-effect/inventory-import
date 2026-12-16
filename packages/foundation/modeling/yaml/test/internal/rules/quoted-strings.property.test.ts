import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { quotedStringsOptions } from "../../../src/internal/rules/quotedStrings.ts"
import { fcRuns } from "../../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("quoted-strings schema properties", () => {
  it.effect.prop(
    "quotedStringsOptions: encoding decodes successfully to the original value",
    [Arbitrary.schema(quotedStringsOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(quotedStringsOptions)(value)
      const decoded = yield* S.decodeEffect(quotedStringsOptions)(encoded)
      assert.isTrue(S.toEquivalence(quotedStringsOptions)(decoded, value))
      const value1 = yield* S.encodeEffect(quotedStringsOptions)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

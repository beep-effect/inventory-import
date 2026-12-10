import { assert, describe, it } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { InvalidSpdxExpressionError, License } from "@beep/spdx/License"

import { ACTIVE_LICENSE_IDS, DEPRECATED_LICENSE_ID_LIST } from "../src/internal/licenseIds.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("License property floor", () => {
  it.effect.prop(
    "License schema round-trips without decode failure",
    [Arbitrary.schema(License)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* License.encodeEffect(value)
      const decoded = yield* License.decodeEffect(encoded)
      assertTrue(License.equivalence(decoded, value))
      const value1 = yield* License.encodeEffect(decoded)
      assert.deepStrictEqual(value1, encoded)
      assert.strictEqual(decoded.toString(), value.id)
    }),
    runs
  )

  it.effect.prop(
    "InvalidSpdxExpressionError schema round-trips without decode failure",
    [Arbitrary.schema(InvalidSpdxExpressionError)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* InvalidSpdxExpressionError.encodeEffect(value)
      const decoded = yield* InvalidSpdxExpressionError.decodeEffect(encoded)
      assertTrue(InvalidSpdxExpressionError.equivalence(decoded, value))
      assert.strictEqual(decoded.message, `Invalid SPDX expression: "${value.input}"`)
    }),
    runs
  )

  it.effect.prop(
    "catalog parsing and display are faithful and idempotent",
    [Arbitrary.schema(S.Literals([...ACTIVE_LICENSE_IDS, ...DEPRECATED_LICENSE_ID_LIST]))],
    Effect.fnUntraced(function* ([id]): Effect.fn.Return<void, InvalidSpdxExpressionError> {
      const value = yield* License.parse(id)
      const reparsed = yield* License.parse(value.toString())
      assertTrue(License.equivalence(reparsed, value))
      assert.strictEqual(reparsed.toString(), value.toString())
      assertSuccess(License.parseResult(value.toString()), value)
    }),
    runs
  )
})

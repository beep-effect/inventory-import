import { assert, describe, it } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { InvalidSpdxExpressionError } from "@beep/spdx/License"
import { LicenseException } from "@beep/spdx/LicenseException"

import { ACTIVE_EXCEPTION_IDS, DEPRECATED_EXCEPTION_ID_LIST } from "../src/internal/exceptions.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("LicenseException property floor", () => {
  it.effect.prop(
    "schema round-trips without decode failure",
    [Arbitrary.schema(LicenseException)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* LicenseException.encodeEffect(value)
      const decoded = yield* LicenseException.decodeEffect(encoded)
      assertTrue(LicenseException.equivalence(decoded, value))
      const value1 = yield* LicenseException.encodeEffect(decoded)
      assert.deepStrictEqual(value1, encoded)
      assert.strictEqual(decoded.toString(), value.id)
    }),
    runs
  )
  it.effect.prop(
    "catalog parsing and display are faithful and idempotent",
    [Arbitrary.schema(S.Literals([...ACTIVE_EXCEPTION_IDS, ...DEPRECATED_EXCEPTION_ID_LIST]))],
    Effect.fnUntraced(function* ([id]): Effect.fn.Return<void, InvalidSpdxExpressionError> {
      const value = yield* LicenseException.parse(id)
      const reparsed = yield* LicenseException.parse(value.toString())
      assertTrue(LicenseException.equivalence(reparsed, value))
      assert.strictEqual(reparsed.toString(), value.toString())
      assertSuccess(LicenseException.parseResult(value.toString()), value)
    }),
    runs
  )
})

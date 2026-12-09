import { assert, describe, it } from "@effect/vitest"
import { assertInstanceOf } from "@effect/vitest/utils"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { ScalarRole, nonNegativeIntegerOption, positiveIntegerOption } from "../../src/internal/rules/util.ts"

type IntegerOptionSchema = typeof nonNegativeIntegerOption | typeof positiveIntegerOption
type IntegerOptionCheck = NonNullable<IntegerOptionSchema["ast"]["checks"]>[number]

const assertIdentityAnnotations = (annotations: IntegerOptionCheck["annotations"] | undefined): void => {
  assert.isString(annotations?.identifier)
  assert.isString(annotations?.description)
}

const assertCheckAnnotations = (annotations: IntegerOptionCheck["annotations"] | undefined): void => {
  assert.isString(annotations?.description)
}

const assertAbortingFilter = (check: IntegerOptionCheck | undefined): void => {
  assertInstanceOf(check, SchemaAST.Filter)
  assert.isTrue(check.aborted)
}

describe("shared rule schemas", () => {
  it("numeric schemas and reusable integer checks carry identity metadata and abort", () => {
    for (const schema of [nonNegativeIntegerOption, positiveIntegerOption]) {
      const check = schema.ast.checks?.[0]
      assertIdentityAnnotations(schema.ast.checks?.[schema.ast.checks.length - 1]?.annotations)
      assertCheckAnnotations(check?.annotations)
      assertAbortingFilter(check)
    }
  })
  it("integer constraints retain acceptance beyond the safe-integer range", () => {
    for (const schema of [nonNegativeIntegerOption, positiveIntegerOption]) {
      const accepts = S.is(schema)
      assert.isTrue(accepts(2 ** 60))
      assert.isTrue(accepts(1))
      assert.isFalse(accepts(-1))
      assert.isFalse(accepts(1.25))
      assert.isFalse(accepts(Number.NaN))
      assert.isFalse(accepts(Number.POSITIVE_INFINITY))
    }
    assert.isTrue(S.is(nonNegativeIntegerOption)(0))
    assert.isFalse(S.is(positiveIntegerOption)(0))
  })
  it("ScalarRole keeps the walker literals and LiteralKit helpers", () => {
    assert.deepStrictEqual(ScalarRole.literals, ["Key", "Value", "Item", "Root"])
    assert.strictEqual(ScalarRole.Enum.Key, "Key")
    assert.isTrue(ScalarRole.is.Root("Root"))
    assert.isFalse(S.is(ScalarRole)("other"))
    assert.isString(ScalarRole.ast.annotations?.identifier)
  })
})

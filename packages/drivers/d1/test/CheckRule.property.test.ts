/**
 * The rule a check holds, as data: every schema of it generates only valid values and reads back what it wrote.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { Bound, CheckLiteral, ColumnRule, StoredType, ValueRule } from "@beep/d1/CheckRule"

describe("a check's rule", () => {
  it("StoredType, CheckLiteral, Bound, ValueRule and ColumnRule generate only valid values", () => {
    new TestSchema.Asserts(StoredType).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CheckLiteral).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Bound).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ValueRule).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ColumnRule).arbitrary().verifyGeneration()
  })

  it.effect("ColumnRule writes itself back as it was read", () =>
    new TestSchema.Asserts(ColumnRule).verifyRoundTripEffect()
  )

  it.effect("Bound writes itself back as it was read", () => new TestSchema.Asserts(Bound).verifyRoundTripEffect())
})

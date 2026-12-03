/**
 * The currencies and plural categories generate only values they accept.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { Currency, PluralCategory } from "@beep/locale/Formatters"

describe("Formatters' schemas generate only valid values", () => {
  it("Currency generates only valid values", () => {
    new TestSchema.Asserts(Currency).arbitrary().verifyGeneration()
  })

  it("PluralCategory generates only valid values", () => {
    new TestSchema.Asserts(PluralCategory).arbitrary().verifyGeneration()
  })
})

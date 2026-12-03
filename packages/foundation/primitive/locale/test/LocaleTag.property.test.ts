/**
 * The language tags generate only values they accept.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { LocaleTag, Shipped, Translated } from "@beep/locale/LocaleTag"

describe("LocaleTag generates only valid values", () => {
  it("LocaleTag generates only valid values", () => {
    new TestSchema.Asserts(LocaleTag).arbitrary().verifyGeneration()
  })

  it("Shipped generates only valid values", () => {
    new TestSchema.Asserts(Shipped).arbitrary().verifyGeneration()
  })

  it("Translated generates only valid values", () => {
    new TestSchema.Asserts(Translated).arbitrary().verifyGeneration()
  })
})

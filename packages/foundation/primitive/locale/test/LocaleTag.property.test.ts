/**
 * The language tags and the reader generate only values they accept, and a reader encodes and decodes back to itself.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { LocaleTag, Translated } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"

describe("LocaleTag and Reader generate only valid values", () => {
  it("LocaleTag generates only valid values", () => {
    new TestSchema.Asserts(LocaleTag).arbitrary().verifyGeneration()
  })

  it("Translated generates only valid values", () => {
    new TestSchema.Asserts(Translated).arbitrary().verifyGeneration()
  })

  it("Reader generates only valid values", () => {
    new TestSchema.Asserts(Reader).arbitrary().verifyGeneration()
  })

  it.effect("Reader encodes and decodes back to itself", () => new TestSchema.Asserts(Reader).verifyRoundTripEffect())
})

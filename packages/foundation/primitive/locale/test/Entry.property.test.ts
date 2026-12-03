/**
 * A catalog entry and its parts generate only values they accept, and an entry encodes and decodes back to itself.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { Entry, Made, MessageText, SourceHash } from "@beep/locale/Entry"

describe("Entry generates only valid values", () => {
  it("MessageText generates only valid values", () => {
    new TestSchema.Asserts(MessageText).arbitrary().verifyGeneration()
  })

  it("SourceHash generates only valid values", () => {
    new TestSchema.Asserts(SourceHash).arbitrary().verifyGeneration()
  })

  it("Made generates only valid values", () => {
    new TestSchema.Asserts(Made).arbitrary().verifyGeneration()
  })

  it("Entry generates only valid values", () => {
    new TestSchema.Asserts(Entry).arbitrary().verifyGeneration()
  })

  it.effect("Entry encodes and decodes back to itself", () => new TestSchema.Asserts(Entry).verifyRoundTripEffect())
})

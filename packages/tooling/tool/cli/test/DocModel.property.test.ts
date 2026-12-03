/**
 * The documentation model's schemas generate only values they accept, and a generated model encodes and decodes back
 * to itself.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import {
  DocApi,
  DocLinkResolution,
  DocModel,
  DocModule,
  DocRange,
  DocSections
} from "../src/commands/Docs/DocModel.schema.ts"

describe("DocModel generates only valid values", () => {
  it("DocRange generates only valid values", () => {
    new TestSchema.Asserts(DocRange).arbitrary().verifyGeneration()
  })

  it("DocSections generates only valid values", () => {
    new TestSchema.Asserts(DocSections).arbitrary().verifyGeneration()
  })

  it("DocLinkResolution generates only valid values", () => {
    new TestSchema.Asserts(DocLinkResolution).arbitrary().verifyGeneration()
  })

  it("DocApi generates only valid values", () => {
    new TestSchema.Asserts(DocApi).arbitrary().verifyGeneration({ runs: 20 })
  })

  it("DocModule generates only valid values", () => {
    new TestSchema.Asserts(DocModule).arbitrary().verifyGeneration({ runs: 20 })
  })

  it("DocModel generates only valid values", () => {
    new TestSchema.Asserts(DocModel).arbitrary().verifyGeneration({ runs: 10 })
  })

  it.effect("DocModel encodes and decodes back to itself", () =>
    new TestSchema.Asserts(DocModel).verifyRoundTripEffect({ runs: 10 })
  )
})

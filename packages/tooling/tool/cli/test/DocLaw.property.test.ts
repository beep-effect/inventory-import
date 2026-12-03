/**
 * The documentation law schemas generate valid values and preserve them across encoding and decoding.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { DocLinkTargets, DocPackageFindings, DocPlace } from "../src/commands/Laws/DocLaw.schema.ts"

describe("DocPlace", () => {
  const asserts = new TestSchema.Asserts(DocPlace)

  it("generates only valid findings", () => {
    asserts.arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes a finding back to itself", () => asserts.verifyRoundTripEffect())
})

describe("DocLinkTargets", () => {
  const asserts = new TestSchema.Asserts(DocLinkTargets)

  it("generates only valid link target indexes", () => {
    asserts.arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes a link target index back to itself", () => asserts.verifyRoundTripEffect())
})

describe("DocPackageFindings", () => {
  const asserts = new TestSchema.Asserts(DocPackageFindings)

  it("generates only valid package findings", () => {
    asserts.arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes package findings back to themselves", () => asserts.verifyRoundTripEffect())
})

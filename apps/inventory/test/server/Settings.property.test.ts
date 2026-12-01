/**
 * The settings' schemas read on both sides: `OptionalUrl`, an address setting decoded straight to its Option, and
 * the telemetry contract's `OtlpSignal` and `OtlpStatus`. A setting read wrong turns a collector or DevTools on or off
 * without a word, so each case is pinned here, and each schema generates only values it accepts.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { OtlpSignal, OtlpStatus } from "../../src/api/Otlp.contract.ts"
import { OptionalUrl } from "../../src/api/Settings.schema.ts"

const runs = { runs: 50 }

describe("an address setting", () => {
  const asserts = new TestSchema.Asserts(OptionalUrl)

  it.effect("reads empty as none", () => asserts.decoding().succeedEffect("", O.none()))

  it.effect("reads a URL as that address", () =>
    asserts.decoding().succeedEffect("http://localhost:4318", O.some(new URL("http://localhost:4318")))
  )

  // Only that it fails: the words are Effect's, not this app's.
  it("refuses text that is not a URL", () => {
    assertTrue(S.decodeExit(OptionalUrl)("not a url").pipe(Exit.isFailure))
  })

  it("generates only valid values", () => asserts.arbitrary().verifyGeneration(runs))
})

describe("the telemetry contract", () => {
  it("OtlpSignal generates only valid values", () =>
    new TestSchema.Asserts(OtlpSignal).arbitrary().verifyGeneration(runs))
  it.effect("OtlpSignal round-trips", () => new TestSchema.Asserts(OtlpSignal).verifyRoundTripEffect(runs))
  it("OtlpStatus generates only valid values", () =>
    new TestSchema.Asserts(OtlpStatus).arbitrary().verifyGeneration(runs))
  it.effect("OtlpStatus round-trips", () => new TestSchema.Asserts(OtlpStatus).verifyRoundTripEffect(runs))
})

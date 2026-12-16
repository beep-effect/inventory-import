/**
 * A stored reason keeps the outcome of a row nobody settled, and a reason an earlier confirm stored, without one,
 * still reads: it decodes with no outcome.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as TestSchema from "effect/testing/TestSchema"

import { NotImportedPart } from "@inventory/catalog-contract/Import/values/NotImportedPart.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { UnsettledOutcome } from "@inventory/catalog-contract/Import/values/UnsettledOutcome.value"

// The reason as the outcome rows store it: JSON text.
const stored = new TestSchema.Asserts(OutcomeReason.FromJson)

describe("an unsettled row's stored outcome", () => {
  it("UnsettledOutcome generates only valid values", () => {
    new TestSchema.Asserts(UnsettledOutcome).arbitrary().verifyGeneration()
  })

  it("NotImportedPart generates only valid values", () => {
    new TestSchema.Asserts(NotImportedPart).arbitrary().verifyGeneration()
  })

  it.effect("a stored reason is encoded and decoded back to itself", () =>
    new TestSchema.Asserts(OutcomeReason).verifyRoundTripEffect({ runs: 100 })
  )

  it.effect("reads a reason an earlier confirm stored, with no outcome in it, as having none", () =>
    stored
      .decoding()
      .succeedEffect('{"_tag":"RowReasons","reasons":[]}', OutcomeReason.cases.RowReasons.make({ reasons: [] }))
  )

  it.effect("reads the outcome a confirm wrote into the reason's JSON", () =>
    stored
      .decoding()
      .succeedEffect(
        '{"_tag":"RowReasons","reasons":[],"unsettled":"Cannot"}',
        OutcomeReason.cases.RowReasons.make({ reasons: [], unsettled: O.some("Cannot") })
      )
  )

  it.effect("writes the outcome into the reason's JSON", () =>
    stored
      .encoding()
      .succeedEffect(
        OutcomeReason.cases.RowReasons.make({ reasons: [], unsettled: O.some("Decision") }),
        '{"_tag":"RowReasons","reasons":[],"unsettled":"Decision"}'
      )
  )

  it.effect("refuses an outcome that is not one a row nobody settled can have", () =>
    // The test passes only when the decode fails.
    OutcomeReason.FromJson.decodeEffect('{"_tag":"RowReasons","reasons":[],"unsettled":"Ready"}').pipe(
      Effect.flip,
      Effect.asVoid
    )
  )
})

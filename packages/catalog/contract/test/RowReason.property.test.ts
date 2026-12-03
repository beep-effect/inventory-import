/**
 * The row reason schemas generate valid facts and carry them across the wire.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { MeasurementKey, RowLocation, RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"

const reason = new TestSchema.Asserts(RowReason)
const location = new TestSchema.Asserts(RowLocation)
const measurement = new TestSchema.Asserts(MeasurementKey)

it("RowReason generates valid reasons", () => reason.arbitrary().verifyGeneration())
it.effect("RowReason round-trips its reasons", () => reason.verifyRoundTripEffect())
it("RowLocation generates valid places", () => location.arbitrary().verifyGeneration())
it("MeasurementKey generates valid dimensions", () => measurement.arbitrary().verifyGeneration())

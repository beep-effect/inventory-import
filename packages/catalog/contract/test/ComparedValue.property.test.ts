/**
 * Each side of a stored-item comparison round-trips through the wire codec.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { ComparedValue } from "@inventory/catalog-contract/Import/values/ComparedValue.value"

const value = new TestSchema.Asserts(ComparedValue)

it("ComparedValue generates valid values", () => value.arbitrary().verifyGeneration())
it.effect("ComparedValue round-trips those values", () => value.verifyRoundTripEffect())

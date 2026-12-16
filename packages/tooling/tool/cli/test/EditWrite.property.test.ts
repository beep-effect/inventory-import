/**
 * `EditWrite`, what `hook edit` did to the file it read: it generates only its four words, and each reads and writes
 * back as itself.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { EditWrite } from "../src/commands/Hook/Hook.schema.ts"

const asserts = new TestSchema.Asserts(EditWrite)

it("EditWrite generates only valid values", () => {
  asserts.arbitrary().verifyGeneration()
})

it.effect("EditWrite encodes and decodes back to itself", () => asserts.verifyRoundTripEffect())

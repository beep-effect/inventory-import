import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { PredictAt, Sent } from "@inventory/client/Model"

import { readFrames } from "../src/internal/readFrame.schema.ts"

it("generates valid press and prediction metadata", () => {
  new TestSchema.Asserts(Sent).arbitrary().verifyGeneration()
  new TestSchema.Asserts(PredictAt).arbitrary().verifyGeneration()
})

it("generates valid entry and caught-up read frames", () => {
  new TestSchema.Asserts(readFrames.schema).arbitrary().verifyGeneration()
  new TestSchema.Asserts(readFrames.schema.cases.Entry).arbitrary().verifyGeneration()
  new TestSchema.Asserts(readFrames.schema.cases.CaughtUp).arbitrary().verifyGeneration()
})

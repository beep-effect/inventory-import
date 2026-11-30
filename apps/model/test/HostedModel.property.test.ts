import { it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { HostedModel } from "../src/HostedModel.schema.ts"

it("generates only hosted model names", () => {
  new TestSchema.Asserts(HostedModel).arbitrary().verifyGeneration()
})

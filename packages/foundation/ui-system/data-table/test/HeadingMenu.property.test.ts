import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { HeadingEntry, HeadingFacts } from "@inventory/data-table/HeadingMenu.rules"

describe("a heading's menu as a schema", () => {
  it.each([
    ["HeadingEntry", HeadingEntry],
    ["HeadingFacts", HeadingFacts]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect("encodes and decodes a heading's facts back to themselves", () =>
    new TestSchema.Asserts(HeadingFacts).verifyRoundTripEffect({ runs: 50 })
  )
})

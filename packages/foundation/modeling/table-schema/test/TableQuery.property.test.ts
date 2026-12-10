import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { SearchText, TableQuery } from "@beep/table-schema/TableQuery"

describe("the table's query as a schema", () => {
  it.each([
    ["SearchText", SearchText],
    ["TableQuery", TableQuery]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect("encodes and decodes a query back to itself", () =>
    new TestSchema.Asserts(TableQuery).verifyRoundTripEffect({ runs: 50 })
  )
})

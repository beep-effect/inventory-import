import { describe, it } from "@effect/vitest"
import * as TestSchema from "effect/testing/TestSchema"

import { Facet, FacetLimit, FacetRequest, FacetValue, RowCount } from "@beep/table-schema/Facet"

describe("a facet as a schema", () => {
  it.each([
    ["RowCount", RowCount],
    ["FacetLimit", FacetLimit],
    ["FacetRequest", FacetRequest],
    ["FacetValue", FacetValue],
    ["Facet", Facet]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect("encodes and decodes a request back to itself", () =>
    new TestSchema.Asserts(FacetRequest).verifyRoundTripEffect({ runs: 50 })
  )

  it.effect("encodes and decodes a facet back to itself", () =>
    new TestSchema.Asserts(Facet).verifyRoundTripEffect({ runs: 50 })
  )
})

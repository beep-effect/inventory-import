import { describe, expect, it } from "@effect/vitest"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { ColumnLayout, ColumnPin, ColumnView, ColumnWidth, TableView } from "./TableView.ts"

describe("a table's view as a schema", () => {
  it.each([
    ["ColumnPin", ColumnPin],
    ["ColumnWidth", ColumnWidth],
    ["ColumnView", ColumnView],
    ["TableView", TableView],
    ["ColumnLayout", ColumnLayout]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect("encodes and decodes a view back to itself", () =>
    new TestSchema.Asserts(TableView).verifyRoundTripEffect({ runs: 50 })
  )

  it("refuses a view that names a column twice, a width out of range and an empty view", () => {
    const decode = S.decodeUnknownResult(TableView)
    expect([
      Result.isFailure(decode({ columns: [{ property: "name" }, { property: "name" }] })),
      Result.isFailure(decode({ columns: [{ property: "name", width: 20 }] })),
      Result.isFailure(decode({ columns: [] })),
      Result.isSuccess(decode({ columns: [{ property: "name" }, { property: "sku", width: 120, pin: "Start" }] }))
    ]).toEqual([true, true, true, true])
  })
})

import { describe, expect, it } from "@effect/vitest"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { FormatChoiceId } from "./FormatChoice.ts"
import { ColumnLayout, ColumnPin, ColumnView, ColumnWidth, TableView } from "./TableView.ts"

describe("a table's view as a schema", () => {
  it.each([
    ["ColumnPin", ColumnPin],
    ["ColumnWidth", ColumnWidth],
    ["ColumnView", ColumnView],
    ["TableView", TableView],
    ["ColumnLayout", ColumnLayout],
    ["FormatChoiceId", FormatChoiceId]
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

  it("keeps a column's chosen format by its id, and none when not said", () => {
    const decode = S.decodeUnknownResult(TableView)
    const encode = S.encodeUnknownResult(TableView)
    const chosen = decode({ columns: [{ property: "quantityOnHand", format: "Number.Scale.Thousands" }, { property: "sku" }] })
    expect(Result.flatMap(chosen, encode)).toEqual(
      Result.succeed({
        columns: [
          { property: "quantityOnHand", hidden: false, pin: "None", format: "Number.Scale.Thousands" },
          { property: "sku", hidden: false, pin: "None" }
        ],
        coverage: false
      })
    )
    expect(Result.isFailure(decode({ columns: [{ property: "sku", format: "" }] }))).toBe(true)
  })

  it("keeps a column's chosen calculation and the coverage switch, nothing chosen and off when not said", () => {
    const decode = S.decodeUnknownResult(TableView)
    const encode = S.encodeUnknownResult(TableView)
    expect(Result.flatMap(decode({ columns: [{ property: "unitCost", total: "Sum" }], coverage: true }), encode)).toEqual(
      Result.succeed({ columns: [{ property: "unitCost", hidden: false, pin: "None", total: "Sum" }], coverage: true })
    )
    expect(Result.flatMap(decode({ columns: [{ property: "sku" }] }), encode)).toEqual(
      Result.succeed({ columns: [{ property: "sku", hidden: false, pin: "None" }], coverage: false })
    )
    expect(Result.isFailure(decode({ columns: [{ property: "sku", total: "Percentile" }] }))).toBe(true)
  })
})

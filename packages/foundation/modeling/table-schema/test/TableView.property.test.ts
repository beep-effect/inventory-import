import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import { GroupLevel, GroupPath, GroupedValue } from "@beep/table-schema/Group"
import { ColumnLayout, ColumnPin, ColumnView, ColumnWidth, TableView } from "@beep/table-schema/TableView"

describe("a table's view as a schema", () => {
  it.each([
    ["ColumnPin", ColumnPin],
    ["ColumnWidth", ColumnWidth],
    ["ColumnView", ColumnView],
    ["TableView", TableView],
    ["ColumnLayout", ColumnLayout],
    ["FormatChoiceId", FormatChoiceId],
    ["GroupedValue", GroupedValue],
    ["GroupPath", GroupPath],
    ["GroupLevel", GroupLevel]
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
    const chosen = decode({
      columns: [{ property: "quantityOnHand", format: "Number.Scale.Thousands" }, { property: "sku" }]
    })
    expect(Result.flatMap(chosen, encode)).toEqual(
      Result.succeed({
        columns: [
          { property: "quantityOnHand", hidden: false, pin: "None", format: "Number.Scale.Thousands" },
          { property: "sku", hidden: false, pin: "None" }
        ],
        coverage: false,
        typeIcons: false,
        groupBy: [],
        closed: []
      })
    )
  })

  it("keeps a column's chosen calculation and the coverage switch, nothing chosen and off when not said", () => {
    const decode = S.decodeUnknownResult(TableView)
    const encode = S.encodeUnknownResult(TableView)
    expect(
      Result.flatMap(decode({ columns: [{ property: "unitCost", total: "Sum" }], coverage: true }), encode)
    ).toEqual(
      Result.succeed({
        columns: [{ property: "unitCost", hidden: false, pin: "None", total: "Sum" }],
        coverage: true,
        typeIcons: false,
        groupBy: [],
        closed: []
      })
    )
    expect(Result.flatMap(decode({ columns: [{ property: "sku" }] }), encode)).toEqual(
      Result.succeed({
        columns: [{ property: "sku", hidden: false, pin: "None" }],
        coverage: false,
        typeIcons: false,
        groupBy: [],
        closed: []
      })
    )
  })

  it("keeps the type icons' switch, off when not said", () => {
    const decode = S.decodeUnknownResult(TableView)
    const encode = S.encodeUnknownResult(TableView)
    expect(Result.flatMap(decode({ columns: [{ property: "sku" }], typeIcons: true }), encode)).toEqual(
      Result.succeed({
        columns: [{ property: "sku", hidden: false, pin: "None" }],
        coverage: false,
        typeIcons: true,
        groupBy: [],
        closed: []
      })
    )
  })

  it.effect(
    "refuses an empty format id, a calculation the port does not have and a word for the icons' switch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableView> {
      const decode = S.decodeUnknownEffect(TableView)
      const refused = [
        { columns: [{ property: "sku", format: "" }] },
        { columns: [{ property: "sku", total: "Percentile" }] },
        { columns: [{ property: "sku" }], typeIcons: "on" }
      ]
      yield* Effect.forEach(refused, (input) => Effect.flip(decode(input)), { concurrency: 1, discard: true })
    })
  )

  it("keeps the columns the rows are grouped by and the closed groups, none when not said", () => {
    const decode = S.decodeUnknownResult(TableView)
    const encode = S.encodeUnknownResult(TableView)
    const grouped = {
      columns: [{ property: "category" }, { property: "uom" }],
      groupBy: ["category", "uom"],
      closed: [["Supplies"], ["Packaging", "BX"], [""]]
    }
    expect(Result.map(Result.flatMap(decode(grouped), encode), (found) => [found.groupBy, found.closed])).toEqual(
      Result.succeed([grouped.groupBy, grouped.closed])
    )
    expect([
      Result.isFailure(decode({ columns: [{ property: "category" }], groupBy: ["category", "category"] })),
      Result.isFailure(decode({ columns: [{ property: "category" }], closed: [[]] }))
    ]).toEqual([true, true])
  })
})

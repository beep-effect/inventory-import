import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { selectedSample } from "./DataTable.atoms.ts"
import { itemsTable, untypedWithStocking } from "./DataTable.data.ts"
import { experimentKit } from "./kit/ExperimentKit.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "./source/ScratchItems.layer.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"
import type { Without } from "./table/Metadata.ts"
import type { ResolvedColumn } from "./table/Resolve.ts"

describe("data-table", () => {
  it("starts with the messy sample and lets the screen select the clean one", () => {
    const registry = AtomRegistry.make()
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Messy)
    registry.set(selectedSample, ItemSample.Enum.Clean)
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Clean)
    registry.dispose()
  })
})

// The columns of the items table; none when it failed, which the first test below then says.
const columns = Result.match(itemsTable, {
  onFailure: (): ReadonlyArray<ResolvedColumn<Without<StoredItem, "stocking">>> => [],
  onSuccess: (table) => table.columns
})

describe("the experiment's table", () => {
  it("has a kit with no problems (P4)", () => {
    expect(experimentKit.problems).toEqual([])
  })

  it("derives the ten named columns, labelled in order", () => {
    expect(Result.isSuccess(itemsTable)).toBe(true)
    expect(A.map(columns, (column) => column.label)).toEqual([
      "Name",
      "SKU",
      "Category",
      "Unit",
      "Quantity on hand",
      "Unit cost",
      "Lot tracked",
      "Tags",
      "First received on",
      "Created at"
    ])
    expect(A.flatMap(columns, (column) => column.problems)).toEqual([])
  })

  // firstReceivedOn's value type is made known without an entry of its own, so the floor's day cell draws it (through
  // the value type's guard): its cell comes from the data type, as Resolve.ts says.
  it("draws each column's cell from the level that resolved it", () => {
    expect(A.map(columns, (column) => [column.property.name, column.from.cell])).toEqual([
      ["name", "DataType"],
      ["sku", "Property"],
      ["category", "DataType"],
      ["uom", "DataType"],
      ["quantityOnHand", "DataType"],
      ["unitCost", "ValueType"],
      ["lotTracked", "DataType"],
      ["tags", "DataType"],
      ["firstReceivedOn", "DataType"],
      ["createdAt", "DataType"]
    ])
    expect(A.map(columns, (column) => column.property.definition.dataType.type)).toEqual([
      "String",
      "String",
      "String",
      "String",
      "Integer",
      "Decimal",
      "Boolean",
      "Array",
      "Date",
      "Timestamp"
    ])
  })

  it("names stocking as the one field it could not type when nothing is left out", () => {
    expect(untypedWithStocking).toHaveLength(1)
    expect(untypedWithStocking[0]?.path).toEqual(["stocking"])
    expect(untypedWithStocking[0]?.reason).toMatchObject({ _tag: "MixedUnion", members: 3 })
  })
})

layer(scratchItemsLayer)("every sample row", (it) => {
  it.effect(
    "draws through the derived table: every cell shown or blank, none a mismatch",
    Effect.fnUntraced(function* () {
      const api = yield* ScratchItemsApi.clientInProcess
      const counts = yield* Effect.forEach(ItemSample.literals, (sample) =>
        Effect.map(Stream.runCollect(api.ScratchItems.entries({ sample })), (rows) => {
          const drawn = A.flatMap(rows, (row) =>
            A.map(columns, (column) => ({ name: column.property.name, tag: column.draw(row)._tag }))
          )
          const blank = A.filter(drawn, (cell) => cell.tag === "Blank")
          return {
            sample,
            rows: rows.length,
            Shown: A.filter(drawn, (cell) => cell.tag === "Shown").length,
            Blank: blank.length,
            Mismatch: A.filter(drawn, (cell) => cell.tag === "Mismatch").length,
            blankColumns: A.dedupe(A.map(blank, (cell) => cell.name))
          }
        }),
        { concurrency: 1 }
      )
      expect(counts).toEqual([
        { sample: "Messy", rows: 155, Shown: 1528, Blank: 22, Mismatch: 0, blankColumns: ["firstReceivedOn"] },
        { sample: "Clean", rows: 25, Shown: 247, Blank: 3, Mismatch: 0, blankColumns: ["firstReceivedOn"] }
      ])
    })
  )
})

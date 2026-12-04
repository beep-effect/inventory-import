import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import * as ReactDOMServer from "react-dom/server"

import * as Filter from "./core/Filter/index.ts"
import { selectedSample, shownRows, tableQuery } from "./DataTable.atoms.ts"
import { itemsTable, leftOut } from "./DataTable.data.tsx"
import { experimentKit } from "./kit/ExperimentKit.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "./source/ScratchItems.layer.ts"
import { ItemSample } from "./source/ScratchItems.query.ts"
import type { Without } from "./table/Metadata.ts"
import type { ResolvedColumn } from "./table/Resolve.ts"
import { TableQuery } from "./table/TableQuery.ts"

describe("data-table", () => {
  it("starts with the messy sample and lets the screen select the clean one", () => {
    const registry = AtomRegistry.make()
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Messy)
    registry.set(selectedSample, ItemSample.Enum.Clean)
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Clean)
    registry.dispose()
  })

  it("starts with the empty query", () => {
    const registry = AtomRegistry.make()
    expect(registry.get(tableQuery)).toBe(TableQuery.empty)
    registry.dispose()
  })

  it.effect(
    "shows every row of the sample, then the rows a changed query leaves",
    Effect.fnUntraced(function* () {
      const registry = AtomRegistry.make()
      const all = yield* AtomRegistry.getResult(registry, shownRows)
      registry.set(
        tableQuery,
        TableQuery.make({
          where: O.some(Filter.every([Filter.eq("category", "Supplies"), Filter.lt("quantityOnHand", 500)]))
        })
      )
      const supplies = yield* AtomRegistry.getResult(registry, shownRows)
      registry.dispose()
      expect([all.matching, all.held]).toEqual([155, 155])
      // With no order chosen the rows come in the table's own, SKU ascending, as today's Items opens.
      const skus = A.map(all.rows, (row) => row.sku)
      expect(skus).toEqual(A.sort(skus, Order.String))
      expect([supplies.matching, supplies.held, A.map(A.take(supplies.rows, 1), (row) => row.sku)]).toEqual([
        13,
        155,
        ["ABA-6174"]
      ])
    })
  )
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

  it("derives today's Items columns that the row can name, in today's order and words", () => {
    expect(Result.isSuccess(itemsTable)).toBe(true)
    expect(A.map(columns, (column) => column.label)).toEqual([
      "Name",
      "SKU",
      "Category",
      "UoM",
      "Unit cost",
      "Qty on hand",
      "Reorder point",
      "Lot tracked",
      "Tags",
      "First received",
      "Dimensions",
      "Vendors",
      "Added"
    ])
    expect(A.flatMap(columns, (column) => column.problems)).toEqual([])
  })

  // firstReceivedOn's value type is made known without an entry of its own, so the floor's day cell draws it (through
  // the value type's guard): its cell comes from the data type, as Resolve.ts says.
  it("draws each column's cell from the level that resolved it", () => {
    expect(A.map(columns, (column) => [column.property.name, column.from.cell])).toEqual([
      ["name", "DataType"],
      ["sku", "Property"],
      ["category", "Property"],
      ["uom", "DataType"],
      ["unitCost", "ValueType"],
      ["quantityOnHand", "Property"],
      ["reorderPoint", "Property"],
      ["lotTracked", "DataType"],
      ["tags", "Property"],
      ["firstReceivedOn", "DataType"],
      ["dimensions", "Property"],
      ["vendors", "Property"],
      ["createdAt", "Property"]
    ])
    expect(A.map(columns, (column) => column.property.definition.dataType.type)).toEqual([
      "String",
      "String",
      "String",
      "String",
      "Decimal",
      "Integer",
      "Integer",
      "Boolean",
      "Array",
      "Date",
      "Struct",
      "Array",
      "Timestamp"
    ])
  })

  it("sorts every column but the lists and the dimensions, and gives the category its owner's words", () => {
    expect(
      A.map(
        A.filter(columns, (column) => !column.sortable),
        (column) => column.property.name
      )
    ).toEqual(["tags", "dimensions", "vendors"])
    const wordsOf = (name: string, value: unknown) =>
      O.flatMap(
        O.flatMap(
          A.findFirst(columns, (column) => column.property.name === name),
          (column) => column.words
        ),
        (say) => say(value)
      )
    // A text that is not one of the category's codes has no owner's words: it is said as typed, never "undefined".
    expect([
      wordsOf("category", "RawMaterials"),
      wordsOf("category", 3),
      wordsOf("category", "Foo"),
      wordsOf("category", "raw-materials"),
      wordsOf("name", "Washer")
    ]).toEqual([O.some("raw-materials"), O.none(), O.none(), O.none(), O.none()])
  })

  it("names stocking as the one field it left out, and why", () => {
    expect(leftOut).toHaveLength(1)
    expect(leftOut[0]?.path).toEqual(["stocking"])
    expect(leftOut[0]?.reason).toMatchObject({ _tag: "MixedUnion", members: 3 })
  })
})

layer(scratchItemsLayer)("every sample row", (it) => {
  it.effect(
    // Every column is held to its data type all the way down before a cell receives a value, the overrides
    // (SKU, category, quantity) too, so "none a mismatch" covers every named column.
    // The blank columns are today's card rule (`ItemsPage.screen.tsx`): an absent Option or an empty list.
    "draws through the derived table: every cell shown or blank, none missing, none a mismatch",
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
            Missing: A.filter(drawn, (cell) => cell.tag === "Missing").length,
            Mismatch: A.filter(drawn, (cell) => cell.tag === "Mismatch").length,
            blankColumns: A.sort(A.dedupe(A.map(blank, (cell) => cell.name)), Str.Order)
          }
        }),
        { concurrency: 1 }
      )
      expect(counts).toEqual([
        {
          sample: "Messy",
          rows: 155,
          Shown: 1773,
          Blank: 242,
          Missing: 0,
          Mismatch: 0,
          blankColumns: ["dimensions", "firstReceivedOn", "reorderPoint", "tags", "vendors"]
        },
        {
          sample: "Clean",
          rows: 25,
          Shown: 287,
          Blank: 38,
          Missing: 0,
          Mismatch: 0,
          blankColumns: ["dimensions", "firstReceivedOn", "reorderPoint", "tags", "vendors"]
        }
      ])
    })
  )

  it.effect(
    "draws the first messy row's category in the catalog's words and its quantity with its unit",
    Effect.fnUntraced(function* () {
      const api = yield* ScratchItemsApi.clientInProcess
      const rows = yield* Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
      const text = (name: string) =>
        O.flatMap(A.head(rows), (row) =>
          O.flatMap(
            A.findFirst(columns, (column) => column.property.name === name),
            (column) => {
              const drawn = column.draw(row)
              return drawn._tag === "Shown" ? O.some(ReactDOMServer.renderToStaticMarkup(drawn.element)) : O.none()
            }
          )
        )
      expect([text("sku"), text("category"), text("quantityOnHand")]).toEqual([
        O.some(expect.stringContaining("XRR-0266")),
        O.some("packaging"),
        O.some("3,911 BX")
      ])
    })
  )
})

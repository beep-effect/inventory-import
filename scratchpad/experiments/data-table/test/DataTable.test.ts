import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"
import type * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import * as English from "@beep/locale/English"
import { readerTags } from "@beep/locale/LocaleTag"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import { TableKeep } from "@beep/table-schema/TableAddress"
import { TableQuery } from "@beep/table-schema/TableQuery"
import { UntypedReason } from "@beep/table-schema/UntypedField.schema"

import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { widths } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { formatWhole } from "@inventory/data-table/CellFormat.rules"
import { decodeDefinition } from "@inventory/data-table/Definition.rules"
import { withFormat } from "@inventory/data-table/FormatChoice.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { openingOf } from "@inventory/data-table/HeldTable.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import { Table } from "@inventory/data-table/Table.rules"
import { facetRequestsOf } from "@inventory/data-table/TableOpening.rules"

import { itemsDefinitionJson } from "../../../../packages/foundation/modeling/table-schema/test/TableDefinition.fixture.ts"
import { itemsKeep, selectedSample, shownRows, tableQuery } from "../DataTable.atoms.ts"
import {
  headingArrowWidth,
  itemsLayout,
  itemsMetadata,
  itemsTable,
  leftOut,
  refusedFields
} from "../DataTable.data.tsx"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { experimentKit } from "../kit/ExperimentKit.data.ts"
import type { ItemRow } from "../source/ItemsSource.service.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { ItemSample, fileSamples } from "../source/ScratchItems.query.ts"

// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

// What a drawn cell reads, its tags left out: a plain-text cell carries its text on hover too.
const textOf = (element: React.ReactElement): string =>
  Str.replace(/<[^>]*>/g, "")(ReactDOMServer.renderToStaticMarkup(element))

describe("data-table", () => {
  it("starts with the messy sample and lets the screen select the clean one", () => {
    const registry = AtomRegistry.make({ initialValues: [[itemsKeep, TableKeep.cases.Local.make({})]] })
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Messy)
    registry.set(selectedSample, ItemSample.Enum.Clean)
    expect(registry.get(selectedSample)).toBe(ItemSample.Enum.Clean)
    registry.dispose()
  })

  it("starts with the empty query", () => {
    const registry = AtomRegistry.make({ initialValues: [[itemsKeep, TableKeep.cases.Local.make({})]] })
    expect(registry.get(tableQuery)).toBe(TableQuery.empty)
    registry.dispose()
  })

  it("takes the query keep, headings and toolbar requests from the checked definition", () => {
    const registry = AtomRegistry.make()
    const table = Result.getOrThrow(itemsTable)
    const { definition } = table
    const binding = openingOf(table)
    expect(registry.get(itemsKeep)).toEqual(TableKeep.cases.Address.make({ prefix: "" }))
    registry.dispose()
    const fromJson = Result.getOrThrow(decodeDefinition(itemsDefinitionJson, table.metadata, experimentKit))
    expect(definition).toEqual(fromJson.definition)
    expect(binding.defaultOrder).toEqual([{ property: "sku", direction: O.some("Asc") }])
    expect(binding.rangeFilters).toEqual(["quantityOnHand", "unitCost", "firstReceivedOn"])
    expect(binding.quickFacets).toEqual(["category", "uom"])
    expect(binding.alwaysShown).toEqual(["name"])
    expect(binding.filterKinds).toEqual({ uom: "Select", isActive: "Select", lotTracked: "Select" })
    expect([binding.headings.category, binding.headings.unitCost, binding.headings.dimensions]).toEqual([
      "Menu",
      "MenuEnd",
      "Label"
    ])
    expect(A.map(facetRequestsOf(table), (request) => [request._tag, request.property])).toEqual([
      ["Values", "category"],
      ["Values", "uom"],
      ["Values", "isActive"],
      ["Values", "lotTracked"],
      ["Values", "tags"],
      ["Bounds", "quantityOnHand"],
      ["Bounds", "unitCost"]
    ])
  })

  it.effect(
    "shows every row of the sample, then the rows a changed query leaves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Atom.Failure<typeof shownRows>> {
      const registry = AtomRegistry.make({ initialValues: [[itemsKeep, TableKeep.cases.Local.make({})]] })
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
  onFailure: (): ReadonlyArray<ResolvedColumn<ItemRow>> => [],
  onSuccess: (table) => table.columns
})

describe("the experiment's table", () => {
  it("has a kit with no problems (P4)", () => {
    expect(experimentKit.problems).toEqual([])
  })

  it("has no table problems: each declared format is one its column's data type admits, its sibling text", () => {
    expect(Result.map(itemsTable, (table) => table.problems)).toEqual(Result.succeed([]))
  })

  it("derives today's Items columns that the row can name, in today's order and words", () => {
    assertDefined(itemsTable.pipe(Result.getOrThrow))
    expect(A.map(columns, (column) => column.label)).toEqual([
      "Name",
      "SKU",
      "Category",
      "UoM",
      "Unit cost",
      "Qty on hand",
      "Reorder point",
      "Active",
      "Lot tracked",
      "Tags",
      "First received",
      "Discontinued",
      "Dimensions",
      "Vendors",
      "Added"
    ])
    expect(A.flatMap(columns, (column) => column.problems)).toEqual([])
  })

  it("lays Active and Lot tracked out at today's width plus the heading arrow's, every other column at today's", () => {
    expect(headingArrowWidth).toBe(22)
    const catalogWidths: Readonly<Record<string, (typeof widths)[keyof typeof widths]>> = widths
    const laid = itemsLayout.pipe(
      Result.getOrThrow,
      A.map((column) => [column.property, O.getOrThrow(column.width)] as const)
    )
    expect(laid).toEqual(
      itemsLayout.pipe(
        Result.getOrThrow,
        A.map((column) => {
          const today = R.get(catalogWidths, column.property).pipe(O.getOrThrow)[0]
          const widens = column.property === "isActive" || column.property === "lotTracked"
          return [column.property, widens ? today + headingArrowWidth : today] as const
        })
      )
    )
    expect(A.filter(laid, ([property]) => property === "isActive" || property === "lotTracked")).toEqual([
      ["isActive", 98],
      ["lotTracked", 122]
    ])
  })

  // firstReceivedOn's value type is made known without an entry of its own, so the floor's day cell draws it (through
  // the value type's guard): its cell comes from the data type, as Resolve.ts says.
  it("draws each column's cell from the level that resolved it", () => {
    expect(A.map(columns, (column) => [column.property.name, column.from.cell])).toEqual([
      ["name", "DataType"],
      ["sku", "Property"],
      ["category", "ValueType"],
      ["uom", "DataType"],
      ["unitCost", "ValueType"],
      ["quantityOnHand", "Property"],
      ["reorderPoint", "Property"],
      ["isActive", "DataType"],
      ["lotTracked", "DataType"],
      ["tags", "Property"],
      ["firstReceivedOn", "DataType"],
      ["discontinuedOn", "DataType"],
      ["dimensions", "ValueType"],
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
      "Boolean",
      "Array",
      "Date",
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
    const wordsOf: {
      (value: unknown): (name: string) => O.Option<string>
      (name: string, value: unknown): O.Option<string>
    } = dual(2, (name: string, value: unknown) =>
      A.findFirst(columns, (column) => column.property.name === name).pipe(
        O.flatMap((column) => column.words),
        O.flatMap((say) => say(value))
      )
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

  it("refuses stocking with why, and leaves nothing out that is not shown: Active and Discontinued read it", () => {
    expect(refusedFields).toHaveLength(1)
    expect(refusedFields[0]?.path).toEqual(["stocking"])
    expect(refusedFields[0]?.reason).toEqual(UntypedReason.cases.MixedUnion.make({ members: 3 }))
    expect(leftOut).toEqual([])
  })
})

layer(scratchItemsLayer)("every sample row", (it) => {
  it.effect(
    // Every column is held to its data type all the way down before a cell receives a value, the named cells
    // (SKU, category, quantity) too, so "none a mismatch" covers every named column.
    // The blank columns are today's card rule (`ItemsPage.screen.tsx`): an absent Option or an empty list.
    "draws through the derived table: every cell shown or blank, none missing, none a mismatch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const counts = yield* Effect.forEach(
        fileSamples,
        (sample) =>
          api.ScratchItems.entries({ sample }).pipe(
            Stream.runCollect,
            Effect.map((stored) => {
              const rows = A.map(stored, itemsDerived.row)
              const drawn = A.flatMap(rows, (row) =>
                A.map(columns, (column) => ({ name: column.property.name, tag: column.draw(row, reading)._tag }))
              )
              const blank = A.filter(drawn, (cell) => cell.tag === "Blank")
              return {
                sample,
                rows: rows.length,
                Shown: A.filter(drawn, (cell) => cell.tag === "Shown").length,
                Blank: blank.length,
                Missing: A.filter(drawn, (cell) => cell.tag === "Missing").length,
                Mismatch: A.filter(drawn, (cell) => cell.tag === "Mismatch").length,
                Refused: A.filter(drawn, (cell) => cell.tag === "Refused").length,
                blankColumns: A.sort(A.dedupe(A.map(blank, (cell) => cell.name)), Str.Order)
              }
            })
          ),
        { concurrency: 1 }
      )
      expect(counts).toEqual([
        {
          sample: "Messy",
          rows: 155,
          // 155 rows of 15 columns: Active shown on each, Discontinued on the 9 discontinued items.
          Shown: 1937,
          Blank: 388,
          Missing: 0,
          Mismatch: 0,
          Refused: 0,
          blankColumns: ["dimensions", "discontinuedOn", "firstReceivedOn", "reorderPoint", "tags", "vendors"]
        },
        {
          sample: "Clean",
          rows: 25,
          Shown: 312,
          Blank: 63,
          Missing: 0,
          Mismatch: 0,
          Refused: 0,
          blankColumns: ["dimensions", "discontinuedOn", "firstReceivedOn", "reorderPoint", "tags", "vendors"]
        }
      ])
    })
  )

  it.effect(
    "draws the first messy row's category in the catalog's words and its quantity with its unit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const stored = yield* Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
      const rows = A.map(stored, itemsDerived.row)
      const text = (name: string) =>
        O.flatMap(A.head(rows), (row) =>
          O.flatMap(
            A.findFirst(columns, (column) => column.property.name === name),
            (column) => {
              const drawn = column.draw(row, reading)
              return Drawn.$is("Shown")(drawn) ? O.some(textOf(drawn.element)) : O.none()
            }
          )
        )
      expect([text("sku"), text("category"), text("quantityOnHand")]).toEqual([
        O.some(expect.stringContaining("XRR-0266")),
        O.some("packaging"),
        O.some("3,911 BX")
      ])
      // Each plain-text cell carries its text on hover, as today's held list sets it; the SKU's code face carries none.
      const html = (name: string) =>
        O.flatMap(A.head(rows), (row) =>
          O.flatMap(
            A.findFirst(columns, (column) => column.property.name === name),
            (column) => {
              const drawn = column.draw(row, reading)
              return Drawn.$is("Shown")(drawn) ? O.some(ReactDOMServer.renderToStaticMarkup(drawn.element)) : O.none()
            }
          )
        )
      expect(A.map(["category", "uom", "unitCost", "quantityOnHand", "isActive", "lotTracked"], html)).toEqual([
        O.some('<span title="packaging">packaging</span>'),
        O.some('<span title="BX">BX</span>'),
        O.some('<span title="$4.58">$4.58</span>'),
        O.some('<span title="3,911 BX">3,911 BX</span>'),
        O.some('<span title="No">No</span>'),
        O.some('<span title="No">No</span>')
      ])
      // A day's figures line up and it sets no hover title, as today's Items day cells.
      expect(O.getOrThrow(html("firstReceivedOn"))).toMatch(/^<span class="tabular-nums">\d{4}-\d{2}-\d{2}<\/span>$/)
    })
  )
  it.effect(
    "draws a column through the format chosen for it, each choice's preview its first value, and Default as before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const stored = yield* Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
      const row = O.getOrThrow(A.head(A.map(stored, itemsDerived.row)))
      const named = (name: string) => O.getOrThrow(A.findFirst(columns, (column) => column.property.name === name))
      const text = (drawn: Drawn) =>
        Drawn.$match(drawn, {
          Blank: () => "Not set",
          Missing: () => "Missing",
          Mismatch: () => "Mismatch",
          Refused: ({ reason, text }) => `Refused ${reason} ${text}`,
          Shown: ({ element }) => textOf(element)
        })
      const chosen: {
        (id: string): (name: string) => string
        (name: string, id: string): string
      } = dual(2, (name: string, id: string) =>
        text(withFormat(named(name), O.some(FormatChoiceId.make(id))).draw(row, reading))
      )
      expect([
        chosen("quantityOnHand", "Number.Scale.Thousands"),
        chosen("quantityOnHand", "Number.Standard"),
        chosen("quantityOnHand", "Number.CustomUnit"),
        chosen("unitCost", "Number.Currency"),
        chosen("unitCost", "Number.Currency.Compact"),
        chosen("firstReceivedOn", "Date.DateFormatDate"),
        chosen("quantityOnHand", "Not.A.Choice"),
        text(withFormat(named("quantityOnHand"), O.none()).draw(row, reading))
      ]).toEqual(["3.9K", "3,911", "3,911 BX", "$4.58", "$4.6", "Wed, Jan 3, 2024", "3,911 BX", "3,911 BX"])
      const quantity = named("quantityOnHand")
      expect(
        A.map(A.take(quantity.formats, 4), (choice) => [
          choice.words,
          quantity.previewAs(row, choice.rule, reading).pipe(O.getOrThrow)
        ])
      ).toEqual([
        ["Number", "3,911"],
        ["Thousands", "3.9K"],
        ["Millions", "0.0039M"],
        ["Billions", "0.0000039B"]
      ])
      // "With its unit" draws as Default does for a quantity whose own format reads its unit, and "Currency (USD)" as
      // the money cell writes a unit cost: neither is listed twice.
      expect(A.map(quantity.formats, (choice) => choice.id)).not.toContain("Number.CustomUnit")
      expect(A.map(named("unitCost").formats, (choice) => choice.words)).toEqual([
        "Number",
        "Thousands",
        "Millions",
        "Billions",
        "Percent",
        "Per mille",
        "Basis points",
        "Currency, short (USD)"
      ])
    })
  )

  it.effect(
    "offers Active and Lot tracked their table's own pair of words, said alike by the cell, the words and a group's value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const stored = yield* Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
      const rows = A.map(stored, itemsDerived.row)
      const named = (name: string) => O.getOrThrow(A.findFirst(columns, (column) => column.property.name === name))
      const shown = (drawn: Drawn) => (Drawn.$is("Shown")(drawn) ? textOf(drawn.element) : undefined)
      const said: {
        (value: boolean): (column: ResolvedColumn<ItemRow>) => string
        (column: ResolvedColumn<ItemRow>, value: boolean): string
      } = dual(2, (column: ResolvedColumn<ItemRow>, value: boolean) =>
        O.flatMap(column.words, (say) => say(value)).pipe(O.getOrThrow)
      )
      const words = FormatChoiceId.make("Boolean.Words")
      const read = (name: string) => {
        const column = named(name)
        const chosen = withFormat(column, O.some(words))
        const active = O.getOrThrow(A.findFirst(rows, (row) => shown(column.draw(row, reading)) === "Yes"))
        const inactive = O.getOrThrow(A.findFirst(rows, (row) => shown(column.draw(row, reading)) === "No"))
        return {
          menu: A.map(column.formats, (choice) => [choice.id, choice.words]),
          // Default: today's Yes and No, in the cell and in the words the facet list and the filter menu read.
          before: [
            shown(column.draw(active, reading)),
            shown(column.draw(inactive, reading)),
            said(column, true),
            said(column, false)
          ],
          // The pair chosen: the cell (the card draws the same), the words, and a group's value.
          after: [
            shown(chosen.draw(active, reading)),
            shown(chosen.draw(inactive, reading)),
            said(chosen, true),
            said(chosen, false),
            shown(chosen.drawValue(true, O.none(), O.none(), reading)),
            shown(chosen.drawValue(false, O.none(), O.none(), reading))
          ]
        }
      }
      expect(read("isActive")).toEqual({
        menu: [["Boolean.Words", "Active or Inactive"]],
        before: ["Yes", "No", "Yes", "No"],
        after: ["Active", "Inactive", "Active", "Inactive", "Active", "Inactive"]
      })
      expect(read("lotTracked")).toEqual({
        menu: [["Boolean.Words", "Lot tracked or Not tracked"]],
        before: ["Yes", "No", "Yes", "No"],
        after: ["Lot tracked", "Not tracked", "Lot tracked", "Not tracked", "Lot tracked", "Not tracked"]
      })
    })
  )

  it.effect(
    "draws Active, Discontinued and quantities through a checked definition, as today reads every sample row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const metadata = Result.getOrThrow(itemsMetadata)
      const checked = Result.getOrThrow(decodeDefinition(itemsDefinitionJson, metadata, experimentKit))
      const fromDefinition = Result.getOrThrow(Table.fromDefinition(metadata, experimentKit, checked))
      const text: {
        (row: ItemRow): (name: string) => string
        (name: string, row: ItemRow): string
      } = dual(2, (name: string, row: ItemRow): string =>
        O.match(
          A.findFirst(fromDefinition.columns, (column) => column.property.name === name),
          {
            onNone: () => "no column",
            onSome: (column) =>
              Drawn.$match(column.draw(row, reading), {
                Blank: () => "Not set",
                Missing: () => "Missing",
                Mismatch: () => "Mismatch",
                Refused: () => "Refused",
                Shown: ({ element }) => textOf(element)
              })
          }
        )
      )
      const compared = yield* Effect.forEach(
        fileSamples,
        (sample) =>
          api.ScratchItems.entries({ sample }).pipe(
            Stream.runCollect,
            Effect.map((stored) =>
              A.map(stored, (item) => {
                const row = itemsDerived.row(item)
                return {
                  active: [text("isActive", row), isActive(item.stocking) ? "Yes" : "No"],
                  // As today's ItemCellDiscontinued: the held instant written as its UTC day.
                  discontinued: [
                    text("discontinuedOn", row),
                    O.match(discontinuedOn(item.stocking), {
                      onNone: () => "Not set",
                      onSome: DateTime.formatIsoDateUtc
                    })
                  ],
                  // The override this build removed, recomputed: `${formatWhole(value)} ${row.uom}`, Not set when blank.
                  quantity: [
                    text("quantityOnHand", row),
                    `${formatWhole(item.quantityOnHand, English.formatters)} ${item.uom}`
                  ],
                  reorder: [
                    text("reorderPoint", row),
                    O.match(item.reorderPoint, {
                      onNone: () => "Not set",
                      onSome: (n) => `${formatWhole(n, English.formatters)} ${item.uom}`
                    })
                  ]
                }
              })
            )
          ),
        { concurrency: 1 }
      )
      const all = A.flatten(compared)
      expect(A.filter(all, (row) => row.active[0] !== row.active[1])).toEqual([])
      expect(A.filter(all, (row) => row.discontinued[0] !== row.discontinued[1])).toEqual([])
      expect(A.filter(all, (row) => row.quantity[0] !== row.quantity[1])).toEqual([])
      expect(A.filter(all, (row) => row.reorder[0] !== row.reorder[1])).toEqual([])
      expect(A.filter(all, (row) => row.reorder[0] !== "Not set").length).toBeGreaterThan(0)
      expect(A.map(compared, (rows) => rows.length)).toEqual([155, 25])
    })
  )
})

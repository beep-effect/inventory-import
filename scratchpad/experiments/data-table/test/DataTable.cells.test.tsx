/**
 * The Items table drawn through the kit's named cells and the catalog's value types, against today's table with its
 * cells written inline: every sample row draws the same markup, a value with no row reads the same, and the category's
 * words, sort and search are unchanged. The materialized table is the one the Derived screen reads.
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"

import { readerTags } from "@beep/locale/LocaleTag"
import { FormatParameters } from "@beep/table-schema/FormatChoice"
import { CellName } from "@beep/table-schema/TableDefinition"
import { PropertyOrConstant } from "@beep/table-schema/ValueFormat"

import { categories, categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { labels } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { dimensionsText, vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
import { CellCode, CellTitledText } from "@inventory/data-table/Cell.component"
import { floorKit } from "@inventory/data-table/FloorKit.data"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import type { CellEntry } from "@inventory/data-table/Kit.rules"
import { codeWordsOf } from "@inventory/data-table/Order.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import { searchColumnsOf } from "@inventory/data-table/Search.rules"
import { day, when } from "@inventory/ui/Dates.rules"

import { markup } from "../../../../packages/foundation/ui-system/data-table/test/Checks.fixture.ts"
import { TablePreview } from "../../../../packages/foundation/ui-system/data-table/test/TablePreview.fixture.ts"
import { inUom, itemsMetadata, itemsSearch, itemsTable, readableItemCodes } from "../DataTable.data.tsx"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { experimentKit } from "../kit/ExperimentKit.data.ts"
import type { ItemRow } from "../source/ItemsSource.service.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../source/ScratchItems.layer.ts"
import { fileSamples } from "../source/ScratchItems.query.ts"

// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const named = (name: string): CellEntry => experimentKit.cells.pipe(HashMap.get(CellName.make(name)), O.getOrThrow)

const byName = Result.getOrThrow(itemsTable)
const today = TablePreview.of(Result.getOrThrow(itemsMetadata), experimentKit)
  .columns(
    "name",
    "sku",
    "category",
    "uom",
    "unitCost",
    "quantityOnHand",
    "reorderPoint",
    "isActive",
    "lotTracked",
    "tags",
    "firstReceivedOn",
    "discontinuedOn",
    "dimensions",
    "vendors",
    "createdAt"
  )
  .column("name", { label: labels.name })
  .column("sku", { label: labels.sku, cell: CellCode })
  .column("category", {
    label: labels.category,
    cell: ({ value }) => <CellTitledText text={categoryWords[value]} />,
    words: (value) => categoryWords[value]
  })
  .column("uom", { label: labels.uom })
  .column("unitCost", {
    label: labels.unitCost,
    formats: FormatParameters.make({ currency: O.some(PropertyOrConstant.cases.Constant.make({ value: "USD" })) })
  })
  .column("quantityOnHand", { label: labels.quantityOnHand, format: inUom })
  .column("reorderPoint", { label: labels.reorderPoint, format: inUom })
  .column("isActive", { label: labels.isActive })
  .column("lotTracked", { label: labels.lotTracked })
  .column("tags", {
    label: labels.tags,
    // An empty list is drawn blank before the cell (`resolveReader`), as today's card leaves it off.
    cell: ({ value }) => (
      <span className="block truncate" title={A.join(value, ", ")}>
        {A.join(value, ", ")}
      </span>
    )
  })
  .column("firstReceivedOn", { label: labels.firstReceivedOn })
  .column("discontinuedOn", { label: labels.discontinuedOn })
  .column("dimensions", {
    label: labels.dimensions,
    cell: ({ value }) => <span className="tabular-nums">{dimensionsText(value)}</span>
  })
  .column("vendors", {
    label: labels.vendors,
    cell: ({ value }) => (
      <span
        className="block truncate"
        title={A.join(
          A.map(value, (vendor) => vendor.vendorName),
          ", "
        )}
      >
        {vendorsText(A.map(value, (vendor) => ({ name: vendor.vendorName, preferred: vendor.isPreferred })))}
      </span>
    )
  })
  .column("createdAt", {
    label: labels.createdAt,
    // As today's Added: the day in words and who, the full time on hover.
    cell: ({ value, row }) => (
      <span title={`${when(value)} · ${row.createdBy}`}>
        {day(value, DateTime.nowUnsafe())} · {row.createdBy}
      </span>
    )
  })

const columnOf: {
  (name: string): (columns: ReadonlyArray<ResolvedColumn<ItemRow>>) => ResolvedColumn<ItemRow>
  (columns: ReadonlyArray<ResolvedColumn<ItemRow>>, name: string): ResolvedColumn<ItemRow>
} = dual(2, (columns: ReadonlyArray<ResolvedColumn<ItemRow>>, name: string): ResolvedColumn<ItemRow> =>
  O.getOrThrow(A.findFirst(columns, (column) => column.property.name === name))
)

const changed = ["sku", "category", "tags", "dimensions", "vendors", "createdAt"] as const

describe("the experiment's kit", () => {
  it("has no problems, its floor neither, and registers the four cells the Items table names", () => {
    expect([experimentKit.problems, floorKit.problems]).toEqual([[], []])
    expect(experimentKit.cells.pipe(HashMap.keys, A.fromIterable, A.sort(Order.String))).toEqual([
      "AddedBy",
      "Code",
      "CommaList",
      "VendorNames"
    ])
    expect(A.map(named("AddedBy").reads, (read) => [read.field, read.type.type])).toEqual([["createdBy", "String"]])
  })

  it("reads an item's category and dimensions as the catalog's value types, the category keeping its codes", () => {
    const metadata = Result.getOrThrow(itemsMetadata)
    expect([
      metadata.properties.category.definition.valueTypeApiName,
      metadata.properties.dimensions.definition.valueTypeApiName,
      metadata.properties.category.definition.dataType.type,
      metadata.properties.dimensions.definition.dataType.type,
      metadata.properties.category.definition.options
    ]).toEqual([
      O.some("@inventory/catalog-contract/Category"),
      O.some("@inventory/catalog-contract/Dimensions"),
      "String",
      "Struct",
      O.some(categories)
    ])
  })
})

describe("the Items table by name", () => {
  it("has no table or column problems, and today's labels", () => {
    expect(byName.problems).toEqual([])
    expect(A.flatMap(byName.columns, (column) => column.problems)).toEqual([])
    expect(A.map(byName.columns, (column) => column.label)).toEqual(A.map(today.columns, (column) => column.label))
  })

  it("draws each named column from the property level, and Category and Dimensions from their value types", () => {
    expect(A.map(changed, (name) => [name, columnOf(byName.columns, name).from.cell])).toEqual([
      ["sku", "Property"],
      ["category", "ValueType"],
      ["tags", "Property"],
      ["dimensions", "ValueType"],
      ["vendors", "Property"],
      ["createdAt", "Property"]
    ])
  })

  it("offers in each changed column what today's offers", () => {
    const offered = (columns: ReadonlyArray<ResolvedColumn<ItemRow>>) =>
      A.map(changed, (name) => {
        const column = columnOf(columns, name)
        return [name, column.filters, column.metrics, column.groupings, O.isSome(column.writes)]
      })
    expect(offered(byName.columns)).toEqual(offered(today.columns))
  })

  it("says a category in the catalog's words for the sort, as today's table does, and nothing for another text", () => {
    const sayOf = (words: typeof readableItemCodes) =>
      O.getOrThrow(A.findFirst(words, (entry) => entry.property === "category")).say
    const said = (words: typeof readableItemCodes) => A.map([...categories, "Foo", "raw-materials"], sayOf(words))
    expect(said(readableItemCodes)).toEqual(said(codeWordsOf(today)))
    expect(A.map(readableItemCodes, (entry) => entry.property)).toEqual(
      A.map(codeWordsOf(today), (entry) => entry.property)
    )
  })
})

layer(scratchItemsLayer)("every sample row, by name", (it) => {
  it.effect(
    "draws the same markup in every column as today's table, and the search reads the same texts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const samples = yield* Effect.forEach(
        fileSamples,
        (sample) => api.ScratchItems.entries({ sample }).pipe(Stream.runCollect, Effect.map(A.map(itemsDerived.row))),
        { concurrency: 1 }
      )
      const rows = A.flatten(samples)
      const differing = A.flatMap(rows, (row) =>
        A.map(
          A.filter(
            A.zip(today.columns, byName.columns),
            ([was, is]) => markup(was.draw(row, reading)) !== markup(is.draw(row, reading))
          ),
          ([was, is]) => [row.sku, was.property.name, markup(was.draw(row, reading)), markup(is.draw(row, reading))]
        )
      )
      const texts = (search: typeof itemsSearch) =>
        A.map(rows, (row) => A.flatMap(search, (column) => column.texts(row)))
      expect(rows.length).toBe(180)
      expect(differing).toEqual([])
      expect(texts(itemsSearch)).toEqual(texts(searchColumnsOf(today)))
    })
  )

  it.effect(
    "reads a value with no row as today's group heading does: Category's words now in its value type's cell",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const api = yield* ScratchItemsApi.clientInProcess
      const samples = yield* Effect.forEach(
        fileSamples,
        (sample) => api.ScratchItems.entries({ sample }).pipe(Stream.runCollect, Effect.map(A.map(itemsDerived.row))),
        { concurrency: 1 }
      )
      const rows = A.flatten(samples)
      // Each value the table reads of a row, drawn with no row, as a group's heading draws it.
      const headings: {
        (name: (typeof changed)[number]): (columns: ReadonlyArray<ResolvedColumn<ItemRow>>) => string[]
        (columns: ReadonlyArray<ResolvedColumn<ItemRow>>, name: (typeof changed)[number]): string[]
      } = dual(2, (columns: ReadonlyArray<ResolvedColumn<ItemRow>>, name: (typeof changed)[number]) =>
        A.map(rows, (row) =>
          O.match(byName.metadata.properties[name].value(row), {
            onNone: () => "None",
            onSome: (value) => markup(columnOf(columns, name).drawValue(value, O.none(), O.none(), reading))
          })
        )
      )
      expect(
        A.map(["sku", "tags", "dimensions", "vendors", "createdAt"] as const, (name) => headings(byName.columns, name))
      ).toEqual(
        A.map(["sku", "tags", "dimensions", "vendors", "createdAt"] as const, (name) => headings(today.columns, name))
      )
      // Today's heading is the override's words alone; the value type's cell says the same words, titled.
      expect([
        markup(columnOf(today.columns, "category").drawValue("Components", O.none(), O.none(), reading)),
        markup(columnOf(byName.columns, "category").drawValue("Components", O.none(), O.none(), reading))
      ]).toEqual(["components", '<span title="components">components</span>'])
    })
  )
})

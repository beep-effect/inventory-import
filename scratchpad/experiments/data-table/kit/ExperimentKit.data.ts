/**
 * The experiment's kit: the table package's floor refined by the catalog's cost (its own money cell), its day (made
 * known, drawn by the floor), its category (in its words) and an item's dimensions (one line), with the cells the Items
 * table names: a code, a comma line, the vendors' summary and the day added with who added it.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"

import { allowedGroupings, allowedMetrics } from "@beep/table-schema/AggregationPolicy"
import { PropertyOrConstant } from "@beep/table-schema/ValueFormat"
import { CellCode, CellMoney, CellMoneyTotal } from "@inventory/data-table/Cell.component"
import { floorKit } from "@inventory/data-table/FloorKit.data"
import { asMoney } from "@inventory/data-table/FormatChoice.rules"
import { Kit } from "@inventory/data-table/Kit.rules"
import { NamedCell } from "@inventory/data-table/NamedCell.rules"
import { AddedByCell, CategoryCell, CommaListCell, DimensionsCell, VendorNamesCell } from "./CatalogCells.component.tsx"
import { categoryType, dimensionsType, receivedDayType, unitCostType } from "./CatalogValueTypes.data.ts"

// A text's offers, as the floor gives them: a category filters, totals and groups as any text does.
const textual = {
  filters: ["Text", "Exact", "Facet", "Blank"],
  metrics: allowedMetrics.String,
  groupings: allowedGroupings.String
} as const

// A group of fields' offers, as the floor gives them to a set of dimensions.
const fielded = {
  filters: ["Blank"],
  metrics: allowedMetrics.Struct,
  groupings: allowedGroupings.Struct
} as const

/**
 * The floor refined by the catalog's value types, then given the cells the Items table names. A unit cost is drawn as
 * money; the day it was first received is made known (the floor's day cell draws it, through the day's own guard); a
 * category reads in the catalog's words, in its cell, its facets, its chips, its sort and its search; a set of
 * dimensions reads as one line. The cells are registered after the value types, whose identities their schemas are
 * classified against: `Code` (a text as a code), `CommaList` (a list of texts in one line), `VendorNames` (today's
 * vendors summary) and `AddedBy` (a time with who added it, reading `createdBy` beside its value).
 *
 * @category data
 */
export const experimentKit = Kit.withCells(
  Kit.byValueType(floorKit, [
    Kit.valueType(unitCostType, {
      cell: CellMoney,
      // US dollars, two decimals at least and every decimal a cost holds, as the Currency (USD) choice writes them.
      writes: asMoney(PropertyOrConstant.cases.Constant.make({ value: "USD" })),
      // An average is rounded to a cost's own decimals and drawn by the cell above, as money
      // (decisions/2026-12-04-an-average-of-money-keeps-the-columns-decimals.md). This cell draws a total no cost holds,
      // a median between two costs with a fifth decimal or a sum past twelve whole digits, in dollars with every digit.
      total: CellMoneyTotal,
      filters: ["Exact", "Range", "Facet", "Blank"],
      metrics: allowedMetrics.Decimal,
      groupings: allowedGroupings.Decimal
    }),
    Kit.valueType(receivedDayType),
    // decisions a-code-reads-in-its-owners-words and categories-and-dimensions-read-as-the-catalog-says.
    Kit.valueType(categoryType, { cell: CategoryCell, words: (value) => categoryWords[value], ...textual }),
    Kit.valueType(dimensionsType, { cell: DimensionsCell, ...fielded })
  ]),
  {
    Code: NamedCell.of(S.String, CellCode),
    CommaList: NamedCell.of(S.Array(S.String), CommaListCell),
    VendorNames: NamedCell.of(S.Array(Vendor), VendorNamesCell),
    AddedBy: NamedCell.reading({ createdBy: S.String }, S.DateTimeUtc, AddedByCell)
  }
)

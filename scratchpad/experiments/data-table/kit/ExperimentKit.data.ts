/**
 * The experiment's kit: a floor of the house-style cells, one for each data type, refined by the catalog's cost (its
 * own money cell), its day (made known, drawn by the floor), its category (in its words) and an item's dimensions (one
 * line), with the cells the Items table names: a code, a comma line, the vendors' summary and the day added with who
 * added it. Each entry's metrics and groupings are its data type's
 * policy rows, read from the port, never restated: the totals row offers every calculation the policy admits, and the
 * Group menu every column the policy lets be grouped (by its tag: a list or a group of fields never is).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"

import { allowedGroupings, allowedMetrics } from "../core/Aggregation/Aggregation.policy.ts"
import { DatetimeFormat, PropertyOrConstant } from "../core/ValueFormat/index.ts"
import * as Cell from "../primitives/Cell.component.tsx"
import { cellWords } from "../primitives/CellWords.data.ts"
import { asANumber, asMoney, inReadersZone } from "../table/FormatChoice.rules.ts"
import { Kit } from "../table/Kit.ts"
import { NamedCell } from "../table/NamedCell.ts"
import {
  CatalogCellsAddedBy,
  CatalogCellsCategory,
  CatalogCellsCommaList,
  CatalogCellsDimensions,
  CatalogCellsVendorNames
} from "./CatalogCells.component.tsx"
import { categoryType, dimensionsType, receivedDayType, unitCostType } from "./CatalogValueTypes.data.ts"

// A text's offers, the floor's and a category's alike: a category filters, totals and groups as any text does.
const textual = {
  filters: ["Text", "Exact", "Facet", "Blank"],
  metrics: allowedMetrics.String,
  groupings: allowedGroupings.String
} as const

// A group of fields' offers, the floor's and a set of dimensions' alike.
const fielded = {
  filters: ["Blank"],
  metrics: allowedMetrics.Struct,
  groupings: allowedGroupings.Struct
} as const

// Every number cell writes the number with thousands separators and every digit it holds, as the Number choice does.
const numeric = {
  cell: Cell.CellNumber,
  filters: ["Exact", "Range", "Facet", "Blank"],
  metrics: allowedMetrics.Integer,
  groupings: allowedGroupings.Integer,
  writes: asANumber
} as const

/**
 * The floor: a cell and its offers for every data type. Each offer is held to the data type's policy row by the
 * compiler, and the filters are widened to every input of today's comparisons the row allows ("is" and "is not" by
 * `Exact`, the strict bounds by `Range` and `DateRange`, a quick facet where values repeat).
 *
 * @category data
 */
export const floorKit = Kit.byDataType({
  Boolean: {
    cell: Cell.CellBoolean,
    filters: ["Toggle", "Exact", "Facet", "Blank"],
    metrics: allowedMetrics.Boolean,
    groupings: allowedGroupings.Boolean,
    // A yes or no reads as its cell says it, in every list and chip.
    words: (value) => (value ? cellWords.yes : cellWords.no)
  },
  Byte: { ...numeric, metrics: allowedMetrics.Byte, groupings: allowedGroupings.Byte },
  Short: { ...numeric, metrics: allowedMetrics.Short, groupings: allowedGroupings.Short },
  Integer: numeric,
  Long: { ...numeric, metrics: allowedMetrics.Long, groupings: allowedGroupings.Long },
  Float: { ...numeric, cell: Cell.CellFloat, metrics: allowedMetrics.Float, groupings: allowedGroupings.Float },
  Double: { ...numeric, metrics: allowedMetrics.Double, groupings: allowedGroupings.Double },
  Decimal: { ...numeric, cell: Cell.CellDecimal, metrics: allowedMetrics.Decimal, groupings: allowedGroupings.Decimal },
  String: { cell: Cell.CellText, ...textual },
  Date: {
    cell: Cell.CellDate,
    filters: ["Exact", "DateRange", "Facet", "Blank"],
    metrics: allowedMetrics.Date,
    groupings: allowedGroupings.Date
  },
  Timestamp: {
    cell: Cell.CellTimestamp,
    // Today's `when`: the medium date and the short time, in the reader's zone.
    writes: inReadersZone(DatetimeFormat.cases.LocalizedFormat.make({ preset: "DateFormatDateTimeShort" })),
    filters: ["Exact", "DateRange", "Blank"],
    metrics: allowedMetrics.Timestamp,
    groupings: allowedGroupings.Timestamp
  },
  Array: {
    cell: Cell.CellTag,
    filters: ["Contains", "Blank"],
    metrics: allowedMetrics.Array,
    groupings: allowedGroupings.Array
  },
  Struct: { cell: Cell.CellFields, ...fielded }
})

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
      cell: Cell.CellMoney,
      // US dollars, two decimals at least and every decimal a cost holds, as the Currency (USD) choice writes them.
      writes: asMoney(PropertyOrConstant.cases.Constant.make({ value: "USD" })),
      // An average uses a cost’s own decimal precision. This total cell also draws values beyond the cost’s range,
      // a median between two costs with a fifth decimal or a sum past twelve whole digits, in dollars with every digit.
      total: Cell.CellMoneyTotal,
      filters: ["Exact", "Range", "Facet", "Blank"],
      metrics: allowedMetrics.Decimal,
      groupings: allowedGroupings.Decimal
    }),
    Kit.valueType(receivedDayType),
    // decisions a-code-reads-in-its-owners-words and categories-and-dimensions-read-as-the-catalog-says.
    Kit.valueType(categoryType, { cell: CatalogCellsCategory, words: (value) => categoryWords[value], ...textual }),
    Kit.valueType(dimensionsType, { cell: CatalogCellsDimensions, ...fielded })
  ]),
  {
    Code: NamedCell.of(S.String, Cell.CellCode),
    CommaList: NamedCell.of(S.Array(S.String), CatalogCellsCommaList),
    VendorNames: NamedCell.of(S.Array(Vendor), CatalogCellsVendorNames),
    AddedBy: NamedCell.reading({ createdBy: S.String }, S.DateTimeUtc, CatalogCellsAddedBy)
  }
)

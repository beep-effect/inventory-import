/**
 * The experiment's kit: a floor of the house-style cells, one for each data type, refined by the catalog's cost (its
 * own money cell) and its day (made known, drawn by the floor). Each entry's metrics and groupings are its data type's
 * policy rows, read from the port, never restated: the totals row offers every calculation the policy admits, and the
 * Group menu every column the policy lets be grouped (by its tag: a list or a group of fields never is).
 *
 * @packageDocumentation
 */
import { allowedGroupings, allowedMetrics } from "../core/Aggregation/Aggregation.policy.ts"
import * as Cell from "../primitives/Cell.component.tsx"
import { cellWords } from "../primitives/CellWords.data.ts"
import { DatetimeFormat, PropertyOrConstant } from "../core/ValueFormat/index.ts"
import { asANumber, asMoney, inReadersZone } from "../table/FormatChoice.rules.ts"
import { Kit } from "../table/Kit.ts"
import { receivedDayType, unitCostType } from "./CatalogValueTypes.data.ts"

// Every number cell writes the number with thousands separators and every digit it holds, as the Number choice does.
const numeric = {
  cell: Cell.Number,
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
    cell: Cell.Boolean,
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
  Float: { ...numeric, cell: Cell.Float, metrics: allowedMetrics.Float, groupings: allowedGroupings.Float },
  Double: { ...numeric, metrics: allowedMetrics.Double, groupings: allowedGroupings.Double },
  Decimal: { ...numeric, cell: Cell.Decimal, metrics: allowedMetrics.Decimal, groupings: allowedGroupings.Decimal },
  String: {
    cell: Cell.Text,
    filters: ["Text", "Exact", "Facet", "Blank"],
    metrics: allowedMetrics.String,
    groupings: allowedGroupings.String
  },
  Date: {
    cell: Cell.Date,
    filters: ["Exact", "DateRange", "Facet", "Blank"],
    metrics: allowedMetrics.Date,
    groupings: allowedGroupings.Date
  },
  Timestamp: {
    cell: Cell.Timestamp,
    // Today's `when`: the medium date and the short time, in the reader's zone.
    writes: inReadersZone(DatetimeFormat.cases.LocalizedFormat.make({ preset: "DateFormatDateTimeShort" })),
    filters: ["Exact", "DateRange", "Blank"],
    metrics: allowedMetrics.Timestamp,
    groupings: allowedGroupings.Timestamp
  },
  Array: { cell: Cell.Tag, filters: ["Contains", "Blank"], metrics: allowedMetrics.Array, groupings: allowedGroupings.Array },
  Struct: { cell: Cell.Fields, filters: ["Blank"], metrics: allowedMetrics.Struct, groupings: allowedGroupings.Struct }
})

/**
 * The floor refined by the catalog's value types: a unit cost drawn as money, and the day it was first received
 * made known (the floor's day cell draws it, through the day's own guard).
 *
 * @category data
 */
export const experimentKit = Kit.byValueType(floorKit, [
  Kit.valueType(unitCostType, {
    cell: Cell.Money,
    // US dollars, two decimals at least and every decimal a cost holds, as the Currency (USD) choice writes them.
    writes: asMoney(PropertyOrConstant.cases.Constant.make({ value: "USD" })),
    // An average is rounded to a cost's own decimals and drawn by the cell above, as money
    // (decisions/2026-12-04-an-average-of-money-keeps-the-columns-decimals.md). This cell draws a total no cost holds,
    // a median between two costs with a fifth decimal or a sum past twelve whole digits, in dollars with every digit.
    total: Cell.MoneyTotal,
    filters: ["Exact", "Range", "Facet", "Blank"],
    metrics: allowedMetrics.Decimal,
    groupings: allowedGroupings.Decimal
  }),
  Kit.valueType(receivedDayType)
])

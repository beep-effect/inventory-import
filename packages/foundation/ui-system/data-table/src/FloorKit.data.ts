/**
 * The floor of the kit: a house-style cell for each data type, with its offers. Each entry's metrics and groupings
 * are its data type's policy rows, read from the port, never restated: the totals row offers every calculation the
 * policy admits, and the Group menu every column the policy lets be grouped (by its tag: a list or a group of fields
 * never is).
 *
 * @packageDocumentation
 */

import { allowedGroupings, allowedMetrics } from "@beep/table-schema/AggregationPolicy"
import { DatetimeFormat } from "@beep/table-schema/ValueFormat"

import * as Cell from "./Cell.component.tsx"
import { cellWords } from "./CellWords.data.ts"
import { asANumber, inReadersZone } from "./FormatChoice.rules.ts"
import { Kit } from "./Kit.rules.ts"

// A text's offers.
const textual = {
  filters: ["Text", "Exact", "Facet", "Blank"],
  metrics: allowedMetrics.String,
  groupings: allowedGroupings.String
} as const

// A group of fields' offers.
const fielded = {
  filters: ["Blank"],
  metrics: allowedMetrics.Struct,
  groupings: allowedGroupings.Struct
} as const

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
  String: { cell: Cell.Text, ...textual },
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
  Array: {
    cell: Cell.Tag,
    filters: ["Contains", "Blank"],
    metrics: allowedMetrics.Array,
    groupings: allowedGroupings.Array
  },
  Struct: { cell: Cell.Fields, ...fielded }
})

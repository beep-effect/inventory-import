/**
 * The experiment's kit: a floor of the house-style cells, one for each data type, refined by the catalog's cost (its
 * own money cell) and its day (made known, drawn by the floor).
 *
 * @packageDocumentation
 */
import * as Cell from "../primitives/Cell.component.tsx"
import { cellWords } from "../primitives/CellWords.data.ts"
import { Kit } from "../table/Kit.ts"
import { receivedDayType, unitCostType } from "./CatalogValueTypes.data.ts"

const numeric = {
  cell: Cell.Number,
  filters: ["Exact", "Range", "Facet", "Blank"],
  metrics: ["Sum", "Avg", "Min", "Max"],
  groupings: ["Exact"]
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
    metrics: ["ExactDistinct"],
    groupings: ["Exact"],
    // A yes or no reads as its cell says it, in every list and chip.
    words: (value) => (value ? cellWords.yes : cellWords.no)
  },
  Byte: numeric,
  Short: numeric,
  Integer: numeric,
  Long: numeric,
  Float: { ...numeric, cell: Cell.Float },
  Double: numeric,
  Decimal: { ...numeric, cell: Cell.Decimal },
  String: {
    cell: Cell.Text,
    filters: ["Text", "Exact", "Facet", "Blank"],
    metrics: ["ExactDistinct"],
    groupings: ["Exact"]
  },
  Date: { cell: Cell.Date, filters: ["Exact", "DateRange", "Facet", "Blank"], metrics: ["Min", "Max"], groupings: ["Exact"] },
  Timestamp: { cell: Cell.Timestamp, filters: ["Exact", "DateRange", "Blank"], metrics: ["Min", "Max"], groupings: [] },
  Array: { cell: Cell.Tag, filters: ["Contains", "Blank"], metrics: [], groupings: [] },
  Struct: { cell: Cell.Fields, filters: ["Blank"], metrics: [], groupings: [] }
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
    filters: ["Exact", "Range", "Facet", "Blank"],
    metrics: ["Sum", "Avg", "Min", "Max"],
    groupings: []
  }),
  Kit.valueType(receivedDayType)
])

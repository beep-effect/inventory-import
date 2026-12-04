/**
 * The experiment's kit: a floor of the house-style cells, one for each data type, refined by the catalog's cost (its
 * own money cell) and its day (made known, drawn by the floor).
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as Cell from "../primitives/Cell.component.tsx"
import { Kit } from "../table/Kit.ts"
import { receivedDayType, unitCostType } from "./CatalogValueTypes.data.ts"

const numeric = {
  cell: Cell.Number,
  filters: ["Range", "Facet", "Blank"],
  metrics: ["Sum", "Avg", "Min", "Max"],
  groupings: ["Exact"]
} as const

/**
 * The floor: a cell and its offers for every data type. Each offer is held to the data type's policy row by the
 * compiler.
 *
 * @category data
 * @since 0.0.0
 */
export const floorKit = Kit.byDataType({
  Boolean: { cell: Cell.Boolean, filters: ["Toggle", "Blank"], metrics: ["ExactDistinct"], groupings: ["Exact"] },
  Byte: numeric,
  Short: numeric,
  Integer: numeric,
  Long: numeric,
  Float: numeric,
  Double: numeric,
  Decimal: { ...numeric, cell: Cell.Decimal },
  String: { cell: Cell.Text, filters: ["Facet", "Blank"], metrics: ["ExactDistinct"], groupings: ["Exact"] },
  Date: { cell: Cell.Date, filters: ["DateRange", "Blank"], metrics: ["Min", "Max"], groupings: ["Exact"] },
  Timestamp: { cell: Cell.Timestamp, filters: ["DateRange", "Blank"], metrics: ["Min", "Max"], groupings: [] },
  Array: { cell: Cell.Tag, filters: ["Contains", "Blank"], metrics: [], groupings: [] },
  Struct: { cell: Cell.Fields, filters: ["Blank"], metrics: [], groupings: [] }
})

/**
 * The floor refined by the catalog's value types: a unit cost drawn as money, and the day it was first received
 * made known (the floor's day cell draws it, through the day's own guard).
 *
 * @category data
 * @since 0.0.0
 */
export const experimentKit = Kit.byValueType(floorKit, [
  Kit.valueType(unitCostType, {
    cell: Cell.Money,
    filters: ["Range"],
    metrics: ["Sum", "Avg", "Min", "Max"],
    groupings: []
  }),
  Kit.valueType(receivedDayType)
])

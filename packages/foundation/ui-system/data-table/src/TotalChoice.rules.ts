/**
 * What the totals row offers and asks for, pure: the calculations a column offers (the row count, then the metrics its
 * data type admits, in the policy's order), the sibling its own format reads a unit from, and the summary request a
 * view makes of its source.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { PropertyMetricKind } from "@beep/table-schema/Aggregation"
import { GroupLevel } from "@beep/table-schema/Group"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import type { TableView } from "@beep/table-schema/TableView"
import type { Calculation } from "@beep/table-schema/Totals"
import { SummaryRequest, TotalRequest } from "@beep/table-schema/Totals"
import { NumberFormat, PropertyOrConstant, ValueFormat } from "@beep/table-schema/ValueFormat"

import { groups } from "./Group.rules.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { shownColumns } from "./TableView.rules.ts"

/**
 * What a column brings to the totals row: its property, its own format and the metrics its data type admits.
 *
 * @category models
 */
export type TotalsColumn = Pick<ResolvedColumn<never>, "property" | "format" | "metrics" | "groupings">

/**
 * The calculations a column offers: Count (the rows), then each metric its data type admits in the policy's order, the
 * percentile as the median.
 *
 * @category getters
 */
export const calculationsOf = (metrics: ReadonlyArray<PropertyMetricKind>): A.NonEmptyReadonlyArray<Calculation> =>
  A.prepend(
    A.map(metrics, (metric): Calculation => (metric === "Percentile" ? "Median" : metric)),
    "Count"
  )

const siblingOf = (text: PropertyOrConstant): O.Option<PropertyApiName> =>
  PropertyOrConstant.guards.PropertyType(text) ? O.some(text.propertyApiName) : O.none()

/**
 * The sibling a format reads its unit from: a unit's or a currency's, when it is read from the row; none for a constant
 * unit (every row shares it) or a format with no unit.
 *
 * @category getters
 */
export const unitSiblingOf = (format: ValueFormat): O.Option<PropertyApiName> => {
  if (!ValueFormat.guards.Number(format)) return O.none()
  const number = format.format
  return NumberFormat.matchOrElse(
    number,
    {
      CustomUnit: (number) => siblingOf(number.unit),
      StandardUnit: (number) => siblingOf(number.unit),
      Currency: (number) => siblingOf(number.currencyCode)
    },
    () => O.none()
  )
}

/**
 * Whether a column offers a calculation.
 *
 * @category predicates
 */
export const offers: {
  /**
   * Data-last: the calculation first, for a check asked of each column.
   *
   * **Example** (A whole number offers the median)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   * import { offers } from "@inventory/data-table/TotalChoice.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * pipe(column, offers("Median")) // => true
   * ```
   */
  (calculation: Calculation): (column: TotalsColumn) => boolean
  /**
   * Data-first: the column and the calculation.
   *
   * **Example** (A text column offers no sum)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   * import { offers } from "@inventory/data-table/TotalChoice.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "name",
   *     definition: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *     get: (row: { readonly name: O.Option<string> }) => row.name,
   *     value: (row: { readonly name: O.Option<string> }) => row.name,
   *     reads: false
   *   },
   *   {}
   * )
   * offers(column, "Sum") // => false
   * ```
   */
  (column: TotalsColumn, calculation: Calculation): boolean
} = dual(2, (column: TotalsColumn, calculation: Calculation): boolean =>
  A.contains(calculationsOf(column.metrics), calculation)
)

/**
 * What a view asks its source to sum up: each shown column's chosen calculation it offers, with the sibling its own
 * format reads a unit from; when the coverage line is on, every shown column; and each column the rows are grouped by
 * that may group them, shown or not, with the sibling its unit is read from. The calculations and the coverage are in
 * the table's own order of columns, whatever order they are shown in; the groupings in the order chosen.
 *
 * **Details**
 *
 * The unit is read by the column's own format, not the format the person chose to draw it in: Qty on hand adds only like
 * with like by its UoM even when it is drawn as a plain number (PT1).
 *
 * @category getters
 */
export const summaryRequestOf: {
  /**
   * Data-last: the table's columns first, for a pipe from the view.
   *
   * **Example** (Ask for the sum chosen under a column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { IntegerType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   * import { summaryRequestOf } from "@inventory/data-table/TotalChoice.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "quantity",
   *     definition: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
   *     get: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     value: (row: { readonly quantity: O.Option<number> }) => row.quantity,
   *     reads: false
   *   },
   *   {}
   * )
   * const quantity = PropertyApiName.make("quantity")
   * const view = TableView.make({ columns: [ColumnView.make({ property: quantity, total: O.some("Sum") })] })
   * A.map(pipe(view, summaryRequestOf([column])).totals, (total) => total.calculation) // => ["Sum"]
   * ```
   */
  (columns: ReadonlyArray<TotalsColumn>): (view: TableView) => SummaryRequest
  /**
   * Data-first: the view and the table's columns.
   *
   * **Example** (A calculation the column does not offer is not asked for)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StringType } from "@beep/table-schema/DataType"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { PropertyDefinition } from "@beep/table-schema/Property"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   * import { summaryRequestOf } from "@inventory/data-table/TotalChoice.rules"
   *
   * const column = resolveReader(
   *   floorKit,
   *   {
   *     name: "name",
   *     definition: PropertyDefinition.make({ dataType: StringType.make({}) }),
   *     get: (row: { readonly name: O.Option<string> }) => row.name,
   *     value: (row: { readonly name: O.Option<string> }) => row.name,
   *     reads: false
   *   },
   *   {}
   * )
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: name, total: O.some("Sum") })] })
   * summaryRequestOf(view, [column]).totals.length // => 0
   * ```
   */
  (view: TableView, columns: ReadonlyArray<TotalsColumn>): SummaryRequest
} = dual(2, (view: TableView, columns: ReadonlyArray<TotalsColumn>): SummaryRequest => {
  // The table's own order, not the order shown: a moved column asks the same, so the summary is not worked out again.
  // The answer is matched back to a column by its property, never by its place.
  const viewedColumns = shownColumns(view)
  const shown = A.getSomes(
    A.map(columns, (column) =>
      O.map(
        A.findFirst(viewedColumns, (viewed) => viewed.property === column.property.name),
        (viewed) => ({ viewed, column })
      )
    )
  )
  return SummaryRequest.make({
    totals: A.getSomes(
      A.map(shown, ({ viewed, column }) =>
        viewed.total.pipe(
          O.filter((total) => offers(column, total)),
          O.map((calculation) =>
            TotalRequest.make({
              property: viewed.property,
              calculation,
              unit: O.flatMap(column.format, unitSiblingOf)
            })
          )
        )
      )
    ),
    coverage: view.coverage ? A.map(shown, ({ viewed }) => viewed.property) : [],
    groupBy: A.getSomes(
      A.map(view.groupBy, (property) =>
        O.map(
          A.findFirst(columns, (column) => column.property.name === property && groups(column)),
          (column) => GroupLevel.make({ property, unit: O.flatMap(column.format, unitSiblingOf) })
        )
      )
    )
  })
})

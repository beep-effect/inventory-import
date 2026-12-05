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
  (calculation: Calculation): (column: TotalsColumn) => boolean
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
  (columns: ReadonlyArray<TotalsColumn>): (view: TableView) => SummaryRequest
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

/**
 * The words of the totals row and the coverage line, each set once: each calculation's name in the menu under a column,
 * what a cell reads when there is nothing to work out, the rows hold more than one unit or the result leaves its range,
 * and the View menu's switch.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { PropertyMetricKind } from "@beep/table-schema/Aggregation"
import type { Calculation } from "@beep/table-schema/Totals"

/**
 * The totals row's words.
 *
 * @category constants
 */
export const totalsWords = {
  /** Each calculation as the menu under a column lists it, and as the cell names it before its value. */
  calculations: {
    Count: "Count",
    Filled: "Filled",
    ExactDistinct: "Distinct",
    Sum: "Sum",
    Avg: "Average",
    Min: "Min",
    Max: "Max",
    Median: "Median"
  } satisfies R.ReadonlyRecord<Calculation, string>,
  /** The menu's entry that clears a column's calculation. */
  none: "None",
  /** A cell with nothing chosen, shown while the pointer or the focus is on it. */
  calculate: "Calculate",
  /** The menu's name, for a screen reader: "Calculation under Unit cost". */
  menuFor: "Calculation under",
  /** Every row the calculation reads is blank. */
  notSet: "Not set",
  /** The rows with a value hold more than one unit. */
  mixedUnits: "Mixed units",
  /** The result left its data type's range, above or below. */
  outOfRange: "Out of range",
  /** The values are not numbers the calculation works out (a list). */
  notNumbers: "Not numbers",
  /** Between a count and the rows it was counted among: "133 of 155". */
  of: "of",
  /** The View menu's switch for the coverage line under the headings. */
  coverage: "Coverage"
} as const

/**
 * Each metric of the port as a refused calculation names it ("Sum is not offered for Name.").
 *
 * @category constants
 */
export const metricWords: R.ReadonlyRecord<PropertyMetricKind, string> = {
  Sum: totalsWords.calculations.Sum,
  Avg: totalsWords.calculations.Avg,
  Min: totalsWords.calculations.Min,
  Max: totalsWords.calculations.Max,
  ExactDistinct: totalsWords.calculations.ExactDistinct,
  Filled: totalsWords.calculations.Filled,
  Percentile: totalsWords.calculations.Median
}

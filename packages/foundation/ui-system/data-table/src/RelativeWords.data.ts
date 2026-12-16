/**
 * The words of the calendar filter's quick choices, each set once.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { RelativeRange } from "@beep/table-schema/RelativeRange"

/**
 * Each relative range as the calendar filter names it, and the name of the row of choices.
 *
 * @category constants
 */
export const relativeWords: { readonly ranges: R.ReadonlyRecord<RelativeRange, string>; readonly group: string } = {
  ranges: {
    Last7Days: "Last 7 days",
    Last30Days: "Last 30 days",
    ThisMonth: "This month",
    ThisYear: "This year"
  },
  group: "Quick ranges"
}

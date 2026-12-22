/**
 * Relative date ranges as data: the quick choices of a calendar filter ("Last 7 days", "Last 30 days", "This month",
 * "This year"), and one column kept within one of them. The query holds the range, never the days it covers: they are
 * worked out against today when the query runs (decision median-and-relative-dates-come-back), so an address kept
 * for a week still means the last 30 days.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyApiName } from "./Identifier.ts"
import { $I } from "./internal/identity.ts"

/**
 * A range of days relative to today, worked out when the query runs.
 *
 * **Details**
 *
 * A range of days counted back from today, or the calendar month or year today falls in.
 *
 * @see {@link RelativeRange.Encoded} for the input alternatives including `"Last7Days"` and `"Last30Days"`
 * @category models
 */
export const RelativeRange = LiteralKit(["Last7Days", "Last30Days", "ThisMonth", "ThisYear"]).pipe(
  $I.annotate("RelativeRange", { description: "A range of days relative to today, worked out when the query runs." })
)

export type RelativeRange = typeof RelativeRange.Type

export declare namespace RelativeRange {
  /**
   * `RelativeRange` on the wire.
   *
   * @see {@link RelativeRange} for the schema that distinguishes the cases including `"Last7Days"` and `"Last30Days"`
   * @category models
   */
  export type Encoded = "Last7Days" | "Last30Days" | "ThisMonth" | "ThisYear"
}

/**
 * One column kept within a range of days relative to today.
 *
 * **Details**
 *
 * One column of days or instants kept within a {@link RelativeRange}: the rows whose value falls on one of its days.
 *
 * @see {@link WithinRange.Encoded} for the `property` and `range` fields
 * @category models
 */
export class WithinRange extends S.Opaque<WithinRange, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column of days or instants." }),
    range: RelativeRange.annotateKey({ description: "The range its value must fall in." })
  }).pipe($I.annotate("WithinRange", { description: "One column kept within a range of days relative to today." }))
) {}

export declare namespace WithinRange {
  /**
   * `WithinRange` on the wire.
   *
   * @see {@link WithinRange} for the schema that checks the `property` and `range` fields
   * @category models
   */
  export interface Encoded {
    readonly property: string
    readonly range: RelativeRange.Encoded
  }
}

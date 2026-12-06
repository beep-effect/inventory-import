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

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { $I } from "../internal/identity.ts"

/**
 * A range of days counted back from today, or the calendar month or year today falls in.
 *
 * @category models
 */
export const RelativeRange = LiteralKit(["Last7Days", "Last30Days", "ThisMonth", "ThisYear"]).pipe(
  $I.annotate("RelativeRange", { description: "A range of days relative to today, worked out when the query runs." })
)

/**
 * Runtime type of {@link RelativeRange}.
 *
 * @category models
 */
export type RelativeRange = typeof RelativeRange.Type

/**
 * Companion namespace for {@link RelativeRange}.
 *
 * @category type-level
 */
export declare namespace RelativeRange {
  /**
   * Encoded form of {@link RelativeRange}.
   *
   * @category type-level
   */
  export type Encoded = "Last7Days" | "Last30Days" | "ThisMonth" | "ThisYear"
}

/**
 * One column of days or instants kept within a relative range: the rows whose value falls on one of its days.
 *
 * @category models
 */
export class WithinRange extends S.Opaque<WithinRange, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column of days or instants." }),
    range: RelativeRange.annotateKey({ description: "The range its value must fall in." })
  }).pipe($I.annotate("WithinRange", { description: "One column kept within a range of days relative to today." }))
) {}

/**
 * Companion namespace for {@link WithinRange}.
 *
 * @category type-level
 */
export declare namespace WithinRange {
  /**
   * Encoded form of {@link WithinRange}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: string
    readonly range: RelativeRange.Encoded
  }
}

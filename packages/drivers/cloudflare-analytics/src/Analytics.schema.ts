/**
 * Daily totals visible to the Cloudflare account operator.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/** A nonnegative analytics count
 * @see {@link Count.Encoded} for the wire representation
 * @category models
 */
export const Count = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("Count", { description: "A nonnegative analytics count" })
)
export type Count = typeof Count.Type
export declare namespace Count {
  /** A count on the wire
   * @see {@link Count} for validation rules
   * @category models
   */
  export type Encoded = number
}

/**
 * Worker totals and optional D1 writes for one UTC day
 *
 * @see {@link DayOfRequests.Encoded} for the JSON output
 * @category models
 */
export class DayOfRequests extends S.Opaque<DayOfRequests, { readonly brand: unique symbol }>()(
  S.Struct({
    requests: Count.pipe(S.annotateKey({ description: "Worker requests" })),
    errors: Count.pipe(S.annotateKey({ description: "Worker errors" })),
    subrequests: Count.pipe(
      S.annotateKey({ description: "Subrequests made by Workers when reported" }),
      S.OptionFromOptionalKey
    ),
    rowsWritten: Count.pipe(
      S.annotateKey({ description: "Rows written across the selected D1 database" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("DayOfRequests", { description: "Worker totals and optional D1 writes for one UTC day" }))
) {
  /** Encode the operator’s JSON output, omitting absent totals.
   * @category formatting
   */
  static readonly json = S.encodeEffect(S.fromJsonString(DayOfRequests))
}
export declare namespace DayOfRequests {
  /** Daily JSON totals with writes omitted unless requested
   * @see {@link DayOfRequests} for decoded counts
   * @category models
   */
  export interface Encoded {
    readonly requests: Count.Encoded
    readonly errors: Count.Encoded
    readonly subrequests?: Count.Encoded
    readonly rowsWritten?: Count.Encoded
  }
}

/**
 * A failed analytics read without credentials or response data
 *
 * @see {@link AnalyticsUnavailable.Encoded} for the failure fields
 * @category errors
 */
export class AnalyticsUnavailable extends S.TaggedError<AnalyticsUnavailable, { readonly brand: unique symbol }>(
  $I.id("AnalyticsUnavailable")
)(
  "AnalyticsUnavailable",
  {
    message: S.String.pipe(S.annotateKey({ description: "How the operator can retry the read" }))
  },
  { description: "A failed analytics read without credentials or response data" }
) {}
export declare namespace AnalyticsUnavailable {
  /** The refusal sent to the operator
   * @see {@link AnalyticsUnavailable} for the typed refusal
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AnalyticsUnavailable"
    readonly message: string
  }
}

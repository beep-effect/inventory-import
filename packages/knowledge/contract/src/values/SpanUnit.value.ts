/**
 * How a span's offsets are counted: in lines or in Unicode code points.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * How a span's offsets are counted: in lines or in Unicode code points.
 *
 * @see {@link SpanUnit.Encoded} for the two units.
 * @category models
 */
export const SpanUnit = LiteralKit(["Line", "CodePoint"]).pipe(
  $I.annotate("SpanUnit", { description: "How a span's offsets are counted: in lines or in Unicode code points." })
)
export type SpanUnit = typeof SpanUnit.Type
export declare namespace SpanUnit {
  /**
   * The encoded form of SpanUnit.
   *
   * @see {@link SpanUnit} for the unit a span counts in.
   * @category models
   */
  export type Encoded = "Line" | "CodePoint"
}

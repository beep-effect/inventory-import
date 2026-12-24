/**
 * Expresses a fix source's confidence as a word for display.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * How sure a fix's source is, in a word, never a percentage.
 *
 * @see {@link Confidence.Encoded} for the input alternatives including `"High"` and `"Medium"`
 * @category models
 */
export const Confidence = LiteralKit(["High", "Medium", "Low"]).pipe(
  $I.annotate("Confidence", { description: "How sure a fix's source is, in a word, never a percentage." })
)

export type Confidence = typeof Confidence.Type
export declare namespace Confidence {
  /**
   * The encoded value of `Confidence`, written out.
   *
   * @see {@link Confidence} for the schema that distinguishes the cases including `"High"` and `"Medium"`
   * @category models
   */
  export type Encoded = "High" | "Medium" | "Low"
}

/**
 * How sure a source is of its proposal.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * How sure the source is of its proposal.
 *
 * **Details**
 *
 * How sure a source is of its proposal.
 *
 * @see {@link Confidence.Encoded} for the input alternatives including `"High"` and `"Medium"`
 * @category models
 */
export const Confidence = LiteralKit(["High", "Medium", "Low"]).pipe(
  $I.annotate("Confidence", {
    description: "How sure the source is of its proposal."
  })
)

export type Confidence = typeof Confidence.Type

export declare namespace Confidence {
  /**
   * A proposal's confidence on the wire.
   *
   * @see {@link Confidence} for the schema that distinguishes the cases including `"High"` and `"Medium"`
   * @category models
   */
  export type Encoded = "High" | "Medium" | "Low"
}

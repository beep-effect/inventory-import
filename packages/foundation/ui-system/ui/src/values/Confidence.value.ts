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
 * @category models
 */
export const Confidence = LiteralKit(["High", "Medium", "Low"]).pipe(
  $I.annotate("Confidence", {
    description: "How sure the source is of its proposal."
  })
)

/** The decoded value of `Confidence`. */
export type Confidence = typeof Confidence.Type

export declare namespace Confidence {
  /** A proposal's confidence on the wire. */
  export type Encoded = "High" | "Medium" | "Low"
}

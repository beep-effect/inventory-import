/**
 * `Confidence`, as `internal/schema/vocabulary.ts` first wrote it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * How sure a fix's source is, in a word, never a percentage.
 *
 * @category models
 */
export const Confidence = LiteralKit(["High", "Medium", "Low"]).pipe(
  $I.annotate("Confidence", { description: "How sure a fix's source is, in a word, never a percentage." })
)

/** The decoded value of `Confidence`. */
export type Confidence = typeof Confidence.Type
export declare namespace Confidence {
  /**
   * The encoded value of `Confidence`, written out.
   *
   * @category models
   */
  export type Encoded = "High" | "Medium" | "Low"
}

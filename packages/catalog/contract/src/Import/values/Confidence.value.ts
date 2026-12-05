/**
 * How sure a proposal's source is, in a word.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * How sure a proposal's source is, in a word
 *
 * **Details**
 *
 * How sure a proposal's source is, in a word. Code sets it from the file's own rows.
 *
 * @category models
 */
export const Confidence = LiteralKit(["High", "Medium", "Low"]).pipe(
  $I.annotate("Confidence", {
    description: "How sure a proposal's source is, in a word"
  })
)
/** The decoded value of `Confidence`: how sure a proposal's source is, in a word. */
export type Confidence = typeof Confidence.Type
export declare namespace Confidence {
  /**
   * The encoded value of `Confidence`, written out.
   *
   * @category models
   */
  export type Encoded = "High" | "Medium" | "Low"
}

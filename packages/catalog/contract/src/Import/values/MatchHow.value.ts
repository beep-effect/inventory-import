/**
 * The three ways a field's column was settled: the tags of a column match.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Matched by its heading, chosen by a person, or not matched
 *
 * **Details**
 *
 * The three ways a field's column was settled.
 *
 * @see {@link MatchHow.Encoded} for the input alternatives including `"Heading"` and `"Person"`
 * @category models
 */
export const MatchHow = LiteralKit(["Heading", "Person", "None"]).pipe(
  $I.annotate("MatchHow", {
    description: "Matched by its heading, chosen by a person, or not matched"
  })
)
export type MatchHow = typeof MatchHow.Type
export declare namespace MatchHow {
  /**
   * The encoded value of `MatchHow`, written out.
   *
   * @see {@link MatchHow} for the schema that distinguishes the cases including `"Heading"` and `"Person"`
   * @category models
   */
  export type Encoded = "Heading" | "Person" | "None"
}

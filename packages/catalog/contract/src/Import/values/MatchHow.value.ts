/**
 * The three ways a field's column was settled: the tags of a column match.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/** The three ways a field's column was settled. */
export const MatchHow = LiteralKit(["Heading", "Person", "None"]).pipe(
  $I.annotate("MatchHow", {
    description: "Matched by its heading, chosen by a person, or not matched"
  })
)
/** The decoded value of `MatchHow`. */
export type MatchHow = typeof MatchHow.Type
/** The encoded value of `MatchHow`, written out. */
export declare namespace MatchHow {
  export type Encoded = "Heading" | "Person" | "None"
}

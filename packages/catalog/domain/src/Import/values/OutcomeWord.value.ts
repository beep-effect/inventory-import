/**
 * The five outcome words the screens count a review's rows by, as the import's spans and its metric say them.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** ready, needs_a_decision, cannot_import, left_out, already_there: one a row, and they add up to the file's rows. */
export const OutcomeWord = LiteralKit([
  "ready",
  "needs_a_decision",
  "cannot_import",
  "left_out",
  "already_there"
]).annotate({
  identifier: "OutcomeWord",
  description: "One of the five outcomes a review's row has, as the spans and the metric say it"
})
/** The decoded value of `OutcomeWord`. */
export type OutcomeWord = typeof OutcomeWord.Type
/** `OutcomeWord` on the wire. */
export declare namespace OutcomeWord {
  export type Encoded = "ready" | "needs_a_decision" | "cannot_import" | "left_out" | "already_there"
}

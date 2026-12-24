/**
 * The outcome of a row nobody settled before Confirm: it needed a decision, or it could not be imported as written.
 * A confirm keeps it in the row's stored reason, so the result can name the parts of what was not imported.
 *
 * @packageDocumentation
 */

import { $I } from "../../internal/identity.ts"
import { ReviewOutcome } from "./ReviewOutcome.value.ts"

/**
 * Needs a decision, or Cannot import: what the review said of a row nobody had settled when the import was confirmed
 *
 * **Details**
 *
 * The two outcomes of a reviewed row that wait on the person, as the review decided them at Confirm. A row with a
 * blocker cannot be imported even when it also has a proposal open.
 *
 * @see {@link UnsettledOutcome.Encoded} for the input alternatives `"Decision"` and `"Cannot"`
 * @category models
 */
export const UnsettledOutcome = ReviewOutcome.pick(["Decision", "Cannot"]).pipe(
  $I.annotate("UnsettledOutcome", {
    description:
      "Needs a decision, or Cannot import: what the review said of a row nobody had settled when the import was confirmed"
  })
)
export type UnsettledOutcome = typeof UnsettledOutcome.Type
export declare namespace UnsettledOutcome {
  /**
   * The encoded value of `UnsettledOutcome`, written out.
   *
   * @see {@link UnsettledOutcome} for the schema that distinguishes the cases `"Decision"` and `"Cannot"`
   * @category models
   */
  export type Encoded = "Decision" | "Cannot"
}

/**
 * The five outcomes a reviewed row can have, in the brief's words. The one thing not to break: the five words, each a
 * row, add up to the rows of the file.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The five outcomes a reviewed row can have.
 *
 * **Details**
 *
 * The outcome of a row in the brief's words: Ready, Needs a decision (a proposal or a choice is open), Cannot import
 * (a value must be typed first), left out by the person, or already there. A row with both kinds of problem cannot
 * be imported: offering a fix beside a blocker does not change that.
 *
 * @category models
 */
export const ReviewOutcome = LiteralKit(["Ready", "Decision", "Cannot", "Out", "Already"]).pipe(
  $I.annotate("ReviewOutcome", {
    description: "The five outcomes a reviewed row can have."
  })
)
/** The decoded outcome of a reviewed row. */
export type ReviewOutcome = typeof ReviewOutcome.Type
export declare namespace ReviewOutcome {
  /**
   * A reviewed row's outcome on the wire.
   *
   * @category models
   */
  export type Encoded = "Ready" | "Decision" | "Cannot" | "Out" | "Already"
}

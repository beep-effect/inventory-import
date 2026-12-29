/**
 * What is known of a withdrawal: the request that stops a choice whose own outcome is unknown.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Withdrawn: the choice can no longer be recorded, unless it already was. NotYetKnown: no answer has settled it
 *
 * **Details**
 *
 * `Withdrawn` does not say whether the choice was recorded before. Sending the original again tells that. A lost
 * answer, a failed session and a refused role all leave it `NotYetKnown`.
 *
 * @see {@link WithdrawalAnswer.Encoded} for the input alternatives `"Withdrawn"` and `"NotYetKnown"`
 * @category models
 */
export const WithdrawalAnswer = LiteralKit(["Withdrawn", "NotYetKnown"]).pipe(
  $I.annotate("WithdrawalAnswer", {
    description:
      "Withdrawn: the choice can no longer be recorded, unless it already was. NotYetKnown: no answer has settled it"
  })
)
export type WithdrawalAnswer = typeof WithdrawalAnswer.Type
export declare namespace WithdrawalAnswer {
  /**
   * The encoded value of `WithdrawalAnswer`, written out.
   *
   * @see {@link WithdrawalAnswer} for the schema that distinguishes the cases `"Withdrawn"` and `"NotYetKnown"`
   * @category models
   */
  export type Encoded = "Withdrawn" | "NotYetKnown"
}

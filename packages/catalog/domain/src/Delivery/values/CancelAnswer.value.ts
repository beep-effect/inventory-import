/**
 * What the import said to a withdrawal. Neither answer says whether the choice was recorded first: sending the choice
 * again does.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Withdrawn: the choice can no longer be recorded. Closed: the import is confirmed, so it takes no withdrawal
 *
 * **Details**
 *
 * An import that is closed takes no choice either, so sending the choice again settles it after both answers.
 *
 * @see {@link CancelAnswer.Encoded} for the input alternatives `"Withdrawn"` and `"Closed"`
 * @category models
 */
export const CancelAnswer = LiteralKit(["Withdrawn", "Closed"]).pipe(
  $I.annotate("CancelAnswer", {
    description:
      "Withdrawn: the choice can no longer be recorded. Closed: the import is confirmed, so it takes no withdrawal"
  })
)
export type CancelAnswer = typeof CancelAnswer.Type
export declare namespace CancelAnswer {
  /**
   * The encoded value of `CancelAnswer`, written out.
   *
   * @see {@link CancelAnswer} for the schema that distinguishes `"Withdrawn"` and `"Closed"`
   * @category models
   */
  export type Encoded = "Withdrawn" | "Closed"
}

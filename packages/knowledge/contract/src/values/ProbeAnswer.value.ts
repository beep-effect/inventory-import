/**
 * Whether a dependency check held or could be performed.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Whether a dependency check held or could be performed.
 *
 * @see {@link ProbeAnswer.Encoded} for the three possible probe answers.
 * @category models
 */
export const ProbeAnswer = LiteralKit(["Holds", "Fails", "NotChecked"]).pipe(
  $I.annotate("ProbeAnswer", { description: "Whether a dependency check held or could be performed." })
)
export type ProbeAnswer = typeof ProbeAnswer.Type
export declare namespace ProbeAnswer {
  /**
   * The encoded form of ProbeAnswer.
   *
   * @see {@link ProbeAnswer} for distinguishing an unchecked probe from a failed one.
   * @category models
   */
  export type Encoded = "Holds" | "Fails" | "NotChecked"
}

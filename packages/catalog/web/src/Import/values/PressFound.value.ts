/**
 * What a page loaded again just after a press on Import has found out of that press.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Still being checked, known to have arrived, known not to have gone through, or not to be told yet.
 *
 * @see {@link PressFound.Encoded} for the input alternatives including `"Checking"` and `"Arrived"`
 * @category models
 */
export const PressFound = LiteralKit(["Checking", "Arrived", "Lost", "Unknown"]).pipe(
  $I.annotate("PressFound", {
    description: "Still being checked, known to have arrived, known not to have gone through, or not to be told yet."
  })
)
export type PressFound = typeof PressFound.Type
export declare namespace PressFound {
  /**
   * The encoded finding.
   *
   * @see {@link PressFound} for the schema that distinguishes the cases including `"Checking"` and `"Arrived"`
   * @category models
   */
  export type Encoded = "Checking" | "Arrived" | "Lost" | "Unknown"
}

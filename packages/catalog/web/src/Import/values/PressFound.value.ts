/**
 * What a page loaded again just after a press on Import has found out of that press.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Being checked just after the press, being checked later, known to have arrived, not received so far, not to be told
 * yet, or not found out by the time the page stopped asking.
 *
 * @see {@link PressFound.Encoded} for the input alternatives including `"Checking"` and `"Arrived"`
 * @category models
 */
export const PressFound = LiteralKit(["Checking", "CheckingLater", "Arrived", "Lost", "Unknown", "NotFoundOut"]).pipe(
  $I.annotate("PressFound", {
    description:
      "Being checked just after the press, being checked later, known to have arrived, not received so far, not to be told yet, or not found out by the time the page stopped asking."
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
  export type Encoded = "Checking" | "CheckingLater" | "Arrived" | "Lost" | "Unknown" | "NotFoundOut"
}

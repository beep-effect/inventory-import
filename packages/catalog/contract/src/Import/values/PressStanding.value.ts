/**
 * What the server's rows say of one press on Import, for a page that was loaded again after it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Whether one press on Import is recorded, sent to be recorded, or not received so far.
 *
 * **Gotchas**
 *
 * `"NotReceived"` holds for the moment of the read: a press still on its way can arrive after it. `"Sent"` says the
 * press reached the app, not that the import was made: a press the model refused reads `"Sent"` too.
 *
 * @see {@link PressStanding.Encoded} for the input alternatives including `"Recorded"` and `"Sent"`
 * @category models
 */
export const PressStanding = LiteralKit(["Recorded", "Sent", "NotReceived"]).pipe(
  $I.annotate("PressStanding", {
    description: "Whether one press on Import is recorded, sent to be recorded, or not received so far."
  })
)
export type PressStanding = typeof PressStanding.Type
export declare namespace PressStanding {
  /**
   * The encoded standing of a press.
   *
   * @see {@link PressStanding} for the schema that distinguishes the cases including `"Recorded"` and `"Sent"`
   * @category models
   */
  export type Encoded = "Recorded" | "Sent" | "NotReceived"
}

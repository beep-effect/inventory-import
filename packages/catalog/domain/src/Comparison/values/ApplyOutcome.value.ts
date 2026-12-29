/**
 * What became of one change handed to the copy.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Applied: the copy holds it now. AlreadyHeld: it held it before. Gap: a change before it is missing. Superseded: the
 * build no longer takes changes
 *
 * **Details**
 *
 * Only `Applied` writes anything. `AlreadyHeld` is what a crash between the write and the acknowledgment leaves behind,
 * so it is no fault.
 *
 * @see {@link ApplyOutcome.Encoded} for the input alternatives including `"Applied"` and `"AlreadyHeld"`
 * @category models
 */
export const ApplyOutcome = LiteralKit(["Applied", "AlreadyHeld", "Gap", "Superseded"]).pipe(
  $I.annotate("ApplyOutcome", {
    description:
      "Applied: the copy holds it now. AlreadyHeld: it held it before. Gap: a change before it is missing. Superseded: the build no longer takes changes"
  })
)
export type ApplyOutcome = typeof ApplyOutcome.Type
export declare namespace ApplyOutcome {
  /**
   * The encoded value of `ApplyOutcome`, written out.
   *
   * @see {@link ApplyOutcome} for the schema that distinguishes cases such as `"Applied"` and `"AlreadyHeld"`
   * @category models
   */
  export type Encoded = "Applied" | "AlreadyHeld" | "Gap" | "Superseded"
}

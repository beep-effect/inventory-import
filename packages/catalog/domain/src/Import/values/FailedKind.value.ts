/**
 * Which write died on our side, a confirm or a take-back, with the action of its audit line. The one thing not to
 * break: the action says only what was tried and that the stored data is as it was, never a count.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The write that died on our side: a confirm or a take-back
 *
 * **Details**
 *
 * The `kind` tag of `FailedWrite`, whose members are mapped from these literals.
 *
 * @see {@link FailedKind.Encoded} for the input alternatives `"Confirm"` and `"TakeBack"`
 * @category models
 */
export const FailedKind = LiteralKit(["Confirm", "TakeBack"]).pipe(
  $I.annotate("FailedKind", {
    description: "The write that died on our side: a confirm or a take-back"
  })
)
export type FailedKind = typeof FailedKind.Type
export declare namespace FailedKind {
  /**
   * The `FailedKind` shape as it is encoded.
   *
   * @see {@link FailedKind} for the schema that distinguishes the cases `"Confirm"` and `"TakeBack"`
   * @category models
   */
  export type Encoded = "Confirm" | "TakeBack"
}

/**
 * The action of a failed attempt's audit line, in the recorded decisions: what was tried, and that the stored data is
 * as it was. No count: it would be the only number in Activity not read back from what is stored.
 *
 * @category constants
 */
export const failedAction: R.ReadonlyRecord<FailedKind, string> = {
  Confirm: "ImportFailed",
  TakeBack: "TakeBackFailed"
}

/**
 * Which write died on our side, a confirm or a take-back, with the action of its audit line. The one thing not to
 * break: the action says only what was tried and that the stored data is as it was, never a count.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * Which write died on our side: a confirm or a take-back.
 *
 * @category models
 */
export const FailedKind = LiteralKit(["confirm", "takeBack"]).annotate({
  identifier: "FailedKind",
  description: "The write that died on our side: a confirm or a take-back"
})
export type FailedKind = typeof FailedKind.Type
export declare namespace FailedKind {
  export type Encoded = "confirm" | "takeBack"
}

/**
 * The action of a failed attempt's audit line, in Benjamin's words (decision "failed-activity-words" of the
 * observability packet): what was tried, and that the stored data is as it was. No count: it would be the only number
 * in Activity not read back from what is stored.
 *
 * @category constants
 */
export const failedAction: { readonly [Kind in FailedKind]: string } = {
  confirm: "Import failed, nothing was written",
  takeBack: "Take-back failed, nothing was changed"
}

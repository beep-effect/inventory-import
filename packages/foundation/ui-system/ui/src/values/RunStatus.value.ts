/**
 * Where a step of a run stands: still running, done, or failed.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** Where a step of a run stands. */
export const RunStatus = LiteralKit(["running", "done", "failed"]).annotate({
  identifier: "RunStatus",
  description: "Where a step of an agent or rules run stands."
})

/** The decoded value of `RunStatus`. */
export type RunStatus = typeof RunStatus.Type

export declare namespace RunStatus {
  /** A step's status, written as itself. */
  export type Encoded = "running" | "done" | "failed"
}

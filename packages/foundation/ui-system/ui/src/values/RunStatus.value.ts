/**
 * Where a step of a run stands: still running, done, or failed.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Where a step of an agent or rules run stands.
 *
 * **Details**
 *
 * Where a step of a run stands.
 *
 * @category models
 */
export const RunStatus = LiteralKit(["Running", "Done", "Failed"]).pipe(
  $I.annotate("RunStatus", {
    description: "Where a step of an agent or rules run stands."
  })
)

/** The decoded value of `RunStatus`. */
export type RunStatus = typeof RunStatus.Type

export declare namespace RunStatus {
  /** A step's status, written as itself. */
  export type Encoded = "Running" | "Done" | "Failed"
}

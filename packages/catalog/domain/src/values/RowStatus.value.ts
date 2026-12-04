/**
 * Where a row of the review stands, as the review gives it and a confirm's plan reads it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * Where a row stands: ready, needs the person, left out, or already there
 *
 * **Details**
 *
 * Where a row stands. The four counts add up to the rows of the file. `Needs` splits into decision and cannot (`RowOutcome`).
 *
 * @category models
 */
export const RowStatus = LiteralKit(["Ready", "Needs", "Out", "Already"]).annotate({
  identifier: "RowStatus",
  description: "Where a row stands: ready, needs the person, left out, or already there"
})
export type RowStatus = typeof RowStatus.Type
export declare namespace RowStatus {
  /**
   * The `RowStatus` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Ready" | "Needs" | "Out" | "Already"
}

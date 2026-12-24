/**
 * Where a row of the review stands, as the review gives it and a confirm's plan reads it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Where a row stands: ready, needs the person, left out, or already there
 *
 * **Details**
 *
 * The four counts add up to the rows of the file. `Needs` includes rows awaiting a decision and rows that cannot
 * be imported.
 *
 * @see {@link RowStatus.Encoded} for the input alternatives including `"Ready"` and `"Needs"`
 * @category models
 */
export const RowStatus = LiteralKit(["Ready", "Needs", "Out", "Already"]).pipe(
  $I.annotate("RowStatus", {
    description: "Where a row stands: ready, needs the person, left out, or already there"
  })
)
export type RowStatus = typeof RowStatus.Type
export declare namespace RowStatus {
  /**
   * The `RowStatus` shape as it is encoded.
   *
   * @see {@link RowStatus} for the schema that distinguishes the cases including `"Ready"` and `"Needs"`
   * @category models
   */
  export type Encoded = "Ready" | "Needs" | "Out" | "Already"
}

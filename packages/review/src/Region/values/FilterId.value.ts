/**
 * Selects the rows to show by status, by rule fixes, or across the whole review.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowStatus } from "../../Draft/values/RowView.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A view of the rows: a status, the rows the rules fixed, or all
 *
 * **Details**
 *
 * The views of the rows a person can pick: each status, the rows the rules fixed, and all of them.
 *
 * @see {@link FilterId.Encoded} for the input alternatives including `"Needs"` and `"Cannot"`
 * @see {@link RowStatus} for the statuses available as filters
 * @category models
 */
export const FilterId = LiteralKit([...RowStatus.literals, "Auto", "All"]).pipe(
  $I.annotate("FilterId", { description: "A view of the rows: a status, the rows the rules fixed, or all" })
)

export type FilterId = typeof FilterId.Type
export declare namespace FilterId {
  /**
   * The encoded value of `FilterId`, written out.
   *
   * @see {@link FilterId} for the schema that distinguishes the cases including `"Needs"` and `"Cannot"`
   * @category models
   */
  export type Encoded = "Needs" | "Cannot" | "Ready" | "Out" | "Stored" | "Auto" | "All"
}

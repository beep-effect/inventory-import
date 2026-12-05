/**
 * `FilterId`, as `internal/schema/vocabulary.ts` first wrote it.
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
 * @category models
 */
export const FilterId = LiteralKit([...RowStatus.literals, "Auto", "All"]).pipe(
  $I.annotate("FilterId", { description: "A view of the rows: a status, the rows the rules fixed, or all" })
)

/** The decoded value of `FilterId`. */
export type FilterId = typeof FilterId.Type
export declare namespace FilterId {
  /**
   * The encoded value of `FilterId`, written out.
   *
   * @category models
   */
  export type Encoded = "Needs" | "Cannot" | "Ready" | "Out" | "Stored" | "Auto" | "All"
}

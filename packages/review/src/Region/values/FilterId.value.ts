/**
 * `FilterId`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowStatus } from "../../Draft/values/RowView.value.ts"
import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** The views of the rows a person can pick: each status, the rows the rules fixed, and all of them. */
export const FilterId = LiteralKit([...RowStatus.literals, "Auto", "All"]).pipe(
  $I.annoteSchema("FilterId", { description: "A view of the rows: a status, the rows the rules fixed, or all" })
)

/** The decoded value of `FilterId`. */
export type FilterId = typeof FilterId.Type
/** The encoded value of `FilterId`, written out. */
export declare namespace FilterId {
  export type Encoded = "Needs" | "Cannot" | "Ready" | "Out" | "Stored" | "Auto" | "All"
}

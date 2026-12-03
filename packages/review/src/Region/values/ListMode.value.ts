/**
 * `ListMode`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("parts")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("parts")

/** Where the work list stands beside the table: a rail down its side on a desk, chips above it on a tablet. */
export const ListMode = LiteralKit(["Rail", "Chips"]).pipe(
  $I.annoteSchema("ListMode", { description: "The work list as a rail beside the table, or as chips above it" })
)

/** Where the work list stands beside the table. */
export type ListMode = typeof ListMode.Type
/** The encoded value of `ListMode`, written out. */
export declare namespace ListMode {
  export type Encoded = "Rail" | "Chips"
}

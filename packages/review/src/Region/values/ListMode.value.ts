/**
 * Displays the work list as a rail beside the table or as chips above it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The work list as a rail beside the table, or as chips above it
 *
 * **Details**
 *
 * Where the work list stands beside the table: a rail down its side on a desk, chips above it on a tablet.
 *
 * Where the work list stands beside the table.
 *
 * @category models
 */
export const ListMode = LiteralKit(["Rail", "Chips"]).pipe(
  $I.annotate("ListMode", { description: "The work list as a rail beside the table, or as chips above it" })
)

export type ListMode = typeof ListMode.Type
export declare namespace ListMode {
  /**
   * The encoded value of `ListMode`, written out.
   *
   * @category models
   */
  export type Encoded = "Rail" | "Chips"
}

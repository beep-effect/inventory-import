/**
 * Where a stored import stands, in the stored column's words.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where a stored import stands: open, imported, or taken back
 *
 * **Details**
 *
 * Where a stored import stands: still open to review, imported by a confirm, or taken back after one. The same list
 * as the contract's import status, so the stored column and the wire keep one set of words.
 *
 * @see {@link DraftStatus.Encoded} for the input alternatives including `"Open"` and `"Imported"`
 * @category models
 */
export const DraftStatus = LiteralKit(["Open", "Imported", "TakenBack"]).pipe(
  $I.annotate("DraftStatus", {
    description: "Where a stored import stands: open, imported, or taken back"
  })
)
export type DraftStatus = typeof DraftStatus.Type
export declare namespace DraftStatus {
  /**
   * The `DraftStatus` shape as it is encoded.
   *
   * @see {@link DraftStatus} for the schema that distinguishes the cases including `"Open"` and `"Imported"`
   * @category models
   */
  export type Encoded = "Open" | "Imported" | "TakenBack"
}

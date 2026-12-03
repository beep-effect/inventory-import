/**
 * Where a stored import stands, in the stored column's words.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where a stored import stands: still open to review, imported by a confirm, or taken back after one. The same list
 * as the contract's import status, so the stored column and the wire keep one set of words.
 */
export const DraftStatus = LiteralKit(["open", "imported", "takenBack"]).pipe($I.annotate("DraftStatus", {
  description: "Where a stored import stands: open, imported, or taken back"
}))
/** The decoded value of `DraftStatus`. */
export type DraftStatus = typeof DraftStatus.Type
/** `DraftStatus` on the wire. */
export declare namespace DraftStatus {
  export type Encoded = "open" | "imported" | "takenBack"
}

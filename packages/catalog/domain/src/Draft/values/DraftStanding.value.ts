/**
 * Where an import stands at its place, in the words `DraftRows` writes: open, imported, taken back or removed. The one
 * thing not to break: the four words are the ones the stored place and every fact of a standing carry.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where an import stands at its place: open, imported, taken back, or removed
 *
 * **Details**
 *
 * Where an import stands, as its place says: open, imported, taken back, or removed.
 *
 * @category models
 */
export const DraftStanding = LiteralKit(["Open", "Imported", "TakenBack", "Removed"]).pipe(
  $I.annotate("DraftStanding", {
    description: "Where an import stands at its place: open, imported, taken back, or removed"
  })
)
export type DraftStanding = typeof DraftStanding.Type
export declare namespace DraftStanding {
  /**
   * The `DraftStanding` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Open" | "Imported" | "TakenBack" | "Removed"
}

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
 *
 *
 * @see {@link DraftStanding.Encoded} for the input alternatives including `"Open"` and `"Imported"`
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
   * @see {@link DraftStanding} for the schema that distinguishes the cases including `"Open"` and `"Imported"`
   * @category models
   */
  export type Encoded = "Open" | "Imported" | "TakenBack" | "Removed"
}

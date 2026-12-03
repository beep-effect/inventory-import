/**
 * Where an import stands at its place, in the words `DraftRows` writes: open, imported, taken back or removed. The one
 * thing not to break: the four words are the ones the stored place and every fact of a standing carry.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Where an import stands, as its place says: open, imported, taken back, or removed.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftStanding = LiteralKit(["open", "imported", "takenBack", "removed"]).pipe($I.annotate("DraftStanding", {
  description: "Where an import stands at its place: open, imported, taken back, or removed"
}))
/**
 * The decoded value of `DraftStanding`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftStanding = typeof DraftStanding.Type
/**
 * The encoded value of `DraftStanding`, written out.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftStanding {
  export type Encoded = "open" | "imported" | "takenBack" | "removed"
}

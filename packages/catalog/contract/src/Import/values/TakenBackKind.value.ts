/**
 * What kind of decision a re-match took back.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * What kind of decision a re-match took back. accept: an accept of a field's proposal. stored: a Replace or a
 * Keep-stored. twin: a keep-one-of-two over the rows that share a SKU. undo: an undone fix of a field.
 */
export const TakenBackKind = LiteralKit(["accept", "stored", "twin", "undo"]).annotate({
  identifier: "TakenBackKind",
  description:
    "accept: an accepted proposal. stored: a Replace or Keep-stored. twin: a keep-one-of-two. undo: an undone fix"
})
/** The decoded value of `TakenBackKind`. */
export type TakenBackKind = typeof TakenBackKind.Type
/** The encoded value of `TakenBackKind`, written out. */
export declare namespace TakenBackKind {
  export type Encoded = "accept" | "stored" | "twin" | "undo"
}

/**
 * What kind of decision a re-match took back.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * accept: an accepted proposal. stored: a Replace or Keep-stored. Twin: a keep-one-of-two. Undo: an undone fix
 *
 * **Details**
 *
 * What kind of decision a re-match took back. Accept: an accept of a field's proposal. stored: a Replace or a
 * Keep-stored. Twin: a keep-one-of-two over the rows that share a SKU. Undo: an undone fix of a field.
 *
 * @category models
 */
export const TakenBackKind = LiteralKit(["Accept", "Stored", "Twin", "Undo"]).pipe(
  $I.annotate("TakenBackKind", {
    description:
      "accept: an accepted proposal. stored: a Replace or Keep-stored. Twin: a keep-one-of-two. Undo: an undone fix"
  })
)
/** The decoded value of `TakenBackKind`. */
export type TakenBackKind = typeof TakenBackKind.Type
export declare namespace TakenBackKind {
  /**
   * The encoded value of `TakenBackKind`, written out.
   *
   * @category models
   */
  export type Encoded = "Accept" | "Stored" | "Twin" | "Undo"
}

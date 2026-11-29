/**
 * The unit of measure an item is counted in, from a fixed list.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** The units of measure an item may be counted in: the list the unit column is checked against. */
export const uoms = ["EA", "BX", "KG", "M", "L"] as const
/** A unit of measure from the list (`uoms`). */
export const Uom = S.Literals(uoms).annotate({
  description: "The unit of measure an item is counted in",
  examples: ["EA"]
})
/** The decoded value of `Uom`. */
export type Uom = typeof Uom.Type
/** The encoded value of `Uom`, written out. */
export declare namespace Uom {
  export type Encoded = "EA" | "BX" | "KG" | "M" | "L"
}

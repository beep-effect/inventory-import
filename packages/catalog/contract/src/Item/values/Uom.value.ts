/**
 * The unit of measure an item is counted in, from a fixed list.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** A unit of measure from the list (`uoms`). */
// literal-case: business unit codes kept as printed and exchanged
export const Uom = LiteralKit(["EA", "BX", "KG", "M", "L"]).annotate({
  description: "The unit of measure an item is counted in",
  examples: ["EA"]
})

/** The units of measure an item may be counted in: the list the unit column is checked against. */
export const uoms = Uom.literals

/** The decoded value of `Uom`. */
export type Uom = typeof Uom.Type
/** The encoded value of `Uom`, written out. */
export declare namespace Uom {
  export type Encoded = "EA" | "BX" | "KG" | "M" | "L"
}

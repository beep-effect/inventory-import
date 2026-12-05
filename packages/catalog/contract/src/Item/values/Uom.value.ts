/**
 * The unit of measure an item is counted in, from a fixed list.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The unit of measure an item is counted in
 *
 * **Details**
 *
 * A unit of measure from the list (`uoms`).
 *
 * @category models
 */
// literal-case: business unit codes kept as printed and exchanged
export const Uom = LiteralKit(["EA", "BX", "KG", "M", "L"]).pipe(
  $I.annotate("Uom", {
    description: "The unit of measure an item is counted in",
    examples: ["EA"]
  })
)

/** The units of measure an item may be counted in: the list the unit column is checked against. */
export const uoms = Uom.literals

export type Uom = typeof Uom.Type
/** The encoded value of `Uom`, written out. */
export declare namespace Uom {
  /**
   * The encoded form accepted by the `Uom` schema.
   *
   * @category models
   */
  export type Encoded = "EA" | "BX" | "KG" | "M" | "L"
}

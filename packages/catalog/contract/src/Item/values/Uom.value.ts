/**
 * The unit of measure an item is counted in, from a fixed list.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { aboutScheme } from "@inventory/kernel/TermsPointer"

import { $I } from "../../internal/identity.ts"

/**
 * The unit of measure an item is counted in
 *
 * **Details**
 *
 * A unit of measure from the list (`uoms`).
 *
 * @see {@link Uom.Encoded} for the input alternatives including `"EA"` and `"BX"`
 * @category models
 */
// literal-case: business unit codes kept as printed and exchanged
export const Uom = LiteralKit(["EA", "BX", "KG", "M", "L"]).pipe(
  $I.annotate("Uom", {
    ...aboutScheme("inv:UnitOfMeasureCodeScheme"),
    description: "The unit of measure an item is counted in",
    examples: ["EA"]
  })
)

/**
 * The units of measure an item may be counted in: the list the unit column is checked against.
 *
 * @category constants
 */
export const uoms = Uom.literals

export type Uom = typeof Uom.Type
export declare namespace Uom {
  /**
   * `Uom` encodes as `"EA"`, `"BX"`, `"KG"`, `"M"`, or `"L"`.
   *
   * @see {@link Uom} for the schema that distinguishes the cases including `"EA"` and `"BX"`
   * @category models
   */
  export type Encoded = "EA" | "BX" | "KG" | "M" | "L"
}

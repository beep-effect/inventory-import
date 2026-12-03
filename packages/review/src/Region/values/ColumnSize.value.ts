/**
 * `ColumnSize`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/**
 * How a column takes its width. `Fit`: as wide as its longest value and its header, measured from the loaded rows,
 * and never cut (a code, a unit, a price, a short choice, a proposed old → new value). `Fill`: shares the room the
 * `Fit` columns leave and ends in an ellipsis, the whole text one hover or tap away (a name, a reason, a description).
 */
export const ColumnSize = LiteralKit(["Fit", "Fill"]).pipe(
  $I.annoteSchema("ColumnSize", {
    description: "fit: as wide as its longest value, never cut. fill: shares the room left and ends in an ellipsis."
  })
)

/** The decoded value of `ColumnSize`. */
export type ColumnSize = typeof ColumnSize.Type
/** The encoded value of `ColumnSize`, written out. */
export declare namespace ColumnSize {
  export type Encoded = "Fit" | "Fill"
}

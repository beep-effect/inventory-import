/**
 * `ColumnSize`, as `internal/schema/vocabulary.ts` first wrote it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * fit: as wide as its longest value, never cut. fill: shares the room left and ends in an ellipsis.
 *
 * **Details**
 *
 * How a column takes its width. `Fit`: as wide as its longest value and its header, measured from the loaded rows,
 * and never cut (a code, a unit, a price, a short choice, a proposed old → new value). `Fill`: shares the room the
 * `Fit` columns leave and ends in an ellipsis, the whole text one hover or tap away (a name, a reason, a description).
 *
 * @category models
 */
export const ColumnSize = LiteralKit(["Fit", "Fill"]).pipe(
  $I.annotate("ColumnSize", {
    description: "fit: as wide as its longest value, never cut. fill: shares the room left and ends in an ellipsis."
  })
)

/** The decoded value of `ColumnSize`. */
export type ColumnSize = typeof ColumnSize.Type
export declare namespace ColumnSize {
  /**
   * The encoded value of `ColumnSize`, written out.
   *
   * @category models
   */
  export type Encoded = "Fit" | "Fill"
}

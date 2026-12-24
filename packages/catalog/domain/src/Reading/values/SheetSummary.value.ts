/**
 * One sheet of a workbook, as the sheet chooser lists it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { XlsxSheetState } from "@beep/xlsx/XlsxWorkbook"

import { $I } from "../../internal/identity.ts"

/**
 * One sheet of a workbook, as the sheet chooser lists it.
 *
 * **Details**
 *
 * `position` is 1-based and counts hidden sheets. `rowCount` counts rows with at least one non-empty cell, title rows
 * included.
 *
 * @see {@link SheetSummary.Encoded} for fields such as `name` and `position`
 * @category models
 */
export class SheetSummary extends S.Opaque<SheetSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    position: S.Int.check(S.isGreaterThan(0)).annotateKey({
      description: "1-based position among the workbook's sheets, hidden ones included."
    }),
    visibility: XlsxSheetState.annotateKey({
      description: "veryHidden sheets are not listed by Excel's Unhide; only a macro shows them."
    }),
    rowCount: S.Natural.annotateKey({ description: "Rows with at least one non-empty cell, title rows included." })
  }).pipe($I.annotate("SheetSummary", { description: "One sheet of a workbook, as the sheet chooser lists it." }))
) {}
export declare namespace SheetSummary {
  /**
   * The `SheetSummary` shape as it is encoded.
   *
   * @see {@link SheetSummary} for the schema that checks fields such as `name` and `position`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly position: number
    readonly visibility: XlsxSheetState.Encoded
    readonly rowCount: number
  }
}

/**
 * One sheet of a workbook, as the sheet chooser lists it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** A sheet of a workbook, for the sheet chooser. */
export class SheetSummary extends S.Opaque<SheetSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String,
    position: S.Int.annotateKey({ description: "1-based position among the workbook's sheets, hidden ones included." }),
    visibility: S.Literals(["visible", "hidden", "veryHidden"]).annotateKey({
      description: "veryHidden sheets are not listed by Excel's Unhide; only a macro shows them."
    }),
    rowCount: S.Int.annotateKey({ description: "Rows with at least one non-empty cell, title rows included." })
  }).annotate({ description: "One sheet of a workbook, as the sheet chooser lists it." })
) {}
/** `SheetSummary` on the wire. */
export declare namespace SheetSummary {
  export interface Encoded {
    readonly name: string
    readonly position: number
    readonly visibility: "visible" | "hidden" | "veryHidden"
    readonly rowCount: number
  }
}

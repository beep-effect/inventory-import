/**
 * How a workbook was read: its sheets, and the one the table came from.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { SheetChoice } from "./SheetChoice.value.ts"
import { SheetSummary } from "./SheetSummary.value.ts"

/** How a workbook was read: every sheet, and the one the table came from. */
export class WorkbookFormat extends S.Opaque<WorkbookFormat, { readonly brand: unique symbol }>()(
  S.TaggedStruct("xlsx", {
    sheets: S.Array(SheetSummary),
    chosen: SheetChoice
  }).annotate({ description: "How a workbook was read: every sheet, and which one the table came from and why." })
) {}
/** `WorkbookFormat` on the wire. */
export declare namespace WorkbookFormat {
  export interface Encoded {
    readonly _tag: "xlsx"
    readonly sheets: ReadonlyArray<SheetSummary.Encoded>
    readonly chosen: SheetChoice.Encoded
  }
}

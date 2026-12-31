/**
 * A workbook the reader refused, held so that the person can read another of its sheets without choosing it again.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"

import { BrowserFile } from "../../Reading/values/BrowserFile.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A refused workbook and the sheets to choose from
 *
 * **Details**
 *
 * `sheets` holds every sheet with rows, the refused one included. A summary counts the heading and the title rows as
 * well, so it cannot tell which sheet is over the row limit: reading the sheet does.
 *
 * @see {@link RefusedWorkbook.Encoded} for the fields `file` and `sheets`
 * @category models
 */
export class RefusedWorkbook extends S.Opaque<RefusedWorkbook, { readonly brand: unique symbol }>()(
  S.Struct({
    file: BrowserFile.annotateKey({ description: "The original browser file" }),
    sheets: S.Array(SheetSummary).annotateKey({ description: "The sheets with rows, in the workbook's order" })
  }).pipe($I.annotate("RefusedWorkbook", { description: "A refused workbook and the sheets to choose from" }))
) {}
export declare namespace RefusedWorkbook {
  /**
   * The browser file and each sheet as {@link SheetSummary.Encoded}.
   *
   * @see {@link RefusedWorkbook} for the schema that checks the fields `file` and `sheets`
   * @category models
   */
  export interface Encoded {
    readonly file: File
    readonly sheets: ReadonlyArray<SheetSummary.Encoded>
  }
}

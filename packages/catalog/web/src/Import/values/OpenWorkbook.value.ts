/**
 * A workbook chosen in this tab, held so the person can read another of its sheets without choosing it again.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { BrowserFile } from "../../Reading/values/BrowserFile.value.ts"
import { WorkbookDetails } from "../../Reading/values/WorkbookDetails.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A chosen workbook and its sheets, held in this tab
 *
 * **Details**
 *
 * The tab keeps the file and its {@link WorkbookDetails} so the person can read another sheet without choosing
 * the file again.
 *
 * @see {@link OpenWorkbook.Encoded} for the file and inherited workbook details
 * @category models
 */
export class OpenWorkbook extends S.Opaque<OpenWorkbook, { readonly brand: unique symbol }>()(
  S.Struct({
    file: BrowserFile.annotateKey({ description: "The original browser file" }),
    ...WorkbookDetails.fields
  }).pipe($I.annotate("OpenWorkbook", { description: "A chosen workbook and its sheets, held in this tab" }))
) {}
export declare namespace OpenWorkbook {
  /**
   * The file and the sheet fields inherited from {@link WorkbookDetails.Encoded}.
   *
   * @see {@link OpenWorkbook} for the schema that checks the file and inherited workbook details
   * @category models
   */
  export interface Encoded extends WorkbookDetails.Encoded {
    readonly file: File
  }
}

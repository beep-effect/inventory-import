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
 * A workbook chosen in this tab, kept so the person can read another of its sheets without choosing it again.
 *
 * @see {@link OpenWorkbook.Encoded} for the `file` field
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
   * The encoded form accepted by the `OpenWorkbook` schema, with `file`.
   *
   * @see {@link OpenWorkbook} for the schema that checks the `file` field
   * @category models
   */
  export interface Encoded extends WorkbookDetails.Encoded {
    readonly file: File
  }
}

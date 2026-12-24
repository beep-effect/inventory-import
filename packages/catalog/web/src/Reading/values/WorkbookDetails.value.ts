/**
 * The sheets of a workbook behind an upload and the sheet the reader chose, decoded once by the page from what the
 * reader worker sends: null on that wire for a CSV.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"

import { $I } from "../../internal/identity.ts"

/**
 * The sheets in an uploaded workbook and the sheet the reader chose
 *
 * **Details**
 *
 * The page decodes the nullable metadata from {@link ReaderWorkbook} once per upload.
 *
 * @see {@link WorkbookDetails.Encoded} for the `sheets` and `chosen` fields
 * @category models
 */
export class WorkbookDetails extends S.Opaque<WorkbookDetails, { readonly brand: unique symbol }>()(
  S.Struct({
    sheets: S.Array(SheetSummary).annotateKey({ description: "Sheets listed by the reader" }),
    chosen: SheetChoice.annotateKey({ description: "Which sheet was read and why" }).pipe(S.Opaque<SheetChoice>())
  }).pipe(
    $I.annotate("WorkbookDetails", { description: "The sheets in an uploaded workbook and the sheet the reader chose" })
  )
) {
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace WorkbookDetails {
  /**
   * The encoded form accepted by the `WorkbookDetails` schema, with `sheets`, `chosen`.
   *
   * @see {@link WorkbookDetails} for the schema that checks the `sheets` and `chosen` fields
   * @category models
   */
  export interface Encoded {
    readonly sheets: ReadonlyArray<SheetSummary.Encoded>
    readonly chosen: SheetChoice.Encoded
  }
}

/**
 * Workbook metadata, or null on the worker wire for a CSV
 *
 * @see {@link ReaderWorkbook.Encoded} for the input alternatives `WorkbookDetails.Encoded` and `null`
 * @category models
 */
export const ReaderWorkbook = WorkbookDetails.pipe(
  S.OptionFromNullOr,
  $I.annotate("ReaderWorkbook", {
    description: "Workbook metadata, or null on the worker wire for a CSV"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type ReaderWorkbook = typeof ReaderWorkbook.Type
export declare namespace ReaderWorkbook {
  /**
   * The encoded form accepted by the `ReaderWorkbook` schema.
   *
   * @see {@link ReaderWorkbook} for the schema that distinguishes the cases `WorkbookDetails.Encoded` and `null`
   * @category models
   */
  export type Encoded = WorkbookDetails.Encoded | null
}

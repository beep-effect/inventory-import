/**
 * A chosen file read whole on the device: what an upload would send, and for a workbook its sheets with the one that
 * was read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import { UploadChunk, UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { maxRowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { WorkbookFormat } from "@inventory/catalog-domain/Reading/values/WorkbookFormat.value"
import { chunkProblem } from "@inventory/catalog-domain/Staging/Upload.rules"
import { FileKind } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

import { $I } from "../../internal/identity.ts"
import { ReaderWorkbook, WorkbookDetails } from "./WorkbookDetails.value.ts"

class LocalFileFields extends S.Opaque<LocalFileFields, { readonly brand: unique symbol }>()(
  S.Struct({
    start: UploadStart.annotateKey({ description: "The file without its rows, and how many rows and pieces it has" }),
    chunks: S.Array(UploadChunk).annotateKey({ description: "Every piece of the file's rows, in file order" }),
    workbook: ReaderWorkbook.annotateKey({
      description: "Every sheet with its row count and the one that was read, or null for a CSV"
    })
  }).pipe($I.annotate("LocalFileFields", { description: "A file's start, its pieces and its workbook's sheets" }))
) {
  static readonly is = S.is(this)
}

type LocalFileShape = S.Struct.Type<typeof LocalFileFields.fields>
const isLocalFile: (input: unknown) => input is LocalFileShape = LocalFileFields.is

class LocalFileDraw extends S.Opaque<LocalFileDraw, { readonly brand: unique symbol }>()(
  S.Struct({
    key: UploadKey,
    head: UploadHead,
    workbook: WorkbookFormat,
    cells: S.NonEmptyArray(StagedRow.fields.cells).check(S.isMaxLength(4))
  }).pipe($I.annotate("LocalFileDraw", { description: "A head, a workbook and rows a generated file is made from" }))
) {}

// Draw the pieces and the sheet from one source so generation never has to guess counts or a name that agree.
const GeneratedLocalFile = S.declare(isLocalFile).pipe(
  $I.annotate("GeneratedLocalFile", {
    description: "A file whose pieces and sheet are made to agree with its start",
    toCodecArbitrary: () =>
      S.link<LocalFileShape>()(LocalFileDraw, {
        decode: SchemaGetter.transform(({ key, head, workbook, cells }: LocalFileDraw) => {
          const read = FileKind.is.Xlsx(head.kind)
            ? O.some(WorkbookDetails.make({ sheets: workbook.sheets, chosen: workbook.chosen }))
            : O.none<WorkbookDetails>()
          const headerRowNumber = Num.min(head.headerRowNumber, maxRowNumber - cells.length)
          return LocalFileFields.make({
            start: {
              key,
              head: UploadHead.make(
                Struct.assign(head, { headerRowNumber, sheet: O.map(read, ({ chosen }) => chosen.name) })
              ),
              rowCount: cells.length,
              chunkCount: cells.length
            },
            chunks: A.map(cells, (row, seq) =>
              UploadChunk.make({
                seq,
                rows: [StagedRow.make({ rowNumber: headerRowNumber + seq + 1, cells: row })]
              })
            ),
            workbook: read
          })
        }),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/** True when a CSV names no sheet, and a workbook's head names the sheet its list holds as the one that was read. */
const sheetAgrees = ({ start, workbook }: LocalFileShape): boolean =>
  FileKind.match(start.head.kind, {
    Csv: () => O.isNone(start.head.sheet) && O.isNone(workbook),
    Xlsx: () =>
      O.exists(
        workbook,
        (details) => O.contains(start.head.sheet, details.chosen.name) && WorkbookFormat.isListed(details)
      )
  })

/** True when every row lies below the headings, as the draft made of this file requires. */
const rowsFollowHead = ({ chunks, start }: LocalFileShape): boolean =>
  A.every(chunks, (piece) => A.every(piece.rows, (row) => row.rowNumber > start.head.headerRowNumber))

/**
 * A chosen file read whole on the device, with the sheets of a workbook
 *
 * **Details**
 *
 * The pieces are all there, in order, and carry the rows the start announces. A workbook lists every sheet with its
 * row count. When the file was read without naming a sheet, the chosen one is the reader's suggestion: the sheet with
 * the most data.
 *
 * @see {@link LocalFile.Encoded} for the `start`, `chunks` and `workbook` fields
 * @category models
 */
export class LocalFile extends S.Opaque<LocalFile, { readonly brand: unique symbol }>()(
  LocalFileFields.pipe(S.decodeTo(GeneratedLocalFile))
    .check(
      S.makeFilter(
        ({ start: { head, rowCount, chunkCount }, chunks }) =>
          O.isNone(chunkProblem({ fileName: head.fileName, rowCount, chunkCount, chunks })),
        { expected: "every piece of the file in order, carrying the rows its start announces" }
      ),
      S.makeFilter(rowsFollowHead, { expected: "every row below the headings" }),
      S.makeFilter(sheetAgrees, { expected: "a workbook with the sheet that was read, or a CSV with none" })
    )
    .pipe(
      $I.annotate("LocalFile", {
        description: "A chosen file read whole on the device, with the sheets of a workbook"
      })
    )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace LocalFile {
  /**
   * The encoded form accepted by the `LocalFile` schema, with `start`, `chunks`, `workbook`.
   *
   * @see {@link LocalFile} for the schema that checks the `start`, `chunks` and `workbook` fields
   * @category models
   */
  export interface Encoded {
    readonly start: UploadStart.Encoded
    readonly chunks: ReadonlyArray<UploadChunk.Encoded>
    readonly workbook: ReaderWorkbook.Encoded
  }
}

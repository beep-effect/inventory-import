/**
 * A file as it is staged for review: the fields of an item a column can fill, and the table of typed cells, its
 * columns and its notes. The one thing not to break: a staged cell is what the file said, never a corrected value.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { nullAsNone } from "@inventory/kernel/Wire"

import { RowNumber } from "../values/RowNumber.value.ts"
import { StagedColumn } from "../values/StagedColumn.value.ts"
import { StagedCell } from "./values/StagedCell.value.ts"
import { StagedNote } from "./values/StagedNote.value.ts"

const bounded = (max: number) => S.String.check(S.isMaxLength(max))

/**
 * The most rows one import stages. Past it the person is asked to split the file. Measured on a local D1
 * (`SCALE=50000 bun run test test/server/Scale.http.test.ts`): 50,000 rows stage in 6 to 16 s, review in 0.7 s
 * and confirm in about 11 s, in 200 statements of two bound values each. Larger files were not measured.
 */
export const maxStagedRows = 50000

/**
 * The most columns a staged file may have. A wider file is refused before anything is sent (`stagingProblem`), so a
 * staged row never has more cells than this, nor a staged head more columns.
 */
export const maxColumns = 200

/**
 * The most notes an upload may send with its file (`UploadHead`). A reader writes a few notes about the file and one
 * for each number format it could not show, which a workbook built to do so can have thousands of: staging keeps the
 * warnings first and says in one more how many it did not keep (`stageTable`), so a file is never refused for its
 * notes. A file staged before this bound keeps every note it has: `StagedHead` reads it without the bound.
 */
export const maxNotes = 1000

/**
 * The most items one row of a file can hold, and so the highest part a row id can carry (`row-7.9999`): the result
 * and the plan of a confirm number a row's items no higher.
 */
export const maxPart = 9_999

/**
 * One data row of the file. `rowNumber` is the row the person sees in Excel: a row's identity, and, with its part,
 * the identity of each item the row holds (`rowId`). Never offset to tell a row's items apart.
 */
export class StagedRow extends S.Opaque<StagedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: RowNumber.annotateKey({
      description: "The row number Excel shows, so 'row 56' on a screen is findable"
    }),
    cells: S.Array(StagedCell)
      .check(S.isMaxLength(maxColumns))
      .annotateKey({ description: `The row's cells, in the order of the file's columns: at most ${maxColumns}` })
  }).annotate({ identifier: "StagedRow", description: "One data row of the file" })
) {}
/** `StagedRow` on the wire. */
export declare namespace StagedRow {
  export interface Encoded {
    readonly rowNumber: number
    readonly cells: ReadonlyArray<StagedCell.Encoded>
  }
}

/**
 * An uploaded file as the server keeps it until the person confirms: the reader's table, trimmed to what the
 * review needs. Nothing in it is an item yet.
 */
export class StagedTable extends S.Opaque<StagedTable, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: bounded(255).annotateKey({ description: "The file's name as it was chosen", examples: ["items.csv"] }),
    kind: S.Literals(["csv", "xlsx"]).annotateKey({ description: "What kind of file it was read as" }),
    sheet: bounded(200).pipe(nullAsNone({ description: "The sheet the table came from; null for a CSV" })),
    headerRowNumber: RowNumber.annotateKey({
      description: "The row the headings are on, as Excel numbers it",
      examples: [1]
    }),
    columns: S.Array(StagedColumn)
      .check(S.isMinLength(1), S.isMaxLength(maxColumns))
      .annotateKey({ description: `The file's columns, in order: one to ${maxColumns}` }),
    rows: S.Array(StagedRow)
      .check(S.isMaxLength(maxStagedRows))
      .annotateKey({ description: `The data rows, in file order: at most ${maxStagedRows}` }),
    // Not bounded in count here: this is also how a stored file is read, and one staged before `maxNotes` may hold more.
    // What an upload sends is bounded (`UploadHead`).
    notes: S.Array(StagedNote).annotateKey({ description: "What the reader did, skipped or noticed" })
  }).annotate({
    identifier: "StagedTable",
    description:
      "An uploaded file as the server keeps it until the person confirms: the reader's table, trimmed to what the review needs"
  })
) {}
/** `StagedTable` on the wire. */
export declare namespace StagedTable {
  export interface Encoded {
    readonly fileName: string
    readonly kind: "csv" | "xlsx"
    readonly sheet: string | null
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<StagedColumn.Encoded>
    readonly rows: ReadonlyArray<StagedRow.Encoded>
    readonly notes: ReadonlyArray<StagedNote.Encoded>
  }
}

const { rows: _rows, ...headFields } = StagedTable.fields

/**
 * A staged file without its rows: name, sheet, columns and the reader's notes. An upload sends it first and the rows
 * after it in chunks, and the server stores it beside the rows, so the rows never travel with it.
 */
export class StagedHead extends S.Opaque<StagedHead, { readonly brand: unique symbol }>()(
  S.Struct(headFields).annotate({
    identifier: "StagedHead",
    description: "A staged file without its rows: name, sheet, columns and the reader's notes"
  })
) {}
/** `StagedHead` on the wire. */
export declare namespace StagedHead {
  export interface Encoded {
    readonly fileName: string
    readonly kind: "csv" | "xlsx"
    readonly sheet: string | null
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<StagedColumn.Encoded>
    readonly notes: ReadonlyArray<StagedNote.Encoded>
  }
}

/**
 * A staged head as the server stores it, beside its rows: `StagedHead` as JSON text. It reads every note a stored file
 * has, so a file staged before `maxNotes` still opens.
 */
export const StagedHeadJson = S.fromJsonString(StagedHead)

/**
 * A staged file without its rows as an upload sends it: a `StagedHead` with at most `maxNotes` notes. The bound is
 * where a head is written, not where one is read, so a file stored with more notes still opens.
 */
export class UploadHead extends S.Opaque<UploadHead, { readonly brand: unique symbol }>()(
  S.Struct({
    ...headFields,
    notes: S.Array(StagedNote)
      .check(S.isMaxLength(maxNotes))
      .annotateKey({ description: `What the reader did, skipped or noticed: at most ${maxNotes} notes` })
  }).annotate({
    identifier: "UploadHead",
    description: `A staged file without its rows as an upload sends it: at most ${maxNotes} notes`
  })
) {}
/** `UploadHead` on the wire. */
export declare namespace UploadHead {
  export interface Encoded {
    readonly fileName: string
    readonly kind: "csv" | "xlsx"
    readonly sheet: string | null
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<StagedColumn.Encoded>
    readonly notes: ReadonlyArray<StagedNote.Encoded>
  }
}

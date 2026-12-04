/**
 * Trimming the reader's table to what the review needs and checking the file against staging limits.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { StagedTable, maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { FileProblem, fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedNote, maxStagedNoteMessageLength } from "@inventory/catalog-contract/Staging/values/StagedNote.value"
import { maxColumns } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { maxNotes } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"

import { shownOf } from "../Reading/Spreadsheet.rules.ts"
import { NoteKind } from "../Reading/values/NoteKind.value.ts"
/**
 * Trims the reader's table to what the server stages. Nothing is coerced: each cell keeps its stored text, and
 * what Excel displays when that differs.
 */
import { SpreadsheetTable } from "../values/SpreadsheetTable.value.ts"

// Built unchecked, as the plain objects these were before their schemas became Opaque classes: a value past a bound
// is not thrown here, and reaches the checks it reached before.
const unchecked = { disableChecks: true } as const
/**
 * Prepare the chosen sheet for matching and row review.
 *
 * **Example** (Keep the staged reader notes within the upload limit)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { maxNotes } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
 * import { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
 * import { CsvFormat } from "@inventory/catalog-domain/Reading/values/CsvFormat.value"
 * import { Column } from "@inventory/catalog-domain/Reading/values/Column.value"
 * import { Note } from "@inventory/catalog-domain/Reading/values/Note.value"
 * import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
 *
 * const table = SpreadsheetTable.make({
 *   fileName: "bolts.csv", kind: "Csv", format: CsvFormat.make({ delimiter: ",", encoding: "utf-8" }),
 *   headerRowNumber: 1,
 *   columns: [Column.make({ index: 0, letter: "A", header: "sku", label: "sku" })],
 *   rows: [],
 *   notes: A.makeBy(maxNotes + 5, () => Note.make({ kind: "BlankRows", level: "Info", message: "Blank row" }))
 * })
 *
 * stageTable({ table }).notes.length === maxNotes // => true
 * ```
 *
 * @category getters
 */
export const stageTable = (input: { readonly table: SpreadsheetTable }): StagedTable => {
  const { table } = input
  return StagedTable.make(
    {
      fileName: table.fileName,
      kind: table.kind,
      sheet: Match.valueTags(table.format, {
        Xlsx: (format) => O.some(format.chosen.name),
        Csv: () => O.none<string>()
      }),
      headerRowNumber: table.headerRowNumber,
      columns: A.map(table.columns, (column) =>
        StagedColumn.make({ index: column.index, letter: column.letter, label: column.label })
      ),
      rows: A.map(table.rows, (row) => ({
        rowNumber: row.rowNumber,
        // What Excel shows is kept only where it differs from the value.
        cells: A.map(row.cells, (cell) =>
          StagedCell.make({
            text: cell.text,
            shown: O.filter(shownOf(cell), (shown) => shown !== cell.text)
          })
        )
      })),
      notes: keptNotes(table.notes)
    },
    unchecked
  )
}

const stagedNoteMessage = (message: string): string =>
  message.length <= maxStagedNoteMessageLength
    ? message
    : `${message.slice(0, maxStagedNoteMessageLength - 1).replace(/[\uD800-\uDBFF]$/u, "")}…`

/**
 * The reader's notes as staged: all of them when they fit `maxNotes`. Past it, they are kept in three tiers, each in
 * the reader's order: the warnings (a total row, a second table, a hidden sheet; the review reads the total row's),
 * then every information note but the number-format ones (rows above the heading, blank rows, how dates or spaces
 * were read), then the notes on a number format Excel shows another way, which a workbook can have thousands of. One more note says how many were not
 * kept. It is a warning when a warning was among them, so the person is shown it on the Review step; else it is
 * information, as the notes it counts were.
 */
const keptNotes = (notes: SpreadsheetTable["notes"]): StagedTable["notes"] => {
  const staged = A.map(notes, (note) =>
    StagedNote.make({
      kind: note.kind,
      level: note.level,
      message: stagedNoteMessage(note.message),
      rows: note.rows
    })
  )
  if (staged.length <= maxNotes) return staged
  const warnings = A.filter(staged, isWarning)
  const room = maxNotes - 1
  const kept = A.take(
    [
      ...warnings,
      ...A.filter(staged, (note) => !isWarning(note) && !isFormatNote(note)),
      ...A.filter(staged, (note) => !isWarning(note) && isFormatNote(note))
    ],
    room
  )
  const left = staged.length - kept.length
  const warningsLeft = warnings.length - A.filter(kept, isWarning).length
  return A.append(
    kept,
    warningsLeft > 0
      ? StagedNote.make({
          kind: "NotesNotKept",
          level: "Warning",
          message: `${left} more notes about how the file was read were not kept, ${warningsLeft} of them warnings: look the file over in Excel before importing it.`,
          rows: []
        })
      : StagedNote.make({
          kind: "NotesNotKept",
          level: "Info",
          message: `${left} more notes about how the file was read were not kept.`,
          rows: []
        })
  )
}

const isWarning = (note: { readonly level: "Info" | "Warning" }): boolean => note.level === "Warning"

// The reader writes one of these for each number format Excel shows another way: the notes a file can have most of.
const isFormatNote = (note: { readonly kind: string }): boolean => NoteKind.is.FormatNotShown(note.kind)

/**
 * Why a file cannot be staged, as a `FileProblem` for the person, or none when it can. It takes counts, not rows, so
 * the reader asks before anything is sent, the server asks again when an upload begins (before any row arrives) and
 * once more when it finishes, and the words are the same wherever it is refused.
 *
 * **Details**
 *
 * `stagingProblem({ fileName: "items.csv", rowCount: 50001, columnCount: 10 })`
 * O.some of the problem '"items.csv" has 50001 rows. Up to 50000 can be imported at a time.'
 *
 * **Example** (Refuse a file beyond the row limit)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { stagingProblem } from "@inventory/catalog-domain/Staging/Staging.rules"
 *
 * const problem = stagingProblem({ fileName: "items.csv", rowCount: 50001, columnCount: 10 })
 * O.isSome(problem) && problem.value.problem
 * // => '"items.csv" has 50001 rows. Up to 50000 can be imported at a time.'
 * ```
 *
 * @category getters
 */
export const stagingProblem = (input: {
  readonly fileName: string
  readonly rowCount: number
  readonly columnCount: number
}): O.Option<FileProblem> => {
  const { fileName, rowCount, columnCount } = input
  if (rowCount <= 0) return O.some(fileProblem.noRows({ fileName }))
  if (rowCount > maxStagedRows) {
    return O.some(fileProblem.tooManyRows({ fileName, rows: rowCount, limit: maxStagedRows }))
  }
  if (columnCount > maxColumns) return O.some(fileProblem.tooManyColumns({ fileName, columns: columnCount }))
  return O.none()
}

const stagedTextFits = S.is(StagedCell.fields.text)
const stagedHeadingFits = S.is(StagedColumn.fields.label)

/**
 * Refuses headings and cells with text too long to store.
 *
 * @category getters
 */
export const stagingTextProblem = (table: SpreadsheetTable): O.Option<FileProblem> => {
  if (A.some(table.columns, (column) => !stagedHeadingFits(column.label))) {
    return O.some(fileProblem.tooLong({ fileName: table.fileName, part: "Headings" }))
  }
  return A.some(table.rows, (row) =>
    A.some(
      row.cells,
      (cell) => !stagedTextFits(cell.text) || O.exists(shownOf(cell), (shown) => !stagedTextFits(shown))
    )
  )
    ? O.some(fileProblem.tooLong({ fileName: table.fileName, part: "Cells" }))
    : O.none()
}

/**
 * The reader's Notes the person is shown on the Review step before they import: the warnings. A warning says the reader
 * could not take the file at its word (a cell it could not read, a quote in an odd place, a hidden sheet with data); an
 * information Note says how the file was read and stays behind the Activity button. the rows' outcomes and counts are
 * not changed by a warning.
 *
 * **Example** (Keep review warnings and leave informational notes in Activity)
 *
 * ```ts
 * import { StagedNote } from "@inventory/catalog-contract/Staging/values/StagedNote.value"
 * import { readerWarnings } from "@inventory/catalog-domain/Staging/Staging.rules"
 *
 * const info = StagedNote.make({ kind: "Delimiter", level: "Info", message: "Columns are separated by tabs.", rows: [] })
 * readerWarnings({ notes: [info] }) // => []
 * ```
 *
 * @category getters
 */
export const readerWarnings = (table: Pick<StagedTable, "notes">): ReadonlyArray<StagedTable["notes"][number]> =>
  A.filter(table.notes, isWarning)

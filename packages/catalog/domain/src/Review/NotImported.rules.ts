/**
 * The rows a confirm did not import, as a file the person can open and fix: each with its reason.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import * as Csv from "@beep/csv/Csv"
import { CsvWriteOptions } from "@beep/csv/CsvOptions"
import type { CsvRecord } from "@beep/csv/CsvTable"
import type { WordsShape } from "@beep/locale/Words"

import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"

import { shownAt } from "./CellRules.rules.ts"
import { keepSome } from "./Mapping.rules.ts"
import { rowPlace } from "./Review.rules.ts"

/**
 * How a file of rows that did not get in is spelled: commas, CRLF after every line, a cell quoted only when it must be,
 * and a byte-order mark so a spreadsheet reads it as UTF-8. No formula guard: every cell is the text the file had.
 */
const downloadCsvOptions: CsvWriteOptions = CsvWriteOptions.make({ bom: true, formulaGuard: "None" })

/**
 * The rows that are not in the system, with the reason for each, as a CSV the person can open: the file's own
 * columns as the file has them, then Excel's row number (with the item's word when its row holds several,
 * "8 · Feb") and why. Rows whose SKU is already stored are not in it:
 * they are items, counted on screen as "Already there".
 *
 * **Example** (Export the file’s cell with its row and reason)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import * as English from "@beep/locale/English"
 * import { notImportedCsv } from "@inventory/catalog-domain/Review/NotImported.rules"
 *
 * const table = StagedTable.make({
 *   fileName: "items.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "sku" })],
 *   rows: [StagedRow.make({ rowNumber: 9, cells: [StagedCell.make({ text: "ZZZ-0003", shown: O.none() })] })]
 * })
 * notImportedCsv({ words: English.words, table, rows: [{ rowNumber: 9, label: O.none(), reason: "Name is empty." }] })
 * // => "\uFEFFsku,Row,Why it was not imported\r\nZZZ-0003,9,Name is empty.\r\n"
 * ```
 *
 * @category formatting
 */
export const notImportedCsv = (input: {
  readonly words: WordsShape
  readonly table: StagedTable
  readonly rows: ReadonlyArray<{
    readonly rowNumber: number
    readonly label: O.Option<string>
    readonly reason: string
  }>
}): string => {
  const say = input.words.say(reviewNotices)
  const head: CsvRecord = A.appendAll(
    A.map(input.table.columns, (column) => column.label),
    [say(ReviewNotice.cases.DownloadRow.make({})), say(ReviewNotice.cases.DownloadReason.make({}))]
  )
  const byNumber = R.fromEntries(A.map(input.table.rows, (row) => [`${row.rowNumber}`, row] as const))
  const body = keepSome(input.rows, (held) =>
    O.map(R.get(byNumber, `${held.rowNumber}`), (row): CsvRecord =>
      A.appendAll(
        A.map(input.table.columns, (column) => shownAt(row, column.index)),
        [rowPlace(held), held.reason] as const
      )
    )
  )
  return Csv.stringify({ records: [head, ...body] }, downloadCsvOptions)
}

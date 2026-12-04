/**
 * The file of rows that will not be imported, written out. It is the review package's only door to the CSV writer,
 * which carries the whole reader with it: the region fetches this module when the person asks for the file. Never
 * import it statically from a module the page loads (tests read it by its key), or the page carries the reader
 * again.
 *
 * @packageDocumentation
 */

import * as Csv from "@beep/csv/Csv"
import { CsvWriteOptions } from "@beep/csv/CsvOptions"
import type { WordsShape } from "@beep/locale/Words"

import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import type { ReviewWords } from "../Region/values/ReviewWords.value.ts"
import { heldLines } from "./DraftWords.rules.ts"
import type { RowView } from "./values/RowView.value.ts"

/**
 * How the file is spelled: commas, CRLF after every line, a cell quoted only when it must be, and a byte-order mark
 * so a spreadsheet reads it as UTF-8. No formula guard: every cell is the text the file had (Benjamin, 2026-11-29).
 */
const heldCsvOptions: CsvWriteOptions = CsvWriteOptions.make({ bom: true, formulaGuard: "None" })

/**
 * The rows that will not be imported, as CSV with the reason for each, for the person to fix elsewhere.
 *
 * @example
 * heldCsv({ views, columns, problemKinds, words })
 * // "﻿Row,Reason,Item\r\n12,Cost is missing,Hex bolt M6\r\n"
 */
export const heldCsv = (input: {
  readonly views: ReadonlyArray<RowView>
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly words: ReviewWords
  readonly headings?: readonly [row: string, reason: string] | undefined
  readonly reader?: WordsShape | undefined
}): string => Csv.stringify({ records: heldLines(input) }, heldCsvOptions)

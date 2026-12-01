/**
 * The file of rows that will not be imported, written out. It is the review package's only door to the CSV writer,
 * which carries the whole reader with it: the region fetches this module when the person asks for the file. Never
 * call it from a module the page loads (`ReviewDraft.rules.ts` hands it on for tests, and the bundler drops that), or
 * the page carries the reader again.
 *
 * @packageDocumentation
 */

import * as Csv from "@beep/csv/Csv"
import { CsvWriteOptions } from "@beep/csv/CsvOptions"

import type { ProblemKind, ReviewColumn, ReviewWords, RowView } from "../../ReviewRegion.schema.ts"
import { heldLines } from "./words.ts"

/**
 * How the file is spelled: commas, CRLF after every line, a cell quoted only when it must be, and a byte-order mark
 * so a spreadsheet reads it as UTF-8. No formula guard: every cell is the text the file had (Benjamin, 2026-11-29).
 */
const heldCsvOptions: CsvWriteOptions = CsvWriteOptions.make({ bom: true, formulaGuard: "none" })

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
}): string => Csv.stringify({ records: heldLines(input) }, heldCsvOptions)

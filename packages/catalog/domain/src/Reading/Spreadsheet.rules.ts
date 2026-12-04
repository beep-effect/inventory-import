/**
 * What reading an uploaded spreadsheet (.csv or .xlsx) needs beside the table it produces (`SpreadsheetTable` and
 * its parts, in values/): how a cell's left-out keys are read, and how large a file may be. Every way reading can fail
 * is a `FileProblem` (FileProblem.ts): what is wrong with the file and what to do, data the screen shows.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { Cell } from "./values/Cell.value.ts"

/**
 * What a cell shows when it differs from its text, as an Option. A table crosses the reader's worker as plain
 * structured-clone values (an Option would lose its prototype there), so a cell keeps `shown` as a key left out, and
 * code that reads the cell takes it as an Option here.
 *
 * **Example** (Keeping the leading zeros shown in a numeric cell)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { Cell } from "@inventory/catalog-domain/Reading/values/Cell.value"
 * import { shownOf } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
 *
 * shownOf(Cell.make({ type: "Number", text: "123", shown: "00123" }))
 * // => O.some("00123")
 * ```
 *
 * @category getters
 */
export const shownOf = (cell: Cell): O.Option<string> => O.fromUndefinedOr(cell.shown)

/**
 * A cell's formula, as an Option: as `shownOf`, for a key the reader leaves out when a cell has none.
 *
 * @category getters
 */
export const formulaOf = (cell: Cell): O.Option<string> => O.fromUndefinedOr(cell.formula)

/**
 * The largest file the browser reads, per format. Measured in Node 26 on a 7-column stock export: 50,000 rows are
 * 3.3 MB as CSV (read in 0.06 s, about 52 MB of heap at the peak); 36,000 rows are 3.0 MB as .xlsx with its text
 * inline (read in 0.5 s, about 60 MB), and Excel's own files, which share their text, hold more rows in as many
 * bytes. The workbook limit stays where it was when a workbook cost ten times a CSV to read (decision X5: "Keep
 * 3 MiB, cap 64 MiB inflated"); raising it is its own decision. Over the limit the person is told to split the file
 * (a `FileProblem` of kind `tooLarge`), before anything is parsed.
 *
 * @category constants
 */
export const maxFileBytes = { csv: 10 * 1024 * 1024, xlsx: 3 * 1024 * 1024 } as const

/**
 * The most a workbook may unpack to. A workbook is a compressed archive, and a small one can be built to unpack
 * without end; an honest file under the size limit is far below this (50,000 rows by 15 columns unpack to 28 MB).
 *
 * @category constants
 */
export const maxWorkbookInflatedBytes = 64 * 1024 * 1024

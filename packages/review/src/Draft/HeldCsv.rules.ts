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
 * **Example** (Exporting a held row with its reason and cells)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { identity } from "effect/Function"
 * import * as O from "effect/Option"
 * import { emptyState } from "@inventory/review/Draft/DraftStart.rules"
 * import { heldCsv } from "@inventory/review/Draft/HeldCsv.rules"
 * import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
 * import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
 * import { Problem } from "@inventory/review/Region/values/Problem.value"
 * import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
 * import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
 * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
 *
 * const columns = [
 *   ReviewColumn.make({ display: identity, id: "name", label: "Name" }),
 *   ReviewColumn.make({ display: identity, id: "sku", label: "SKU" })
 * ]
 * const problemKinds = [ProblemKind.make({ id: "unit", label: "Unit", tone: "Decision", fixable: false })]
 * const row = ReviewRow.make({
 *   id: "row-12", line: 12, cells: { name: "Hex bolt M6", sku: "BOLT-6" },
 *   standing: ReviewRow.standingOf(O.some(Problem.make({ kind: "unit", reason: O.some("Cost is missing") })))
 * })
 * const views = viewRows({ columns, recheck: O.none(), fixable: fixableBy([]), rejects: false, rows: [row], state: emptyState })
 * const file = heldCsv({ views, columns, problemKinds, words: defaultReviewWords })
 * Str.split("\r\n")(file)[1]
 * // => "12,Cost is missing,Hex bolt M6,BOLT-6"
 * ```
 *
 * @category converting
 */
export const heldCsv = (input: {
  readonly views: ReadonlyArray<RowView>
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly words: ReviewWords
  readonly headings?: readonly [row: string, reason: string] | undefined
  readonly reader?: WordsShape | undefined
}): string => Csv.stringify({ records: heldLines(input) }, heldCsvOptions)

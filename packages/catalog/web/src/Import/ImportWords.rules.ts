/**
 * The sentences of an import that are built from its numbers: what is left to decide on an open import, why a
 * confirm imported nothing, and a column of the file no field reads. The status words they share are `importWords`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { WordsShape } from "@beep/locale/Words"

import { DraftBusy, DraftMoved, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { reviewFailures } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import type { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { RefusalWords } from "@inventory/client/SayError.runtime"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { maxNamedColumns } from "./ImportWords.data.ts"

/** Refused because the import's items are still being written, whichever press it was. */
const isStillWriting = reviewFailures.cases.isAnyOf(["StillWriting", "StillWritingDownload"])

/**
 * Render the refusal of a missing import, of a changed draft, or of a take-back or a download made while the import's
 * items are still being written, in the reader's language.
 *
 * @category formatting
 */
export const importRefusalFor =
  (reader: WordsShape) =>
  (error: unknown): O.Option<RefusalWords> => {
    const stillWriting = DraftBusy.is(error) && isStillWriting(error.detail)
    if (!DraftMoved.is(error) && !ImportNotFound.is(error) && !stillWriting) return O.none()
    return O.some({
      title: reader.say(ReviewScreen.cases.ImportRefused.make({}), reviewScreen),
      sentence: reader.say(error.detail, reviewFailures)
    })
  }

/**
 * Whole counts in the person’s number format.
 *
 * @category constants
 */
export const wholeNumber = new Intl.NumberFormat()

const ofRows = (rows: number): string => `of ${wholeNumber.format(rows)} ${rows === 1 ? "row" : "rows"}`

/**
 * What is left to do on an open import, for its card on the Upload step: the rows that wait for a decision and the
 * rows that cannot be imported as written, each under its own name and with the number the review shows for it.
 * They were once one number called "need a decision", which the review then showed as two.
 *
 * **Example** (Summarizing unresolved and unimportable rows)
 *
 * ```ts
 * import { leftToDecide } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * leftToDecide({ decision: 24, cannot: 21, rows: 200 }) // => "24 of 200 rows need a decision, 21 cannot be imported"
 * ```
 *
 * @category formatting
 */
export const leftToDecide = (progress: {
  readonly decision: number
  readonly cannot: number
  readonly rows: number
}): string => {
  const of = ofRows(progress.rows)
  const decision = wholeNumber.format(progress.decision)
  const cannot = wholeNumber.format(progress.cannot)
  if (progress.decision === 0 && progress.cannot === 0) return "Nothing left to decide"
  if (progress.decision === 0) return `${cannot} ${of} cannot be imported`
  const needs = `${decision} ${of} ${progress.decision === 1 ? "needs" : "need"} a decision`
  return progress.cannot === 0 ? needs : `${needs}, ${cannot} cannot be imported`
}

/**
 * `leftToDecide` in the past tense, for a count that is no longer sure: the file may have changed since it was made.
 *
 * **Example** (Saying what an earlier count found)
 *
 * ```ts
 * import { wasLeftToDecide } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * wasLeftToDecide({ decision: 24, cannot: 21, rows: 200 }) // => "24 of 200 rows needed a decision, 21 could not be imported"
 * ```
 *
 * @category formatting
 */
export const wasLeftToDecide = (progress: Parameters<typeof leftToDecide>[0]): string => {
  const of = ofRows(progress.rows)
  const cannot = wholeNumber.format(progress.cannot)
  if (progress.decision === 0 && progress.cannot === 0) return "Nothing was left to decide"
  if (progress.decision === 0) return `${cannot} ${of} could not be imported`
  const needed = `${wholeNumber.format(progress.decision)} ${of} needed a decision`
  return progress.cannot === 0 ? needed : `${needed}, ${cannot} could not be imported`
}

/**
 * What the Review step says when a confirm was not made: nothing was imported, and why. Until the newer picture is
 * read it says only that it is being read (the totals below are not the import's yet); then how many rows it decides
 * otherwise (none where only a column was matched). It never says where the change was made: the person's own match on
 * this screen can be the cause. It says the server's sentence (`said`) where the import had not changed but a stored
 * item the confirm compares with had, which that sentence names, and where the import had changed and no newer picture
 * came in time. Where the rows on screen were the newest already (`ahead`), it says that the import is still being read,
 * and once it has been read, to press again.
 *
 * **Example** (Preserving the reason supplied for a refused import)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { heldBackSentence } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * heldBackSentence({ why: { read: true, apart: 1, said: O.some("Refresh row 12."), ahead: false }, words: englishWords })
 * // => "Refresh row 12."
 * ```
 *
 * @category formatting
 */
export const heldBackSentence = (input: {
  readonly why: {
    readonly read: boolean
    readonly apart: number
    readonly said: O.Option<string>
    readonly ahead: boolean
  }
  readonly words: WordsShape
}): string => {
  const { why, words } = input
  if (O.isSome(why.said)) return why.said.value
  const say = words.say(reviewScreen)
  const c = ReviewScreen.cases
  if (!why.read) return say(why.ahead ? c.HeldBehind.make({}) : c.HeldReading.make({}))
  if (why.ahead) return say(c.HeldBehindRead.make({}))
  const rows = why.apart > 0 ? say(c.HeldApart.make({ count: why.apart })) : say(c.HeldChanged.make({}))
  return say(c.HeldReady.make({ why: rows }))
}

/** A file column no field reads, with how many rows hold a value in it. */
type NotImported = Pick<UnusedColumn, "label" | "filled">

/**
 * A column of the file no field of an item reads, said the same on every step: it is not imported, and how many rows
 * hold a value in it.
 *
 * **Example** (Explaining an unused column with values)
 *
 * ```ts
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { notImportedColumn } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * notImportedColumn({ words: englishWords, column: { label: "Internal Notes", filled: 20 } })
 * // => "“Internal Notes” is not imported (20 rows have a value)"
 * ```
 *
 * @category formatting
 */
export const notImportedColumn = (input: { readonly words: WordsShape; readonly column: NotImported }): string =>
  input.words.say(reviewScreen)(
    ReviewScreen.cases.UnusedColumn.make({ label: input.column.label, count: input.column.filled })
  )

/**
 * Whether the columns are counted in one line rather than each named. A column with no value counts too.
 *
 * @category predicates
 */
export const columnsAreCounted = (columns: ReadonlyArray<unknown>): boolean => columns.length > maxNamedColumns

/** The characters of a column's name a sentence holds: three long names still leave a phone room for its rows. */
const maxNameLength = 40

// A cut between the two halves of a character leaves the first half, which is drawn as a broken one.
const cutBefore = (input: { readonly name: string; readonly end: string }): string =>
  `${Str.replace(Str.takeLeft(input.name, maxNameLength - Str.length(input.end)), /[\uD800-\uDBFF]$/, "")}${input.end}`

// The place the reader writes after the name of a second column of the same name stays: it alone tells the two apart.
const shortName = (name: string): string =>
  Str.length(name) <= maxNameLength
    ? name
    : O.match(Str.match(name, / \(column [A-Z]+\)$/), {
        onNone: () => cutBefore({ name, end: "…" }),
        onSome: ([place]) => cutBefore({ name, end: `…${place}` })
      })

/**
 * A sentence for each column that is not imported while they are few, a very long name cut short but for the
 * place that tells it from its namesake; none once they are counted.
 *
 * @category formatting
 */
export const notImportedSentences = (input: {
  readonly words: WordsShape
  readonly columns: ReadonlyArray<NotImported>
}): ReadonlyArray<string> =>
  columnsAreCounted(input.columns)
    ? []
    : A.map(input.columns, ({ label, filled }) =>
        notImportedColumn({ words: input.words, column: { label: shortName(label), filled } })
      )

/**
 * The sheet a table was read from, for the line of facts under a step's title: its name as the workbook has it. None
 * for a CSV, which has no sheets.
 *
 * **Example** (Naming the sheet of a workbook)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { sheetRead } from "@inventory/catalog-web/Import/ImportWords.rules"
 *
 * sheetRead({ words: englishWords, table: { sheet: O.some("Bay 2") } })
 * // => O.some("Sheet “Bay 2”")
 * ```
 *
 * @category formatting
 */
export const sheetRead = (input: {
  readonly words: WordsShape
  readonly table: Pick<StagedTable, "sheet">
}): O.Option<string> =>
  O.map(input.table.sheet, (name) => `${input.words.say(reviewScreen)(ReviewScreen.cases.Sheet.make({}))} “${name}”`)

/**
 * What the review offers beside its summary and how its summary reads: whether a column can be matched now, which
 * file columns are suggested for a field with none, and whether the suggestions' row of buttons shows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"

import type { Formatters } from "@beep/locale/Formatters"
import type { WordsShape } from "@beep/locale/Words"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import { shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"
import { Activity } from "@inventory/review/Region/values/Activity.value"

import { replacingSentence } from "./ReplacedItems.rules.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * A file column suggested for a field.
 *
 * @category models
 */
export type ColumnSuggestion = Extract<Suggestion, { readonly kind: "Column" }>

/**
 * Whether a column can be matched from the review now: the reader may import, the live review is ready with nothing
 * waiting, no match is being sent, and the review reads the same matching as the Match step.
 *
 * @category predicates
 */
export const matchAllowed = (input: {
  readonly canImport: boolean
  readonly modelReady: boolean
  readonly matching: boolean
  readonly modelWaiting: number
  readonly sameMatching: boolean
}): boolean => input.canImport && input.modelReady && !input.matching && input.modelWaiting === 0 && input.sameMatching

/**
 * The file columns suggested for a field that still has none: offered, matched only when the person presses one.
 *
 * @category getters
 */
export const columnSuggestionsOf = (input: {
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly mapping: ReadonlyArray<ColumnMatch>
}): ReadonlyArray<ColumnSuggestion> =>
  A.filter(A.filter(input.suggestions, Suggestion.guards.Column), (suggestion) =>
    A.some(input.mapping, (matched) => matched.field === suggestion.field && O.isNone(matchedColumn(matched)))
  )

/**
 * Whether the row of suggestion buttons shows: to a reader who may import, when there is something to ask for, a
 * column to offer or an answer to say.
 *
 * @category predicates
 */
export const suggestionsShown = (input: {
  readonly canImport: boolean
  readonly canSuggest: boolean
  readonly columnSuggestions: ReadonlyArray<ColumnSuggestion>
  readonly answered: boolean
}): boolean =>
  input.canImport && (input.canSuggest || A.isReadonlyArrayNonEmpty(input.columnSuggestions) || input.answered)

/**
 * A column of the file no field reads, with how many rows hold a value: it is left out, never stored.
 *
 * @category formatting
 */
export const unusedColumnSentence = (input: {
  readonly reader: WordsShape
  readonly column: { readonly label: string; readonly filled: number }
}): string =>
  input.reader.say(reviewScreen)(
    ReviewScreen.cases.UnusedColumn.make({ label: input.column.label, count: input.column.filled })
  )

/**
 * The review's summary: the rows read (and the file's rows when a row holds several items), the values the form-only
 * rules fixed, and each column no field reads.
 *
 * @category formatting
 */
export const summarySentences = (input: {
  readonly reader: WordsShape
  readonly counts: { readonly rows: number; readonly fileRows: number }
  readonly fixedCells: number
  readonly unusedColumns: ReadonlyArray<{ readonly label: string; readonly filled: number }>
}): ReadonlyArray<string> => {
  const say = input.reader.say(reviewScreen)
  const c = ReviewScreen.cases
  const { rows, fileRows } = input.counts
  // Rows are what the person finds in the file, items what they decide on: two counts when a row holds several.
  const read = rows === fileRows ? say(c.Read.make({ rows })) : say(c.FileRows.make({ fileRows, rows }))
  return [
    read,
    ...(input.fixedCells === 0 ? [] : [say(c.Fixed.make({ count: input.fixedCells }))]),
    ...A.map(input.unusedColumns, (column) => unusedColumnSentence({ reader: input.reader, column }))
  ]
}

/**
 * A total of money as the reader writes it, rounded to the cent from its digits; text that is no number stays as it is.
 *
 * @category formatting
 */
export const moneyText = (input: { readonly formatters: Formatters; readonly text: string }): string =>
  O.match(BigDecimal.fromString(input.text), {
    onNone: () => input.text,
    onSome: (total) => input.formatters.money(BigDecimal.round(total, { scale: 2, mode: "half-from-zero" }), "USD")
  })

/**
 * What a confirm would write over stored items, as Items holds them now: said beside a refusal for a changed item.
 *
 * @category formatting
 */
export const replacingSentences = (input: { readonly current: Review; readonly reader: WordsShape }) =>
  A.filterMap(
    A.filter(input.current.rows, (row) => row.update && A.isReadonlyArrayNonEmpty(row.stored)),
    Filter.fromPredicateOption((row) =>
      O.map(row.item, (item) =>
        replacingSentence({ sku: item.sku, stored: shownDifferences(row.stored, row.values.uom), words: input.reader })
      )
    )
  )

/**
 * The review's activity: the file's notes and the columns no field reads as what was read, what the review may do,
 * and the facts of the file.
 *
 * @category constructors
 */
export const reviewActivity = (input: {
  readonly reader: WordsShape
  readonly formatters: Formatters
  readonly view: ImportView
  readonly table: StagedTable
  readonly current: Review
}): Activity => {
  const { reader, view, table, current } = input
  const say = reader.say(reviewScreen)
  const c = ReviewScreen.cases
  return Activity.make({
    steps: [
      ...A.map(table.notes, (note, index) => ({ id: `note-${index}`, by: "Read" as const, label: note.message })),
      // A column of the file no field of an item reads: said here, never stored.
      ...A.map(current.unusedColumns, (column) => ({
        id: `unused-${column.index}`,
        by: "Read" as const,
        label: unusedColumnSentence({ reader, column })
      }))
    ],
    allowed: [
      say(c.ReadFile.make({})),
      say(c.FixValue.make({})),
      say(c.Propose.make({})),
      say(c.Save.make({})),
      say(c.Settled.make({}))
    ],
    facts: [
      { label: say(c.File.make({})), value: view.fileName },
      ...O.match(table.sheet, {
        onNone: () => [],
        onSome: (sheet) => [{ label: say(c.Sheet.make({})), value: sheet }]
      }),
      { label: say(c.UploadedBy.make({})), value: view.startedBy },
      { label: say(c.PreparedBy.make({})), value: say(c.Rules.make({})) },
      {
        label: say(c.FileStock.make({})),
        value: moneyText({ formatters: input.formatters, text: current.sums.fileStockValue })
      }
    ]
  })
}

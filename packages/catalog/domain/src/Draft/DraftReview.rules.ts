/**
 * Builds a review from the rows and matching that DraftRows has written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { unitsToDecimal } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"

import { ColumnsAt, MatchingColumns } from "../Import/values/ColumnsAt.value.ts"
import { ColumnsText } from "../Import/values/FieldColumns.value.ts"
import { Review, carryDecisions, itemsOfRow, needsAtStart, review, ruleFixes } from "../Review/Review.rules.ts"
import type { TableToReview } from "../Review/values/ReviewTable.value.ts"
import type { ComparedForReview } from "./DraftStore.port.ts"
import { choicesAt } from "./ReviewChoices.rules.ts"
import { DraftFact } from "./values/DraftFact.value.ts"
import type { DraftRead } from "./values/DraftRead.value.ts"

const byMatching = Order.mapInput(Order.Number, (entry: MatchingColumns) => entry.matching)

/**
 * The columns at each matching the place includes, oldest first, as the facts hold them. A matching whose text does
 * not read is left out, as `DraftRows` reads it as not made.
 */
const columnsUpTo = ({
  facts,
  written
}: {
  readonly facts: ReadonlyArray<DraftFact>
  readonly written: DraftRead
}): ColumnsAt =>
  pipe(
    A.filter(facts, DraftFact.guards.Matched),
    A.dedupeWith((a: DraftFact.Matched, b: DraftFact.Matched) => a.matching === b.matching),
    A.filterMap((fact) =>
      fact.change <= written.place.change
        ? O.match(ColumnsText.decodeOption(fact.columns), {
            onNone: () => Result.failVoid,
            onSome: (columns) =>
              Result.succeed(MatchingColumns.make({ matching: fact.matching, change: fact.change, columns }))
          })
        : Result.failVoid
    ),
    A.sort(byMatching)
  )

/**
 * Run the shared review using the decisions and matching read for this draft.
 *
 * @category getters
 */
export const reviewDraft = (input: {
  readonly written: DraftRead
  readonly facts: ReadonlyArray<DraftFact>
  readonly compared: ComparedForReview
}) => {
  const { compared, written } = input
  const columnsAt = columnsUpTo(input)
  return O.match(compared.table, {
    // No file held for the import: no column to choose, so no choices, and no row to review.
    onNone: () => ({
      current: nothingReviewed,
      choices: A.empty<MappingChoice>(),
      decisions: noDecisions,
      columnsAt
    }),
    onSome: (table) => {
      const choices = choicesAt({ head: StagedHead.make(table), columnsAt })
      // Each row's decision, carried as every review carries the stored ones: a lossless fix nobody took held back.
      const decisions = carryDecisions({
        table,
        choices,
        decisions: R.fromIterableWith(written.decisions, (row) => [row.row, row.decision] as const),
        mode: ruleFixes,
        itemsOf: itemsOfRow
      })
      const current = review({
        formatters: englishReviewFormatters,
        ...compared,
        table,
        choices,
        decisions,
        itemsOf: itemsOfRow
      })
      return { current, choices, decisions, columnsAt }
    }
  })
}

/** The decisions on no row. */
const noDecisions: SavedDecisions = {}

/** The review of no file: no column matched, no row, every count none and every sum nothing. */
const nothingReviewed = Review.make({
  mapping: [],
  unusedColumns: [],
  rows: [],
  totalRows: [],
  counts: { rows: 0, fileRows: 0, ready: 0, needs: 0, decision: 0, cannot: 0, out: 0, already: 0, updates: 0 },
  fixed: { rows: 0, cells: 0 },
  sums: { fileStockValue: unitsToDecimal(0n), readyStockValue: unitsToDecimal(0n), readyQuantities: [] }
})

/**
 * How many rows needed the person when the file was staged, before any decision: `needsAtStart` over the file, and
 * the review of no file's count when the store holds none.
 *
 * @category getters
 */
export const needsAtStartOf = (table: O.Option<TableToReview>): number =>
  O.match(table, {
    onNone: () => nothingReviewed.counts.needs,
    onSome: (file) => needsAtStart({ table: file, itemsOf: itemsOfRow })
  })

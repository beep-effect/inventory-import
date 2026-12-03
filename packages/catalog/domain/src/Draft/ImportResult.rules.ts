/**
 * How the Result step's numbers and rows are read from what is stored: the rules both stores of `ImportResultStore`
 * follow, the memory twin over what `ImportBatches` wrote and the D1 adapter over the tables `ImportBatches` writes there. The one thing not to
 * break: nothing is counted before it is stored (Benjamin, 2026-11-29, "No counts until written"), and each count is a
 * tally of the rows of its outcome, so the counts add up to the file's rows and to what the paged rows say.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type * as Query from "@alchemy.run/domain/Query"

import { RowOutcome, outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"

import { splitPartOf } from "../values/SplitPart.value.ts"
import type { BatchOutcome } from "./values/BatchOutcome.value.ts"
import type { ResultCounts } from "./values/ResultCounts.value.ts"
import { notConfirmed, writing, written } from "./values/ResultCounts.value.ts"
import { StoredResult } from "./values/StoredResult.value.ts"

/**
 * The Result step's numbers from what is stored: no confirm, a confirm being written with no count, or each count the
 * rows of its outcome.
 *
 * @category getters
 * @example resultCountsOf(NotConfirmedResult.make({})) // notConfirmed
 *
 * @since 0.0.0
 */
export const resultCountsOf = (latest: StoredResult): ResultCounts =>
  StoredResult.match(latest, {
    NotConfirmed: () => notConfirmed,
    Writing: ({ importedBy, importedAt }) => writing({ importedBy, importedAt }),
    Written: ({ importedBy, importedAt, outcomes, fixed }) =>
      written({
        importedBy,
        importedAt,
        created: A.countBy(outcomes, RowOutcome.isAnyOf(["Created"])),
        updated: A.countBy(outcomes, RowOutcome.isAnyOf(["Updated"])),
        already: A.countBy(outcomes, RowOutcome.isAnyOf(["Already"])),
        notImported: A.countBy(outcomes, RowOutcome.isAnyOf(["NotImported"])),
        takenBack: A.countBy(outcomes, RowOutcome.isAnyOf(["TakenBack"])),
        rows: outcomes.length,
        fixedRows: fixed.rows,
        fixedCells: fixed.cells
      })
  })

/** A cursor this query handed out: the place of the next row, from 0. */
const Cursor = S.FiniteFromString.check(S.isInt(), S.isGreaterThanOrEqualTo(0))
const cursorOf = S.decodeUnknownOption(Cursor)

/**
 * One page of an import's rows, in the order they are stored (by row, then part). The cursor is the place of the
 * next row; `null` on the last page. A cursor this query never handed out reads as past the end: an empty last page,
 * never the rows again from the start.
 *
 * @category getters
 * @example outcomesPageOf({ rows, after: undefined, take: 2 }) // the first two rows, cursor "2" when there are more
 *
 * @since 0.0.0
 */
export const outcomesPageOf = (asked: {
  readonly rows: ReadonlyArray<RowOutcome>
  readonly after: string | undefined
  readonly take: number
}): Query.Page<RowOutcome> => {
  // The cursor asked with, read: none on the first page; a cursor not handed out reads as no place at all.
  const cursor = O.map(O.fromUndefinedOr(asked.after), cursorOf)
  const onward = (at: number): boolean =>
    O.match(cursor, { onNone: () => true, onSome: (place) => O.exists(place, (from) => at >= from) })
  const rest = A.filter(
    A.map(asked.rows, (row, at) => ({ row, at })),
    ({ at }) => onward(at)
  )
  const page = A.take(rest, asked.take)
  const next = A.get(rest, page.length)
  // The library's page says "no more" as `null`.
  return { entries: A.map(page, ({ row }) => row), cursor: O.isSome(next) ? String(next.value.at) : null }
}

/**
 * What the result says of one stored outcome: a part of 0 is a row that is one item, which the answer leaves out.
 *
 * @category getters
 * @since 0.0.0
 */
export const rowOutcomeOf = (row: BatchOutcome): RowOutcome =>
  outcomeOf({
    rowNumber: row.rowNumber,
    part: splitPartOf(row.part),
    sku: row.sku,
    name: row.name,
    outcome: row.outcome,
    reason: row.reason,
    decidedBy: row.decidedBy
  })

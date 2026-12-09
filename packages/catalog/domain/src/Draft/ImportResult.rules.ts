/**
 * How the Result step's numbers and rows are read from what is stored: the rules both stores of `ImportResultStore`
 * follow, the memory twin over what `ImportBatches` wrote and the D1 adapter over the tables `ImportBatches` writes
 * there. The one thing not to break: nothing is counted before it is stored, and each count is a tally of the rows of
 * its outcome, so the counts add up to the file's rows and to what the paged rows say.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type * as Query from "@alchemy.run/domain/Query"

import { withStatics } from "@beep/schema/SchemaUtils"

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
 * **Example** (Keep a never-confirmed import distinct from a written result)
 *
 * ```ts
 * import { StoredResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
 * import { resultCountsOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
 *
 * resultCountsOf(StoredResult.cases.NotConfirmed.make({})).kind
 * // => "NotConfirmed"
 * ```
 *
 * @category getters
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
const Cursor = S.FiniteFromString.check(S.isInt(), S.isGreaterThanOrEqualTo(0)).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * One page of an import's rows, in the order they are stored (by row, then part). The cursor is the place of the
 * next row; `null` on the last page. A cursor this query never handed out reads as past the end: an empty last page,
 * never the rows again from the start.
 *
 * **Example** (Resume after the first two rows)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
 * import { outcomesPageOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
 *
 * const rows = A.map([2, 3, 4], (rowNumber) =>
 *   RowOutcome.cases.Created.make({ rowNumber, part: O.none(), sku: "BLT-0008", name: "Steel bolt" })
 * )
 * const first = outcomesPageOf({ rows, after: undefined, take: 2 })
 * const last = outcomesPageOf({ rows, after: first.cursor ?? undefined, take: 2 })
 *
 * A.map(first.entries, (row) => row.rowNumber) // => [2, 3]
 * first.cursor // => "2"
 * A.map(last.entries, (row) => row.rowNumber) // => [4]
 * last.cursor // => null
 * ```
 *
 * @category getters
 */
export const outcomesPageOf = (asked: {
  readonly rows: ReadonlyArray<RowOutcome>
  readonly after: string | undefined
  readonly take: number
}): Query.Page<RowOutcome> => {
  // The cursor asked with, read: none on the first page; a cursor not handed out reads as no place at all.
  const cursor = O.map(O.fromUndefinedOr(asked.after), Cursor.decodeUnknownOption)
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

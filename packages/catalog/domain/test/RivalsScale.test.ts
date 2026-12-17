/**
 * A review of rows that all share one SKU, as a file whose SKU column holds one value on every row gives: the rival
 * ids the review hands out grow with the rows, not with their pairs, so such a review can finish. What a reader must
 * not break: each row still waits, names its first rivals and says how many more, exactly as a small group does.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import {
  ReviewedRow,
  maxRowsNamed,
  noHistory,
  review,
  rivalsNamed
} from "@inventory/catalog-domain/Review/Review.rules"

import { tableOf } from "./support.ts"

// `size` rows on one SKU, each with its own name: every row clashes with every other over the SKU.
const sharing = (size: number): Review =>
  review({
    formatters: englishReviewFormatters,
    ...noHistory,
    table: tableOf({
      fileName: "one-sku.csv",
      lines: A.makeBy(size, (index) => ({
        sku: "AAA-0001",
        name: `Crate ${index + 1}`,
        category: "packaging",
        uom: "EA",
        unit_cost: "12.50",
        quantity_on_hand: "10"
      }))
    }),
    choices: [],
    decisions: {},
    storedItems: []
  })

// Every rival id the review holds: each group's ids once, and one key on each problem that names a group. Before the
// groups were held once, each problem carried every other row's id here, the square of the group's size.
const rivalIds = (current: Review): number =>
  Num.sumAll(A.map(R.values(current.rivalGroups), (ids) => ids.length)) +
  A.countBy(
    A.flatMap(current.rows, (row) => row.problems),
    (problem) => O.isSome(problem.rivals)
  )

describe("rows that share one SKU", () => {
  it("hand out rival ids in proportion to the rows, not to their pairs", () => {
    const small = sharing(150)
    const large = sharing(300)
    // What the person sees is the small group's: every row waits for a decision, names its first rivals by place
    // and says how many more share the SKU.
    expect(A.every(large.rows, ReviewedRow.guards.Decision)).toBe(true)
    const clashes = A.flatMap(large.rows, (row) =>
      A.filter(
        A.map(row.problems, (problem) => problem.reason),
        RowReason.guards.ClashingRows
      )
    )
    expect(A.map(clashes, (reason) => [reason.rivals.places.length, reason.rivals.remaining])).toEqual(
      A.makeBy(300, () => [maxRowsNamed, 300 - 1 - maxRowsNamed])
    )
    // A row's rivals are still every other row, in file order, as a keep of the first or the last row reads them.
    const ids = A.map(large.rows, (row) => row.id)
    const named = (index: number): ReadonlyArray<ReadonlyArray<string>> =>
      A.flatMap(A.fromOption(A.get(large.rows, index)), (row) =>
        A.map(row.problems, (problem) =>
          rivalsNamed({ rivals: problem.rivals, groups: large.rivalGroups, rowId: row.id })
        )
      )
    expect(named(0)).toEqual([A.drop(ids, 1)])
    expect(named(299)).toEqual([A.dropRight(ids, 1)])
    // The output stays linear: at most the named places and one more per row, and doubling the rows at most doubles
    // the ids. Each row naming every other row gives 300 × 299 ids here.
    expect(rivalIds(large)).toBeLessThanOrEqual(large.rows.length * (maxRowsNamed + 1))
    expect(rivalIds(large)).toBeLessThanOrEqual(2 * rivalIds(small) + large.rows.length)
  })
})

/**
 * The summary request a view makes of its source: a moved column asks the same, so the summary is not worked out again
 * over every row; the columns grouped by keep the order chosen.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { itemsAround, itemsLayout, itemsTable } from "../../DataTable.data.tsx"
import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import {
  chooseTotal,
  groupRowsBy,
  initialView,
  moveColumn,
  reorderColumns,
  switchCoverage
} from "../../table/TableView.rules.ts"
import type { TableView } from "../../table/TableView.ts"
import { summaryRequestOf } from "../../table/TotalChoice.rules.ts"
import { SummaryRequest } from "../../table/Totals.ts"

const name = PropertyApiName.make
const columns = Result.getOrThrow(itemsTable).columns
const same = S.toEquivalence(SummaryRequest)
const items = itemsLayout.pipe(Result.getOrThrow, initialView(Number.POSITIVE_INFINITY, itemsAround))
const totalled = chooseTotal(
  chooseTotal(switchCoverage(items), name("unitCost"), O.some("Sum")),
  name("sku"),
  O.some("Filled")
)
const requestOf = (view: TableView) => summaryRequestOf(view, columns)

describe("the summary request", () => {
  it("is the same request when a column with a calculation moves, the coverage line on", () => {
    const moved = O.getOrThrow(moveColumn(totalled, items, name("sku"), "Right"))
    expect(A.map(moved.columns, (column) => column.property)).not.toEqual(
      A.map(totalled.columns, (column) => column.property)
    )
    expect(same(requestOf(moved), requestOf(totalled))).toBe(true)
  })

  it("is the same request when the View list reorders the columns", () => {
    const reordered = O.getOrThrow(reorderColumns(totalled, items, [name("unitCost"), name("uom"), name("sku")]))
    expect(same(requestOf(reordered), requestOf(totalled))).toBe(true)
  })

  it("keeps the columns grouped by in the order chosen", () => {
    const grouped = (groupBy: ReadonlyArray<string>) =>
      requestOf(
        groupRowsBy(
          totalled,
          A.map(groupBy, (property) => name(property))
        )
      ).groupBy
    expect(A.map(grouped(["uom", "category"]), (level) => level.property)).toEqual(["uom", "category"])
    expect(A.map(grouped(["category", "uom"]), (level) => level.property)).toEqual(["category", "uom"])
  })
})

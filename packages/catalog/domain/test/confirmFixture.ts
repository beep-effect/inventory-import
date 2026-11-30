/**
 * One file whose review can create, replace, skip and leave out one item each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

const fileName = "confirm.csv"
export const confirmTable = StagedTable.make({
  fileName,
  kind: "csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: A.map(["SKU", "Name", "Category", "Unit", "Cost"], (label, index) =>
    StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
  ),
  rows: A.map(
    [
      ["AAA-0001", "Crate", "packaging", "EA", "2"],
      ["AAA-0002", "Bolt", "components", "EA", "1"],
      ["AAA-0003", "Nut", "components", "EA", "1"],
      ["AAA-0004", "", "components", "EA", "1"]
    ],
    (line, index) => ({
      rowNumber: index + 2,
      cells: A.map(line, (text) => StagedCell.make({ text, shown: O.none() }))
    })
  ),
  notes: []
})

const noHistory = { table: confirmTable, itemsOf: itemsOfRow, choices: [], createdIds: [], suggestions: [] }

export const unstocked = review({ ...noHistory, decisions: {}, storedItems: [] })

export const confirmStock = A.map(
  A.filter(unstocked.rows, (row) => row.rowNumber === 3 || row.rowNumber === 4),
  (row) =>
    StoredItem.make({
      ...O.getOrThrow(row.item),
      name: row.rowNumber === 3 ? "Older Bolt" : row.values.name,
      id: ItemId.make(`00000000-0000-4000-8000-00000000000${row.rowNumber}`),
      revision: 1,
      createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
      createdBy: "Member ana"
    })
)

export const reviewForConfirm = (input: { readonly storedItems: ReadonlyArray<StoredItem>; readonly out: boolean }) =>
  review({
    ...noHistory,
    storedItems: A.map(input.storedItems, fieldsOf),
    decisions: {
      "row-3": decisionFromFlags({ stored: "replace" }),
      "row-2": decisionFromFlags({ out: input.out })
    }
  })

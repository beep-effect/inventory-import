/**
 * One file whose review can create, replace, skip and leave out one item each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { stagedTableOf } from "./support.ts"

export const confirmTable = stagedTableOf({
  fileName: "confirm.csv",
  headings: ["SKU", "Name", "Category", "Unit", "Cost"],
  lines: [
    { SKU: "AAA-0001", Name: "Crate", Category: "packaging", Unit: "EA", Cost: "2" },
    { SKU: "AAA-0002", Name: "Bolt", Category: "components", Unit: "EA", Cost: "1" },
    { SKU: "AAA-0003", Name: "Nut", Category: "components", Unit: "EA", Cost: "1" },
    { SKU: "AAA-0004", Name: "", Category: "components", Unit: "EA", Cost: "1" }
  ]
})

const noHistory = {
  table: confirmTable,
  itemsOf: itemsOfRow,
  choices: [],
  createdIds: [],
  suggestions: [],
  takenKeys: []
}

export const unstocked = review({ formatters: englishReviewFormatters, ...noHistory, decisions: {}, storedItems: [] })

/** The crate, the bolt and the nut as stored items; the row with no name makes none. */
const storedThree = A.map(
  A.filter(unstocked.rows, (row) => row.rowNumber <= 4),
  (row) =>
    StoredItem.make(
      row.item.pipe(
        O.getOrThrow,
        Struct.assign({
          name: row.rowNumber === 3 ? "Older Bolt" : row.values.name,
          id: ItemId.make(`00000000-0000-4000-8000-00000000000${row.rowNumber}`),
          revision: 1,
          createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
          createdBy: "Member ana"
        })
      )
    )
)

/** What is stored before the file is imported: the bolt under an older name, and the nut as the file has it. */
export const confirmStock = A.drop(storedThree, 1)

/** The same, with the crate stored too, as the file has it. */
export const stockWithCrate = storedThree

export const reviewForConfirm = (input: { readonly storedItems: ReadonlyArray<StoredItem>; readonly out: boolean }) =>
  review({
    formatters: englishReviewFormatters,
    ...noHistory,
    storedItems: A.map(input.storedItems, fieldsOf),
    decisions: {
      "row-3": RowDecision.fromFlags({ stored: "Replace" }),
      "row-2": RowDecision.fromFlags({ out: input.out })
    }
  })

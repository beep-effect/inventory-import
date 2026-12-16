/**
 * What a refused Confirm says when what the screen was shown no longer holds and the import itself did not change: a
 * stored item it compares with changed, on the Items page or by another import. The sentence never says an item changed
 * that the server does not know changed: the one item the confirm compares with is named as changed; with more, the
 * items it would replace are named for a look.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Tuple from "effect/Tuple"

import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { ReviewedRow } from "../Review/Review.rules.ts"

/**
 * The refusal's sentence, or none when the confirm would replace no stored item (the import's own refusal says it
 * then). `rows` is the review the confirm would write, the press's own decisions laid over what is stored, and
 * `storedItems` the items it was worked out with.
 *
 * **Details**
 *
 * `itemsChangedReason` renders the refusal for the importer. For a changed item the server can name, it says
 * “SHH-9574 (Oak Foam Insert) changed since this review, so nothing was changed. Look at it again before you confirm.”
 * decision: 2026-12-01-a-confirm-refused-for-a-changed-item-names-what-it-knows
 *
 * **Example** (Name the one stored item the confirm would replace)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
 * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 * import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
 * import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { itemsChangedFailure } from "@inventory/catalog-domain/Confirm/ConfirmChanged.rules"
 *
 * const item = Effect.runSync(S.decodeEffect(ItemFields)({
 *   sku: "BLT-0008", name: "Steel bolt", category: "Components", uom: "EA",
 *   unitCost: "1.25", quantityOnHand: 8, description: null, reorderPoint: null, stocking: { kind: "Active" },
 *   lotTracked: false, tags: ["fragile", "imported"], firstReceivedOn: null, dimensions: null, vendors: []
 * }))
 * const headings = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand"]
 * const table = StagedTable.make({
 *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: A.map(headings, (label, index) => StagedColumn.make({ index, letter: columnLetter(index), label })),
 *   rows: [StagedRow.make({
 *     rowNumber: 2,
 *     cells: A.map(["BLT-0008", "Steel bolt, long", "Components", "EA", "1.25", "8"],
 *       (text) => StagedCell.make({ text, shown: O.none() }))
 *   })]
 * })
 * const found = review({
 *   table, ...noHistory, formatters: englishReviewFormatters, choices: [], storedItems: [item],
 *   decisions: { "row-2": RowDecision.fromFlags({ stored: "Replace" }) }
 * })
 * const refusal = itemsChangedFailure({ rows: found.rows, storedItems: [item] })
 *
 * O.isSome(refusal) && refusal.value._tag // => "ChangedItem"
 * O.isSome(refusal) && refusal.value.sku // => "BLT-0008"
 * ```
 *
 * @category constructors
 */
export const itemsChangedFailure = (input: {
  readonly rows: ReadonlyArray<ReviewedRow>
  readonly storedItems: ReadonlyArray<ItemFields>
}): O.Option<Extract<ReviewFailure, { readonly _tag: "ChangedItem" | "ChangedCompared" | "ChangedReplacement" }>> => {
  const stored = HashMap.fromIterable(A.map(input.storedItems, (item) => Tuple.make(skuKey(item), item)))
  const storedOf = Filter.fromPredicateOption((row: ReviewedRow) =>
    O.flatMap(row.comparedSku, (key) => HashMap.get(stored, key))
  )
  // The stored items the screen's digest covers (`confirmPicture`): a replacement's, an already-there row's and a
  // waiting row's.
  const compared = A.dedupe(
    A.map(
      A.filterMap(
        A.filter(
          input.rows,
          (row) => row.update || ReviewedRow.guards.Already(row) || ReviewedRow.guards.Decision(row)
        ),
        storedOf
      ),
      skuKey
    )
  )
  // Two rows can replace one item: it is named once.
  const replacements = A.filterMap(
    A.filter(input.rows, (row) => row.update),
    storedOf
  )
  const replaced = A.dedupeWith(replacements, (one, other) => skuKey(one) === skuKey(other))
  return O.map(A.head(replaced), (first) => {
    // The only stored item the screen was shown a comparison with: it is the one that changed.
    if (replaced.length === 1 && compared.length === 1) {
      return ReviewFailure.cases.ChangedItem.make({ sku: first.sku, name: first.name })
    }
    const others = replaced.length - 1
    const form =
      compared.length > replaced.length ? ReviewFailure.cases.ChangedCompared : ReviewFailure.cases.ChangedReplacement
    return form.make({ sku: first.sku, name: first.name, others })
  })
}

/**
 * The same refusal said for today's review screen.
 *
 * @category formatting
 */
export const itemsChangedReason = (input: Parameters<typeof itemsChangedFailure>[0]): O.Option<string> =>
  O.map(itemsChangedFailure(input), englishFailure)

/**
 * What a refused Confirm says when what the screen was shown no longer holds and the import itself did not change: a
 * stored item it compares with changed, on the Items page or by another import. The sentence never says an item changed
 * that the server does not know changed: the one item the confirm compares with is named as changed; with more, the
 * items it would replace are named for a look.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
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
 * @category formatting
 */
export const itemsChangedFailure = (input: {
  readonly rows: ReadonlyArray<ReviewedRow>
  readonly storedItems: ReadonlyArray<ItemFields>
}): O.Option<Extract<ReviewFailure, { readonly _tag: "ChangedItem" | "ChangedCompared" | "ChangedReplacement" }>> => {
  const stored = HashMap.fromIterable(A.map(input.storedItems, (item) => Tuple.make(skuKey(item), item)))
  const storedOf = (row: ReviewedRow): O.Option<ItemFields> =>
    O.flatMap(row.comparedSku, (key) => HashMap.get(stored, key))
  // The stored items the screen's digest covers (`confirmPicture`): a replacement's, an already-there row's and a
  // waiting row's.
  const compared = A.dedupe(
    A.map(
      A.getSomes(
        A.map(
          A.filter(
            input.rows,
            (row) => row.update || ReviewedRow.guards.Already(row) || ReviewedRow.guards.Decision(row)
          ),
          storedOf
        )
      ),
      skuKey
    )
  )
  // Two rows can replace one item: it is named once.
  const replaced = A.dedupeWith(
    A.getSomes(
      A.map(
        A.filter(input.rows, (row) => row.update),
        storedOf
      )
    ),
    (one, other) => skuKey(one) === skuKey(other)
  )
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
 * @category models
 */
export const itemsChangedReason = (input: Parameters<typeof itemsChangedFailure>[0]): O.Option<string> =>
  O.map(itemsChangedFailure(input), englishFailure)

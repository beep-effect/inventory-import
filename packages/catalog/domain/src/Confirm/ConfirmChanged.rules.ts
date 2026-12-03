/**
 * What a refused Confirm says when what the screen was shown no longer holds and the import itself did not change: a
 * stored item it compares with changed, on the Items page or by another import. The sentence never says an item
 * changed that the server does not know changed (goals/quality-shortlist-build/decisions/2026-12-01-a-confirm-refused-
 * for-a-changed-item-names-what-it-knows.md): the one item the confirm compares with is named as changed; with more,
 * the items it would replace are named for a look.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Tuple from "effect/Tuple"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

import { ReviewedRow } from "../Review/Review.rules.ts"
import { plural } from "../Words.rules.ts"

/** An item as a person finds it on the Items page: its SKU, and its name in brackets. */
const named = (item: ItemFields): string => `${item.sku} (${item.name})`

/**
 * The refusal's sentence, or none when the confirm would replace no stored item (the import's own refusal says it
 * then). `rows` is the review the confirm would write, the press's own decisions laid over what is stored, and
 * `storedItems` the items it was worked out with.
 *
 * @category formatting
 * @example
 * itemsChangedReason({ rows, storedItems })
 * // O.some("SHH-9574 (Oak Foam Insert) changed since this review, so nothing was changed. Look at it again before you confirm.")
 */
export const itemsChangedReason = (input: {
  readonly rows: ReadonlyArray<ReviewedRow>
  readonly storedItems: ReadonlyArray<ItemFields>
}): O.Option<string> => {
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
      return `${named(first)} changed since this review, so nothing was changed. Look at it again before you confirm.`
    }
    const others = replaced.length - 1
    const more = others === 0 ? "" : ` and ${plural(others, "other", "others")}`
    // Compared with more items than it replaces, the one that changed may be one it only compares with.
    const which =
      compared.length > replaced.length
        ? "An item this import would replace, or one it compares with,"
        : "An item this import would replace"
    return `${which} changed since this review, so nothing was changed. Look again at ${named(first)}${more} before you confirm.`
  })
}

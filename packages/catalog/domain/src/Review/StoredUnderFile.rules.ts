/**
 * What a screen is given of an organization's stored items, so that a review over it reads as one over all of them.
 * A review asks for an item's values only under the SKU a row's own cell holds, and of any other SKU only whether an
 * item has it. So the items under a cell of the file are given whole, and the rest as their SKU keys. The one thing
 * not to break: every cell counts, whatever column it is in, since a person can choose another column for the SKU
 * before the server is asked again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"

import { reviewText } from "./CellRules.rules.ts"

/**
 * Split the stored items into those under a cell of the file, whole, and the SKU keys of the others.
 *
 * **Example** (Give an item no cell names as its key alone)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { storedUnderFile } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
 *
 * storedUnderFile({ table: O.none(), storedItems: [] }) // => { storedItems: [], takenKeys: [] }
 * ```
 *
 * @category getters
 */
export const storedUnderFile = (input: {
  readonly table: O.Option<StagedTable>
  readonly storedItems: ReadonlyArray<ItemFields>
}): { readonly storedItems: ReadonlyArray<ItemFields>; readonly takenKeys: ReadonlyArray<string> } => {
  const held = MutableHashSet.fromIterable(A.map(input.storedItems, skuKey))
  const rows = A.flatMap(O.toArray(input.table), (table) => table.rows)
  // Only the cells an item is stored under are kept: a file can hold 50,000 rows of twenty cells.
  const named = MutableHashSet.fromIterable(
    A.flatMap(rows, ({ cells }) =>
      A.filter(
        A.map(cells, (cell) => skuKey({ sku: reviewText(O.some(cell), "sku") })),
        (key) => MutableHashSet.has(held, key)
      )
    )
  )
  const [storedItems, takenKeys] = A.partition(input.storedItems, (item) => {
    const key = skuKey(item)
    return MutableHashSet.has(named, key) ? Result.succeed(item) : Result.fail(key)
  })
  return { storedItems, takenKeys }
}

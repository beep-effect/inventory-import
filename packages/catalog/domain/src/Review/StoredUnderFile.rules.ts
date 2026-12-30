/**
 * What a screen is given of an organization's stored items, so that a review over it reads as one over all of them.
 * A review asks for an item's values only under the SKU a row's own cell holds, and of any other SKU only whether an
 * item has it. So the items under a cell of the file are given whole, and the rest as their SKU keys. The one thing
 * not to break: every cell counts, whatever column it is in, since a person can choose another column for the SKU
 * before the server is asked again.
 *
 * **Details**
 *
 * The whole items can be more than one answer carries, so they are handed out in pieces (`storedPieceOf`), each measured
 * in the bytes it takes as JSON.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import * as Utf8 from "@beep/text/Utf8"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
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

/**
 * Some of an import's stored items, in the order of their SKU keys, and where the rest go on.
 *
 * @category models
 */
export type StoredPiece = {
  readonly items: ReadonlyArray<ItemFields>
  /** The SKU key after which the items left out go on; none when this piece ends the list. */
  readonly itemsAfter: O.Option<string>
}

/** Where a list of stored items begins: before every SKU key. */
const beforeAll = ""

/** The bytes one item takes in an answer: its fields as JSON text and the comma after them. */
const bytesOf = (item: ItemFields): number =>
  Num.sumAll([1, ...ItemFields.FromJson.encodeOption(item).pipe(O.map(Utf8.byteLength), O.toArray)])

/**
 * The next of an import's stored items that fit `bytes`, `take` at most, going on after a SKU key.
 *
 * **Details**
 *
 * In the order of the SKU keys, so a piece goes on where the last one ended whatever was stored or removed between
 * them. With `after` it holds one item at least, however large, so a reader always gets to the end; without it, the
 * piece may be empty, since it shares its answer with the review.
 *
 * **Example** (An import that no stored item is compared with)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { storedPieceOf } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
 *
 * storedPieceOf({ storedItems: [], after: O.none(), bytes: 100, take: 10 }) // => { items: [], itemsAfter: O.none() }
 * ```
 *
 * @category getters
 */
export const storedPieceOf = (input: {
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly after: O.Option<string>
  readonly bytes: number
  readonly take: number
}): StoredPiece => {
  const { after, bytes, storedItems, take } = input
  const rest = A.filter(
    A.sortWith(storedItems, skuKey, Order.String),
    (item) => O.isNone(after) || Order.isGreaterThan(Order.String)(skuKey(item), after.value)
  )
  // Measured one by one, and no further than the piece goes.
  const used = MutableRef.make(0)
  const fitting = A.takeWhile(
    A.take(rest, take),
    (item, index) =>
      MutableRef.updateAndGet(used, (before) => before + bytesOf(item)) <= bytes || (O.isSome(after) && index === 0)
  )
  const last = O.map(A.last(fitting), skuKey).pipe(
    O.orElse(() => after),
    O.orElseSome(() => beforeAll)
  )
  return { items: fitting, itemsAfter: fitting.length < rest.length ? last : O.none() }
}

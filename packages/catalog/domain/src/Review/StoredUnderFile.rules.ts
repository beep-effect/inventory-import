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
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import * as Utf8 from "@beep/text/Utf8"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"

import { isBlanked, reviewText } from "./CellRules.rules.ts"
import type { RowToReview, TableToReview } from "./values/ReviewTable.value.ts"

/**
 * The SKU key a cell of the file names, by the text a review reads of it as a SKU: a cell shown as `00123` that holds
 * `123` names `00123`.
 *
 * @category converting
 */
export const skuKeyOfCell = (cell: StagedCell): string => skuKey({ sku: reviewText(O.some(cell), "sku") })

/**
 * The SKU keys among those held that a cell of these rows names, whatever its column.
 *
 * **When to use**
 *
 * Use on each piece of a stored file as it is read, and split the keys by all it found with `keysSplitBy`. Use
 * `keysUnderFile` when the whole file is in memory.
 *
 * **Details**
 *
 * A marker names no key: a cell that names a stored SKU keeps its text.
 *
 * @category getters
 */
export const keysNamedIn = (input: {
  readonly rows: ReadonlyArray<RowToReview>
  readonly keys: HashSet.HashSet<string>
}): ReadonlyArray<string> => {
  if (HashSet.isEmpty(input.keys)) return []
  // Only the cells a key is held for are kept: a stored import can hold 50,000 rows of twenty cells.
  const named = MutableHashSet.empty<string>()
  for (const { cells } of input.rows) {
    for (const cell of cells) {
      if (isBlanked(cell)) continue
      const key = skuKeyOfCell(cell)
      if (HashSet.has(input.keys, key)) MutableHashSet.add(named, key)
    }
  }
  return A.fromIterable(named)
}

/**
 * Split SKU keys into those a file names and the others, each in the order given.
 *
 * **Example** (Keep the order of the keys, not of the file)
 *
 * ```ts
 * import { keysSplitBy } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
 *
 * keysSplitBy({ keys: ["AAA-0001", "BBB-0002", "CCC-0003"], named: ["CCC-0003", "AAA-0001"] })
 * // => { under: ["AAA-0001", "CCC-0003"], others: ["BBB-0002"] }
 * ```
 *
 * @category getters
 */
export const keysSplitBy = (input: {
  readonly keys: ReadonlyArray<string>
  readonly named: ReadonlyArray<string>
}): { readonly under: ReadonlyArray<string>; readonly others: ReadonlyArray<string> } => {
  const named = HashSet.fromIterable(input.named)
  const [under, others] = A.partition(input.keys, (key) =>
    HashSet.has(named, key) ? Result.succeed(key) : Result.fail(key)
  )
  return { under, others }
}

/**
 * Split SKU keys into those a cell of the file names, whatever its column, and the others, each in the order given.
 *
 * **Details**
 *
 * A cell names a key by the text a review reads of it as a SKU, so a cell shown as `123` that holds `00123` names
 * `00123`.
 *
 * **Example** (With no file, no key is named)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { keysUnderFile } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
 *
 * keysUnderFile({ table: O.none(), keys: ["AAA-0001"] }) // => { under: [], others: ["AAA-0001"] }
 * ```
 *
 * @category getters
 */
export const keysUnderFile = (input: {
  readonly table: O.Option<TableToReview>
  readonly keys: ReadonlyArray<string>
}): { readonly under: ReadonlyArray<string>; readonly others: ReadonlyArray<string> } => {
  const rows = O.match(input.table, { onNone: A.empty<RowToReview>, onSome: (table) => table.rows })
  return keysSplitBy({
    keys: input.keys,
    named: keysNamedIn({ rows, keys: HashSet.fromIterable(input.keys) })
  })
}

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
  readonly table: O.Option<TableToReview>
  readonly storedItems: ReadonlyArray<ItemFields>
}): { readonly storedItems: ReadonlyArray<ItemFields>; readonly takenKeys: ReadonlyArray<string> } => {
  const { under, others } = keysUnderFile({ table: input.table, keys: A.map(input.storedItems, skuKey) })
  const named = MutableHashSet.fromIterable(under)
  return {
    storedItems: A.filter(input.storedItems, (item) => MutableHashSet.has(named, skuKey(item))),
    takenKeys: others
  }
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

/** Whether a SKU key comes strictly after the one a list of items goes on from. */
const isAfter = (input: { readonly key: string; readonly after: O.Option<string> }): boolean =>
  O.isNone(input.after) || Order.isGreaterThan(Order.String)(input.key, input.after.value)

/** Where a list of stored items begins: before every SKU key. */
const beforeAll = ""

/** The bytes one item takes in an answer: its fields as JSON text and the comma after them. */
const bytesOf = (item: ItemFields): number =>
  Num.sumAll([1, ...ItemFields.FromJson.encodeOption(item).pipe(O.map(Utf8.byteLength), O.toArray)])

/** The first of the items that fit the bytes, and what they take; with `oneAtLeast` the first however large. */
const fittingIn = (input: {
  readonly items: ReadonlyArray<ItemFields>
  readonly bytes: number
  readonly oneAtLeast: boolean
}): { readonly fitting: ReadonlyArray<ItemFields>; readonly used: number } => {
  // Measured one by one, and no further than the piece goes.
  const used = MutableRef.make(0)
  const fitting = A.takeWhile(input.items, (item, index) => {
    const after = MutableRef.get(used) + bytesOf(item)
    const fits = after <= input.bytes || (input.oneAtLeast && index === 0)
    if (fits) MutableRef.set(used, after)
    return fits
  })
  return { fitting, used: MutableRef.get(used) }
}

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
  const rest = A.filter(A.sortWith(storedItems, skuKey, Order.String), (item) => isAfter({ key: skuKey(item), after }))
  const { fitting } = fittingIn({ items: A.take(rest, take), bytes, oneAtLeast: O.isSome(after) })
  const last = O.map(A.last(fitting), skuKey).pipe(
    O.orElse(() => after),
    O.orElseSome(() => beforeAll)
  )
  return { items: fitting, itemsAfter: fitting.length < rest.length ? last : O.none() }
}

/** What a page is made from: the SKU keys not read yet in order, the items it holds and the bytes they take. */
type PageSoFar = {
  readonly keys: ReadonlyArray<string>
  readonly items: ReadonlyArray<ItemFields>
  readonly used: number
}

/** What a page may hold, and how its items are read. */
type PageAsked<E> = {
  readonly read: (keys: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<ItemFields>, E>
  readonly bytes: number
  readonly take: number
  readonly atOnce: number
}

const pageFrom = <E>(input: {
  readonly asked: PageAsked<E>
  readonly held: PageSoFar
}): Effect.Effect<StoredPiece, E> => {
  const { asked, held } = input
  const [now, later] = A.splitAt(held.keys, Num.min(asked.atOnce, asked.take - held.items.length))
  return Effect.flatMap(asked.read(now), (found) => {
    const { fitting, used } = fittingIn({
      items: A.sortWith(found, skuKey, Order.String),
      bytes: asked.bytes - held.used,
      oneAtLeast: A.isReadonlyArrayEmpty(held.items)
    })
    const items = A.appendAll(held.items, fitting)
    const cut = fitting.length < found.length
    if (!cut && A.isReadonlyArrayEmpty(later)) return Effect.succeed({ items, itemsAfter: O.none() })
    return cut || items.length >= asked.take
      ? Effect.succeed({ items, itemsAfter: O.map(A.last(items), skuKey) })
      : pageFrom({ asked, held: { keys: later, items, used: held.used + used } })
  })
}

/**
 * One page of the stored items a file names, read a few at a time from their SKU keys and no further than the page goes.
 *
 * **Details**
 *
 * The same items `storedPieceOf` cuts from all of them, the keys strictly after `after` in order, but one item at least. `itemsAfter` is none only when no key is left.
 *
 * **Example** (A file that names no stored item)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { storedPageOf } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
 *
 * const program = storedPageOf({
 *   keys: [],
 *   read: () => Effect.succeed([]),
 *   after: O.none(),
 *   bytes: 100,
 *   take: 10,
 *   atOnce: 5
 * })
 * const page = await Effect.runPromise(program)
 *
 * page.items // => []
 * ```
 *
 * @category getters
 */
export const storedPageOf = <E>(
  input: PageAsked<E> & { readonly keys: ReadonlyArray<string>; readonly after: O.Option<string> }
): Effect.Effect<StoredPiece, E> =>
  pageFrom({
    asked: input,
    held: {
      keys: A.filter(A.sort(input.keys, Order.String), (key) => isAfter({ key, after: input.after })),
      items: [],
      used: 0
    }
  })

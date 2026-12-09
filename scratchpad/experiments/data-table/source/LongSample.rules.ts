/**
 * A long sample to prove a long list: the messy sample's Ready items repeated, each copy with names and SKUs of its own,
 * every other value as held. Copy 1 is the held rows themselves, so the long list's first rows read as the messy
 * sample's, and every sum over it is the copies' count times the messy sample's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"

import type { FileSample, ItemSample } from "./ScratchItems.query.ts"

/**
 * How many times the long sample holds the messy one: 155 Ready items 97 times, 15,035 items.
 *
 * @category constants
 */
export const longCopies = 97

const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

// The three capitals at `n` in alphabetical order: 0 is AAA, 1 is AAB, 17,575 is ZZZ.
const prefixAt = (n: number): string =>
  `${letters[Math.floor(n / 676) % 26]}${letters[Math.floor(n / 26) % 26]}${letters[n % 26]}`

/**
 * The SKU prefixes the copies take, one a copy after the first: in alphabetical order, each one no held SKU starts
 * with, so no copy's SKU can be a held one's whatever the sample holds.
 *
 * @category rules
 */
export const freePrefixes: {
  (count: number): (held: ReadonlyArray<StoredItem>) => ReadonlyArray<string>
  (held: ReadonlyArray<StoredItem>, count: number): ReadonlyArray<string>
} = dual(2, (held: ReadonlyArray<StoredItem>, count: number): ReadonlyArray<string> => {
  const used = HashSet.fromIterable(A.map(held, (item) => Str.takeLeft(item.sku, 3)))
  return A.take(
    A.filter(A.makeBy(26 * 26 * 26, prefixAt), (prefix) => !HashSet.has(used, prefix)),
    Math.max(0, count)
  )
})

/**
 * The held rows `times` over. Copy 1 is the rows as held. Copy `k` (2 and on) of the row at `i` has the id
 * `00000003-0000-4000-8000-` and twelve digits of `k * 1000 + i`, the name with ` (k)` after it, and the SKU of that
 * copy's free prefix and `i` in four digits; every other value is the held row's.
 *
 * @category rules
 */
export const repeatSample: {
  (times: number): (rows: ReadonlyArray<StoredItem>) => ReadonlyArray<StoredItem>
  (rows: ReadonlyArray<StoredItem>, times: number): ReadonlyArray<StoredItem>
} = dual(2, (rows: ReadonlyArray<StoredItem>, times: number): ReadonlyArray<StoredItem> => {
  const prefixes = freePrefixes(rows, times - 1)
  return A.appendAll(
    times >= 1 ? rows : [],
    A.flatMap(prefixes, (prefix, at) => {
      const copy = at + 2
      return A.map(rows, (row, i) =>
        StoredItem.make(
          Struct.assign(row, {
            id: ItemId.make(`00000003-0000-4000-8000-${Str.padStart(`${copy * 1000 + i}`, 12, "0")}`),
            name: `${row.name} (${copy})`,
            sku: `${prefix}-${Str.padStart(`${i}`, 4, "0")}`
          })
        )
      )
    })
  )
})

/**
 * The samples as the store holds them: the two files' items as read, and the long sample made from the messy one
 * `copies` over, so a row of any sample is a stored item a save can find. Copy 1 of the long sample holds the messy
 * items themselves.
 *
 * @category rules
 */
export const heldSamples: {
  (
    copies: number
  ): (
    files: Readonly<Record<FileSample, ReadonlyArray<StoredItem>>>
  ) => Readonly<Record<ItemSample, ReadonlyArray<StoredItem>>>
  (
    files: Readonly<Record<FileSample, ReadonlyArray<StoredItem>>>,
    copies: number
  ): Readonly<Record<ItemSample, ReadonlyArray<StoredItem>>>
} = dual(
  2,
  (
    files: Readonly<Record<FileSample, ReadonlyArray<StoredItem>>>,
    copies: number
  ): Readonly<Record<ItemSample, ReadonlyArray<StoredItem>>> => ({ ...files, Long: repeatSample(files.Messy, copies) })
)

/**
 * What the Items page says above its table, what a card leaves off, and the question it does not ask the server.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { maxSearchWords } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import { discontinuedOn } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { filterTooLongSentence, searchTooLongSentence } from "./ItemsAsked.rules.ts"

/**
 * A card has no empty lines: a value the item does not have is left off it. The cards' `blank` sets the order: the
 * column first, then the row.
 *
 * @category predicates
 */
export const itemBlank: {
  /**
   * Data-last: the item first, as a card's `blank` asks of each column.
   *
   * **Example** (Leaving an item's empty tags off its card)
   *
   * ```ts
   * import { itemBlank } from "@inventory/catalog-web/Items/ItemsPage.rules"
   * import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import * as BigDecimal from "effect/BigDecimal"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const item = StoredItem.make({
   *   id: ItemId.make("5b0f8a3e-2c41-4c7e-9a55-0f3c1d2e4b6a"),
   *   sku: "HXB-0616", name: "Hex bolt", category: "Components", uom: "BX", description: O.none(),
   *   unitCost: BigDecimal.make(19n, 2), quantityOnHand: 500, reorderPoint: O.none(),
   *   stocking: active, lotTracked: false, tags: [], firstReceivedOn: O.none(), dimensions: O.none(),
   *   vendors: [], createdAt: DateTime.makeUnsafe(0), createdBy: "Dana", revision: 3
   * })
   *
   * itemBlank(item)("tags") // => true
   * ```
   */
  (item: StoredItem): (columnId: string) => boolean
  /**
   * Data-first: the column and the item.
   *
   * **Example** (Keeping a column the item always has)
   *
   * ```ts
   * import { itemBlank } from "@inventory/catalog-web/Items/ItemsPage.rules"
   * import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
   * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
   * import * as BigDecimal from "effect/BigDecimal"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const item = StoredItem.make({
   *   id: ItemId.make("5b0f8a3e-2c41-4c7e-9a55-0f3c1d2e4b6a"),
   *   sku: "HXB-0616", name: "Hex bolt", category: "Components", uom: "BX", description: O.none(),
   *   unitCost: BigDecimal.make(19n, 2), quantityOnHand: 500, reorderPoint: O.none(),
   *   stocking: active, lotTracked: false, tags: [], firstReceivedOn: O.none(), dimensions: O.none(),
   *   vendors: [], createdAt: DateTime.makeUnsafe(0), createdBy: "Dana", revision: 3
   * })
   *
   * itemBlank("name", item) // => false
   * ```
   */
  (columnId: string, item: StoredItem): boolean
} = dual(2, (columnId: string, item: StoredItem): boolean =>
  // Location fields belong to the item and have no matching file column.
  columnId === "aisleLabel" || columnId === "shelfCode"
    ? O.isNone(item[columnId])
    : O.exists(Field.decodeUnknownOption(columnId), (field) =>
        Field.matchOrElse(
          field,
          {
            reorderPoint: () => O.isNone(item.reorderPoint),
            tags: () => A.isReadonlyArrayEmpty(item.tags),
            firstReceivedOn: () => O.isNone(item.firstReceivedOn),
            discontinuedOn: () => O.isNone(discontinuedOn(item.stocking)),
            dimensions: () => O.isNone(item.dimensions),
            vendors: () => A.isReadonlyArrayEmpty(item.vendors)
          },
          () => false
        )
      )
)

/**
 * A question the server would refuse, with the limit it passes and what clears it.
 *
 * @category models
 */
export type TooLong = { readonly sentence: string; readonly clear: "search" | "filters" }

/**
 * A question the server would refuse is not asked: the page names the limit and the way back.
 *
 * @category constructors
 */
export const tooLongOf = (input: {
  readonly searched: string
  readonly filters: Parameters<typeof filterTooLongSentence>[0]
}): O.Option<TooLong> =>
  searchTooLongSentence(input.searched).pipe(
    O.map((sentence): TooLong => ({ sentence, clear: "search" })),
    O.orElse(() => O.map(filterTooLongSentence(input.filters), (sentence): TooLong => ({ sentence, clear: "filters" })))
  )

const itemsCount = (count: number) => `${wholeNumber.format(count)} ${count === 1 ? "item" : "items"}`

/**
 * The header's line once the count is in: how many items the page found (of how many there are), how they are
 * ordered while searching with no order chosen, and the words a long search left out.
 *
 * @category formatting
 */
export const countSentence = (input: {
  readonly total: number
  readonly all: O.Option<number>
  readonly bestFirst: boolean
  readonly leftOut: number
}): string => {
  const { total } = input
  const counted = input.all.pipe(
    O.filter((all) => total !== all),
    O.match({
      onNone: () => itemsCount(total),
      onSome: (all) => `${wholeNumber.format(total)} of ${wholeNumber.format(all)} items`
    })
  )
  // While searching with no order chosen, the line says how the rows are ordered: no heading shows it.
  const order = input.bestFirst && total > 0 ? ", best matches first" : ""
  const left = input.leftOut > 0 ? `; searched by the first ${maxSearchWords} words` : ""
  return `${counted}${order}${left}`
}

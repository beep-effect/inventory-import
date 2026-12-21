/**
 * The item editor shows pending changes, reconciles revisions and reads a conflicting saved item from a refusal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"

import type { ItemSaveFailure } from "./ItemEdit.form.ts"

/**
 * The item with an edit's values in it: what the table shows the moment the person saves.
 *
 * @category combinators
 */
export const withEdit: {
  /**
   * Data-last. Keeping the stored revision during an optimistic edit.
   *
   * **Example** (Keeping the stored revision during an optimistic edit)
   *
   * ```ts
   * import { withEdit } from "@inventory/catalog-web/Items/ItemEditor.rules"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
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
   * const edit = ItemEdit.make({ ...item, name: "Box of bolts", revision: 2 })
   *
   * withEdit(edit)(item).revision // => 3
   * ```
   */
  (edit: ItemEdit): (item: StoredItem) => StoredItem
  /**
   * Data-first. Showing the edited name immediately.
   *
   * **Example** (Showing the edited name immediately)
   *
   * ```ts
   * import { withEdit } from "@inventory/catalog-web/Items/ItemEditor.rules"
   * import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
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
   * const edit = ItemEdit.make({ ...item, name: "Box of bolts", revision: 2 })
   *
   * withEdit(item, edit).name // => "Box of bolts"
   * ```
   */
  (item: StoredItem, edit: ItemEdit): StoredItem
} = dual(2, (item: StoredItem, edit: ItemEdit): StoredItem => {
  const { revision: _revision, sku: _sku, ...values } = edit
  return ItemPageRow.is(item)
    ? ItemPageRow.make(Struct.assign(item, values))
    : StoredItem.make(Struct.assign(item, values))
})

/**
 * One page of items, with `item` in place of the row that has its id.
 *
 * @category combinators
 */
export const putItem: {
  /**
   * Data-last. Leaving an empty page empty.
   *
   * **Example** (Leaving an empty page empty)
   *
   * ```ts
   * import { putItem } from "@inventory/catalog-web/Items/ItemEditor.rules"
   * import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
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
   * const page = ItemPage.make({ data: [], total: 0, pageCount: 0 })
   * putItem(item)(page).data // => []
   * ```
   */
  (item: StoredItem): (page: ItemPage) => ItemPage
  /**
   * Data-first. Refreshing a matching item in place.
   *
   * **Example** (Refreshing a matching item in place)
   *
   * ```ts
   * import { putItem } from "@inventory/catalog-web/Items/ItemEditor.rules"
   * import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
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
   * const page = ItemPage.make({ data: [item], total: 1, pageCount: 1 })
   * putItem(page, StoredItem.make({ ...item, revision: 4 })).data[0]?.revision // => 4
   * ```
   */
  (page: ItemPage, item: StoredItem): ItemPage
} = dual(2, (page: ItemPage, item: StoredItem): ItemPage =>
  Struct.assign(page, {
    data: A.map(page.data, (row) => (row.id === item.id ? item : row))
  })
)

/**
 * `ItemChanged`: someone saved this item between the person opening it and saving it.
 *
 * @category getters
 */
export const changedMeanwhile = (input: {
  readonly error: ItemSaveFailure
  readonly base: ItemPageRow
}): O.Option<ItemPageRow> =>
  Match.value(input.error).pipe(
    Match.tag(ItemChanged.tag, (error) =>
      ItemFields.FromJson.decodeOption(error.fields).pipe(
        O.map((fields) => {
          const current = Struct.assign(input.base, fields)
          return ItemPageRow.make(
            Struct.assign(current, {
              version: error.version,
              aisleLabel: O.liftPredicate(error.aisle, Str.isNonEmpty)
            })
          )
        })
      )
    ),
    Match.orElse(() => O.none<ItemPageRow>())
  )

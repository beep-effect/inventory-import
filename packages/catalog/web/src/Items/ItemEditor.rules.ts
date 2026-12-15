/**
 * The item editor shows pending changes, reconciles revisions and reads a conflicting saved item from a refusal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { ItemChanged } from "@inventory/catalog-contract/Catalog.contract"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { shelfCodeAfter } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"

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
import { shelfCodeAfter } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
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
   * const edit = ItemEdit.make({ ...item, shelfCode: O.some(item.shelfCode), name: "Box of bolts", revision: 2 })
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
import { shelfCodeAfter } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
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
   * const edit = ItemEdit.make({ ...item, shelfCode: O.some(item.shelfCode), name: "Box of bolts", revision: 2 })
   *
   * withEdit(item, edit).name // => "Box of bolts"
   * ```
   */
  (item: StoredItem, edit: ItemEdit): StoredItem
} = dual(2, (item: StoredItem, edit: ItemEdit): StoredItem => {
  const { revision: _revision, sku: _sku, ...values } = edit
  return StoredItem.make(Struct.assign(item, { ...values, shelfCode: shelfCodeAfter({ edit, item }) }))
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
import { shelfCodeAfter } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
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
import { shelfCodeAfter } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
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
export const changedMeanwhile = (error: unknown): O.Option<StoredItem> =>
  O.map(O.liftPredicate(ItemChanged.is)(error), (changed) => changed.item)
/**
 * The newer of the item an editor was opened on and the server's answer to its last save: the base of the next.
 *
 * @category getters
 */
export const newerOf: {
  /**
   * Data-last. Ignoring a late answer for an older revision.
   *
   * **Example** (Ignoring a late answer for an older revision)
   *
   * ```ts
   * import { newerOf } from "@inventory/catalog-web/Items/ItemEditor.rules"
   * import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { shelfCodeAfter } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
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
   * newerOf(O.some(StoredItem.make({ ...item, revision: 2 })))(item).revision // => 3
   * ```
   */
  (saved: O.Option<StoredItem>): (base: StoredItem) => StoredItem
  /**
   * Data-first. Adopting the server’s newer revision.
   *
   * **Example** (Adopting the server’s newer revision)
   *
   * ```ts
   * import { newerOf } from "@inventory/catalog-web/Items/ItemEditor.rules"
   * import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
   * import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { shelfCodeAfter } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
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
   * newerOf(item, O.some(StoredItem.make({ ...item, revision: 4 }))).revision // => 4
   * ```
   */
  (base: StoredItem, saved: O.Option<StoredItem>): StoredItem
} = dual(2, (base: StoredItem, saved: O.Option<StoredItem>): StoredItem =>
  O.match(saved, { onNone: () => base, onSome: (answer) => (answer.revision > base.revision ? answer : base) })
)
